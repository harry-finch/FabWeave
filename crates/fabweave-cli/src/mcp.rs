//! `fabweave mcp` (R-014, DESK-06) : serveur MCP sur l'entrée et la sortie
//! standard (JSON-RPC 2.0, un message par ligne). Un agent IA y liste le
//! catalogue et les profils, lit la spécification du format, vérifie un
//! modèle, en voit une image et exporte son G-code ; mêmes garanties que
//! l'application (moteur pur, export refusé en erreur, écriture atomique).
//! Catalogue, profils et documents sont intégrés au binaire (`build.rs`).

use std::io::{BufRead, Write};

use fabweave_core::model::{self, Model};
use fabweave_core::{Issue, Workbench};
use serde_json::{json, Map, Value};

mod embedded {
    include!(concat!(env!("OUT_DIR"), "/embedded.rs"));
}

const PROTOCOL: &str = "2025-06-18";

/// Description des outils (noms, rôles, arguments).
fn tools() -> Value {
    let piece = json!({
        "source": { "type": "string", "description": "Source complète d'un modèle .weave (en-tête TOML, ligne ---, script Rhai). Ou bien `id`." },
        "id": { "type": "string", "description": "Identifiant d'un modèle du catalogue (ex. vases/ripple_vase), à la place de `source`." },
        "values": { "type": "object", "description": "Valeurs des paramètres { id: valeur } ; absentes : valeurs par défaut." },
        "printer": { "type": "string", "description": "Identifiant d'une imprimante livrée (ex. prusa_core_one) ou profil TOML complet. Défaut : prusa_mk4s." },
        "filament": { "type": "string", "description": "Identifiant d'un filament livré (ex. generic_petg) ou profil TOML complet. Défaut : generic_pla." }
    });
    let with = |extra: Value| {
        let mut p = piece.as_object().unwrap().clone();
        for (k, v) in extra.as_object().unwrap() {
            p.insert(k.clone(), v.clone());
        }
        json!({ "type": "object", "properties": p })
    };
    json!([
        { "name": "list_catalog", "description": "Modèles du catalogue : identifiant, nom, rubrique, description, paramètres et leurs bornes.", "inputSchema": { "type": "object", "properties": {} } },
        { "name": "list_profiles", "description": "Imprimantes et filaments livrés : identifiant, nom, plateau, buse, matière.", "inputSchema": { "type": "object", "properties": {} } },
        { "name": "read_spec", "description": "Spécification du format .weave (`format`) ou prompt de génération d'un modèle par une IA (`prompt`), en Markdown. À lire avant d'écrire un modèle.", "inputSchema": { "type": "object", "properties": { "document": { "type": "string", "enum": ["format", "prompt"] } }, "required": ["document"] } },
        { "name": "read_model", "description": "Source .weave d'un modèle du catalogue, pour s'en inspirer.", "inputSchema": { "type": "object", "properties": { "id": { "type": "string" } }, "required": ["id"] } },
        { "name": "check_model", "description": "Calcule un modèle : messages du moteur (codes stables, erreurs bloquantes), mesures (durée, filament, encombrement), sorties print() du script.", "inputSchema": with(json!({})) },
        { "name": "render_preview", "description": "Image PNG du parcours calculé (vue de trois quarts), pour juger la forme.", "inputSchema": with(json!({ "size": { "type": "integer", "description": "Côté de l'image en pixels (128 à 1024, défaut 512)." } })) },
        { "name": "export_gcode", "description": "Écrit le G-code (ou le paquet Bambu Lab si le chemin finit par .gcode.3mf) dans `path`. Refusé si un message bloque.", "inputSchema": { "type": "object", "properties": with(json!({ "path": { "type": "string", "description": "Chemin du fichier à écrire (.gcode ou .gcode.3mf)." } }))["properties"].clone(), "required": ["path"] } }
    ])
}

fn text(t: impl Into<String>) -> Value {
    json!({ "content": [{ "type": "text", "text": t.into() }] })
}

fn failure(t: impl Into<String>) -> Value {
    json!({ "content": [{ "type": "text", "text": t.into() }], "isError": true })
}

fn profile(arg: Option<&Value>, list: &[(&str, &str)], default: &str) -> Result<String, String> {
    match arg.and_then(Value::as_str) {
        None => Ok(list
            .iter()
            .find(|(id, _)| *id == default)
            .map(|(_, s)| s.to_string())
            .unwrap_or_default()),
        Some(s) if s.contains('[') && s.contains('\n') => Ok(s.to_string()),
        Some(id) => list
            .iter()
            .find(|(i, _)| *i == id)
            .map(|(_, s)| s.to_string())
            .ok_or_else(|| format!("profil inconnu : {id} (voir list_profiles)")),
    }
}

/// Poste de travail chargé d'après les arguments d'un outil.
fn bench(args: &Map<String, Value>) -> Result<(Workbench, Map<String, Value>), String> {
    let source = match (
        args.get("source").and_then(Value::as_str),
        args.get("id").and_then(Value::as_str),
    ) {
        (Some(s), _) => s.to_string(),
        (None, Some(id)) => embedded::MODELS
            .iter()
            .find(|(i, _)| *i == id)
            .map(|(_, s)| s.to_string())
            .ok_or_else(|| format!("modèle inconnu : {id} (voir list_catalog)"))?,
        (None, None) => return Err("`source` ou `id` attendu".into()),
    };
    let mut w = Workbench::default();
    let lines = |what: &str, e: Vec<Issue>| {
        format!(
            "{what} illisible :\n{}",
            e.iter().map(crate::describe).collect::<Vec<_>>().join("\n")
        )
    };
    w.set_printer(&profile(
        args.get("printer"),
        embedded::PRINTERS,
        "prusa_mk4s",
    )?)
    .map_err(|e| lines("profil imprimante", e))?;
    w.set_filament(&profile(
        args.get("filament"),
        embedded::FILAMENTS,
        "generic_pla",
    )?)
    .map_err(|e| lines("profil filament", e))?;
    w.load_model(&source).map_err(|e| lines("modèle", e))?;
    let values = args
        .get("values")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    Ok((w, values))
}

fn call(name: &str, args: &Map<String, Value>) -> Value {
    match name {
        "list_catalog" => {
            let list: Vec<Value> = embedded::MODELS
                .iter()
                .map(|(id, src)| match model::parse(src) {
                    Ok(Model { meta, params, .. }) => {
                        json!({ "id": id, "meta": meta, "params": params })
                    }
                    Err(_) => json!({ "id": id, "error": "illisible" }),
                })
                .collect();
            text(serde_json::to_string_pretty(&list).unwrap_or_default())
        }
        "list_profiles" => {
            let mut out = Vec::new();
            for (id, src) in embedded::PRINTERS {
                if let Ok(p) = fabweave_core::profile::parse_printer(src) {
                    out.push(json!({ "kind": "printer", "id": id, "name": p.printer.name, "bed": p.bed.size, "max_height": p.bed.max_height, "nozzle": p.nozzle.diameter, "firmware": p.printer.firmware }));
                }
            }
            for (id, src) in embedded::FILAMENTS {
                if let Ok(f) = fabweave_core::profile::parse_filament(src) {
                    out.push(json!({ "kind": "filament", "id": id, "name": f.filament.name, "type": f.filament.material }));
                }
            }
            text(serde_json::to_string_pretty(&out).unwrap_or_default())
        }
        "read_spec" => match args.get("document").and_then(Value::as_str) {
            Some("format") => text(embedded::WEAVE_FORMAT),
            Some("prompt") => text(embedded::PROMPT),
            _ => failure("`document` : `format` ou `prompt`"),
        },
        "read_model" => match args
            .get("id")
            .and_then(Value::as_str)
            .and_then(|id| embedded::MODELS.iter().find(|(i, _)| *i == id))
        {
            Some((_, src)) => text(*src),
            None => failure("modèle inconnu (voir list_catalog)"),
        },
        "check_model" | "render_preview" | "export_gcode" => {
            let (w, values) = match bench(args) {
                Ok(b) => b,
                Err(e) => return failure(e),
            };
            let ev = w.evaluate(&values);
            let errors = ev.issues.iter().any(Issue::is_error);
            let messages: Vec<String> = ev.issues.iter().map(crate::describe).collect();
            match name {
                "check_model" => {
                    let report = json!({
                        "ok": !errors,
                        "messages": messages,
                        "issues": ev.issues,
                        "stats": ev.plan.as_ref().map(|p| &p.stats),
                        "log": ev.log,
                    });
                    text(serde_json::to_string_pretty(&report).unwrap_or_default())
                }
                "render_preview" => match (&ev.path, &ev.plan) {
                    (Some(path), Some(plan)) => {
                        let size = args
                            .get("size")
                            .and_then(Value::as_u64)
                            .unwrap_or(512)
                            .clamp(128, 1024) as usize;
                        let png = fabweave_core::image::thumbnail(path, plan, size);
                        let summary = ev
                            .plan
                            .as_ref()
                            .map(|p| crate::summary(&p.stats))
                            .unwrap_or_default();
                        json!({ "content": [
                            { "type": "image", "data": fabweave_core::image::base64(&png), "mimeType": "image/png" },
                            { "type": "text", "text": format!("{summary}\n{}", messages.join("\n")) }
                        ] })
                    }
                    _ => failure(format!(
                        "aucun parcours à montrer :\n{}",
                        messages.join("\n")
                    )),
                },
                _ => {
                    let Some(out) = args.get("path").and_then(Value::as_str) else {
                        return failure("`path` attendu");
                    };
                    let bytes = if out.to_lowercase().ends_with(".3mf") {
                        w.gcode_3mf(&ev)
                    } else {
                        w.gcode(&ev).map(String::into_bytes)
                    };
                    match bytes {
                        Ok(b) => match crate::write_atomic(std::path::Path::new(out), &b) {
                            Ok(()) => text(format!("{} octets écrits dans {out}", b.len())),
                            Err(e) => failure(format!("{out} : {e}")),
                        },
                        Err(e) => failure(format!(
                            "export refusé :\n{}",
                            e.iter().map(crate::describe).collect::<Vec<_>>().join("\n")
                        )),
                    }
                }
            }
        }
        other => failure(format!("outil inconnu : {other}")),
    }
}

fn respond(id: &Value, result: Result<Value, (i64, String)>) -> Value {
    match result {
        Ok(r) => json!({ "jsonrpc": "2.0", "id": id, "result": r }),
        Err((code, message)) => {
            json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
        }
    }
}

/// Une requête JSON-RPC ; `None` pour une notification (sans réponse).
pub fn handle(msg: &Value) -> Option<Value> {
    let id = msg.get("id")?.clone();
    let method = msg.get("method").and_then(Value::as_str).unwrap_or("");
    let params = msg
        .get("params")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    let result = match method {
        "initialize" => Ok(json!({
            "protocolVersion": params.get("protocolVersion").and_then(Value::as_str).unwrap_or(PROTOCOL),
            "capabilities": { "tools": {} },
            "serverInfo": { "name": "fabweave", "version": fabweave_core::version() },
            "instructions": "FabWeave : modèles paramétriques .weave → G-code direct. Lire read_spec (prompt) avant d'écrire un modèle, puis check_model jusqu'à aucun message bloquant, render_preview pour la forme, export_gcode pour le fichier."
        })),
        "ping" => Ok(json!({})),
        "tools/list" => Ok(json!({ "tools": tools() })),
        "tools/call" => {
            let name = params.get("name").and_then(Value::as_str).unwrap_or("");
            let args = params
                .get("arguments")
                .and_then(Value::as_object)
                .cloned()
                .unwrap_or_default();
            Ok(call(name, &args))
        }
        _ => Err((-32601, format!("méthode inconnue : {method}"))),
    };
    Some(respond(&id, result))
}

/// Boucle du serveur : jusqu'à la fin de l'entrée.
pub fn serve() -> std::io::Result<()> {
    let stdin = std::io::stdin();
    let mut out = std::io::stdout().lock();
    for line in stdin.lock().lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        let reply = match serde_json::from_str::<Value>(&line) {
            Ok(msg) => handle(&msg),
            Err(e) => Some(
                json!({ "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": e.to_string() } }),
            ),
        };
        if let Some(r) = reply {
            writeln!(out, "{r}")?;
            out.flush()?;
        }
    }
    Ok(())
}
