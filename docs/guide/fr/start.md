# Prise en main

## L'écran

- **À gauche** : le modèle (catalogue, description, buses conseillées) et ses **paramètres**.
- **Au centre** : la **vue 3D** du parcours de la buse, recalculée à chaque modification.
- **À droite** : la **machine** (imprimante, buse, filament), le **plateau** (placement, copies, adhésion), les **mesures** et les **messages** du moteur.
- **En haut** : le menu **Fichier**, le nom du projet, l'**Atelier**, les unités (mm ou pouces), la langue, le thème, l'aide (`?`) et le bouton **Exporter le G-code**.
- **En bas** : l'état du moteur et la durée du dernier calcul.

## Imprimer un premier modèle

1. Ouvrir le **catalogue** (en haut du panneau de gauche) et choisir un modèle, par exemple le *Vase à ondulations*.
2. Régler ses **paramètres** : le parcours se recalcule aussitôt. ↺ remet une valeur à celle du modèle.
3. Choisir l'**imprimante** et le **filament**, et la **buse** montée.
4. Lire les **messages** : une erreur (rouge) bloque l'export, un avertissement (orange) demande un coup d'œil.
5. **Exporter le G-code**, le copier sur la carte de l'imprimante (ou l'envoyer avec son logiciel habituel) et imprimer.

## La vue 3D

- Tourner : glisser ; déplacer : clic droit ou Maj + glisser ; zoom : molette ; **F** : cadrer.
- Le menu de couleur montre la hauteur, l'ordre d'impression, le type de mouvement, la vitesse obtenue, le débit, la largeur et la hauteur des boudins, ou le ventilateur.
- La barre de lecture fait parcourir l'impression à la buse ; le curseur vertical coupe la vue en Z.
- Survoler un boudin affiche son mouvement : vitesse demandée et obtenue, plafond appliqué, débit.
- L'icône d'image enregistre la vue en PNG.

## Raccourcis

| Touche | Action |
| --- | --- |
| `?` | Aide |
| `F` | Cadrer la vue |
| `⌘O` / `Ctrl+O` | Ouvrir un projet, un G-code de FabWeave, un modèle, un volume ou un profil |
| `⌘S` / `Ctrl+S` | Enregistrer le projet |
| `⇧⌘S` | Enregistrer le projet ailleurs |
| `⌘Z` / `⇧⌘Z` | Annuler / rétablir |

[← Installer](install.md) · [Sommaire](README.md) · [Catalogue et paramètres →](catalogue.md)
