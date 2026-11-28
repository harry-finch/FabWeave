---
id: R-015
titre: "v2 — Atelier de formes"
resume: "Mode Atelier : éditeur de code (CodeMirror 6) et éditeur de nœuds de programmation visuelle qui écrit un .weave, calcul en direct."
statut: specifiee
jalon: v2
cree: 2026-10-24
maj: 2026-11-28
livree:
---

## But

Prototyper de nouvelles formes sans quitter FabWeave : écrire un `.weave` avec un éditeur qui aide, ou assembler des nœuds visuellement, et voir le parcours se recalculer à chaque modification, puis garder le résultat dans « Mes modèles ».

## Inclus

- **Mode « Atelier »** à côté du catalogue : partir d'un modèle du catalogue ou d'un modèle vide.
- **Éditeur de code** (CodeMirror 6) : coloration TOML et Rhai, complétion des fonctions de l'API et des paramètres déclarés, erreurs du moteur soulignées à leur ligne, recalcul en direct (avec le calcul au relâchement au-delà de 60 ms), curseurs qui apparaissent au fil de l'en-tête.
- **Éditeur de nœuds** : graphe de nœuds reliés par des fils, qui écrit un `.weave` lisible (en-tête et script) repris par l'éditeur de code ; nœuds de programmation visuelle complète : nombres et paramètres (curseur, choix, courbe, image), opérations et fonctions mathématiques, conditions, boucles, listes de points, formes natives (section, torsion, cage, révolution), effets, remplissages, transformations et copies, et l'impression vers le parcours. Le graphe est enregistré dans le modèle (commentaire structuré) pour être rouvert ; un `.weave` écrit à la main ne se transforme pas en graphe.
- « Enregistrer dans Mes modèles », « Exporter le .weave ».

## Hors périmètre

- Multi-outils (changeur d'outils, MMU), enchaînement de modèles (non retenus pour cette version).
- Conversion d'un script écrit à la main en graphe.

## Dépendances

R-010 (tests de l'interface) pour les scénarios de l'atelier.

## Critères d'acceptation

- Éditeur de code : une faute de syntaxe est soulignée à sa ligne et le calcul repart dès qu'elle est corrigée ; la complétion propose les fonctions de l'API (test de l'interface).
- Éditeur de nœuds : un graphe « courbe → révolution → effet → impression » donne un parcours identique au modèle équivalent écrit à la main ; un graphe enregistré puis rouvert est identique (tests).
- Le `.weave` produit par les nœuds se lit avec `fabweave check` sans erreur.
- `npm run check`, tests de l'interface et du moteur sans erreur.

## Vérifications de l'utilisateur

- Composer une forme dans l'éditeur de nœuds et l'imprimer.
- Modifier un modèle du catalogue dans l'éditeur de code et l'enregistrer dans Mes modèles.

## Source

Spécification écrite d'après les choix de l'utilisateur du 28/11/2026 (questions groupées), qui a demandé d'enchaîner le développement sans relecture séparée.
