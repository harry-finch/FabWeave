# ADR-0010 : Habiller un volume — formes et motifs

Status: Accepted (utilisateur, 28/11/2026, sur la base de l'essai du 29/10/2026)
Date: 2026-11-28

## Context

R-012 (v1.1) veut habiller un volume importé (STL, 3MF) ou une forme paramétrique d'un motif du catalogue (maille, ondulations, écailles, gouttes…) imprimé en une spirale continue, sans tranchage. L'essai du 29/10/2026 (branche `essai/habillage`) a montré qu'un volume coupé en tranches, un contour fermé par hauteur, donne une surface (u, z) qu'un script peut suivre.

## Decision

1. **Forme** (`form.rs`) : volume STL (binaire, texte) ou 3MF (maillage de `3D/3dmodel.model`, objets mis bout à bout, transformations de scène ignorées), redressé par un axe choisi (`x`, `y`, `z`, `-x`, `-y`, `-z`), centré et posé sur Z = 0, coupé en tranches de 0,5 mm ; chaque tranche doit donner **un seul contour fermé**, sinon refus nommant la hauteur (`form.several_contours`, `form.open_contour`). Contours rééchantillonnés (1 024 points), alignés d'une tranche à l'autre par courbure puis distance : `u` désigne le même méridien à toutes les hauteurs, torsion comprise. Forme paramétrique (silhouette `curve`, section, torsion de R-020 et R-023) par les mêmes tranches.
2. **Motif** : un `.weave` ordinaire avec `[meta] motif = true`, qui reçoit `form` (objet du script : `at(u, z, dn)`, `normal`, `perimeter`, `contour`, `length_at`, `z_at_length`, `height`, `max_overhang`…) ; sans forme, le calcul est refusé (`form.missing`). Pas de nouvelle version du format `.weave` : `motif` est un champ facultatif de `[meta]`.
3. **Suivre la surface** : `length_at` et `z_at_length` donnent la hauteur après une longueur parcourue le long de la paroi ; les motifs montent d'une hauteur de boudin par tour **le long de la surface**, si bien qu'une paroi penchée garde des tours jointifs. Le garde-buse (SAFE-03) contrôle le parcours obtenu comme tout autre.
4. **Projet** : la forme fait partie de la préparation (`Project.form`, version 2 du projet) : octets du volume en base64 et axe, ou forme paramétrique. Mêmes volume, motif, valeurs et profils → même G-code, octet pour octet.
5. **Frontière avec le tranchage** : une seule paroi, en spirale ou en motif ; ni remplissage du volume, ni couches pleines au-delà d'un fond, ni pièces à anses, branches ou îles (refusées).

## Alternatives considered

- **Tranchage complet** (périmètres, remplissage) : métier des trancheurs (R-016 écarté). Rejeté.
- **Motif comme type de fichier distinct** : doublerait l'outillage (lecture, contrôle, interface). Rejeté : un `.weave` avec un drapeau suffit.
- **Spirale en Z** (comme l'essai) : tours disjoints sur une paroi penchée. Remplacé par le suivi de la surface.

## Consequences

- Six motifs livrés dans `motifs/` (maille, ondulations, écailles, gouttes, vermicelles, abat-jour), calculés sur quatre familles de forme sans message bloquant (tests).
- La maille garde un pas de 0,8 mm par défaut : au-delà, sur des arêtes vives torsadées, ses tours voisins ne tombent plus en face et le garde-buse refuse le parcours.
- Un volume de 200 000 triangles est lu et tranché en ≈ 0,2 s en natif, ≈ 0,5 s dans le navigateur.
- Le G-code d'un motif embarque le volume (compressé) : il pèse d'autant plus lourd.
