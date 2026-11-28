---
id: R-014
titre: "Serveur MCP (DESK-06)"
resume: "Commande fabweave mcp : un agent IA liste, vérifie, prévisualise (PNG) et exporte des modèles par MCP (stdio)."
statut: specifiee
cree: 2026-10-30
maj: 2026-11-28
livree:
---

## But

Laisser un agent IA (Claude, ou un autre client MCP) créer, vérifier, prévisualiser et exporter un modèle FabWeave sans passer par l'interface : il lit la spécification, écrit un `.weave`, obtient les messages du moteur, corrige, regarde une image du parcours et exporte le G-code.

## Inclus

- Commande `fabweave mcp` : serveur MCP sur l'entrée et la sortie standard (JSON-RPC 2.0, protocole MCP), dans l'outil `fabweave` existant.
- Outils : `list_catalog` (modèles, rubriques, paramètres), `list_profiles` (imprimantes, filaments), `read_spec` (WEAVE_FORMAT et prompt IA), `read_model` (source d'un modèle du catalogue), `check_model` (source `.weave` + valeurs + profils → messages à code stable, mesures), `render_preview` (image PNG du parcours, vue de trois quarts, renvoyée en image MCP), `export_gcode` (écrit le G-code ou le `.gcode.3mf` dans un chemin donné, refusé si un message bloque).
- Mêmes garanties que l'application : moteur pur, export refusé en erreur, écriture atomique.
- Documentation : configuration dans Claude Desktop et Claude Code (`docs/MCP.md`).

## Hors périmètre

- Envoi à l'imprimante (R-013, écarté).
- Serveur réseau (HTTP) : stdio seulement.

## Dépendances

Aucune.

## Critères d'acceptation

- Un client de test (dans les tests de l'outil) dialogue avec `fabweave mcp` : initialisation, liste des outils, chaque outil appelé avec succès et en erreur (modèle invalide → messages, export refusé).
- `render_preview` rend un PNG valide.
- `cargo test --workspace` et Clippy sans erreur.

## Vérifications de l'utilisateur

- Brancher `fabweave mcp` dans Claude Desktop ou Claude Code et faire générer, vérifier et exporter un modèle.

## Source

Spécification écrite d'après les choix de l'utilisateur du 28/11/2026 (questions groupées), qui a demandé d'enchaîner le développement sans relecture séparée.
