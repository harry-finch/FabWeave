# Imprimantes et filaments

## Profils livrés

FabWeave livre des profils d'imprimante (Prusa MK4S et CORE One, Bambu Lab X1E, A1 et P1S, Marlin et Klipper génériques) et de filament (PLA, PETG, etc.). Un profil d'imprimante donne le plateau, la hauteur maximale, la cinématique, les buses proposées, les hauteurs de couche par buse et les gabarits de G-code de démarrage et de fin ; un profil de filament donne les températures, le débit volumétrique maximal, le refroidissement et la rétraction.

## La buse montée

Sous l'imprimante : le **diamètre** de la buse (parmi ceux du profil, ou « Autre… » pour un diamètre libre), le **débit** (Standard ou HF, haut débit) et **Abrasive** (buse en acier trempé, pour les filaments chargés). Les largeurs et hauteurs des modèles suivent le diamètre ; le profil n'est pas dupliqué. Les hauteurs de couche et le débit maximal obtenus sont affichés dessous.

## Vos profils

Le menu **⋯** à côté de chaque liste :

- **Copier et modifier…** : un profil livré n'est jamais modifié ; vos réglages forment un nouveau profil, gardé sur ce poste.
- **Modifier…**, **Dupliquer…**, **Supprimer** (vos profils), **Exporter en TOML**.
- **Importer un profil…** : fichier `.toml` de FabWeave, `.ini` de PrusaSlicer, `.json` de Bambu Studio ou d'OrcaSlicer (on peut aussi le déposer dans la fenêtre). Les valeurs reprises du fichier, celles prises au profil de base et celles estimées sont marquées dans l'éditeur.

L'éditeur contrôle le profil à chaque modification : il ne s'enregistre pas avec une erreur. Une imprimante importée d'un trancheur doit voir ses gabarits de G-code **relus** (case « J'ai relu ») avant le premier export.

## Les plafonds

Le moteur ne dépasse jamais les plafonds du profil : vitesse de la machine, débit volumétrique du filament (selon la buse), vitesse de l'axe Z, vitesse de première couche, températures maximales. Une vitesse plafonnée est **comptée et signalée** dans les messages et visible au survol d'un boudin.

[← Catalogue et paramètres](catalogue.md) · [Sommaire](README.md) · [Préparation →](plate.md)
