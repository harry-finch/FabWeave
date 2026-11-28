//! Catalogue, profils et documents intégrés au binaire pour `fabweave mcp`
//! (R-014) : le serveur marche hors du dépôt, une fois installé.

use std::fmt::Write;
use std::path::{Path, PathBuf};

fn files(dir: &Path, ext: &str, out: &mut Vec<PathBuf>) {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return;
    };
    let mut entries: Vec<_> = rd.flatten().map(|e| e.path()).collect();
    entries.sort();
    for p in entries {
        if p.is_dir() {
            files(&p, ext, out);
        } else if p.extension().is_some_and(|x| x == ext) {
            out.push(p);
        }
    }
}

fn main() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()
        .unwrap();
    let mut code = String::new();
    for (name, dir, ext) in [
        ("MODELS", "models", "weave"),
        ("PRINTERS", "profiles/printers", "toml"),
        ("FILAMENTS", "profiles/filaments", "toml"),
    ] {
        let base = root.join(dir);
        let mut list = Vec::new();
        files(&base, ext, &mut list);
        println!("cargo:rerun-if-changed={}", base.display());
        writeln!(code, "pub const {name}: &[(&str, &str)] = &[").unwrap();
        for p in &list {
            println!("cargo:rerun-if-changed={}", p.display());
            let id = p.strip_prefix(&base).unwrap().with_extension("");
            let id = id
                .components()
                .map(|c| c.as_os_str().to_string_lossy())
                .collect::<Vec<_>>()
                .join("/");
            writeln!(
                code,
                "    ({id:?}, include_str!({:?})),",
                p.display().to_string()
            )
            .unwrap();
        }
        writeln!(code, "];").unwrap();
    }
    for (name, file) in [
        ("WEAVE_FORMAT", "docs/WEAVE_FORMAT.md"),
        ("PROMPT", "docs/PROMPT_MODELE_IA.md"),
    ] {
        let p = root.join(file);
        println!("cargo:rerun-if-changed={}", p.display());
        writeln!(
            code,
            "pub const {name}: &str = include_str!({:?});",
            p.display().to_string()
        )
        .unwrap();
    }
    std::fs::write(
        Path::new(&std::env::var("OUT_DIR").unwrap()).join("embedded.rs"),
        code,
    )
    .unwrap();
}
