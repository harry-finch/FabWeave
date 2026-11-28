# Serveur MCP de FabWeave

`fabweave mcp` (R-014, DESK-06) expose FabWeave à un agent IA par le protocole MCP, sur l'entrée et la sortie standard (JSON-RPC 2.0, un message par ligne). L'agent lit la spécification, écrit un modèle `.weave`, obtient les messages du moteur, regarde une image du parcours et exporte le G-code. Le catalogue, les profils livrés, la spécification et le prompt sont intégrés au binaire : le serveur marche hors du dépôt.

Mêmes garanties que l'application : moteur pur et déterministe, export refusé tant qu'un message bloque, écriture atomique. Aucun envoi à l'imprimante.

## Installer

```sh
cargo install --path crates/fabweave-cli   # installe `fabweave` dans ~/.cargo/bin
```

## Brancher

**Claude Code** :

```sh
claude mcp add fabweave -- fabweave mcp
```

**Claude Desktop** (`claude_desktop_config.json`, chemin complet si `~/.cargo/bin` n'est pas dans le PATH de l'application) :

```json
{
  "mcpServers": {
    "fabweave": { "command": "/Users/<vous>/.cargo/bin/fabweave", "args": ["mcp"] }
  }
}
```

## Outils

| Outil | Rôle |
| --- | --- |
| `list_catalog` | Modèles du catalogue : identifiant, nom, rubrique, description, paramètres et bornes. |
| `list_profiles` | Imprimantes et filaments livrés : identifiant, nom, plateau, buse, matière. |
| `read_spec` | `document: "format"` (WEAVE_FORMAT) ou `"prompt"` (prompt de génération) : à lire avant d'écrire un modèle. |
| `read_model` | Source `.weave` d'un modèle du catalogue. |
| `check_model` | Calcule un modèle (`source` ou `id`, `values`, `printer`, `filament`) : messages à code stable, mesures, sorties `print()`. |
| `render_preview` | Image PNG du parcours (`size` de 128 à 1 024 px). |
| `export_gcode` | Écrit le G-code (ou le paquet `.gcode.3mf`) dans `path` ; refusé si un message bloque. |

`printer` et `filament` : identifiant d'un profil livré (`prusa_core_one`, `generic_petg`…) ou profil TOML complet. Par défaut, Prusa MK4S et PLA générique.
