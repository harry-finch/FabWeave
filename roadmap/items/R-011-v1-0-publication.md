---
id: R-011
titre: "v1.0 — Publication"
resume: "Documentation utilisateur FR / EN, installeurs non signés des trois systèmes publiés ensemble à chaque version, fiches de validation des modèles imprimés."
statut: specifiee
jalon: v1.0
cree: 2026-10-24
maj: 2026-11-28
livree:
---

## But

Publier une v1.0 utilisable par un autre fablab sans aide : des installeurs pour les trois systèmes publiés ensemble, une documentation d'utilisation en français et en anglais, et des fiches qui disent, modèle par modèle, avec quels réglages il a été imprimé avec succès.

## Inclus

- **Documentation utilisateur** FR et EN dans `docs/guide/` : prise en main, catalogue et paramètres, imprimantes et filaments, préparation (buse, placement, adhésion), projets et bibliothèque, export, messages ; « Écrire un modèle » (format, API, exemples, prompt IA). Ouverte depuis l'aide de l'application (lien vers la page du dépôt).
- **Installeurs non signés** publiés ensemble à chaque version (tag `v*`) par un workflow : DMG macOS (Apple Silicon), NSIS Windows, AppImage et .deb Linux, ajoutés à la version GitHub ; marche à suivre pour les ouvrir sans signature (macOS : clic droit › Ouvrir ; Windows : « Informations complémentaires »).
- **Fiches de validation** : un gabarit `docs/validation/<modèle>.md` par modèle du catalogue (imprimante, buse, filament, réglages, date, photo, verdict), à remplir par l'utilisateur ; un tableau récapitulatif dans `docs/validation/README.md`.
- Numéro de version 1.0.0 dans les crates, l'interface et le bureau au moment de la publication.

## Hors périmètre

- Version web statique (non retenue le 28/11/2026).
- Notarisation macOS et signature des installeurs (non retenues).
- L'impression des 15 modèles : faite par l'utilisateur, critère de livraison de la v1.0.

## Dépendances

- R-010 (tests de l'interface) pour les tests de bout en bout.
- Les impressions de l'utilisateur pour remplir les fiches.

## Critères d'acceptation

- Un tag de test `v1.0.0-rc.1` produit les cinq paquets sur une version GitHub de pré-publication (workflow réussi).
- Chaque page du guide existe en FR et EN, avec les mêmes sections ; les liens internes sont valides (test).
- Une fiche par modèle du catalogue, au même gabarit.

## Vérifications de l'utilisateur

- Relire le guide (FR et EN).
- Installer la pré-version sur macOS, Windows et Linux.
- Remplir au moins 15 fiches après impression.

## Source

Spécification écrite d'après les choix de l'utilisateur du 28/11/2026 (questions groupées), qui a demandé d'enchaîner le développement sans relecture séparée.
