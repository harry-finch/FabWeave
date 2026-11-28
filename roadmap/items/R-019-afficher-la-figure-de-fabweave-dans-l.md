---
id: R-019
titre: "Afficher la figure de FabWeave dans l’application"
resume: "Fenêtre À propos (version, licence, crédits) avec la figure animée du vase ondulé sous une buse."
statut: specifiee
cree: 2026-11-12
maj: 2026-11-28
livree:
---

## But

La figure de FabWeave (vase ondulé sous une buse, dont le pointeur règle le relief) existe dans `branding/illustrations/` mais n'apparaît nulle part dans l'application. Une fenêtre « À propos » la montre, avec ce qu'il faut savoir du logiciel.

## Inclus

- Fenêtre « À propos » ouverte depuis l'aide (et le menu Fichier) : nom, version du moteur, licence GPL-3.0-or-later, crédits (FullControl et ses auteurs pour les modèles repris, bibliothèques principales), liens vers le dépôt et la documentation.
- La figure animée au survol (pointeur : relief des ondulations), au repos sinon, dans les deux thèmes, avec ses jetons `--hairline-*` ; mouvement réduit respecté (`prefers-reduced-motion`).
- Textes FR / EN.

## Hors périmètre

- Écran de premier lancement, figure dans la vue vide (non retenus le 28/11/2026).

## Dépendances

Figure de A-011 (contrôle visuel encore à faire par l'utilisateur).

## Critères d'acceptation

- La fenêtre s'ouvre et se ferme au clavier (Échap) et à la souris ; la figure se dessine dans les deux thèmes sans couleur en dur (test de l'interface).
- `npm run check` sans erreur.

## Vérifications de l'utilisateur

- Ouvrir À propos, juger la figure et les textes.

## Source

Spécification écrite d'après les choix de l'utilisateur du 28/11/2026 (questions groupées), qui a demandé d'enchaîner le développement sans relecture séparée.
