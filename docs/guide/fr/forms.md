# Habiller un volume

Les **motifs** (rubrique Motifs du catalogue : maille, ondulations, écailles, gouttes, vermicelles, abat-jour) n'ont pas de forme à eux : ils habillent un volume, en suivant sa surface en une seule spirale.

## Donner une forme

- **Un volume STL ou 3MF** : le déposer dans la fenêtre ou l'ouvrir (⌘O). S'il n'y a pas encore de motif affiché, FabWeave en choisit un.
- **Une forme paramétrique** : dans la section **Forme à habiller**, régler la silhouette, la section (ronde, facettes, pétales, étoile, cannelée, fleur, dents, goutte), le nombre de côtés ou de lobes, la profondeur et la torsion, puis **Utiliser cette forme**.

La section affiche l'encombrement, la pente maximale de la paroi et la durée du tranchage. **Axe vertical** redresse un volume exporté couché. **Retirer** enlève la forme.

## Ce qu'un volume doit être

Le volume est tranché à chaque hauteur : il doit être fermé et, à chaque hauteur, d'un seul contour. Une anse, des branches ou des îles séparées sont refusées avec la hauteur fautive. Au-delà de 45° de pente, les tours d'une spirale ne se touchent plus : le motif l'annonce.

La forme est enregistrée dans le projet et dans le G-code exporté.

[← Messages](messages.md) · [Sommaire](README.md) · [Atelier →](workshop.md)
