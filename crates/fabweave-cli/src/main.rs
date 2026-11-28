//! `fabweave` : vérifier, mesurer et exporter un modèle `.weave` sans
//! interface. Pensé pour les auteurs de modèles et pour une IA qui vient
//! d'écrire un fichier : `fabweave check modele.weave` dit, ligne par ligne,
//! ce qui ne va pas, et sort avec le code 1 tant qu'il reste une erreur.
//!
//! ```text
//! fabweave check  <modèle.weave> [options]   calcul aux valeurs par défaut et aux bornes
//! fabweave stats  <modèle.weave> [options]   mesures (points, durée, filament, encombrement)
//! fabweave export <modèle.weave> -o <sortie.gcode> [options]
//!
//! options : --printer <profil.toml>  --filament <profil.toml>
//!           --set <id>=<valeur> (répétable ; courbe : --set profil='[[30,0],[40,80]]')  --json
//!           --nozzle <mm>  --high-flow  --rotate <degrés>  --copies <NxM>
//!           --at <x>,<y>  --brim <mm>  --raft <couches>
//! ```
//!
//! Profils par défaut : Prusa MK4S et PLA générique (livrés avec FabWeave).

use std::process::ExitCode;

use fabweave_core::model::ParamKind;
use fabweave_core::plan::Stats;
use fabweave_core::{Issue, Severity, Workbench};
use serde_json::{json, Map, Value};

mod mcp;

const MK4S: &str = include_str!("../../../profiles/printers/prusa_mk4s.toml");
const PLA: &str = include_str!("../../../profiles/filaments/generic_pla.toml");

const USAGE: &str = "usage :
  fabweave check  <modèle.weave> [options]   calcul aux valeurs par défaut et aux bornes de chaque paramètre
  fabweave stats  <modèle.weave> [options]   mesures aux valeurs données
  fabweave export <modèle.weave> -o <sortie.gcode> [options]
  fabweave mcp                               serveur MCP (stdio) pour un agent IA, voir docs/MCP.md
options :
  --printer <profil.toml>   profil imprimante (défaut : Prusa MK4S)
  --filament <profil.toml>  profil filament (défaut : PLA générique)
  --set <id>=<valeur>       valeur d'un paramètre (répétable)
  --nozzle <mm>             buse montée (défaut : celle du profil)
  --high-flow               buse haut débit
  --rotate <degrés>         rotation sur le plateau
  --copies <NxM>            copies en grille, imprimées pièce par pièce
  --at <x>,<y>              centre de la pièce sur le plateau (mm)
  --brim <mm>               bordure de cette largeur
  --raft <couches>          radeau de ce nombre de couches
  --form <volume.stl|.3mf>  forme à habiller par un motif (R-012)
  --axis <x|y|z|-x|-y|-z>   axe du volume qui devient la verticale (défaut : z)
  --form-param <json>       forme paramétrique : {\"profile\":[[r,z],…],\"section\":\"petal\",\"sides\":8,\"depth\":0.2,\"twist\":45}
  -o <sortie>               export : .gcode, ou .gcode.3mf (paquet Bambu Lab) ; un fichier
                            existant est remplacé d'un coup, jamais laissé à moitié écrit
  --json                    sortie JSON
codes de sortie : 0 aucun message bloquant, 1 erreurs, 2 mauvaise utilisation";

/// Écrit `data` dans `path` sans jamais laisser de fichier à moitié écrit
/// (AUD-010) : fichier temporaire voisin, données forcées sur le disque, puis
/// renommage ; en cas d'échec, le fichier précédent reste intact et le
/// temporaire est retiré.
fn write_atomic(path: &std::path::Path, data: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    let name = path.file_name().ok_or_else(|| {
        std::io::Error::new(std::io::ErrorKind::InvalidInput, "nom de fichier manquant")
    })?;
    let tmp = path.with_file_name(format!(
        ".{}.{}.tmp",
        name.to_string_lossy(),
        std::process::id()
    ));
    let result = (|| {
        let mut f = std::fs::File::create(&tmp)?;
        f.write_all(data)?;
        f.sync_all()?;
        drop(f);
        std::fs::rename(&tmp, path)
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    result
}

struct Args {
    command: String,
    model: String,
    printer: Option<String>,
    filament: Option<String>,
    output: Option<String>,
    values: Map<String, Value>,
    json: bool,
    /// Forme d'un motif (R-012) : fichier STL ou 3MF et son axe vertical, ou forme paramétrique (JSON).
    form: Option<String>,
    axis: Option<String>,
    form_param: Option<String>,
    setup: fabweave_core::setup::Setup,
}

fn parse_args() -> Result<Args, String> {
    let mut it = std::env::args().skip(1);
    let command = it.next().ok_or("commande manquante")?;
    if !matches!(command.as_str(), "check" | "stats" | "export") {
        return Err(format!("commande inconnue : {command}"));
    }
    let mut a = Args {
        command,
        model: String::new(),
        printer: None,
        filament: None,
        output: None,
        values: Map::new(),
        json: false,
        form: None,
        axis: None,
        form_param: None,
        setup: Default::default(),
    };
    let number = |name: &str, v: &str| {
        v.trim()
            .parse::<f64>()
            .map_err(|_| format!("{name} {v} : nombre attendu"))
    };
    while let Some(arg) = it.next() {
        let mut value = |name: &str| it.next().ok_or(format!("{name} : valeur manquante"));
        match arg.as_str() {
            "--printer" => a.printer = Some(value("--printer")?),
            "--filament" => a.filament = Some(value("--filament")?),
            "-o" | "--output" => a.output = Some(value("-o")?),
            "--json" => a.json = true,
            "--form" => a.form = Some(value("--form")?),
            "--axis" => a.axis = Some(value("--axis")?),
            "--form-param" => a.form_param = Some(value("--form-param")?),
            "--nozzle" => a.setup.nozzle.diameter = Some(number("--nozzle", &value("--nozzle")?)?),
            "--high-flow" => a.setup.nozzle.high_flow = Some(true),
            "--rotate" => a.setup.placement.rotation = number("--rotate", &value("--rotate")?)?,
            "--copies" => {
                let v = value("--copies")?;
                let (x, y) = v
                    .split_once('x')
                    .ok_or(format!("--copies {v} : NxM attendu"))?;
                let n = |s: &str| {
                    s.trim()
                        .parse::<u32>()
                        .map_err(|_| format!("--copies {v} : NxM attendu"))
                };
                a.setup.placement.copies = [n(x)?, n(y)?];
            }
            "--at" => {
                let v = value("--at")?;
                let (x, y) = v.split_once(',').ok_or(format!("--at {v} : x,y attendu"))?;
                a.setup.placement.x = Some(number("--at", x)?);
                a.setup.placement.y = Some(number("--at", y)?);
            }
            "--brim" => {
                let width = number("--brim", &value("--brim")?)?;
                a.setup.adhesion = fabweave_core::setup::Adhesion::Brim { width, gap: 0.1 };
            }
            "--raft" => {
                let v = value("--raft")?;
                let layers = v
                    .trim()
                    .parse::<u32>()
                    .map_err(|_| format!("--raft {v} : nombre de couches attendu"))?;
                a.setup.adhesion = fabweave_core::setup::Adhesion::Raft {
                    layers,
                    gap: fabweave_core::setup::RAFT_GAP,
                    margin: fabweave_core::setup::RAFT_MARGIN,
                };
            }
            "--set" => {
                let kv = value("--set")?;
                let (k, v) = kv
                    .split_once('=')
                    .ok_or(format!("--set {kv} : id=valeur attendu"))?;
                let v = serde_json::from_str::<Value>(v).unwrap_or(Value::String(v.to_string()));
                a.values.insert(k.to_string(), v);
            }
            s if s.starts_with('-') => return Err(format!("option inconnue : {s}")),
            s if a.model.is_empty() => a.model = s.to_string(),
            s => return Err(format!("argument en trop : {s}")),
        }
    }
    if a.model.is_empty() {
        return Err("fichier modèle manquant".into());
    }
    if a.command == "export" && a.output.is_none() {
        return Err("export : -o <sortie.gcode> manquant".into());
    }
    Ok(a)
}

/// Explication courte des codes les plus fréquents (liste complète :
/// docs/WEAVE_FORMAT.md, section 5).
fn hint(code: &str) -> &'static str {
    match code {
        "model.missing_separator" => "il manque la ligne « --- » entre l'en-tête TOML et le script",
        "model.invalid_header" => "en-tête TOML invalide ou champ inconnu",
        "param.missing_field" => "champ obligatoire manquant",
        "param.unknown_type" => "type inconnu (float, int, bool, choice)",
        "param.default_out_of_range" => "valeur par défaut hors des bornes",
        "param.invalid_bounds" => "min doit être inférieur à max",
        "param.not_an_integer" => "un entier est attendu",
        "param.invalid_id" => "identifiant : minuscules, chiffres et _",
        "param.unknown_option" => "option absente de la liste",
        "script.syntax" => "erreur de syntaxe Rhai",
        "script.unknown_variable" => "variable inconnue (déclarer avec let ; params.x, printer.x)",
        "script.unknown_property" => {
            "propriété inconnue : faute de frappe dans params.<id> ou printer.<champ> ?"
        }
        "script.unknown_function" => "fonction inconnue ou mauvais nombre / type d'arguments",
        "script.wrong_type" => "type inattendu (boucle for sur un flottant ? utiliser .to_int())",
        "script.no_path" => "le script doit se terminer par le parcours créé par new_path()",
        "script.too_many_operations" => "calcul trop long (boucle sans fin ?)",
        "script.constant_assignment" => "params et printer ne se modifient pas",
        "path.empty" => "aucun mouvement ne dépose de matière (division entière i / n ?)",
        "path.duplicates_skipped" => "points confondus ignorés (division entière i / n ?)",
        "path.out_of_bed" => "la pièce dépasse du plateau",
        "path.too_high" => "la pièce dépasse la hauteur d'impression",
        "path.below_bed" => "un point descend sous Z = 0",
        "path.excluded_zone" => "la pièce passe dans une zone exclue du plateau (purge…)",
        "path.blob_without_position" => "blob() avant tout point : placer la buse d'abord",
        "path.invalid_blob" => "goutte : volume de 0 à 1000 mm³, durée de 0 à 60 s",
        "path.wipe_without_print" => "wipe() juste après un tracé imprimé seulement",
        "model.calibration_only" => "réglage d'essai : ajouter calibration = true dans [meta]",
        "model.calibration" => "modèle d'étalonnage : il change température ou rétraction",
        "gcode.pause_missing" => "le profil d'imprimante n'a pas de gabarit [gcode] pause",
        "form.missing" => "motif : donner une forme (--form volume.stl ou --form-param)",
        "form.several_contours" => "plusieurs contours à cette hauteur (anse, branche, îles)",
        "form.open_contour" => "maillage ouvert : contour non fermé à cette hauteur",
        "form.invalid_stl" => "fichier STL illisible",
        "form.invalid_3mf" => "fichier 3MF illisible",
        "copies.too_close" => "copies trop proches : la tête heurterait la copie déjà imprimée",
        "copies.too_tall" => "pièce trop haute pour être copiée pièce par pièce (portique)",
        "nozzle.custom" => "buse hors des buses du profil : hauteurs de couche interpolées",
        "path.invalid_width" | "path.invalid_height" => {
            "largeur et hauteur du boudin doivent être positives"
        }
        "model.failure" => "le modèle refuse ces valeurs (fail)",
        "path.hop_too_high" => "un saut en Z dépasserait la hauteur d'impression",
        "temperature.limit_unknown" => "plafonds de température génériques (absents du profil)",
        "guard.nozzle_collision" => {
            "la buse heurte la matière déjà posée : revoir l'ordre ou la pente du parcours"
        }
        "guard.nozzle_rub" => "la buse frôle la matière déjà posée : surface marquée possible",
        "guard.head_collision" => "la tête touche la pièce : imprimer le plus haut en dernier",
        "guard.cone_unknown" => "cône de la buse absent du profil : seul le bout est vérifié",
        "model.warning" => "avertissement du modèle (warn)",
        "speed.limited_flow" => "vitesse réduite par le débit max du filament (normal)",
        "speed.limited_first_layer" => "première couche ralentie (normal)",
        "speed.limited_z" => "vitesse réduite par l'axe Z (normal en non planaire)",
        _ => "",
    }
}

fn describe(i: &Issue) -> String {
    let sev = match i.severity {
        Severity::Error => "ERREUR",
        Severity::Warning => "attention",
        Severity::Info => "info",
    };
    let mut s = format!("  {sev}");
    if let Some(l) = i.line {
        s.push_str(&format!(" ligne {l}"));
        if let Some(c) = i.column {
            s.push_str(&format!(", col. {c}"));
        }
    }
    s.push_str(&format!(" [{}]", i.code));
    if let Some(f) = &i.field {
        s.push_str(&format!(" {f}"));
    }
    if let Some(n) = &i.name {
        s.push_str(&format!(" « {} »", n.get("fr")));
    }
    if let Some(v) = i.value {
        s.push_str(&format!(" = {v}"));
    }
    if let Some(n) = i.count {
        s.push_str(&format!(" ×{n}"));
    }
    let h = hint(i.code);
    if !h.is_empty() {
        s.push_str(&format!(" : {h}"));
    }
    if let Some(t) = &i.text {
        s.push_str(&format!(" « {} »", t.get("fr")));
    }
    if let Some(d) = &i.detail {
        s.push_str(&format!(" — {d}"));
    }
    s
}

fn summary(s: &Stats) -> String {
    let b = &s.bounds;
    format!(
        "{} points, {:.0} min, {:.1} g, {:.2} m de filament, encombrement {:.1} × {:.1} × {:.1} mm, débit max {:.1} mm³/s",
        s.points,
        s.time / 60.0,
        s.filament_mass,
        s.filament_length / 1000.0,
        b.max[0] - b.min[0],
        b.max[1] - b.min[1],
        b.max[2],
        s.max_flow
    )
}

fn read(path: &str) -> Result<String, String> {
    std::fs::read_to_string(path).map_err(|e| format!("{path} : {e}"))
}

fn run() -> Result<bool, String> {
    if std::env::args().nth(1).as_deref() == Some("mcp") {
        mcp::serve().map_err(|e| format!("mcp : {e}"))?;
        return Ok(true);
    }
    let mut a = parse_args()?;
    let mut w = Workbench::default();
    let printer = a.printer.as_deref().map(read).transpose()?;
    let filament = a.filament.as_deref().map(read).transpose()?;
    let fail_load = |what: &str, e: Vec<Issue>| -> String {
        let lines: Vec<String> = e.iter().map(describe).collect();
        format!("{what} illisible :\n{}", lines.join("\n"))
    };
    w.set_printer(printer.as_deref().unwrap_or(MK4S))
        .map_err(|e| fail_load("profil imprimante", e))?;
    w.set_filament(filament.as_deref().unwrap_or(PLA))
        .map_err(|e| fail_load("profil filament", e))?;
    // Forme à habiller par un motif (R-012) : volume STL ou 3MF, ou forme
    // paramétrique (JSON : profile, section, sides, depth, twist).
    let form = match (&a.form, &a.form_param) {
        (Some(path), _) => {
            let bytes = std::fs::read(path).map_err(|e| format!("{path} : {e}"))?;
            Some(fabweave_core::form::FormSource::Mesh {
                data: fabweave_core::image::base64(&bytes),
                axis: a.axis.clone().unwrap_or_default(),
            })
        }
        (None, Some(json)) => Some(fabweave_core::form::FormSource::Param(
            serde_json::from_str(json).map_err(|e| format!("--form-param : {e}"))?,
        )),
        _ => None,
    };
    if let Some(source) = form {
        let f = w
            .set_form(source)
            .map_err(|e| format!("forme refusée\n{}", describe(&e)))?;
        if !a.json {
            println!(
                "forme {} × {} × {:.1} mm, pente max {:.0}° depuis la verticale",
                f.size[0].round(),
                f.size[1].round(),
                f.height,
                f.max_overhang
            );
        }
    }
    w.set_setup(a.setup.clone()).map_err(|e| {
        let lines: Vec<String> = e.iter().map(describe).collect();
        format!(
            "préparation refusée :
{}",
            lines.join("\n")
        )
    })?;
    let source = read(&a.model)?;
    let model = match w.load_model(&source) {
        Ok(m) => m.clone(),
        Err(e) => {
            if a.json {
                println!("{}", json!({ "ok": false, "issues": e }));
            } else {
                println!("{} : modèle illisible", a.model);
                for i in &e {
                    println!("{}", describe(i));
                }
            }
            return Ok(false);
        }
    };
    // `--set forme=1` : une valeur d'un paramètre `choice` reste une chaîne.
    for (id, v) in a.values.iter_mut() {
        if let (Some(def), Value::Number(n)) = (model.params.get(id), &*v) {
            if matches!(def.kind, fabweave_core::model::ParamKind::Choice { .. }) {
                *v = Value::String(n.to_string());
            }
        }
    }

    match a.command.as_str() {
        "export" => {
            let ev = w.evaluate(&a.values);
            let out = a.output.as_deref().unwrap_or_default();
            // `.gcode.3mf` : paquet Bambu Lab ; sinon G-code seul.
            let bytes = if out.to_lowercase().ends_with(".3mf") {
                w.gcode_3mf(&ev)
            } else {
                w.gcode(&ev).map(String::into_bytes)
            };
            match bytes {
                Ok(g) => {
                    write_atomic(std::path::Path::new(out), &g)
                        .map_err(|e| format!("{out} : {e}"))?;
                    if !a.json {
                        for i in &ev.issues {
                            println!("{}", describe(i));
                        }
                        if let Some(p) = &ev.plan {
                            println!("{}", summary(&p.stats));
                        }
                        println!("→ {out}");
                    }
                    Ok(true)
                }
                Err(e) => {
                    for i in &e {
                        println!("{}", describe(i));
                    }
                    Ok(false)
                }
            }
        }
        "stats" => {
            let ev = w.evaluate(&a.values);
            let ok = !ev.issues.iter().any(Issue::is_error);
            if a.json {
                println!(
                    "{}",
                    json!({ "ok": ok, "params": ev.params, "stats": ev.plan.as_ref().map(|p| &p.stats), "issues": ev.issues, "log": ev.log })
                );
            } else {
                for l in &ev.log {
                    println!("  print : {l}");
                }
                for i in &ev.issues {
                    println!("{}", describe(i));
                }
                if let Some(p) = &ev.plan {
                    println!("{}", summary(&p.stats));
                }
            }
            Ok(ok)
        }
        _ => {
            // check : valeurs par défaut (et --set), puis chaque borne de chaque paramètre.
            let mut runs: Vec<(String, Map<String, Value>)> =
                vec![("valeurs par défaut".into(), a.values.clone())];
            for (id, def) in &model.params {
                let ends: Vec<Value> = match &def.kind {
                    ParamKind::Float { min, max, .. } => vec![json!(min), json!(max)],
                    ParamKind::Int { min, max, .. } => vec![json!(min), json!(max)],
                    ParamKind::Bool { .. } => vec![json!(false), json!(true)],
                    ParamKind::Choice { options, .. } => {
                        options.iter().map(|o| json!(o.value)).collect()
                    }
                    // Courbe : chaque silhouette de la galerie.
                    ParamKind::Curve { presets, .. } => {
                        presets.iter().map(|p| json!(p.points)).collect()
                    }
                    // Dessin : celui du modèle seulement.
                    ParamKind::Image { .. } => Vec::new(),
                };
                for v in ends {
                    let mut values = a.values.clone();
                    values.insert(id.clone(), v.clone());
                    runs.push((format!("{id} = {v}"), values));
                }
            }
            let mut ok = true;
            let mut report = Vec::new();
            if !a.json {
                println!(
                    "{} : « {} », {} paramètres",
                    a.model,
                    model.meta.name.get("fr"),
                    model.params.len()
                );
            }
            for (k, (label, values)) in runs.iter().enumerate() {
                let ev = w.evaluate(values);
                // Aux bornes, une pièce trop grande pour le plateau, ou un refus
                // expliqué du modèle (`fail`, combinaison impossible avec les
                // autres valeurs par défaut), n'est pas une faute du modèle.
                let blocking: Vec<&Issue> = ev
                    .issues
                    .iter()
                    .filter(|i| {
                        i.is_error()
                            && (k == 0
                                || !matches!(
                                    i.code,
                                    "path.out_of_bed"
                                        | "path.too_high"
                                        | "path.excluded_zone"
                                        | "model.failure"
                                        | "path.hop_too_high"
                                        | "guard.nozzle_collision"
                                        | "guard.head_collision"
                                ))
                    })
                    .collect();
                ok &= blocking.is_empty();
                if a.json {
                    report.push(json!({ "run": label, "ok": blocking.is_empty(), "issues": ev.issues, "stats": ev.plan.as_ref().map(|p| &p.stats) }));
                    continue;
                }
                let shown: Vec<&Issue> = if k == 0 {
                    ev.issues.iter().collect()
                } else {
                    ev.issues
                        .iter()
                        .filter(|i| i.severity != Severity::Info)
                        .collect()
                };
                if k == 0 || !shown.is_empty() {
                    let mark = if blocking.is_empty() { "✓" } else { "✗" };
                    match &ev.plan {
                        Some(p) if k == 0 => println!("{mark} {label} : {}", summary(&p.stats)),
                        _ => println!("{mark} {label}"),
                    }
                    for i in shown {
                        println!("{}", describe(i));
                    }
                }
            }
            if a.json {
                println!("{}", json!({ "ok": ok, "runs": report }));
            } else {
                println!(
                    "{} : {} calculs, {}",
                    if ok { "OK" } else { "ÉCHEC" },
                    runs.len(),
                    if ok {
                        "aucun message bloquant"
                    } else {
                        "corriger les ERREURS ci-dessus"
                    }
                );
            }
            Ok(ok)
        }
    }
}

fn main() -> ExitCode {
    match run() {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::from(1),
        Err(e) => {
            eprintln!("{e}\n\n{USAGE}");
            ExitCode::from(2)
        }
    }
}
