//! Volumes d'essai pour l'habillage (branche `essai/habillage`) : quatre STL
//! binaires, un par famille de forme.
//!
//! `cargo run -p fabweave-core --example test_volumes -- <dossier>`

use std::f64::consts::{PI, TAU};

type Tri = [[f64; 3]; 3];

/// Surface de révolution généralisée : rayon r(θ, t) autour d'un centre
/// (cx(t), cy(t)), t de 0 à 1 sur la hauteur h ; `n` points par tour,
/// `rings` étages, fonds fermés.
fn sweep(
    n: usize,
    rings: usize,
    h: f64,
    r: impl Fn(f64, f64) -> f64,
    c: impl Fn(f64) -> [f64; 2],
) -> Vec<Tri> {
    let p = |i: usize, k: usize| {
        let t = k as f64 / rings as f64;
        let a = TAU * (i % n) as f64 / n as f64;
        let (rr, cc) = (r(a, t), c(t));
        [cc[0] + rr * a.cos(), cc[1] + rr * a.sin(), h * t]
    };
    let mut out = Vec::new();
    for k in 0..rings {
        for i in 0..n {
            out.push([p(i, k), p(i + 1, k), p(i + 1, k + 1)]);
            out.push([p(i, k), p(i + 1, k + 1), p(i, k + 1)]);
        }
    }
    let (c0, c1) = (c(0.0), c(1.0));
    for i in 0..n {
        out.push([[c0[0], c0[1], 0.0], p(i + 1, 0), p(i, 0)]);
        out.push([[c1[0], c1[1], h], p(i, rings), p(i + 1, rings)]);
    }
    out
}

/// Rayon d'un polygone régulier (sommets sur le cercle de rayon r) à l'angle a.
fn polygon(sides: f64, r: f64, a: f64) -> f64 {
    let sector = TAU / sides;
    let local = a.rem_euclid(sector);
    r * (PI / sides).cos() / (local - PI / sides).cos()
}

fn write_stl(path: &std::path::Path, tris: &[Tri]) {
    let mut b = Vec::with_capacity(84 + 50 * tris.len());
    b.extend_from_slice(b"FabWeave : volume d'essai pour l'habillage");
    b.resize(80, b' ');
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
    std::fs::write(path, b).expect("écriture du STL");
    println!("{} : {} triangles", path.display(), tris.len());
}

fn main() {
    let dir = std::path::PathBuf::from(std::env::args().nth(1).unwrap_or_else(|| ".".into()));
    std::fs::create_dir_all(&dir).expect("dossier");
    let centred = |_| [0.0, 0.0];

    // 1. Révolution : vase à panse et col.
    write_stl(
        &dir.join("revolution_vase.stl"),
        &sweep(
            256,
            220,
            110.0,
            |_, t| 26.0 + 16.0 * (PI * 0.9 * t).sin() - 6.0 * t,
            centred,
        ),
    );
    // 2. Hexagone extrudé (sommets exacts : 6 × 40 points par tour).
    write_stl(
        &dir.join("hexagone_extrude.stl"),
        &sweep(240, 4, 80.0, |a, _| polygon(6.0, 35.0, a), centred),
    );
    // 3. Pentagone torsadé d'un quart de tour, resserré de 20 % en haut.
    write_stl(
        &dir.join("pentagone_torsade.stl"),
        &sweep(
            250,
            200,
            100.0,
            |a, t| polygon(5.0, 35.0 * (1.0 - 0.2 * t), a - PI / 2.0 * t),
            centred,
        ),
    );
    // 4. Forme organique : panse bosselée, axe qui ondule, peu de détails.
    write_stl(
        &dir.join("organique.stl"),
        &sweep(
            256,
            200,
            100.0,
            |a, t| {
                let base = 24.0 + 14.0 * (PI * (0.15 + 0.75 * t)).sin();
                base * (1.0
                    + 0.12 * (2.0 * a + 2.5 * t).sin()
                    + 0.07 * (3.0 * a - 4.0 * t + 1.0).sin())
            },
            |t| [6.0 * (PI * t).sin(), 3.0 * (TAU * t).sin()],
        ),
    );
}
