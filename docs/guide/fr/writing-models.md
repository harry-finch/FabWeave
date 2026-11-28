# Écrire un modèle

Un modèle est un fichier texte `.weave` : un **en-tête TOML** (description et paramètres) puis, après une ligne `---`, un **script [Rhai](https://rhai.rs)** qui trace le parcours de la buse. Le modèle décrit la géométrie et l'intention (où passe la buse, quelle largeur et quelle hauteur de boudin, quelle vitesse) ; l'imprimante et le filament apportent la physique (températures, débit, rétraction, G-code).

## Un exemple

```text
format = "fabweave.model"
version = 1

[meta]
name = { fr = "Tube", en = "Tube" }
category = { fr = "Essais", en = "Tests" }

[params.radius]
type = "float"
label = { fr = "Rayon", en = "Radius" }
unit = "mm"
default = 15
min = 5
max = 40
---
let path = new_path();
let wall = helix(0, 0, printer.first_layer_height, params.radius, params.radius, 0, 20, printer.layer_height, 90);
path.travel_to(wall);
path.print_points(wall, printer.nozzle_diameter * 1.5, printer.layer_height);
path
```

- Millimètres, degrés, secondes ; la pièce est centrée sur (0, 0), Z vers le haut : FabWeave la place sur le plateau.
- `printer.nozzle_diameter`, `printer.layer_height`, `printer.first_layer_height` suivent la buse montée.
- Le script se termine par le parcours (`path`).

## Où l'écrire

- Dans l'**[Atelier](workshop.md)** de FabWeave, en code ou en nœuds, avec la complétion et les erreurs soulignées.
- Dans votre éditeur, dans le **dossier de modèles** surveillé (voir [Projets et bibliothèque](projects.md)) : chaque enregistrement recalcule.
- En ligne de commande : `fabweave check modele.weave` vérifie un modèle aux valeurs par défaut et aux bornes de ses paramètres.

## Références

- [Format `.weave` et API du script](../../WEAVE_FORMAT.md) : en-tête, types de paramètres, fonctions de points, formes, effets, remplissages, messages.
- [Faire écrire un modèle par une IA](../../PROMPT_MODELE_IA.md) : donner ce texte comme instructions à l'IA, puis vérifier le fichier obtenu avec `fabweave check` ou dans l'Atelier.
- [Serveur MCP](../../MCP.md) : brancher `fabweave mcp` dans un assistant pour qu'il lise le catalogue, vérifie et exporte lui-même.

[← Atelier](workshop.md) · [Sommaire](README.md)
