//! `fabweave mcp` (R-014) : un client de test dialogue avec le serveur sur
//! l'entrée et la sortie standard ; chaque outil répond, en succès et en
//! erreur.

use std::io::Write;
use std::process::{Command, Stdio};

use serde_json::{json, Value};

/// Envoie les requêtes, rend les réponses (une par requête à identifiant).
fn session(requests: &[Value]) -> Vec<Value> {
    let mut child = Command::new(env!("CARGO_BIN_EXE_fabweave"))
        .arg("mcp")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    {
        let stdin = child.stdin.as_mut().unwrap();
        for r in requests {
            writeln!(stdin, "{r}").unwrap();
        }
    }
    drop(child.stdin.take());
    let out = child.wait_with_output().unwrap();
    String::from_utf8(out.stdout)
        .unwrap()
        .lines()
        .map(|l| serde_json::from_str(l).unwrap())
        .collect()
}

fn call(id: u64, name: &str, args: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "method": "tools/call", "params": { "name": name, "arguments": args } })
}

fn text(r: &Value) -> String {
    r["result"]["content"][0]["text"]
        .as_str()
        .unwrap_or_default()
        .to_string()
}

#[test]
fn an_agent_lists_checks_previews_and_exports() {
    let dir = std::env::temp_dir().join(format!("fabweave-mcp-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let out = dir.join("vase.gcode");
    let bad = "[meta]\nname = \"x\"\ncategory = \"y\"\n---\nlet p = new_path();\nlet r = params.radius;\np\n";
    let replies = session(&[
        json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": { "name": "test", "version": "0" } } }),
        json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }),
        json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/list" }),
        call(3, "list_catalog", json!({})),
        call(4, "list_profiles", json!({})),
        call(5, "read_spec", json!({ "document": "prompt" })),
        call(6, "read_model", json!({ "id": "vases/ripple_vase" })),
        call(
            7,
            "check_model",
            json!({ "id": "vases/ripple_vase", "values": { "height": 30 } }),
        ),
        call(8, "check_model", json!({ "source": bad })),
        call(
            9,
            "render_preview",
            json!({ "id": "vases/ripple_vase", "size": 256 }),
        ),
        call(
            10,
            "export_gcode",
            json!({ "id": "vases/ripple_vase", "printer": "prusa_core_one", "path": out.to_str().unwrap() }),
        ),
        call(
            11,
            "export_gcode",
            json!({ "id": "vases/ripple_vase", "values": { "height": 9999 }, "path": dir.join("non.gcode").to_str().unwrap() }),
        ),
        call(12, "nope", json!({})),
        json!({ "jsonrpc": "2.0", "id": 13, "method": "unknown/method" }),
    ]);
    assert_eq!(replies.len(), 13, "la notification n'a pas de réponse");
    assert_eq!(replies[0]["result"]["serverInfo"]["name"], "fabweave");
    let names: Vec<&str> = replies[1]["result"]["tools"]
        .as_array()
        .unwrap()
        .iter()
        .map(|t| t["name"].as_str().unwrap())
        .collect();
    assert_eq!(
        names,
        [
            "list_catalog",
            "list_profiles",
            "read_spec",
            "read_model",
            "check_model",
            "render_preview",
            "export_gcode"
        ]
    );
    let catalog: Value = serde_json::from_str(&text(&replies[2])).unwrap();
    assert!(catalog.as_array().unwrap().len() >= 30, "catalogue intégré");
    assert!(text(&replies[3]).contains("prusa_core_one"));
    assert!(text(&replies[4]).contains("```weave"));
    assert!(text(&replies[5]).starts_with("format = \"fabweave.model\""));
    let check: Value = serde_json::from_str(&text(&replies[6])).unwrap();
    assert_eq!(check["ok"], true);
    assert!(check["stats"]["time"].as_f64().unwrap() > 0.0);
    // Modèle fautif : l'outil répond, avec le message du moteur.
    assert!(
        text(&replies[7]).contains("script.unknown_property")
            || replies[7]["result"]["isError"] == true,
        "{}",
        replies[7]
    );
    let img = &replies[8]["result"]["content"][0];
    assert_eq!(img["type"], "image");
    let png = img["data"].as_str().unwrap();
    assert!(png.starts_with("iVBORw0KGgo"), "PNG");
    assert!(
        text(&replies[9]).contains("octets écrits"),
        "{}",
        replies[9]
    );
    assert!(std::fs::read_to_string(&out)
        .unwrap()
        .contains("; printer = Prusa CORE One"));
    assert_eq!(replies[10]["result"]["isError"], true);
    assert!(text(&replies[10]).contains("export refusé"));
    assert!(!dir.join("non.gcode").exists());
    assert_eq!(replies[11]["result"]["isError"], true);
    assert_eq!(replies[12]["error"]["code"], -32601);
    std::fs::remove_dir_all(&dir).ok();
}
