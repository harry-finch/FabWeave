//! Habillage d'une forme (R-012) : les motifs de `motifs/` se
//! calculent sur un volume STL, sans message bloquant ; sans forme, ou avec
//! une forme à deux îles, le calcul est refusé.

use std::f64::consts::TAU;
use std::path::{Path, PathBuf};

use fabweave_core::form::FormSource;
use fabweave_core::image::base64;
use fabweave_core::Workbench;
use serde_json::Map;

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// STL binaire d'un prisme à `n` côtés (rayon r, hauteur h), torsadé de
/// `twist` radians, décalé de `dx` en X.
fn prism_stl(n: usize, r: f64, h: f64, twist: f64, dx: f64, out: &mut Vec<[[f64; 3]; 3]>) {
    let rings = 40;
    let p = |i: usize, k: usize| {
        let t = k as f64 / rings as f64;
        let a = TAU * (i % n) as f64 / n as f64 + twist * t;
        [dx + r * a.cos(), r * a.sin(), h * t]
    };
    for k in 0..rings {
        for i in 0..n {
            out.push([p(i, k), p(i + 1, k), p(i + 1, k + 1)]);
            out.push([p(i, k), p(i + 1, k + 1), p(i, k + 1)]);
        }
    }
    for i in 0..n {
        out.push([[dx, 0.0, 0.0], p(i + 1, 0), p(i, 0)]);
        out.push([[dx, 0.0, h], p(i, rings), p(i + 1, rings)]);
    }
}

fn binary(tris: &[[[f64; 3]; 3]]) -> Vec<u8> {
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

fn mesh(tris: &[[[f64; 3]; 3]]) -> FormSource {
    FormSource::Mesh {
        data: base64(&binary(tris)),
        axis: String::new(),
    }
}

fn bench() -> Workbench {
    let read = |p: &str| std::fs::read_to_string(root().join(p)).unwrap();
    let mut w = Workbench::default();
    w.set_printer(&read("profiles/printers/prusa_core_one.toml"))
        .unwrap();
    w.set_filament(&read("profiles/filaments/generic_pla.toml"))
        .unwrap();
    w
}

fn motifs() -> Vec<String> {
    let mut v: Vec<String> = std::fs::read_dir(root().join("motifs"))
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p.extension().is_some_and(|x| x == "weave"))
        .map(|p| p.display().to_string())
        .collect();
    v.sort();
    assert!(v.len() >= 6, "six motifs au moins");
    v
}

/// Les quatre familles de forme : extrudée, torsadée, de révolution (par un
/// STL de surface galbée) et paramétrique.
fn forms() -> Vec<(&'static str, FormSource)> {
    let mut hex = Vec::new();
    prism_stl(6, 30.0, 50.0, 0.0, 0.0, &mut hex);
    let mut twisted = Vec::new();
    prism_stl(5, 28.0, 60.0, TAU / 4.0, 0.0, &mut twisted);
    let param = |profile: Vec<[f64; 2]>, section: &str, twist: f64| {
        FormSource::Param(serde_json::from_value(serde_json::json!({ "profile": profile, "section": section, "sides": 7, "depth": 0.15, "twist": twist })).unwrap())
    };
    vec![
        ("hexagone", mesh(&hex)),
        ("pentagone torsadé", mesh(&twisted)),
        (
            "révolution",
            param(vec![[25.0, 0.0], [38.0, 30.0], [26.0, 70.0]], "round", 0.0),
        ),
        (
            "pétales torsadés",
            param(vec![[30.0, 0.0], [40.0, 35.0], [30.0, 70.0]], "petal", 45.0),
        ),
    ]
}

#[test]
fn every_motif_dresses_every_family_of_form() {
    let mut w = bench();
    for (name, form) in forms() {
        let f = w
            .set_form(form.clone())
            .unwrap_or_else(|e| panic!("{name}: {e:?}"));
        let height = f.height;
        for m in motifs() {
            let src = std::fs::read_to_string(&m).unwrap();
            w.load_model(&src).unwrap();
            let ev = w.evaluate(&Map::new());
            let errors: Vec<_> = ev.issues.iter().filter(|i| i.is_error()).collect();
            assert!(errors.is_empty(), "{m} / {name}: {errors:?}");
            let b = ev.plan.as_ref().unwrap().stats.bounds.size();
            assert!(
                b[2] > height - 6.0 && b[2] <= height + 0.5,
                "{m} / {name}: {b:?} pour {height}"
            );
            // Mêmes forme, motif, valeurs et profils : même G-code.
            let g = w.gcode(&ev).unwrap();
            assert_eq!(
                g,
                w.gcode(&w.evaluate(&Map::new())).unwrap(),
                "{m} / {name}"
            );
        }
    }
}

#[test]
fn a_dressed_gcode_reopens_with_its_form() {
    let mut w = bench();
    let (_, form) = forms().remove(1);
    w.set_form(form).unwrap();
    w.load_model(&std::fs::read_to_string(root().join("motifs/ondulations.weave")).unwrap())
        .unwrap();
    let g = w.gcode(&w.evaluate(&Map::new())).unwrap();
    let p = fabweave_core::project::Project::read(g.as_bytes()).unwrap();
    let mut w2 = Workbench::default();
    w2.load_model(&p.model).unwrap();
    w2.set_printer(&p.printer).unwrap();
    w2.set_filament(&p.filament).unwrap();
    w2.set_form(p.form.clone().expect("forme dans le projet"))
        .unwrap();
    let v: Map<String, serde_json::Value> = p.values.into_iter().collect();
    assert_eq!(w2.gcode(&w2.evaluate(&v)).unwrap(), g);
}

#[test]
fn a_motif_needs_a_form_with_one_outline_per_height() {
    let mut w = bench();
    let src = std::fs::read_to_string(root().join("motifs/maille.weave")).unwrap();
    w.load_model(&src).unwrap();
    let ev = w.evaluate(&Map::new());
    assert!(ev.issues.iter().any(|i| i.code == "form.missing"));

    let mut tris = Vec::new();
    prism_stl(24, 8.0, 20.0, 0.0, 0.0, &mut tris);
    prism_stl(24, 8.0, 20.0, 0.0, 30.0, &mut tris);
    let e = w.set_form(mesh(&tris)).unwrap_err();
    assert_eq!(e.code, "form.several_contours");
    // La hauteur fautive est nommée.
    assert!(e.value.is_some_and(|z| z > 0.0 && z < 20.0), "{e:?}");
    assert!(w.form().is_none());
}
