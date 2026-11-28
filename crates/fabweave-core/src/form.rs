//! Formes (R-012, ADR-0010) : un volume importé (STL, 3MF) ou une forme
//! paramétrique (silhouette, section, torsion) devient une surface que les
//! motifs habillent. Le volume (en mm) est coupé en
//! tranches horizontales ; chaque tranche doit donner **un seul contour
//! fermé**. Chaque contour est rééchantillonné à pas égal (`SAMPLES` points,
//! sens trigonométrique) et son départ aligné sur celui de la tranche du
//! dessous : la position `u` (0 à 1) le long du contour désigne alors le
//! même « méridien » d'une hauteur à l'autre, torsion comprise.
//!
//! La forme est centrée en X et Y sur son encombrement et posée sur Z = 0.
//! Pur et déterministe : les octets du fichier viennent de l'appelant.

use std::collections::BTreeMap;

use crate::issue::Issue;

/// Triangle (trois sommets x, y, z).
pub type Tri = [[f64; 3]; 3];

/// Points par contour rééchantillonné.
pub const SAMPLES: usize = 1024;
/// Écart entre deux tranches (mm).
pub const SLICE_STEP: f64 = 0.5;
/// Triangles au plus (≈ 25 Mo de STL binaire).
pub const MAX_TRIANGLES: usize = 500_000;

/// Lit un STL binaire ou texte.
pub fn parse_stl(bytes: &[u8]) -> Result<Vec<Tri>, Issue> {
    if bytes.len() >= 84 {
        let n = u32::from_le_bytes([bytes[80], bytes[81], bytes[82], bytes[83]]) as usize;
        if bytes.len() == 84 + 50 * n {
            if n > MAX_TRIANGLES {
                return Err(Issue::error("form.too_many_triangles").count(n));
            }
            let f = |o: usize| {
                f32::from_le_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]) as f64
            };
            let mut tris = Vec::with_capacity(n);
            for t in 0..n {
                let o = 84 + 50 * t + 12; // après la normale
                let v = |k: usize| [f(o + 12 * k), f(o + 12 * k + 4), f(o + 12 * k + 8)];
                tris.push([v(0), v(1), v(2)]);
            }
            return check_finite(tris);
        }
    }
    let text = std::str::from_utf8(bytes)
        .map_err(|_| Issue::error("form.invalid_stl").detail("ni binaire ni texte"))?;
    let mut tris = Vec::new();
    let mut cur: Vec<[f64; 3]> = Vec::with_capacity(3);
    for (no, line) in text.lines().enumerate() {
        let mut it = line.split_whitespace();
        if it.next() != Some("vertex") {
            continue;
        }
        let mut v = [0.0; 3];
        for c in &mut v {
            *c = it
                .next()
                .and_then(|s| s.parse::<f64>().ok())
                .ok_or_else(|| {
                    Issue::error("form.invalid_stl").detail(format!("ligne {}", no + 1))
                })?;
        }
        cur.push(v);
        if cur.len() == 3 {
            tris.push([cur[0], cur[1], cur[2]]);
            cur.clear();
            if tris.len() > MAX_TRIANGLES {
                return Err(Issue::error("form.too_many_triangles").count(tris.len()));
            }
        }
    }
    if tris.is_empty() {
        return Err(Issue::error("form.invalid_stl").detail("aucun triangle"));
    }
    check_finite(tris)
}

fn check_finite(tris: Vec<Tri>) -> Result<Vec<Tri>, Issue> {
    if tris.iter().flatten().flatten().any(|c| !c.is_finite()) {
        return Err(Issue::error("form.invalid_stl").detail("coordonnée non finie"));
    }
    if tris.is_empty() {
        return Err(Issue::error("form.invalid_stl").detail("aucun triangle"));
    }
    Ok(tris)
}

/// Lit un STL ou un 3MF, reconnu à son contenu.
pub fn parse_mesh(bytes: &[u8]) -> Result<Vec<Tri>, Issue> {
    if bytes.starts_with(b"PK\x03\x04") {
        parse_3mf(bytes)
    } else {
        parse_stl(bytes)
    }
}

/// Lit le maillage d'un 3MF (`3D/3dmodel.model`) : sommets et triangles de
/// tous les objets, sans les transformations de la scène.
pub fn parse_3mf(bytes: &[u8]) -> Result<Vec<Tri>, Issue> {
    let bad = |d: &str| Issue::error("form.invalid_3mf").detail(d.to_string());
    let xml = crate::package::read_zip_entry(bytes, "3D/3dmodel.model", 512 * 1024 * 1024)
        .ok_or_else(|| bad("3D/3dmodel.model introuvable"))?;
    let xml = String::from_utf8_lossy(&xml);
    let attr = |tag: &str, name: &str| -> Option<f64> {
        let k = tag.find(&format!(" {name}=\""))? + name.len() + 3;
        tag[k..k + tag[k..].find('"')?].parse().ok()
    };
    let mut verts: Vec<[f64; 3]> = Vec::new();
    let mut tris = Vec::new();
    let mut base = 0usize;
    let mut rest: &str = &xml;
    while let Some(lt) = rest.find('<') {
        rest = &rest[lt + 1..];
        let Some(gt) = rest.find('>') else { break };
        let tag = &rest[..gt];
        rest = &rest[gt + 1..];
        let name = tag
            .split(|c: char| c.is_whitespace() || c == '/')
            .next()
            .unwrap_or("");
        match name.rsplit(':').next().unwrap_or(name) {
            // Chaque objet numérote ses sommets à partir de 0.
            "vertices" => base = verts.len(),
            "vertex" => {
                let (Some(x), Some(y), Some(z)) = (attr(tag, "x"), attr(tag, "y"), attr(tag, "z"))
                else {
                    return Err(bad("sommet illisible"));
                };
                verts.push([x, y, z]);
            }
            "triangle" => {
                let (Some(a), Some(b), Some(c)) =
                    (attr(tag, "v1"), attr(tag, "v2"), attr(tag, "v3"))
                else {
                    return Err(bad("triangle illisible"));
                };
                let get = |i: f64| {
                    verts
                        .get(base + i as usize)
                        .copied()
                        .ok_or_else(|| bad("indice hors des sommets"))
                };
                tris.push([get(a)?, get(b)?, get(c)?]);
                if tris.len() > MAX_TRIANGLES {
                    return Err(Issue::error("form.too_many_triangles").count(tris.len()));
                }
            }
            _ => {}
        }
    }
    check_finite(tris).map_err(|_| bad("aucun triangle"))
}

/// Tourne le volume pour que l'axe `up` (`x`, `y`, `z`, ou `-x`, `-y`, `-z`)
/// devienne la verticale.
pub fn orient(tris: &mut [Tri], up: &str) -> Result<(), Issue> {
    let map: fn([f64; 3]) -> [f64; 3] = match up {
        "z" | "" => return Ok(()),
        "x" => |[x, y, z]| [y, z, x],
        "y" => |[x, y, z]| [z, x, y],
        "-z" => |[x, y, z]| [x, -y, -z],
        "-x" => |[x, y, z]| [y, -z, -x],
        "-y" => |[x, y, z]| [z, -x, -y],
        other => return Err(Issue::error("form.invalid_axis").detail(other.to_string())),
    };
    for t in tris.iter_mut() {
        for v in t.iter_mut() {
            *v = map(*v);
        }
    }
    Ok(())
}

/// Forme paramétrique (R-012, étape 2) : silhouette `[rayon, hauteur]`,
/// section vue de dessus et torsion, les fonctions de R-020 et R-023.
#[derive(Clone, Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(deny_unknown_fields)]
pub struct ParamForm {
    pub profile: Vec<[f64; 2]>,
    #[serde(default = "yes")]
    pub smooth: bool,
    #[serde(default = "round")]
    pub section: String,
    #[serde(default = "six")]
    pub sides: usize,
    #[serde(default)]
    pub depth: f64,
    /// Torsion totale (degrés), régulière.
    #[serde(default)]
    pub twist: f64,
}

fn yes() -> bool {
    true
}
fn round() -> String {
    "round".into()
}
fn six() -> usize {
    6
}

/// D'où vient une forme : un maillage (octets STL ou 3MF, axe vertical) ou
/// une forme paramétrique ; c'est ce que le projet enregistre.
#[derive(Clone, Debug, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(tag = "type", rename_all = "snake_case", deny_unknown_fields)]
pub enum FormSource {
    Mesh {
        /// Octets du fichier, en base64.
        data: String,
        #[serde(default)]
        axis: String,
    },
    Param(ParamForm),
}

impl FormSource {
    /// Maillage lu d'octets : la forme et sa source, sans relire le base64.
    pub fn mesh(bytes: &[u8], axis: &str) -> Result<(FormSource, Form), Issue> {
        let mut tris = parse_mesh(bytes)?;
        orient(&mut tris, axis)?;
        let form = Form::from_triangles(&tris)?;
        let source = FormSource::Mesh {
            data: crate::image::base64(bytes),
            axis: axis.to_string(),
        };
        Ok((source, form))
    }

    /// Lit la forme décrite.
    pub fn build(&self) -> Result<Form, Issue> {
        match self {
            FormSource::Mesh { data, axis } => {
                let bytes = crate::image::base64_decode(data)
                    .ok_or_else(|| Issue::error("form.invalid_stl").detail("base64"))?;
                let mut tris = parse_mesh(&bytes)?;
                orient(&mut tris, axis)?;
                Form::from_triangles(&tris)
            }
            FormSource::Param(p) => Form::from_profile(p),
        }
    }
}

/// Contour d'une tranche, rééchantillonné.
#[derive(Clone, Debug)]
struct Slice {
    pts: Vec<[f64; 2]>,
    /// Courbure (angle tourné, lissé) à chaque point : repère les coins.
    kappa: Vec<f64>,
    perimeter: f64,
}

/// Surface décrite par (u, z) : u de 0 à 1 le long du contour, z en mm.
#[derive(Clone, Debug)]
pub struct Form {
    slices: Vec<Slice>,
    /// Hauteur de la première tranche (mm).
    z_lo: f64,
    step: f64,
    /// Hauteur du volume (mm).
    pub height: f64,
    /// Encombrement en X et Y (mm).
    pub size: [f64; 2],
    /// Pente la plus forte de la paroi, en degrés depuis la verticale.
    pub max_overhang: f64,
    /// Longueur cumulée le long de la paroi, par tranche (mm).
    length: Vec<f64>,
}

impl Form {
    /// Coupe les triangles en tranches. Erreur si une tranche ne donne pas
    /// exactement un contour fermé.
    pub fn from_triangles(tris: &[Tri]) -> Result<Form, Issue> {
        // Encombrement, puis recentrage.
        let mut lo = [f64::INFINITY; 3];
        let mut hi = [f64::NEG_INFINITY; 3];
        for v in tris.iter().flatten() {
            for k in 0..3 {
                lo[k] = lo[k].min(v[k]);
                hi[k] = hi[k].max(v[k]);
            }
        }
        let c = [(lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0, lo[2]];
        let height = hi[2] - lo[2];
        if height < 2.0 * SLICE_STEP {
            return Err(Issue::error("form.too_flat").value(height));
        }
        // Sommets confondus (STL : chaque triangle répète ses sommets).
        // Table de hachage : seule la recherche sert, les indices suivent
        // l'ordre de lecture (déterministe).
        let mut index: std::collections::HashMap<[i64; 3], usize> =
            std::collections::HashMap::with_capacity(tris.len() / 2 + 8);
        let mut verts: Vec<[f64; 3]> = Vec::new();
        let mut faces: Vec<[usize; 3]> = Vec::with_capacity(tris.len());
        for t in tris {
            let mut f = [0usize; 3];
            for (k, v) in t.iter().enumerate() {
                let p = [v[0] - c[0], v[1] - c[1], v[2] - c[2]];
                let key = [
                    (p[0] * 1e4).round() as i64,
                    (p[1] * 1e4).round() as i64,
                    (p[2] * 1e4).round() as i64,
                ];
                f[k] = *index.entry(key).or_insert_with(|| {
                    verts.push(p);
                    verts.len() - 1
                });
            }
            if f[0] != f[1] && f[1] != f[2] && f[0] != f[2] {
                faces.push(f);
            }
        }
        let n = ((height / SLICE_STEP).floor() as usize).max(2);
        let step = height / n as f64;
        let z_lo = step / 2.0;
        let mut slices: Vec<Slice> = Vec::with_capacity(n);
        for k in 0..n {
            let z = z_lo + k as f64 * step;
            let lp = contour_at(&verts, &faces, z).map_err(|e| e.value(z))?;
            let prev = slices.last().map(|s: &Slice| s.pts[0]);
            slices.push(resample(&lp, prev, slices.last()));
        }

        Ok(Self::finish(
            slices,
            z_lo,
            step,
            height,
            [hi[0] - lo[0], hi[1] - lo[1]],
        ))
    }

    /// Forme paramétrique, sans fichier : mêmes tranches qu'un volume importé.
    pub fn from_profile(p: &ParamForm) -> Result<Form, Issue> {
        let bad = |d: String| Issue::error("form.invalid_profile").detail(d);
        let ok = p.profile.len() >= 2
            && p.profile.windows(2).all(|w| w[1][1] > w[0][1])
            && p.profile
                .iter()
                .all(|q| q[0] > 0.0 && q[0].is_finite() && q[1].is_finite());
        if !ok {
            return Err(bad(
                "silhouette : deux points au moins, hauteurs croissantes, rayons positifs".into(),
            ));
        }
        let section =
            crate::shapes::Section::new(&p.section, p.sides, p.depth).map_err(|(_, d)| bad(d))?;
        let curve = crate::curve::Curve::new(p.profile.clone(), p.smooth);
        let (z0, z1) = (curve.min_z(), curve.max_z());
        let height = z1 - z0;
        if height < 2.0 * SLICE_STEP {
            return Err(Issue::error("form.too_flat").value(height));
        }
        let n = ((height / SLICE_STEP).floor() as usize).max(2);
        let step = height / n as f64;
        let z_lo = step / 2.0;
        let (mut lo, mut hi) = ([f64::INFINITY; 2], [f64::NEG_INFINITY; 2]);
        let mut slices: Vec<Slice> = Vec::with_capacity(n);
        for k in 0..n {
            let z = z_lo + k as f64 * step;
            let tw = p.twist.to_radians() * z / height;
            let r = curve.at(z0 + z);
            let lp: Vec<[f64; 2]> = (0..SAMPLES)
                .map(|i| {
                    let a = std::f64::consts::TAU * i as f64 / SAMPLES as f64;
                    let rr = r * section.at(a - tw);
                    [rr * libm::cos(a), rr * libm::sin(a)]
                })
                .collect();
            for q in &lp {
                for c in 0..2 {
                    lo[c] = lo[c].min(q[c]);
                    hi[c] = hi[c].max(q[c]);
                }
            }
            let prev = slices.last().map(|s: &Slice| s.pts[0]);
            slices.push(resample(&lp, prev, slices.last()));
        }
        Ok(Self::finish(
            slices,
            z_lo,
            step,
            height,
            [hi[0] - lo[0], hi[1] - lo[1]],
        ))
    }

    fn finish(slices: Vec<Slice>, z_lo: f64, step: f64, height: f64, size: [f64; 2]) -> Form {
        // Pente de la paroi : déplacement d'une tranche à l'autre selon la
        // normale (le glissement le long du contour, une torsion, n'en est pas).
        let mut max_overhang: f64 = 0.0;
        for w in slices.windows(2) {
            for i in (0..SAMPLES).step_by(8) {
                let (a, b) = (w[0].pts[i], w[0].pts[(i + 1) % SAMPLES]);
                let t = [b[0] - a[0], b[1] - a[1]];
                let l = libm::hypot(t[0], t[1]).max(1e-12);
                let q = w[1].pts[i];
                let d = ((q[0] - a[0]) * t[1] - (q[1] - a[1]) * t[0]) / l;
                max_overhang = max_overhang.max(libm::atan2(d.abs(), step).to_degrees());
            }
        }
        // Longueur cumulée le long de la paroi (moyenne sur le tour) : pour
        // monter d'une hauteur de boudin le long de la surface et non en Z
        // (R-012, étape 3).
        let mut length = vec![0.0; slices.len()];
        for k in 1..slices.len() {
            let (a, b) = (&slices[k - 1], &slices[k]);
            let d: f64 = (0..SAMPLES)
                .step_by(16)
                .map(|i| {
                    libm::hypot(
                        libm::hypot(b.pts[i][0] - a.pts[i][0], b.pts[i][1] - a.pts[i][1]),
                        step,
                    )
                })
                .sum::<f64>()
                / (SAMPLES / 16) as f64;
            length[k] = length[k - 1] + d;
        }
        Form {
            slices,
            z_lo,
            step,
            height,
            size,
            max_overhang,
            length,
        }
    }

    /// Longueur parcourue le long de la paroi depuis la première tranche,
    /// jusqu'à la hauteur `z` (mm) ; hors des tranches, à la verticale.
    pub fn length_at(&self, z: f64) -> f64 {
        let (k, f) = self.locate(z);
        let top = self.z_lo + (self.slices.len() - 1) as f64 * self.step;
        self.length[k] + (self.length[k + 1] - self.length[k]) * f - (self.z_lo - z).max(0.0)
            + (z - top).max(0.0)
    }

    /// Hauteur atteinte après une longueur `s` le long de la paroi.
    pub fn z_at_length(&self, s: f64) -> f64 {
        let l = &self.length;
        let last = l.len() - 1;
        if s <= 0.0 {
            return self.z_lo + s;
        }
        if s >= l[last] {
            return self.z_lo + last as f64 * self.step + (s - l[last]);
        }
        let k = l.partition_point(|&x| x <= s) - 1;
        let f = (s - l[k]) / (l[k + 1] - l[k]).max(1e-12);
        self.z_lo + (k as f64 + f) * self.step
    }

    fn locate(&self, z: f64) -> (usize, f64) {
        let t = ((z - self.z_lo) / self.step).clamp(0.0, (self.slices.len() - 1) as f64);
        let k = (t.floor() as usize).min(self.slices.len() - 2);
        (k, t - k as f64)
    }

    fn on_slice(s: &Slice, u: f64) -> ([f64; 2], [f64; 2]) {
        let x = u.rem_euclid(1.0) * SAMPLES as f64;
        let i = (x.floor() as usize) % SAMPLES;
        let j = (i + 1) % SAMPLES;
        let f = x - x.floor();
        let (a, b) = (s.pts[i], s.pts[j]);
        let p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        (p, [b[0] - a[0], b[1] - a[1]])
    }

    /// Point de la surface et normale horizontale sortante (unitaire).
    pub fn frame(&self, u: f64, z: f64) -> ([f64; 3], [f64; 2]) {
        let (k, f) = self.locate(z);
        let (p0, t0) = Self::on_slice(&self.slices[k], u);
        let (p1, t1) = Self::on_slice(&self.slices[k + 1], u);
        let p = [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f, z];
        let t = [t0[0] + (t1[0] - t0[0]) * f, t0[1] + (t1[1] - t0[1]) * f];
        let l = libm::hypot(t[0], t[1]).max(1e-12);
        // Contour dans le sens trigonométrique : l'extérieur est à droite.
        (p, [t[1] / l, -t[0] / l])
    }

    /// Point décalé de `dn` mm le long de la normale sortante.
    pub fn at(&self, u: f64, z: f64, dn: f64) -> [f64; 3] {
        let (p, n) = self.frame(u, z);
        [p[0] + dn * n[0], p[1] + dn * n[1], z]
    }

    /// Périmètre du contour à la hauteur z (mm).
    pub fn perimeter(&self, z: f64) -> f64 {
        let (k, f) = self.locate(z);
        let (a, b) = (self.slices[k].perimeter, self.slices[k + 1].perimeter);
        a + (b - a) * f
    }

    /// Hauteurs couvertes par les tranches.
    pub fn z_range(&self) -> (f64, f64) {
        (
            self.z_lo,
            self.z_lo + (self.slices.len() - 1) as f64 * self.step,
        )
    }
}

fn dist2(a: [f64; 2], b: [f64; 2]) -> f64 {
    libm::hypot(a[0] - b[0], a[1] - b[1])
}

/// Contour de la section à la hauteur z : un seul, fermé.
fn contour_at(verts: &[[f64; 3]], faces: &[[usize; 3]], z: f64) -> Result<Vec<[f64; 2]>, Issue> {
    // Un sommet exactement à la hauteur z compte « au-dessus » : chaque
    // triangle coupé l'est sur exactement deux arêtes.
    let above = |i: usize| verts[i][2] >= z;
    let cut = |a: usize, b: usize| -> ([usize; 2], [f64; 2]) {
        let (a, b) = if a < b { (a, b) } else { (b, a) };
        let (p, q) = (verts[a], verts[b]);
        let t = (z - p[2]) / (q[2] - p[2]);
        ([a, b], [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    };
    // Segments, et pour chaque arête coupée les segments qui la touchent.
    let mut segs: Vec<[([usize; 2], [f64; 2]); 2]> = Vec::new();
    let mut by_edge: BTreeMap<[usize; 2], Vec<usize>> = BTreeMap::new();
    for f in faces {
        let s = [above(f[0]), above(f[1]), above(f[2])];
        if s[0] == s[1] && s[1] == s[2] {
            continue;
        }
        let mut ends = Vec::with_capacity(2);
        for (a, b) in [(0, 1), (1, 2), (2, 0)] {
            if s[a] != s[b] {
                ends.push(cut(f[a], f[b]));
            }
        }
        let id = segs.len();
        for e in &ends {
            by_edge.entry(e.0).or_default().push(id);
        }
        segs.push([ends[0], ends[1]]);
    }
    if segs.is_empty() {
        return Err(Issue::error("form.no_contour"));
    }
    // Chaînage en boucles.
    let mut used = vec![false; segs.len()];
    let mut loops: Vec<Vec<[f64; 2]>> = Vec::new();
    for start in 0..segs.len() {
        if used[start] {
            continue;
        }
        used[start] = true;
        let mut lp = vec![segs[start][0].1];
        let first_edge = segs[start][0].0;
        let mut edge = segs[start][1].0;
        let mut cur = start;
        loop {
            if edge == first_edge {
                break;
            }
            let pt = if segs[cur][0].0 == edge {
                segs[cur][0].1
            } else {
                segs[cur][1].1
            };
            lp.push(pt);
            let next = by_edge[&edge]
                .iter()
                .copied()
                .find(|&s| s != cur && !used[s]);
            let Some(nx) = next else {
                return Err(Issue::error("form.open_contour"));
            };
            used[nx] = true;
            edge = if segs[nx][0].0 == edge {
                segs[nx][1].0
            } else {
                segs[nx][0].0
            };
            cur = nx;
        }
        if lp.len() >= 3 {
            loops.push(lp);
        }
    }
    if loops.len() != 1 {
        return Err(Issue::error("form.several_contours").count(loops.len()));
    }
    let mut lp = loops.pop().expect("un contour");
    let area: f64 = (0..lp.len())
        .map(|i| {
            let (a, b) = (lp[i], lp[(i + 1) % lp.len()]);
            a[0] * b[1] - b[0] * a[1]
        })
        .sum();
    if area < 0.0 {
        lp.reverse();
    }
    Ok(lp)
}

/// Rééchantillonne un contour fermé à pas égal. Départ : le sommet le plus
/// proche du départ de la tranche du dessous (ou, pour la première, du demi-axe
/// +X), puis décalage circulaire qui colle au mieux à la tranche du dessous.
fn resample(lp: &[[f64; 2]], prev_start: Option<[f64; 2]>, prev: Option<&Slice>) -> Slice {
    let n = lp.len();
    let s0 = match prev_start {
        Some(p) => (0..n)
            .min_by(|&a, &b| dist2(lp[a], p).total_cmp(&dist2(lp[b], p)))
            .expect("contour"),
        None => (0..n)
            .filter(|&i| lp[i][0] > 0.0)
            .min_by(|&a, &b| lp[a][1].abs().total_cmp(&lp[b][1].abs()))
            .unwrap_or(0),
    };
    let ring: Vec<[f64; 2]> = (0..=n).map(|i| lp[(s0 + i) % n]).collect();
    let mut cum = vec![0.0; ring.len()];
    for i in 1..ring.len() {
        cum[i] = cum[i - 1] + dist2(ring[i], ring[i - 1]);
    }
    let perimeter = cum[ring.len() - 1];
    let mut pts = Vec::with_capacity(SAMPLES);
    let mut j = 0;
    for i in 0..SAMPLES {
        let s = perimeter * i as f64 / SAMPLES as f64;
        while j + 2 < ring.len() && cum[j + 1] < s {
            j += 1;
        }
        let seg = (cum[j + 1] - cum[j]).max(1e-12);
        let f = ((s - cum[j]) / seg).clamp(0.0, 1.0);
        let (a, b) = (ring[j], ring[j + 1]);
        pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
    let kappa = turning(&pts);
    if let Some(p) = prev {
        // Décalage circulaire (en échantillons) qui colle au mieux à la tranche
        // du dessous : écart des courbures (les coins d'un polygone torsadé
        // restent au même u) plus écart des positions rapporté au périmètre
        // (il départage les formes lisses). Grossier sur ±1/8 de tour, puis fin.
        let cost = |sh: i64| -> f64 {
            (0..SAMPLES)
                .step_by(2)
                .map(|i| {
                    let k = (i as i64 + sh).rem_euclid(SAMPLES as i64) as usize;
                    let dk = kappa[k] - p.kappa[i];
                    let d = dist2(pts[k], p.pts[i]) / perimeter;
                    dk * dk + d * d
                })
                .sum()
        };
        let w = (SAMPLES / 8) as i64;
        let coarse = (-w..=w)
            .step_by(2)
            .min_by(|&a, &b| cost(a).total_cmp(&cost(b)))
            .unwrap_or(0);
        let best = (coarse - 2..=coarse + 2)
            .min_by(|&a, &b| cost(a).total_cmp(&cost(b)))
            .unwrap_or(0);
        if best != 0 {
            let sh = best.rem_euclid(SAMPLES as i64) as usize;
            pts.rotate_left(sh);
            let mut k = kappa;
            k.rotate_left(sh);
            return Slice {
                pts,
                kappa: k,
                perimeter,
            };
        }
    }
    Slice {
        pts,
        kappa,
        perimeter,
    }
}

/// Angle tourné à chaque échantillon, lissé sur ±4 échantillons.
fn turning(pts: &[[f64; 2]]) -> Vec<f64> {
    let n = pts.len();
    let raw: Vec<f64> = (0..n)
        .map(|i| {
            let (a, b, c) = (pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n]);
            let t0 = libm::atan2(b[1] - a[1], b[0] - a[0]);
            let t1 = libm::atan2(c[1] - b[1], c[0] - b[0]);
            let mut d = t1 - t0;
            if d > std::f64::consts::PI {
                d -= std::f64::consts::TAU;
            } else if d < -std::f64::consts::PI {
                d += std::f64::consts::TAU;
            }
            d
        })
        .collect();
    (0..n)
        .map(|i| (0..9).map(|j| raw[(i + n + j - 4) % n]).sum::<f64>())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Prisme à base polygonale (n côtés, rayon r), torsadé de `twist` radians
    /// sur la hauteur h, en `rings` étages.
    pub(crate) fn prism(n: usize, r: f64, h: f64, twist: f64, rings: usize) -> Vec<Tri> {
        let p = |i: usize, k: usize| {
            let z = h * k as f64 / rings as f64;
            let a = std::f64::consts::TAU * i as f64 / n as f64 + twist * k as f64 / rings as f64;
            [r * a.cos(), r * a.sin(), z]
        };
        let mut t = Vec::new();
        for k in 0..rings {
            for i in 0..n {
                let j = (i + 1) % n;
                t.push([p(i, k), p(j, k), p(j, k + 1)]);
                t.push([p(i, k), p(j, k + 1), p(i, k + 1)]);
            }
        }
        for i in 0..n {
            let j = (i + 1) % n;
            t.push([[0.0, 0.0, 0.0], p(j, 0), p(i, 0)]);
            t.push([[0.0, 0.0, h], p(i, rings), p(j, rings)]);
        }
        t
    }

    fn binary_stl(tris: &[Tri]) -> Vec<u8> {
        let mut b = vec![0u8; 80];
        b.extend((tris.len() as u32).to_le_bytes());
        for t in tris {
            b.extend([0u8; 12]);
            for v in t {
                for c in v {
                    b.extend((*c as f32).to_le_bytes());
                }
            }
            b.extend([0u8; 2]);
        }
        b
    }

    #[test]
    fn a_cylinder_reads_back_from_binary_and_text_stl() {
        let tris = prism(64, 20.0, 30.0, 0.0, 6);
        let bin = parse_stl(&binary_stl(&tris)).unwrap();
        assert_eq!(bin.len(), tris.len());
        let mut txt = String::from("solid c\n");
        for t in &tris {
            txt += " facet normal 0 0 0\n  outer loop\n";
            for v in t {
                txt += &format!("   vertex {} {} {}\n", v[0], v[1], v[2]);
            }
            txt += "  endloop\n endfacet\n";
        }
        txt += "endsolid c\n";
        assert_eq!(parse_stl(txt.as_bytes()).unwrap().len(), tris.len());
        assert!(parse_stl(b"pas un stl").is_err());
    }

    #[test]
    fn a_cylinder_gives_its_radius_perimeter_and_outward_normal() {
        let f = Form::from_triangles(&prism(256, 20.0, 30.0, 0.0, 6)).unwrap();
        assert!((f.height - 30.0).abs() < 1e-9);
        let per = std::f64::consts::TAU * 20.0;
        assert!(
            (f.perimeter(15.0) - per).abs() < 0.1,
            "{}",
            f.perimeter(15.0)
        );
        for u in [0.0, 0.25, 0.6] {
            let (p, n) = f.frame(u, 12.0);
            let r = p[0].hypot(p[1]);
            assert!((r - 20.0).abs() < 0.01);
            // Normale sortante : dans le sens du rayon.
            assert!((n[0] * p[0] + n[1] * p[1]) / r > 0.999);
        }
        // u = 0 sur le demi-axe +X, u croît dans le sens trigonométrique.
        let p0 = f.at(0.0, 10.0, 0.0);
        let p1 = f.at(0.25, 10.0, 0.0);
        assert!(p0[0] > 19.9 && p0[1].abs() < 0.3);
        assert!(p1[1] > 19.9);
        assert!(f.max_overhang < 1.0);
    }

    #[test]
    fn a_twisted_prism_keeps_its_corners_on_the_same_u() {
        let twist = std::f64::consts::FRAC_PI_2;
        let f = Form::from_triangles(&prism(5, 25.0, 40.0, twist, 80)).unwrap();
        let (z0, z1) = f.z_range();
        // Le point u suit la torsion : son angle tourne comme le prisme.
        let ang = |z: f64| {
            let p = f.at(0.1, z, 0.0);
            p[1].atan2(p[0])
        };
        let turned = ang(z1) - ang(z0);
        let expected = twist * (z1 - z0) / 40.0;
        assert!((turned - expected).abs() < 0.05, "{turned} / {expected}");
    }

    #[test]
    fn a_3mf_and_an_axis_give_the_same_form() {
        // Cylindre couché le long de X, dans un 3MF, redressé par l'axe `x`.
        let mut tris = prism(64, 12.0, 30.0, 0.0, 10);
        for t in &mut tris {
            for v in t.iter_mut() {
                *v = [v[2], v[0], v[1]];
            }
        }
        let mut xml = String::from("<model><resources><object id=\"1\"><mesh><vertices>");
        for t in &tris {
            for v in t {
                xml += &format!("<vertex x=\"{}\" y=\"{}\" z=\"{}\"/>", v[0], v[1], v[2]);
            }
        }
        xml += "</vertices><triangles>";
        for k in 0..tris.len() {
            xml += &format!(
                "<triangle v1=\"{}\" v2=\"{}\" v3=\"{}\"/>",
                3 * k,
                3 * k + 1,
                3 * k + 2
            );
        }
        xml += "</triangles></mesh></object></resources></model>";
        let mut z = crate::package::Zip::default();
        z.add("3D/3dmodel.model", xml.as_bytes());
        let mut read = parse_mesh(&z.finish()).unwrap();
        assert_eq!(read.len(), tris.len());
        orient(&mut read, "x").unwrap();
        let f = Form::from_triangles(&read).unwrap();
        assert!((f.height - 30.0).abs() < 1e-3, "{}", f.height);
        assert!(
            (f.perimeter(15.0) - std::f64::consts::TAU * 12.0).abs() < 0.3,
            "{}",
            f.perimeter(15.0)
        );
        assert!(orient(&mut read, "w").is_err());
        assert_eq!(
            parse_mesh(b"PK\x03\x04 abime").unwrap_err().code,
            "form.invalid_3mf"
        );
    }

    #[test]
    fn a_parametric_form_and_its_surface_length() {
        // Cône droit : rayon 20 → 40 sur 40 mm, paroi à 26,57° ; longueur de
        // paroi = hauteur / cos.
        let p = ParamForm {
            profile: vec![[20.0, 0.0], [40.0, 40.0]],
            smooth: false,
            section: "round".into(),
            sides: 6,
            depth: 0.0,
            twist: 0.0,
        };
        let f = Form::from_profile(&p).unwrap();
        let slope = (20.0f64 / 40.0).atan();
        let len = f.length_at(35.0) - f.length_at(5.0);
        assert!((len - 30.0 / slope.cos()).abs() < 0.05, "{len}");
        assert!((f.z_at_length(f.length_at(22.0)) - 22.0).abs() < 1e-6);
        assert!(
            (f.max_overhang - slope.to_degrees()).abs() < 1.0,
            "{}",
            f.max_overhang
        );
        let bad = ParamForm {
            profile: vec![[20.0, 10.0], [30.0, 5.0]],
            ..p
        };
        assert_eq!(
            Form::from_profile(&bad).unwrap_err().code,
            "form.invalid_profile"
        );
    }

    #[test]
    fn two_islands_at_one_height_are_refused() {
        let mut t = prism(32, 5.0, 10.0, 0.0, 2);
        for tri in prism(32, 5.0, 10.0, 0.0, 2) {
            t.push(tri.map(|v| [v[0] + 30.0, v[1], v[2]]));
        }
        let e = Form::from_triangles(&t).unwrap_err();
        assert_eq!(e.code, "form.several_contours");
        assert_eq!(e.count, Some(2));
    }
}

// --- Script ---------------------------------------------------------------------

/// La forme vue du script (`form`), partagée sans copie.
#[derive(Clone)]
pub struct ScriptForm(pub std::rc::Rc<Form>);

pub(crate) fn register(engine: &mut rhai::Engine, limit: usize) {
    use crate::points::Points;
    use crate::script::{fault, num, R};
    use rhai::{Array, Dynamic as D};

    let arr = |v: &[f64]| -> Array { v.iter().map(|x| D::from_float(*x)).collect() };
    engine.register_type_with_name::<ScriptForm>("Form");
    engine.register_get("height", |f: &mut ScriptForm| f.0.height);
    engine.register_get("z_min", |f: &mut ScriptForm| f.0.z_range().0);
    engine.register_get("z_max", |f: &mut ScriptForm| f.0.z_range().1);
    engine.register_get("size_x", |f: &mut ScriptForm| f.0.size[0]);
    engine.register_get("size_y", |f: &mut ScriptForm| f.0.size[1]);
    engine.register_get("max_overhang", |f: &mut ScriptForm| f.0.max_overhang);
    // form.at(u, z, dn) : point de la paroi à la position u (0 à 1 le long du
    // contour) et à la hauteur z, décalé de dn mm vers l'extérieur.
    engine.register_fn(
        "at",
        move |f: &mut ScriptForm, u: D, z: D, dn: D| -> R<Array> {
            Ok(arr(&f.0.at(num(&u, "u")?, num(&z, "z")?, num(&dn, "dn")?)))
        },
    );
    // form.normal(u, z) : normale horizontale sortante [nx, ny].
    engine.register_fn(
        "normal",
        move |f: &mut ScriptForm, u: D, z: D| -> R<Array> {
            Ok(arr(&f.0.frame(num(&u, "u")?, num(&z, "z")?).1))
        },
    );
    // Suivre la surface : longueur le long de la paroi jusqu'à z, et l'inverse.
    engine.register_fn("length_at", |f: &mut ScriptForm, z: D| -> R<f64> {
        Ok(f.0.length_at(num(&z, "z")?))
    });
    engine.register_fn("z_at_length", |f: &mut ScriptForm, s: D| -> R<f64> {
        Ok(f.0.z_at_length(num(&s, "s")?))
    });
    engine.register_fn("perimeter", |f: &mut ScriptForm, z: D| -> R<f64> {
        Ok(f.0.perimeter(num(&z, "z")?))
    });
    // form.contour(z, n) : contour fermé de n points (le premier répété).
    engine.register_fn(
        "contour",
        move |f: &mut ScriptForm, z: D, n: D| -> R<Points> {
            let z = num(&z, "z")?;
            let n = num(&n, "n")?;
            if n.fract() != 0.0 || !(3.0..=limit as f64).contains(&n) {
                return Err(fault("points.invalid_count", format!("n : {n}")));
            }
            let n = n as usize;
            Ok(Points(
                (0..=n)
                    .map(|i| f.0.at((i % n) as f64 / n as f64, z, 0.0))
                    .collect(),
            ))
        },
    );
}
