---
id: R-026
titre: "Demander où enregistrer le G-code produit"
resume: "À chaque export, le G-code demande où l'enregistrer (dialogue natif au bureau, sélecteur du navigateur quand il existe), dans le dernier dossier utilisé."
statut: specifiee
jalon: v1.0
cree: 2026-11-23
maj: 2026-11-28
livree:
---

## But

Aujourd'hui, le G-code exporté part dans Téléchargements (bureau et web) : il faut ensuite le retrouver pour le copier sur la carte SD ou la clé. L'export demande où enregistrer le fichier, en partant du dernier dossier utilisé.

## Inclus

- Bureau : à chaque export (G-code ou paquet `.gcode.3mf`), dialogue natif « Enregistrer sous », nom proposé d'après le projet, ouvert dans le dernier dossier d'export (mémorisé sur le poste) ; écriture atomique (temporaire puis renommage).
- Web : sélecteur de fichier du navigateur quand il existe (`showSaveFilePicker`, Chrome et Edge) ; sinon, Téléchargements comme aujourd'hui.
- Annuler le dialogue n'exporte rien et ne dit rien d'alarmant ; une erreur d'écriture est affichée avec le nom du fichier.
- L'image PNG de la vue et l'export d'un profil suivent la même règle.

## Hors périmètre

- Dossier d'export fixe sans dialogue (non retenu le 28/11/2026).
- Envoi réseau à l'imprimante (R-013, écarté).

## Dépendances

Aucune (commandes du bureau de R-007).

## Critères d'acceptation

- Bureau : l'export ouvre le dialogue dans le dernier dossier utilisé ; le fichier écrit est celui du moteur, octet pour octet (test de la commande d'écriture).
- Web sans sélecteur : comportement actuel inchangé.
- `npm run check` et tests sans erreur.

## Vérifications de l'utilisateur

- Exporter un G-code sur une carte SD depuis l'application macOS, puis un second : le dialogue s'ouvre au même endroit.

## Source

Spécification écrite d'après les choix de l'utilisateur du 28/11/2026 (questions groupées), qui a demandé d'enchaîner le développement sans relecture séparée.
