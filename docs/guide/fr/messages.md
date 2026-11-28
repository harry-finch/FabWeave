# Messages

Le moteur explique tout ce qu'il fait d'inattendu ; rien n'est corrigé en silence. Les messages sont dans la section **Messages** (à droite) et, pour un paramètre, sous le paramètre lui-même.

| Gravité | Couleur | Effet |
| --- | --- | --- |
| Erreur | rouge | Rien n'est exporté. |
| Avertissement | orange | Exporté, mais à vérifier. |
| Information | regroupée | Adaptation attendue, comptée (vitesse plafonnée, points confondus ignorés…). |

## Les plus fréquents

- **Hors du volume d'impression** : la pièce sort du plateau ou dépasse la hauteur maximale ; la réduire ou la déplacer.
- **La buse heurte la matière** (garde-buse) : le parcours redescend sur ce qui est déjà imprimé ; les mouvements en cause sont surlignés dans la vue. Un frôlement est un avertissement.
- **Vitesse plafonnée** (première couche, machine, débit du filament, axe Z) : information, le parcours est imprimé plus lentement que demandé.
- **Buse non conseillée** : la buse montée ne fait pas partie de celles du modèle.
- **Porte-à-faux, pont long, largeur ou hauteur inhabituelle** : avertissements de qualité, l'impression peut échouer à cet endroit.
- **Modèle d'étalonnage** : le modèle change la température ou la rétraction du profil, dans des bornes fixes.
- **Erreur du script** : avec sa ligne et sa colonne dans le fichier `.weave` (l'Atelier les souligne).

La liste complète des codes est dans la [spécification du format](../../WEAVE_FORMAT.md#5-messages-du-moteur).

## Si le moteur s'arrête

Un bandeau le dit : les demandes en cours sont annulées et rien n'a été exporté. **Relancer le moteur** recharge le modèle et les profils.

[← Export](export.md) · [Sommaire](README.md) · [Habiller un volume →](forms.md)
