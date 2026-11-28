//! Exécution du corps Rhai d'un modèle en bac à sable (ADR-0002).
//!
//! - Variables injectées : `params` (valeurs des curseurs), `printer`
//!   (`nozzle_diameter`, `layer_height`, `first_layer_height`,
//!   `nozzle_cone_angle`, `nozzle_cone_height`), `PI`, `TAU`.
//! - API du parcours : `new_path()`, puis `print_to`, `print_polar`,
//!   `travel_to`, `blob`, `wipe`, `pause`, `set_speed`,
//!   `set_speed_factor`, `set_fan`, `reset_fan`.
//! - Fonctions mathématiques réenregistrées depuis `libm` : même résultat en
//!   natif et en WebAssembly. Entiers et flottants s'acceptent partout.
//! - Limites : opérations, profondeur, tailles, nombre de points ; pas de
//!   modules, pas d'horloge, pas d'`eval`. Variables strictes : une variable
//!   inconnue est une erreur dès la compilation.
//!
//! Toute erreur devient un [`Issue`] à code stable, positionné dans le
//! fichier `.weave` (ligne du script + décalage de l'en-tête).

use std::cell::RefCell;
use std::rc::Rc;

use indexmap::IndexMap;
use rhai::{
    Dynamic, Engine, EvalAltResult, NativeCallContext, ParseErrorType, Position, Scope, AST, FLOAT,
    INT,
};
use serde::Serialize;

use crate::issue::Issue;
use crate::model::{Model, Text};
use crate::params::ParamValue;
use crate::path::{MoveKind, Note, Retraction, Speed, Toolpath, WayPoint};

/// Garde-fous de l'exécution d'un script.
#[derive(Clone, Copy, Debug)]
pub struct Limits {
    /// Opérations Rhai au plus (≈ temps de calcul).
    pub max_operations: u64,
    /// Points du parcours au plus.
    pub max_points: usize,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            max_operations: 50_000_000,
            max_points: 1_000_000,
        }
    }
}

/// Ce que le modèle sait de la machine (variable `printer` du script).
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct PrinterContext {
    pub nozzle_diameter: f64,
    pub layer_height: f64,
    pub first_layer_height: f64,
    /// Cône de dégagement de la buse : pente maximale (degrés) et hauteur
    /// (mm) ; 0 si le profil ne les donne pas.
    pub nozzle_cone_angle: f64,
    pub nozzle_cone_height: f64,
}

/// Lignes de `print()` / `debug()` gardées au plus, par exécution.
const MAX_LOG_LINES: usize = 200;

/// Erreur levée par une fonction de l'API, avec un code stable.
#[derive(Clone, Debug)]
struct Fault {
    code: &'static str,
    detail: String,
    /// Texte de l'auteur du modèle (`fail`).
    text: Option<Text>,
}

pub(crate) fn fault(code: &'static str, detail: impl Into<String>) -> Box<EvalAltResult> {
    EvalAltResult::ErrorRuntime(
        Dynamic::from(Fault {
            code,
            detail: detail.into(),
            text: None,
        }),
        Position::NONE,
    )
    .into()
}

/// Texte d'un message du modèle : chaîne, ou table par langue (`#{ fr: "…", en: "…" }`).
fn text_of(d: &Dynamic) -> R<Text> {
    if let Ok(s) = d.clone().into_string() {
        return Ok(Text::Plain(s));
    }
    if let Some(m) = d.read_lock::<rhai::Map>() {
        let mut out = IndexMap::new();
        for (k, v) in m.iter() {
            out.insert(k.to_string(), v.to_string());
        }
        return Ok(Text::Localized(out));
    }
    Err(fault("script.not_a_text", d.type_name()))
}

/// Nombre (entier ou flottant) passé à une fonction de l'API.
pub(crate) fn num(v: &Dynamic, what: &str) -> Result<f64, Box<EvalAltResult>> {
    if let Ok(f) = v.as_float() {
        return Ok(f);
    }
    if let Ok(i) = v.as_int() {
        return Ok(i as f64);
    }
    Err(fault(
        "script.not_a_number",
        format!("{what} : {}", v.type_name()),
    ))
}

/// Parcours en construction, manipulé par le script.
#[derive(Clone)]
pub struct ScriptPath {
    path: Toolpath,
    speed: Speed,
    fan: Option<u8>,
    limit: usize,
    /// Réglages d'essai en cours (modèle de calibration).
    temp_offset: f64,
    retraction: Option<Retraction>,
}

/// Bornes des réglages d'essai (ADR-0007) : décalage de température (°C),
/// rétraction (mm, mm/s), saut en Z (mm).
const MAX_TEMP_OFFSET: f64 = 30.0;
const MAX_RETRACTION: f64 = 8.0;
const RETRACTION_SPEEDS: (f64, f64) = (5.0, 100.0);
const MAX_Z_HOP: f64 = 2.0;
/// Essuyage le plus long (mm) et pauses au plus par parcours.
const MAX_WIPE: f64 = 50.0;
const MAX_PAUSES: usize = 50;
/// Goutte la plus grosse (mm³, sphère de 12 mm) et la plus longue (s).
const MAX_BLOB_VOLUME: f64 = 1000.0;
const MAX_BLOB_DURATION: f64 = 60.0;
/// Annotations au plus par parcours.
const MAX_NOTES: usize = 50;
/// Messages `warn` gardés au plus par exécution.
const MAX_WARNINGS: usize = 20;

impl ScriptPath {
    fn new(limit: usize) -> Self {
        Self {
            path: Toolpath::default(),
            speed: Speed::Factor(1.0),
            fan: None,
            limit,
            temp_offset: 0.0,
            retraction: None,
        }
    }

    pub(crate) fn push(
        &mut self,
        xyz: [f64; 3],
        w: f64,
        h: f64,
        kind: MoveKind,
    ) -> Result<(), Box<EvalAltResult>> {
        if self.path.points.len() >= self.limit {
            return Err(fault("path.too_many_points", self.limit.to_string()));
        }
        if let Some(i) = xyz.iter().position(|v| !v.is_finite()) {
            return Err(fault("path.invalid_position", ["x", "y", "z"][i]));
        }
        if kind.deposits() {
            if !(w > 0.0 && w.is_finite()) {
                return Err(fault("path.invalid_width", w.to_string()));
            }
            if !(h > 0.0 && h.is_finite()) {
                return Err(fault("path.invalid_height", h.to_string()));
            }
        }
        self.path.points.push(WayPoint {
            x: xyz[0],
            y: xyz[1],
            z: xyz[2],
            w,
            h,
            kind,
            speed: self.speed,
            fan: self.fan,
            flow: 1.0,
            volume: 0.0,
            duration: 0.0,
            temp_offset: self.temp_offset,
            retraction: self.retraction,
        });
        Ok(())
    }

    /// Point imprimé à la vitesse courante multipliée par `scale` (effets de
    /// parcours : crête de la dentelle ralentie) ; la vitesse courante reste.
    pub(crate) fn push_scaled(&mut self, xyz: [f64; 3], w: f64, h: f64, scale: f64) -> R<()> {
        let keep = self.speed;
        self.speed = match keep {
            Speed::Factor(f) => Speed::Factor(f * scale),
            Speed::Absolute(v) => Speed::Absolute(v * scale),
        };
        let r = self.push(xyz, w, h, MoveKind::Print);
        self.speed = keep;
        r
    }

    /// Essuyage : retour sur le dernier tracé imprimé sur `length` mm, à la
    /// hauteur courante (la buse ne redescend pas dans la matière).
    pub(crate) fn push_wipe(&mut self, length: f64) -> R<()> {
        if !(length > 0.0 && length <= MAX_WIPE) {
            return Err(fault("path.invalid_wipe", length.to_string()));
        }
        let pts = &self.path.points;
        let Some(last) = pts.last().filter(|w| w.kind.deposits()) else {
            return Err(fault("path.wipe_without_print", ""));
        };
        let z = last.z;
        let mut back: Vec<[f64; 2]> = Vec::new();
        let mut left = length;
        let mut j = pts.len() - 1;
        // Remonte les segments imprimés, du dernier vers les précédents.
        while j > 0 && pts[j].kind.deposits() && left > 1e-9 {
            let (a, b) = (&pts[j - 1], &pts[j]);
            let d = (b.x - a.x).hypot(b.y - a.y);
            if d >= left {
                let t = left / d;
                back.push([b.x + (a.x - b.x) * t, b.y + (a.y - b.y) * t]);
                left = 0.0;
            } else if d > 0.0 {
                back.push([a.x, a.y]);
                left -= d;
            }
            j -= 1;
        }
        for q in back {
            self.push([q[0], q[1], z], 0.0, 0.0, MoveKind::Wipe)?;
        }
        Ok(())
    }

    /// Pause de l'imprimante au point courant.
    pub(crate) fn push_pause(&mut self, text: Text) -> R<()> {
        let Some(last) = self.path.points.last() else {
            return Err(fault("path.pause_without_position", ""));
        };
        if self.path.pauses.len() >= MAX_PAUSES {
            return Err(fault("path.too_many_pauses", MAX_PAUSES.to_string()));
        }
        let xyz = [last.x, last.y, last.z];
        self.push(xyz, 0.0, 0.0, MoveKind::Pause)?;
        // Repère dans la vue 3D (hors du quota des annotations du modèle).
        let label = match &text {
            Text::Plain(t) => Text::Plain(format!("Pause : {t}")),
            Text::Localized(m) => Text::Localized(
                m.iter()
                    .map(|(k, v)| (k.clone(), format!("Pause : {v}")))
                    .collect(),
            ),
        };
        self.path.notes.push(Note {
            x: xyz[0],
            y: xyz[1],
            z: xyz[2],
            text: label,
        });
        self.path.pauses.push(text);
        Ok(())
    }

    /// Goutte à l'arrêt au point courant : `volume` mm³ en `duration` s.
    pub(crate) fn push_blob(&mut self, volume: f64, duration: f64) -> R<()> {
        let Some(last) = self.path.points.last() else {
            return Err(fault("path.blob_without_position", ""));
        };
        if !(volume > 0.0 && volume <= MAX_BLOB_VOLUME) {
            return Err(fault("path.invalid_blob", format!("volume : {volume}")));
        }
        if !(duration > 0.0 && duration <= MAX_BLOB_DURATION) {
            return Err(fault("path.invalid_blob", format!("duration : {duration}")));
        }
        let d = libm::cbrt(6.0 * volume / std::f64::consts::PI);
        self.push([last.x, last.y, last.z], d, d, MoveKind::Blob)?;
        if let Some(p) = self.path.points.last_mut() {
            p.volume = volume;
            p.duration = duration;
        }
        Ok(())
    }

    /// Vrai si `q` est la position courante (dernier point du parcours).
    pub(crate) fn at(&self, q: Option<&[f64; 3]>) -> bool {
        match (q, self.path.points.last()) {
            (Some(q), Some(p)) => {
                (q[0] - p.x).abs() < 1e-9 && (q[1] - p.y).abs() < 1e-9 && (q[2] - p.z).abs() < 1e-9
            }
            _ => false,
        }
    }

    /// Pont tendu : impression dans le vide, débit multiplié par `flow`.
    pub(crate) fn push_bridge(&mut self, xyz: [f64; 3], w: f64, h: f64, flow: f64) -> R<()> {
        if !(flow > 0.0 && flow <= 2.0) {
            return Err(fault("path.invalid_flow", flow.to_string()));
        }
        self.push(xyz, w, h, MoveKind::Bridge)?;
        if let Some(p) = self.path.points.last_mut() {
            p.flow = flow;
        }
        Ok(())
    }

    fn note(&mut self, xyz: [f64; 3], text: Text) -> R<()> {
        if self.path.notes.len() >= MAX_NOTES {
            return Err(fault("path.too_many_notes", MAX_NOTES.to_string()));
        }
        self.path.notes.push(Note {
            x: xyz[0],
            y: xyz[1],
            z: xyz[2],
            text,
        });
        Ok(())
    }
}

pub(crate) type R<T> = Result<T, Box<EvalAltResult>>;

struct Log {
    lines: Vec<String>,
    dropped: usize,
    /// Messages `warn` : texte et position dans le script.
    warnings: Vec<(Text, Position)>,
    warnings_dropped: usize,
}

/// Moteur de script, créé une fois et réutilisé pour chaque calcul.
pub struct ScriptEngine {
    engine: Engine,
    log: Rc<RefCell<Log>>,
    limits: Limits,
    /// Forme à habiller (R-012) : `form` dans le script, absente sinon.
    form: Option<Rc<crate::form::Form>>,
}

/// Script compilé d'un modèle (gardé tant que le modèle ne change pas).
pub struct Compiled {
    ast: AST,
    script_line: usize,
    /// Modèle d'essai : réglages d'essai permis.
    calibration: bool,
}

/// Résultat d'une exécution.
pub struct RunOutput {
    pub path: Option<Toolpath>,
    pub issues: Vec<Issue>,
    /// Sorties de `print()` et `debug()` (aide à la mise au point d'un modèle).
    pub log: Vec<String>,
}

type Unary = fn(f64) -> f64;
type Binary = fn(f64, f64) -> f64;

fn register_math(engine: &mut Engine) {
    let unary: [(&str, Unary); 15] = [
        ("sin", libm::sin),
        ("cos", libm::cos),
        ("tan", libm::tan),
        ("asin", libm::asin),
        ("acos", libm::acos),
        ("atan", libm::atan),
        ("sinh", libm::sinh),
        ("cosh", libm::cosh),
        ("tanh", libm::tanh),
        ("exp", libm::exp),
        ("ln", libm::log),
        ("log", libm::log10),
        ("sqrt", libm::sqrt),
        ("rad", |d| d * std::f64::consts::PI / 180.0),
        ("deg", |r| r * 180.0 / std::f64::consts::PI),
    ];
    for (name, f) in unary {
        engine.register_fn(name, move |x: FLOAT| f(x));
        engine.register_fn(name, move |x: INT| f(x as f64));
    }
    let binary: [(&str, Binary); 6] = [
        ("atan", libm::atan2),
        ("atan2", libm::atan2),
        ("pow", libm::pow),
        ("hypot", libm::hypot),
        ("min", f64::min),
        ("max", f64::max),
    ];
    for (name, f) in binary {
        engine.register_fn(name, move |a: FLOAT, b: FLOAT| f(a, b));
        engine.register_fn(name, move |a: INT, b: FLOAT| f(a as f64, b));
        engine.register_fn(name, move |a: FLOAT, b: INT| f(a, b as f64));
        if !matches!(name, "min" | "max") {
            engine.register_fn(name, move |a: INT, b: INT| f(a as f64, b as f64));
        }
    }
    // `floor(200 / n)` : Rhai n'arrondit que les flottants, et la division de
    // deux entiers donne un entier ; accepté (résultat flottant, comme pour
    // un flottant, donc `.to_int()` reste valable).
    for name in ["floor", "ceiling", "round"] {
        engine.register_fn(name, |x: INT| x as FLOAT);
    }
    engine.register_fn("lerp", |a: Dynamic, b: Dynamic, t: Dynamic| -> R<f64> {
        let (a, b, t) = (num(&a, "a")?, num(&b, "b")?, num(&t, "t")?);
        Ok(a + (b - a) * t)
    });
    // noise(x, y, z) : bruit de gradient 3D, de -1 à 1, motifs de taille ≈ 1.
    engine.register_fn("noise", |x: Dynamic, y: Dynamic, z: Dynamic| -> R<f64> {
        Ok(crate::noise::noise3(
            num(&x, "x")?,
            num(&y, "y")?,
            num(&z, "z")?,
        ))
    });
    engine.register_fn("clamp", |x: Dynamic, lo: Dynamic, hi: Dynamic| -> R<f64> {
        let (x, lo, hi) = (num(&x, "x")?, num(&lo, "lo")?, num(&hi, "hi")?);
        Ok(x.max(lo).min(hi))
    });
}

fn register_path(engine: &mut Engine, max_points: usize) {
    engine.register_type_with_name::<ScriptPath>("Path");
    engine.register_fn("new_path", move || ScriptPath::new(max_points));
    engine.register_fn("len", |p: &mut ScriptPath| p.path.points.len() as INT);
    engine.register_fn(
        "print_to",
        |p: &mut ScriptPath, x: Dynamic, y: Dynamic, z: Dynamic, w: Dynamic, h: Dynamic| -> R<()> {
            let xyz = [num(&x, "x")?, num(&y, "y")?, num(&z, "z")?];
            p.push(xyz, num(&w, "w")?, num(&h, "h")?, MoveKind::Print)
        },
    );
    engine.register_fn(
        "print_polar",
        |p: &mut ScriptPath, r: Dynamic, a: Dynamic, z: Dynamic, w: Dynamic, h: Dynamic| -> R<()> {
            let (r, a) = (num(&r, "r")?, num(&a, "angle")?);
            let xyz = [r * libm::cos(a), r * libm::sin(a), num(&z, "z")?];
            p.push(xyz, num(&w, "w")?, num(&h, "h")?, MoveKind::Print)
        },
    );
    engine.register_fn(
        "travel_to",
        |p: &mut ScriptPath, x: Dynamic, y: Dynamic, z: Dynamic| -> R<()> {
            let xyz = [num(&x, "x")?, num(&y, "y")?, num(&z, "z")?];
            p.push(xyz, 0.0, 0.0, MoveKind::Travel)
        },
    );
    engine.register_fn("set_speed", |p: &mut ScriptPath, v: Dynamic| -> R<()> {
        let v = num(&v, "speed")?;
        if !(v > 0.0 && v.is_finite()) {
            return Err(fault("path.invalid_speed", v.to_string()));
        }
        p.speed = Speed::Absolute(v);
        Ok(())
    });
    engine.register_fn(
        "set_speed_factor",
        |p: &mut ScriptPath, f: Dynamic| -> R<()> {
            let f = num(&f, "factor")?;
            if !(f > 0.0 && f.is_finite()) {
                return Err(fault("path.invalid_speed", f.to_string()));
            }
            p.speed = Speed::Factor(f);
            Ok(())
        },
    );
    engine.register_fn("set_fan", |p: &mut ScriptPath, percent: Dynamic| -> R<()> {
        let v = num(&percent, "percent")?;
        if !(0.0..=100.0).contains(&v) {
            return Err(fault("path.invalid_fan", v.to_string()));
        }
        p.fan = Some(v.round() as u8);
        Ok(())
    });
    engine.register_fn("reset_fan", |p: &mut ScriptPath| p.fan = None);
    engine.register_fn(
        "bridge_to",
        |p: &mut ScriptPath,
         x: Dynamic,
         y: Dynamic,
         z: Dynamic,
         w: Dynamic,
         h: Dynamic,
         flow: Dynamic|
         -> R<()> {
            let xyz = [num(&x, "x")?, num(&y, "y")?, num(&z, "z")?];
            p.push_bridge(xyz, num(&w, "w")?, num(&h, "h")?, num(&flow, "flow")?)
        },
    );
    // Réglages d'essai (modèles `calibration = true` seulement, contrôlé
    // après l'exécution) : décalage de température, rétraction.
    engine.register_fn(
        "set_temperature_offset",
        |p: &mut ScriptPath, dt: Dynamic| -> R<()> {
            let dt = num(&dt, "offset")?;
            if !(-MAX_TEMP_OFFSET..=MAX_TEMP_OFFSET).contains(&dt) {
                return Err(fault("path.invalid_temperature_offset", dt.to_string()));
            }
            p.temp_offset = dt;
            Ok(())
        },
    );
    engine.register_fn("reset_temperature", |p: &mut ScriptPath| {
        p.temp_offset = 0.0
    });
    // Rétraction d'essai, valeur par valeur ; les autres restent celles du
    // filament.
    engine.register_fn(
        "set_retraction_length",
        |p: &mut ScriptPath, v: Dynamic| -> R<()> {
            let v = num(&v, "length")?;
            if !(0.0..=MAX_RETRACTION).contains(&v) {
                return Err(fault("path.invalid_retraction", format!("length : {v}")));
            }
            p.retraction.get_or_insert_default().length = Some(v);
            Ok(())
        },
    );
    engine.register_fn(
        "set_retraction_speed",
        |p: &mut ScriptPath, v: Dynamic| -> R<()> {
            let v = num(&v, "speed")?;
            if !(RETRACTION_SPEEDS.0..=RETRACTION_SPEEDS.1).contains(&v) {
                return Err(fault("path.invalid_retraction", format!("speed : {v}")));
            }
            p.retraction.get_or_insert_default().speed = Some(v);
            Ok(())
        },
    );
    engine.register_fn("set_z_hop", |p: &mut ScriptPath, v: Dynamic| -> R<()> {
        let v = num(&v, "z_hop")?;
        if !(0.0..=MAX_Z_HOP).contains(&v) {
            return Err(fault("path.invalid_retraction", format!("z_hop : {v}")));
        }
        p.retraction.get_or_insert_default().z_hop = Some(v);
        Ok(())
    });
    engine.register_fn("reset_retraction", |p: &mut ScriptPath| p.retraction = None);
    // wipe(longueur) : essuyage sur le dernier tracé (mm).
    engine.register_fn("wipe", |p: &mut ScriptPath, length: Dynamic| -> R<()> {
        p.push_wipe(num(&length, "length")?)
    });
    // pause() / pause(texte) : l'imprimante s'arrête (insertion d'un objet,
    // changement de filament) ; le texte s'affiche si l'écran le permet.
    engine.register_fn("pause", |p: &mut ScriptPath| -> R<()> {
        p.push_pause(Text::Plain("Pause".into()))
    });
    engine.register_fn("pause", |p: &mut ScriptPath, text: Dynamic| -> R<()> {
        let t = text_of(&text)?;
        p.push_pause(t)
    });
    // blob(volume, durée) : goutte à l'arrêt au point courant (mm³, s).
    engine.register_fn(
        "blob",
        |p: &mut ScriptPath, volume: Dynamic, duration: Dynamic| -> R<()> {
            p.push_blob(num(&volume, "volume")?, num(&duration, "duration")?)
        },
    );
    // note(texte) : annotation au dernier point ; note_at(x, y, z, texte).
    engine.register_fn("note", |p: &mut ScriptPath, text: Dynamic| -> R<()> {
        let last = p.path.points.last().map_or([0.0; 3], |w| [w.x, w.y, w.z]);
        let t = text_of(&text)?;
        p.note(last, t)
    });
    engine.register_fn(
        "note_at",
        |p: &mut ScriptPath, x: Dynamic, y: Dynamic, z: Dynamic, text: Dynamic| -> R<()> {
            let xyz = [num(&x, "x")?, num(&y, "y")?, num(&z, "z")?];
            let t = text_of(&text)?;
            p.note(xyz, t)
        },
    );
    // fail(texte) : le modèle refuse ces valeurs (erreur bloquante).
    engine.register_fn("fail", |text: Dynamic| -> R<()> {
        let t = text_of(&text)?;
        Err(EvalAltResult::ErrorRuntime(
            Dynamic::from(Fault {
                code: "model.failure",
                detail: String::new(),
                text: Some(t),
            }),
            Position::NONE,
        )
        .into())
    });
}

impl ScriptEngine {
    pub fn new(limits: Limits) -> Self {
        let mut engine = Engine::new();
        engine
            .set_max_operations(limits.max_operations)
            .set_max_call_levels(64)
            .set_max_expr_depths(64, 32)
            .set_max_string_size(10_000)
            .set_max_array_size(limits.max_points)
            .set_max_map_size(10_000)
            .set_strict_variables(true)
            .set_fail_on_invalid_map_property(true);
        engine.disable_symbol("eval");
        register_math(&mut engine);
        register_path(&mut engine, limits.max_points);

        let log = Rc::new(RefCell::new(Log {
            lines: Vec::new(),
            dropped: 0,
            warnings: Vec::new(),
            warnings_dropped: 0,
        }));
        // warn(texte) : avertissement du modèle, avec sa ligne.
        let warnings = log.clone();
        engine.register_fn(
            "warn",
            move |ctx: NativeCallContext, text: Dynamic| -> R<()> {
                let t = text_of(&text)?;
                let mut l = warnings.borrow_mut();
                if l.warnings.len() < MAX_WARNINGS {
                    l.warnings.push((t, ctx.call_position()));
                } else {
                    l.warnings_dropped += 1;
                }
                Ok(())
            },
        );
        crate::points::register(&mut engine, limits.max_points);
        crate::form::register(&mut engine, limits.max_points);
        crate::curve::register(&mut engine);
        crate::drawing::register(&mut engine);
        crate::effects::register(&mut engine);
        crate::shapes::register(&mut engine, limits.max_points);
        let sink = |log: Rc<RefCell<Log>>| {
            move |s: &str| {
                let mut l = log.borrow_mut();
                if l.lines.len() < MAX_LOG_LINES {
                    l.lines.push(s.to_string());
                } else {
                    l.dropped += 1;
                }
            }
        };
        engine.on_print(sink(log.clone()));
        let debug = sink(log.clone());
        engine.on_debug(move |s, _, _| debug(s));
        Self {
            engine,
            log,
            limits,
            form: None,
        }
    }

    /// Forme vue des scripts suivants (`form`), ou aucune.
    pub fn set_form(&mut self, form: Option<Rc<crate::form::Form>>) {
        self.form = form;
    }

    pub fn limits(&self) -> Limits {
        self.limits
    }

    /// Variables connues du script (pour la compilation en mode strict).
    /// `params` et `printer` ne sont pas des constantes ici : l'optimiseur ne
    /// doit pas figer leurs valeurs dans l'AST.
    fn declared_scope() -> Scope<'static> {
        let mut s = Scope::new();
        s.push_constant("PI", std::f64::consts::PI);
        s.push_constant("TAU", std::f64::consts::TAU);
        s.push("params", Dynamic::UNIT);
        s.push("printer", Dynamic::UNIT);
        s.push("form", Dynamic::UNIT);
        s
    }

    pub fn compile(&self, model: &Model) -> Result<Compiled, Issue> {
        let scope = Self::declared_scope();
        match self.engine.compile_with_scope(&scope, &model.script) {
            Ok(ast) => Ok(Compiled {
                ast,
                script_line: model.script_line,
                calibration: model.meta.calibration,
            }),
            Err(e) => {
                let code = match e.err_type() {
                    ParseErrorType::VariableUndefined(_) => "script.unknown_variable",
                    _ => "script.syntax",
                };
                Err(Issue::error(code)
                    .at(file_pos(e.position(), model.script_line))
                    .detail(e.err_type().to_string()))
            }
        }
    }

    pub fn run(
        &self,
        compiled: &Compiled,
        params: &IndexMap<String, ParamValue>,
        printer: &PrinterContext,
    ) -> RunOutput {
        {
            let mut l = self.log.borrow_mut();
            l.lines.clear();
            l.dropped = 0;
            l.warnings.clear();
            l.warnings_dropped = 0;
        }
        let mut p = rhai::Map::new();
        for (k, v) in params {
            let d = match v {
                ParamValue::Float(f) => Dynamic::from_float(*f),
                ParamValue::Int(i) => Dynamic::from_int(*i),
                ParamValue::Bool(b) => Dynamic::from_bool(*b),
                ParamValue::Choice(s) => Dynamic::from(s.clone()),
                ParamValue::Curve(c) => Dynamic::from(c.clone()),
                ParamValue::Image(i) => Dynamic::from(i.drawing.clone()),
            };
            p.insert(k.as_str().into(), d);
        }
        let mut m = rhai::Map::new();
        m.insert(
            "nozzle_diameter".into(),
            Dynamic::from_float(printer.nozzle_diameter),
        );
        m.insert(
            "layer_height".into(),
            Dynamic::from_float(printer.layer_height),
        );
        m.insert(
            "first_layer_height".into(),
            Dynamic::from_float(printer.first_layer_height),
        );
        m.insert(
            "nozzle_cone_angle".into(),
            Dynamic::from_float(printer.nozzle_cone_angle),
        );
        m.insert(
            "nozzle_cone_height".into(),
            Dynamic::from_float(printer.nozzle_cone_height),
        );

        let mut scope = Scope::new();
        scope.push_constant("PI", std::f64::consts::PI);
        scope.push_constant("TAU", std::f64::consts::TAU);
        scope.push_constant("params", p);
        scope.push_constant("printer", m);
        match &self.form {
            Some(f) => scope.push_constant("form", crate::form::ScriptForm(f.clone())),
            None => scope.push_constant("form", Dynamic::UNIT),
        };

        let result = self
            .engine
            .eval_ast_with_scope::<Dynamic>(&mut scope, &compiled.ast);
        let mut issues = Vec::new();
        let path = match result {
            Ok(v) => match v.try_cast::<ScriptPath>() {
                Some(sp) => {
                    let essay = sp
                        .path
                        .points
                        .iter()
                        .any(|w| w.temp_offset != 0.0 || w.retraction.is_some());
                    if essay && !compiled.calibration {
                        // Réglages d'essai hors d'un modèle de calibration.
                        issues.push(Issue::error("model.calibration_only"));
                        None
                    } else {
                        if essay {
                            issues.push(Issue::warning("model.calibration"));
                        }
                        Some(sp.path)
                    }
                }
                None => {
                    issues.push(Issue::error("script.no_path"));
                    None
                }
            },
            Err(e) => {
                issues.push(eval_issue(&e, compiled.script_line));
                None
            }
        };
        {
            let mut l = self.log.borrow_mut();
            let mut warn: Vec<Issue> = std::mem::take(&mut l.warnings)
                .into_iter()
                .map(|(t, pos)| {
                    Issue::warning("model.warning")
                        .at(file_pos(pos, compiled.script_line))
                        .text(t)
                })
                .collect();
            if l.warnings_dropped > 0 {
                warn.push(Issue::warning("model.warnings_dropped").count(l.warnings_dropped));
            }
            warn.append(&mut issues);
            issues = warn;
        }
        let mut log = std::mem::take(&mut self.log.borrow_mut().lines);
        let dropped = self.log.borrow().dropped;
        if dropped > 0 {
            log.push(format!("… {dropped}"));
        }
        RunOutput { path, issues, log }
    }
}

/// Position Rhai (dans le script) → position dans le fichier `.weave`.
fn file_pos(p: Position, script_line: usize) -> Option<(usize, usize)> {
    p.line()
        .map(|l| (l + script_line - 1, p.position().unwrap_or(1)))
}

fn eval_issue(e: &EvalAltResult, script_line: usize) -> Issue {
    use EvalAltResult as E;
    // Cause première (dans une fonction du script, l'erreur est enveloppée).
    let mut inner = e;
    let mut pos = e.position();
    while let E::ErrorInFunctionCall(_, _, cause, _) = inner {
        inner = cause;
        if !inner.position().is_none() {
            pos = inner.position();
        }
    }
    let mut text = None;
    let (code, detail) = match inner {
        E::ErrorRuntime(d, _) => match d.clone().try_cast::<Fault>() {
            Some(f) => {
                text = f.text;
                (f.code, f.detail)
            }
            None => ("script.thrown", d.to_string()),
        },
        E::ErrorVariableNotFound(n, _) => ("script.unknown_variable", n.clone()),
        E::ErrorPropertyNotFound(n, _) => ("script.unknown_property", n.clone()),
        E::ErrorFunctionNotFound(n, _) => ("script.unknown_function", n.clone()),
        E::ErrorTooManyOperations(_) => ("script.too_many_operations", String::new()),
        E::ErrorStackOverflow(_) => ("script.too_deep", String::new()),
        E::ErrorDataTooLarge(what, _) => ("script.data_too_large", what.clone()),
        E::ErrorArithmetic(m, _) => ("script.arithmetic", m.clone()),
        E::ErrorArrayBounds(..) | E::ErrorStringBounds(..) | E::ErrorIndexNotFound(..) => {
            ("script.index_out_of_range", inner.to_string())
        }
        E::ErrorMismatchDataType(..) | E::ErrorMismatchOutputType(..) | E::ErrorFor(_) => {
            ("script.wrong_type", inner.to_string())
        }
        E::ErrorAssignmentToConstant(n, _) => ("script.constant_assignment", n.clone()),
        _ => ("script.runtime", inner.to_string()),
    };
    let mut issue = Issue::error(code).at(file_pos(pos, script_line));
    issue.text = text;
    if detail.is_empty() {
        issue
    } else {
        issue.detail(detail)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model;

    const PRINTER: PrinterContext = PrinterContext {
        nozzle_diameter: 0.4,
        layer_height: 0.2,
        first_layer_height: 0.2,
        nozzle_cone_angle: 0.0,
        nozzle_cone_height: 0.0,
    };

    fn run_src(body: &str) -> RunOutput {
        let src = format!(
            "[meta]\nname = \"t\"\ncategory = \"t\"\n[params.n]\ntype = \"int\"\nlabel = \"n\"\ndefault = 3\nmin = 1\nmax = 10\n---\n{body}"
        );
        let m = model::parse(&src).unwrap();
        let eng = ScriptEngine::new(Limits::default());
        let c = match eng.compile(&m) {
            Ok(c) => c,
            Err(i) => {
                return RunOutput {
                    path: None,
                    issues: vec![i],
                    log: vec![],
                }
            }
        };
        let params = IndexMap::from([("n".to_string(), ParamValue::Int(3))]);
        eng.run(&c, &params, &PRINTER)
    }

    #[test]
    fn builds_a_path_with_mixed_numbers() {
        let out = run_src(
            "let p = new_path();\np.travel_to(0, 0, 0.2);\nfor i in 0..params.n { p.print_to(i * 1.5, 0, 0.2, printer.nozzle_diameter, 0.2); }\np.set_speed(25);\np.print_polar(10, PI / 2, 0.4, 0.5, 0.2);\nprint(`n = ${params.n}`);\np",
        );
        assert!(out.issues.is_empty(), "{:?}", out.issues);
        let pts = out.path.unwrap().points;
        assert_eq!(pts.len(), 5);
        assert_eq!(pts[0].kind, MoveKind::Travel);
        assert_eq!(pts[3].x, 3.0);
        assert!(pts[4].x.abs() < 1e-12 && (pts[4].y - 10.0).abs() < 1e-12);
        assert_eq!(pts[4].speed, Speed::Absolute(25.0));
        assert_eq!(out.log, ["n = 3"]);
    }

    #[test]
    fn function_call_style_also_mutates_the_path() {
        let out = run_src("let p = new_path();\nprint_to(p, 1, 2, 0.2, 0.4, 0.2);\np");
        assert_eq!(out.path.unwrap().points.len(), 1);
    }

    #[test]
    fn mixed_integer_float_arithmetic_works() {
        let out = run_src("let p = new_path();\nlet a = 2 * 0.5 + params.n / 2.0 + sin(0) + max(1, 2.5);\np.print_to(a, 0, 0.2, 0.4, 0.2);\np");
        assert!(out.issues.is_empty(), "{:?}", out.issues);
        assert_eq!(out.path.unwrap().points[0].x, 1.0 + 1.5 + 0.0 + 2.5);
    }

    #[test]
    fn errors_have_stable_codes_and_file_lines() {
        // Le script commence à la ligne 11 du fichier.
        let out = run_src("let p = new_path();\nlet r = params.radius;\np");
        assert_eq!(out.issues[0].code, "script.unknown_property");
        assert_eq!(out.issues[0].line, Some(12));

        let out = run_src("let p = new_path();\np.print_to(0, 0, 0.2, -1, 0.2);\np");
        assert_eq!(out.issues[0].code, "path.invalid_width");
        assert_eq!(out.issues[0].line, Some(12));

        let out = run_src("let p = new_path();\np.print_to(0, 0, 0.2, rayon, 0.2);\np");
        assert_eq!(out.issues[0].code, "script.unknown_variable");
        assert_eq!(out.issues[0].line, Some(12));

        let out = run_src("let p = new_path();\np.print_to(0, 0, 0.2);\np");
        assert_eq!(out.issues[0].code, "script.unknown_function");

        let out = run_src("let p = new_path(;\np");
        assert_eq!(out.issues[0].code, "script.syntax");
        assert_eq!(out.issues[0].line, Some(11));

        let out = run_src("42");
        assert_eq!(out.issues[0].code, "script.no_path");

        let out = run_src("params.n = 4;\nnew_path()");
        assert_eq!(out.issues[0].code, "script.constant_assignment");

        let out = run_src("let p = new_path();\np.set_fan(120);\np");
        assert_eq!(out.issues[0].code, "path.invalid_fan");
    }

    #[test]
    fn runaway_scripts_are_stopped() {
        let out = run_src("let p = new_path();\nloop { }\np");
        assert_eq!(out.issues[0].code, "script.too_many_operations");
    }

    #[test]
    fn engine_functions_override_the_standard_package() {
        // Les fonctions enregistrées sur le moteur passent avant celles du
        // paquet standard : c'est ce qui garantit l'usage de `libm`.
        let mut e = Engine::new();
        e.register_fn("sin", |_: FLOAT| 42.0 as FLOAT);
        assert_eq!(e.eval::<FLOAT>("sin(1.0)").unwrap(), 42.0);
        assert_eq!(e.eval::<FLOAT>("1.0.sin()").unwrap(), 42.0);
    }

    #[test]
    fn compiled_script_follows_new_parameter_values() {
        let src = "[meta]\nname = \"t\"\ncategory = \"t\"\n[params.n]\ntype = \"int\"\nlabel = \"n\"\ndefault = 3\nmin = 1\nmax = 10\n---\nlet p = new_path();\nfor i in 0..params.n { p.print_to(i, 0, 0.2, 0.4, 0.2); }\np";
        let m = model::parse(src).unwrap();
        let eng = ScriptEngine::new(Limits::default());
        let c = eng.compile(&m).unwrap();
        for n in [2, 7] {
            let params = IndexMap::from([("n".to_string(), ParamValue::Int(n))]);
            let out = eng.run(&c, &params, &PRINTER);
            assert_eq!(out.path.unwrap().points.len(), n as usize);
        }
    }
}
