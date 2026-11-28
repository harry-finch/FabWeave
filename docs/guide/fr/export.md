# Export

**Exporter le G-code** (bouton bleu en haut à droite) écrit le G-code pour l'imprimante, la buse et le filament choisis. FabWeave demande où l'enregistrer ; le nom proposé reprend le projet ou le modèle, l'imprimante et le filament.

- **Imprimante Bambu Lab** : le menu propose le **paquet `.gcode.3mf`** (G-code, somme de contrôle, vignette, durée et filament lus par l'écran de l'imprimante) ou le G-code seul.
- **Autres imprimantes** : un fichier `.gcode` avec l'en-tête que lit l'imprimante (durée, filament).

Le G-code est en extrusion relative (`M83`) ; il commence par le gabarit de démarrage du profil et finit par son gabarit de fin. Il contient le projet, pour rouvrir l'impression dans FabWeave.

## Quand l'export est refusé

Le bouton est grisé tant qu'un calcul est en cours, et l'export est refusé si un message est **en rouge** : pièce hors du volume d'impression, buse qui heurte la matière déjà posée, erreur du script, gabarit d'imprimante à relire… Rien n'est écrit dans ce cas.

## Mesures

La section **Mesures** donne la durée estimée (mouvements avec les accélérations du profil, sans la préparation de l'imprimante ni les pauses), le filament (longueur et masse), l'encombrement, la longueur imprimée, le débit maximal atteint, le nombre de points et de rétractions, et, s'il y en a, les gouttes et les pauses.

## Image de la vue

L'icône d'image de la vue 3D enregistre la vue telle qu'elle est (avancement, coupe, couleurs) en PNG.

[← Projets et bibliothèque](projects.md) · [Sommaire](README.md) · [Messages →](messages.md)
