# Atelier : code et nœuds

L'**Atelier** (bouton en haut) remplace le panneau du modèle par un éditeur. Ce que vous écrivez est un **brouillon**, calculé à chaque modification, affiché dans la vue et gardé sur le poste. Le catalogue le range sous la rubrique « Atelier ».

## Partir de quelque chose

- **Partir d'un modèle…** : copie un modèle du catalogue dans le brouillon. Un modèle écrit par l'éditeur de nœuds se rouvre en nœuds ; les autres en code.
- L'icône **Nouveau graphe** repart du vase de départ en nœuds.

## Éditeur de nœuds

Un graphe de nœuds reliés par des fils, qui écrit le `.weave` à votre place.

- **Ajouter un nœud** : palette par catégorie (entrées et paramètres, machine, calcul, logique, points, transformations, formes, remplissages, actions).
- Glisser un nœud par son titre ; glisser le fond pour se déplacer ; molette pour zoomer ; l'icône de cadrage montre tout le graphe.
- **Relier** : tirer d'une sortie (à droite d'un nœud) vers une entrée (à gauche) ; seules les entrées compatibles s'allument. Cliquer sur un fil le retire. Une entrée non reliée garde la valeur saisie dans le nœud.
- Les **actions** (imprimer, déplacer, vitesse, ventilateur, note, pause, boucle, condition) s'enchaînent par leurs fils bleus « suite », à partir de **Départ**.
- Une **boucle** (Répéter) ou une **modulation** donnent des valeurs (`i`, `t`, `x`, `y`, `z`) utilisables seulement à l'intérieur.
- Les **paramètres** (curseur, entier, case, choix, courbe, image) deviennent les curseurs du modèle, réglables sous l'éditeur.

Un graphe incomplet n'est pas calculé : le message dit quoi relier, et le nœud en cause est bordé de rouge.

## Éditeur de code

Le `.weave` complet : en-tête TOML puis script Rhai (voir [Écrire un modèle](writing-models.md)).

- Complétion (`Ctrl+Espace` ou en tapant) : fonctions de l'API, variables de `printer`, paramètres déclarés (`params.`).
- Les erreurs et avertissements du moteur sont soulignés à leur ligne ; le calcul repart dès qu'ils sont corrigés.
- Modifier à la main un code écrit par les nœuds **détache** le graphe : un bandeau le dit, et **Réécrire le code depuis le graphe** revient au graphe (en perdant les modifications à la main).

## Garder le résultat

- **Enregistrer** ajoute le brouillon à **Mes modèles** (même nom : mise à jour).
- L'icône de téléchargement **exporte le `.weave`**.

[← Habiller un volume](forms.md) · [Sommaire](README.md) · [Écrire un modèle →](writing-models.md)
