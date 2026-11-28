# Inventaire des fonctions

Périmètre fonctionnel de FabWeave, établi à partir de la conversation de recherche du 23/10/2026 (`docs/research/`, hors dépôt), de l'étude de fullcontrol.xyz (24/10/2026, voir plus bas) et des besoins d'un fablab. Chaque fonction a un identifiant stable, un jalon ([ROADMAP.md](../ROADMAP.md)) et un état.

États : **fait** · **en cours** · **prévu** · **à décider** · **hors périmètre**. *Ajout* = fonction absente de FullControl.

## Format de modèle `.weave` (FMT)

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| FMT-01 | Fichier texte : en-tête TOML, séparateur `---`, corps Rhai | v0.1 | fait |
| FMT-02 | `[meta]` : nom, catégorie, description, auteur, étiquettes, buse recommandée, `format` et `version` | v0.1 | fait |
| FMT-03 | Paramètres `float`, `int`, `bool` : libellé, unité, défaut, min, max, pas ; ordre du fichier conservé | v0.1 | fait |
| FMT-04 | Paramètre `choice` (liste de valeurs nommées) | v0.2 | fait |
| FMT-05 | `advanced = true` (« ▸ Avancé ») fait en v0.1 ; groupes de paramètres | v0.2 | en cours |
| FMT-06 | Libellés, descriptions et infobulles FR / EN (`label = { fr = "…", en = "…" }` ou chaîne simple) | v0.1 | fait |
| FMT-07 | `source` et `license` pour les modèles repris d'ailleurs (FullControl) | v0.1 | fait |
| FMT-08 | Erreurs de lecture et de script avec ligne et colonne, code stable | v0.1 | fait |
| FMT-09 | Spécification `docs/WEAVE_FORMAT.md` et prompt système pour IA `docs/PROMPT_MODELE_IA.md` | v0.1 / v0.2 | fait |
| FMT-10 | Versionnement et migration des anciens formats | v0.2 | prévu |
| FMT-11 | Paramètre `curve` (format version 2) : silhouette en points (bornes, nombre de points, raccord lisse ou droit), galerie de silhouettes nommées ; objet `Curve` dans le script (`at`, `points`, `max_z`…) ; éditeur à points dans le panneau Paramètres (R-020 ; éditeur non essayé dans un navigateur) | v0.7 | fait |
| FMT-12 | Paramètre `image` : dessin SVG ou PNG lu par le moteur (chemins, formes, transformations ; PNG 8 bits), contours fermés centrés à la taille voulue, objet `Drawing` ; `fill_lines` sur plusieurs contours (trous) ; champ de l'interface avec aperçu ; enregistré dans le projet (R-025 ; champ non essayé dans un navigateur) | v0.7 | fait |

## API du script (API)

Variables injectées : `params` (valeurs des curseurs), `printer` (diamètre de buse, hauteur de première couche, hauteur de couche conseillée), `PI`.

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| API-01 | `new_path()`, `print_to(x, y, z, w, h)`, `travel_to(x, y, z)` | v0.1 | fait |
| API-02 | `print_polar(r, θ, z, w, h)` (coordonnées cylindriques) | v0.1 | fait |
| API-03 | `set_speed_factor(f)`, `set_fan(%)` | v0.1 | fait |
| API-04 | Fonctions mathématiques identiques en natif et en WebAssembly (crate `libm`) | v0.1 | fait |
| API-05 | `bridge_to(x, y, z, w, h, flux)` : pont tendu, ventilateur forcé, facteur d'étirement | v0.2 | fait |
| API-06 | `warn(texte)` / `fail(texte)` : messages du modèle, texte par langue, ligne du script | v0.2 | fait |
| API-07 | `path.note(texte)`, `path.note_at(x, y, z, texte)` : annotations, affichées dans la vue 3D (VIEW-04) | v0.2 | fait |
| API-08 | Listes de points natives : `line`, `arc`, `circle`, `polygon`, `rectangle`, `zigzag`, `sine`, `spiral`, `helix` | v0.2 | fait |
| API-09 | Transformations natives : translation, rotation, miroir, répétition en Z, copie tournée, inversion de sens | v0.2 | fait |
| API-10 | `pts.modulate_z(f)`, `pts.modulate_r(cx, cy, f)` : déformation par une fonction du script | v0.2 | fait |
| API-11 | Subdivision (`pts.subdivide`, v0.2) ; tolérance de corde et fusion des points alignés (`pts.simplify`, v0.5) | v0.2 / v0.5 | fait |
| API-12 | Essuyage (`path.wipe`, rétraction répartie sur le retour), pause (`path.pause(texte)`, gabarit `pause` du profil, répétée par copie) : insertion d'objet, ruban de renfort | v0.3 | fait |
| API-13 | Remplissage natif d'un contour fermé en lignes parallèles reliées en zigzag (`fill_lines`, contour quelconque, retrait au bord) : fonds pleins, grilles | v0.2 | fait |
| API-14 | Remplissage en anneaux concentriques (`fill_rings`, décalage d'un contour vers l'intérieur, îlots, coutures alignées) | v0.3 | fait |
| API-15 | Extrusion à l'arrêt (`path.blob(volume, durée)` : goutte sans mouvement, débit plafonné), pour CAT-12 | v0.3 | fait |
| API-16 | `pts.slice(from, to)` ; `floor`, `round`, `ceiling` acceptent un entier | v0.2 | fait |
| API-18 | Réglages d'essai des modèles d'étalonnage (`[meta] calibration = true`) : décalage de température ±30 °C, longueur et vitesse de rétraction, saut en Z, bornés, signalés (ADR-0007) | v0.3 | fait |
| API-17 | Bruit de gradient 3D natif `noise(x, y, z)` (−1 à 1, motifs de taille ≈ 1, déterministe, sans couture sur un cylindre pris en 3D) : textures aléatoires continues | v0.3 | fait |
| API-19 | Effets de parcours natifs : `effect` (vagues, trame, colonnes, picots, grain, dentelle, gros boudin), `with_effect`, `print_effect` ; plage et transition ; 50 000 points + effet en 2,8 ms (R-021) | v0.7 | fait |
| API-20 | Formes natives : `section` (8 types), `twist_angle` (3 rythmes), `cage` (réglée par curseurs), `revolve` et `revolve_ring` (R-023) | v0.7 | fait |
| API-21 | Hauteur de couche variable selon la pente : `adaptive_layers`, option `layers` de `revolve` ; option de « Forme libre » (R-024) | v0.7 | fait |

## Moteur : physique et G-code (ENG)

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| ENG-01 | Bac à sable Rhai : limites d'opérations, de profondeur, de points ; aucun accès fichier ni réseau | v0.1 | fait |
| ENG-02 | Section du boudin (stade si W > H, rectangle sinon) × longueur 3D → volume → `E` selon le diamètre et le multiplicateur de débit | v0.1 | fait |
| ENG-03 | Extrusion relative (`M83`), réaffirmée par le moteur avec `G90` après le démarrage et après chaque pause (AUD-003, 02/11/2026) | v0.1 | fait |
| ENG-04 | Centrage automatique sur le plateau (origine au coin ou au centre) ; dépassement bloquant | v0.1 | fait |
| ENG-05 | Vitesse = vitesse nominale du filament × facteur du script ; première couche ralentie | v0.1 | fait |
| ENG-06 | Plafond de débit volumétrique (mm³/s) : vitesse réduite, segments comptés et signalés | v0.1 | fait |
| ENG-07 | Plafond de vitesse de l'axe Z (non planaire) : vitesse réduite, comptée et signalée | v0.1 | fait |
| ENG-08 | Ventilateur : coupé en première couche, valeur du filament, surcharge du script, forcé sur les ponts | v0.1 | fait |
| ENG-09 | Déplacements : rétraction, saut en Z, distance minimale de rétraction | v0.1 | fait |
| ENG-10 | Machine à états : `F`, `M106` émis seulement au changement ; points en double ignorés (comptés) | v0.1 | fait |
| ENG-11 | Gabarits de démarrage et de fin : expressions Rhai `{ … }` sur les variables de l'impression (ADR-0004) | v0.1 | fait |
| ENG-12 | Métadonnées en commentaire : temps estimé, filament (mm, cm³, g), type, buse, modèle d'imprimante | v0.1 | fait |
| ENG-13 | Dialectes : Marlin, Prusa Buddy, Klipper (accélérations `M204 P T` ou `M204 S`, couches `;LAYER_CHANGE` ou `SET_PRINT_STATS_INFO`, progression `M73 P R` pour tous) ; avance de pression par les gabarits (`M572`, `M900`, `SET_PRESSURE_ADVANCE`) | v0.3 | fait |
| ENG-14 | Vignettes intégrées au G-code (PNG / QOI, tailles du profil, format de PrusaSlicer ; bloc `THUMBNAIL_BLOCK` pour Bambu Lab) | v0.3 | fait |
| ENG-15 | Estimation du temps avec accélérations (trapèzes de vitesse, angles limités par le *jerk*, passes avant et arrière) ; avancée de la v0.4 pour la progression `M73` | v0.3 | fait |
| ENG-20 | Zones exclues du plateau (purge, pinces) : pièce refusée si un mouvement imprimé y passe (`path.excluded_zone`), zones hachurées sur le plateau | v0.3 | fait |
| ENG-16 | Mesures : nombre de points et de segments, longueur imprimée, déplacements, temps, filament, débit max, Z max, encombrement | v0.1 | fait |
| ENG-17 | Bambu Lab : paquet `.gcode.3mf` (G-code, MD5, `slice_info.config`, `model_settings.config`, `plate_1.json`, vignettes PNG) et G-code brut, tous deux pour la carte SD (ADR-0005, proposée) | v0.3 | fait, à valider sur la X1E |
| ENG-19 | Dialecte Bambu : en-tête `HEADER_BLOCK`, `M73 L` + `M991` à chaque couche (paliers de hauteur pour les parcours continus), progression `M73 P R` | v0.3 | fait, à valider sur la X1E |
| ENG-18 | Adhésion au plateau générée par le moteur : bordure (*brim*) autour de l'empreinte de la première couche (premier tour entier d'un vase en spirale ; extérieur seulement, boucles de la plus éloignée à la plus proche), ou radeau (*raft*) sous la pièce (base et contact pleins, intermédiaires espacés, écart de décollage) ; empreinte en grille et carte des distances, contours par carrés marchants ; emprise incluse dans le contrôle du volume ; le modèle peut seulement conseiller (`recommended_adhesion`) | v0.3 | fait |
| ENG-21 | Préparation de l'impression hors du modèle (`Setup`) : position, rotation, copies en grille pièce par pièce (écart ≥ rayon de dégagement de la tête, pièce ≤ hauteur libre sous le portique), rappelée en tête du G-code ; pièce hors plateau montrée, segments en cause surlignés, export refusé | v0.3 | fait |
| ENG-22 | Compensation du débit en porte-à-faux, `filament.overhang_flow` (profil filament v3), comptée et signalée (R-024) | v0.7 | fait |

## Profils imprimante et filament (PRF)

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| PRF-01 | Profil imprimante TOML : plateau, origine, buse, vitesses max, vitesse Z max, gabarits | v0.1 | fait |
| PRF-02 | Profil filament TOML : diamètre, débit, températures, refroidissement, rétraction, débit volumétrique max, vitesse nominale | v0.1 | fait |
| PRF-03 | Profils Prusa MK4S et Core One | v0.1 | fait |
| PRF-09 | Profils Bambu Lab A1 et P1S (gabarits de Bambu Studio traduits par l'import, sans morceau laissé de côté ; identifiants N2S et C12 du paquet) ; X1E : PRF-12 ; P1P, X1 Carbon, A1 mini non livrés (importables) | v0.3 | fait, non essayé sur machine |
| PRF-13 | Profil imprimante v2 : zones exclues, accélérations, cône, vignettes, nom par langue, dialecte contrôlé ; profil v1 lu sans changement (test sur le profil MK4S de la v0.2) | v0.3 | fait |
| PRF-14 | Profils Marlin générique (220 × 220) et Klipper générique (235 × 235) : purge le long du bord gauche en zone exclue, avance de pression si le filament la donne | v0.3 | fait |
| PRF-12 | Profil Bambu Lab X1E (gabarits de Bambu Studio 02.08 réécrits ; scan lidar retiré ; plaque `plate`) ; variables de gabarit `bed_type`, `max_volumetric_speed`, fonction `num()` | v0.3 | fait, à valider sur la X1E |
| PRF-04 | Bibliothèque de filaments : PLA, PETG (faits en v0.1), TPU, ASA, PETG-CF (abrasif) ; enceinte minimale attendue avant d'imprimer (`chamber_min`, préchauffe de la CORE One) | v0.3 | fait |
| PRF-05 | Cône de dégagement de la buse (angle, hauteur) : champs du profil, transmis au script (`printer.nozzle_cone_angle`, `_height`) ; valeurs des machines du fablab à mesurer | v0.3 | en cours |
| PRF-06 | Facteur d'étirement des ponts par filament (`bridge_flow`, multiplie le débit des ponts du modèle) | v0.3 | fait |
| PRF-07 | Édition, duplication, import / export des profils (filaments et imprimantes) dans l'application ; origine de chaque valeur ; profils livrés jamais écrasés | v0.3 | fait |
| PRF-08 | Plateau rond (`shape = "circle"`, delta), origine au centre ; dépassement radial ; dessiné rond | v0.3 | fait |
| PRF-10 | Import de profils filament et imprimante depuis PrusaSlicer (`.ini`), OrcaSlicer et Bambu Studio (`.json`) ; rapport des valeurs reprises, ignorées, manquantes ; gabarits traduits et « à relire » (export bloqué avant relecture) | v0.3 | fait, essayé sur des préréglages officiels reconstitués |
| PRF-11 | Sélecteur de buse à côté de l'imprimante (diamètres du profil ou libre, HF, abrasive) sans dupliquer le profil ; recalcul immédiat ; couches par buse (`layers.by_nozzle`, interpolées pour un diamètre libre et signalé), débit max par buse (`speed.by_nozzle` du filament) ; mémorisé par imprimante ; filament abrasif dans une buse qui ne l'est pas signalé | v0.3 | fait |

## Catalogue de modèles (CAT)

Les ports de FullControl (GPL-3.0) citent leur source dans `[meta]`. L'ordre dans chaque jalon est indicatif.

| Id | Modèle | Origine | Ce qu'il teste | Jalon | État |
| --- | --- | --- | --- | --- | --- |
| CAT-01 | Vase à ondulations (texture *ripple*) | FullControl « Ripple Texture Demo » | Spirale continue, largeur variable | v0.1 | fait |
| CAT-23 | *Ajout* : option « Fond » des vases (aucun, 1 ou 2 couches pleines sous la spirale, en lignes API-13 ou en anneaux API-14, au contour sans texture pour ne pas dépasser de la paroi), d'abord sur CAT-01, puis CAT-24 et CAT-25 | Fablab | Remplissage d'un contour, passage du fond à la spirale | v0.2 | fait |
| CAT-02 | Tamis micro-maillage (ponts tendus) | Recherche FabWeave | Déplacements, rétractions, ponts | v0.2 | fait |
| CAT-03 | Entretoise non planaire | FullControl « Nonplanar Spacer » | Z variable, plafond de vitesse Z | v0.2 | fait |
| CAT-04 | Ressort hélicoïdal non planaire : ressort-soufflet en spirale, plis en dents de scie, en anneaux ou en hélice | Recherche FabWeave | Z continu, oscillation radiale | v0.2 | fait |
| CAT-05 | Défi porte-à-faux | *d'après* FullControl « Overhang Challenge » (principe des arcs ; source non publiée) | Porte-à-faux extrêmes | v0.2 | fait |
| CAT-06 | Défi support par picots | *d'après* FullControl « Pin-Support Challenge » (source non publiée) | Picots verticaux, ponts | v0.2 | fait |
| CAT-07 | Abat-jour | FullControl « Lampshade » | Paroi fine texturée | v0.2 | fait |
| CAT-08 | Porte-savon en serpentin | *d'après* FullControl « Snake-Mode Soapdish » (source non publiée) | Tracé continu en serpentin | v0.2 | fait |
| CAT-09 | Treillis en polygones étoilés (sous-famille M1 ; M2 à M4 plus tard) | FullControl « Star-Polygon Lattice » | Treillis, croisements | v0.2 | fait |
| CAT-10 | Adaptateur hexagonal | FullControl « Hex Adapter » | Polygones, transitions | v0.2 | fait |
| CAT-11 | Moteur de motifs polaires (listes de l'original remplacées par branches, saut, rayon intérieur) | FullControl « Fractional Design Engine (Polar) » | Motifs polaires paramétriques | v0.2 | fait |
| CAT-12 | Impression par gouttes (tube de gouttes) | FullControl « Blob Printing » | Extrusion à l'arrêt, points isolés | v0.3 | fait |
| CAT-13 | Écrous et vis (vis et écrou à ailettes, tube fileté, M6 à M12, parois multiples) | FullControl « Nuts and Bolts » | Filetage en spirale continue, ailettes de Bézier | v0.3 | fait |
| CAT-14 | Support de téléphone multi-angle (mode fâché compris) | FullControl « AnyAngle Phone Stand » | Objet utilitaire complet | v0.3 | fait |
| CAT-15 | Test des 2 000 rétractions (longueur, vitesse ou saut en Z, cinq colonnes) | *d'après* FullControl « 2000-Retractions Test » (source non publiée) | Calibration de la rétraction (réglages d'essai, API-18) | v0.3 | fait |
| CAT-16 | Défi porte-à-faux plus (cercle, hexagone, carré, triangle ; 45 à 135° ; vers l'intérieur) | *d'après* FullControl « Overhang Challenge Plus » (source non publiée) | Porte-à-faux, variante | v0.3 | fait |
| CAT-17 | Défi glaçage libre | FullControl « Freeform Frosting Challenge » | Dépôt libre en 3D | v0.4 | prévu |
| CAT-18 | Renfort par ruban | FullControl « Tape-Reinforcement Research Demo » | Pause et insertion (API-12) | v0.4 | prévu |
| CAT-19 | Panier tressé | Recherche FabWeave | Variations de vitesse et de débit, décalage d'un demi-pas | v0.3 | fait |
| CAT-20 | Boîte à visser en mode vase (boîte et couvercle) | Recherche FabWeave | Extrusion large (W = 0,9 mm), filet sinusoïdal | v0.3 | fait |
| CAT-21 | Charnière souple monolithique | Recherche FabWeave | Lames continues sans couture | v0.4 | prévu |
| CAT-22 | *Ajout* : tour de température (réglages d'essai, API-18) et test de débit | Fablab | Calibration d'un nouveau filament | v0.3 | fait |
| CAT-24 | *Ajout* : photophore vermiculé (relief en vermicelles tiré d'un bruit, fond en anneaux) | Photo de l'utilisateur (28/10/2026) | Bruit 3D (API-17), paroi en spirale | v0.3 | fait |
| CAT-26 | *Ajout* : photophore à vermicelles (paroi fine en spirale d'où la buse sort au hasard en petites boucles, qui retombent dans le vide) | Photo de l'utilisateur (28/10/2026), seconde lecture | Excursions aléatoires reproductibles, affaissement voulu | v0.3 | fait |
| CAT-25 | *Ajout* : vase à écailles (polygone aux faces creusées, taille resserrée, écailles en quinconce) | Photo de l'utilisateur (28/10/2026) ; texture de FullControl « ripple texture » | Points à pas égal le long du contour, sortie selon la normale | v0.3 | fait |
| CAT-27 | *Ajout* : lampe à coussins (coussins empilés imprimés à l'envers en une spirale le long de la surface ; chaque tour appuyé sur le précédent, couture qui remonte par-dessus en quinconce, bombée sur les flancs ; ajours facultatifs sur les flancs presque droits ; dessus en pente ; descente sous chaque coussin ; porte-à-faux ralentis ; dégagement du cône de la buse vérifié) | Vidéo de l'utilisateur (29/10/2026) | Méridien par arcs, spirale non planaire en descente, augmentations et diminutions de la couture, appui de chaque point vérifié | v0.4 | fait |
| CAT-28 | Vase à silhouette libre ; silhouette facultative ajoutée au vase à ondulations, forme d'origine par défaut (R-020) | v0.7 | fait |
| CAT-29 | Vase à effets : sept effets, plage de hauteur, dentelle réglable (R-021) | v0.7 | fait |
| CAT-30 | Forme libre : silhouette, section, torsion, resserrement, cage de 3 × 6 points (R-023) | v0.7 | fait |
| CAT-31 | Rubrique Luminaires : suspension (toit percé E27 40 mm / E14 30 mm, cotes de l'utilisateur), rosace (trou du câble, lumières de vis), applique (platine à trous en serrure et collier, diffuseur emboîté), lampe à poser (pied tête en bas avec collier et encoche du câble, abat-jour emboîté) ; jeu d'emboîtement réglable (R-022) | v0.7 | fait |
| CAT-32 | Dessous de verre au logo (pause de changement de couleur), plaque ajourée (R-025) | v0.7 | fait |

## Visualisation (VIEW)

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| VIEW-01 | Vue 3D WebGL : orbite, déplacement, zoom centré sur le curseur, cadrer, vues standard | v0.1 | fait |
| VIEW-02 | Plateau dessiné (taille, origine, grille) | v0.1 | fait |
| VIEW-03 | Rendu en lignes, couleur par ordre d'impression ; déplacements affichables | v0.1 | fait |
| VIEW-04 | Annotations 3D du modèle (API-07), masquables (choix mémorisé), dans la langue de l'interface | v0.2 | fait |
| VIEW-05 | Vignettes du catalogue rendues par l'application (parcours aux valeurs par défaut, vue oblique, couleurs du thème ; échec du script marqué) | v0.2 | fait |
| VIEW-06 | Rendu volumétrique W × H : une instance par segment, section en stade construite dans le shader, fonds plats, éclairage simple ; bascule volume / lignes mémorisée | v0.4 | fait |
| VIEW-07 | Coloration : hauteur (dégradé neutre par défaut), ordre d'impression, type de mouvement, vitesse obtenue, débit, largeur, hauteur de couche, ventilateur ; rampe violette d'une seule teinte validée (contraste ≥ 2:1 au bout bas, deux thèmes) ; légende graduée ; choix mémorisé | v0.4 | fait |
| VIEW-08 | Avancement : curseur au mouvement près (pourcentage et temps rapportés à la durée estimée, Z de la buse), durée de chaque mouvement estimée par le moteur, lecture en 30 s, buse simulée au point courant ; coupe en Z (plan de coupe, boudins compris) ; déplacements affichables, mémorisé | v0.4 | fait |
| VIEW-09 | Inspection du segment survolé (à 8 px du pointeur, le plus près de la caméra) : surligné, fiche avec type et numéro du mouvement, boudin, vitesse obtenue et demandée, débit, ventilateur, Z, heure ; raison d'un plafonnement ; hors du volume signalé | v0.4 | fait |
| VIEW-10 | Export PNG de la vue telle qu'elle est (thème, avancement, coupe), sans les étiquettes, environ 3 000 px de large (8 192 au plus) | v0.4 | fait |

## Sécurité et qualité (SAFE)

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| SAFE-01 | Export refusé si le script échoue ou si la pièce sort du volume, sauts en Z compris (AUD-002, 02/11/2026) | v0.1 | fait |
| SAFE-02 | Plafonds du profil jamais dépassés : débit, vitesse Z (v0.1) ; températures de la buse et du plateau, gabarits compris (AUD-004, 02/11/2026 : annoncé « fait » sans plafond thermique jusque-là) | v0.1 | fait |
| SAFE-07 | Aucun texte du modèle ou des profils ne devient une commande : caractères de contrôle refusés à la lecture, une seule ligne à l'écriture (AUD-001) | v0.9 | fait |
| SAFE-03 | Garde-buse : carte de hauteur, bout de la buse, cône et tête ; heurts surlignés, comptés, export refusé ; frôlements signalés (ADR-0008, proposée) | v0.5 | fait |
| SAFE-04 | Segments trop courts / trop nombreux par seconde (planificateur), signalés | v0.5 | fait |
| SAFE-05 | Porte-à-faux, ponts trop longs, largeur et hauteur incohérentes avec la buse, première couche trop fine ou décollée, signalés | v0.5 | fait |
| SAFE-06 | Avertissement si la buse montée diffère de la buse recommandée par le modèle | v0.3 | fait |

## Interface et fichiers (UI)

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| UI-01 | Curseurs générés depuis l'en-tête, calcul en direct (le dernier gagne) | v0.1 | fait |
| UI-02 | Mesures et messages à droite, champ fautif souligné | v0.1 | fait |
| UI-03 | Export G-code nommé d'après le modèle, l'imprimante et le filament ; menu d'une ligne par format quand l'imprimante en a plusieurs (Bambu Lab : `.gcode.3mf` puis `.gcode`) | v0.1 / v0.3 | fait |
| UI-04 | Reprise du dernier modèle et des valeurs, FR / EN, thèmes ; annuler / rétablir (même champ fusionné, geste = une étape) | v0.1 | fait |
| UI-05 | Catalogue : catégories, recherche (nom, description, catégorie, étiquettes, sans accents), étiquettes, fiche du modèle (buses conseillées signalées si la buse diffère, auteur, source, licence) | v0.2 | fait |
| UI-06 | Ouvrir (`⌘O`) / glisser-déposer un `.weave` ; « Mes modèles » mémorisés sur le poste, retirables (« Annuler » dans le message) ; erreurs du script avec leur ligne | v0.2 | fait |
| UI-07 | Revenir aux valeurs par défaut du modèle : toutes, ou une par son ↺ | v0.1 | fait |
| UI-08 | Section « Plateau » : position, rotation, copies, écart, adhésion (conseil du modèle rappelé) ; buse sous l'imprimante ; segments hors plateau en rouge dans la vue | v0.3 | fait |
| UI-09 | Calcul au relâchement quand le premier calcul d'un geste dépasse 60 ms (barre d'état orange) | v0.1 | fait |
| UI-10 | Mesures et dimensions dans l'unité d'affichage (mm, pouces) | v0.1 | fait |
| UI-11 | Export toujours demandé : dialogue natif au bureau (dernier dossier mémorisé, écriture atomique des octets), sélecteur du navigateur quand il existe, sinon Téléchargements ; G-code, paquet, image, profil, bibliothèque (R-026) | v1.0 | fait |
| UI-12 | Moteur relançable après une panne (bandeau, demandes rejetées), synchronisations en file et export lié à l'état affiché ; CSP (aucun script en ligne, aucune connexion extérieure) ; huit scénarios Playwright dans la CI (R-010) | v1.0 | fait |
| UI-13 | Fenêtre À propos (menu Fichier, aide) : figure animée du vase ondulé (Hairline, jetons du thème), version, licence, crédits, liens (R-019) | v1.0 | fait |

## Bureau, outils et projets (DESK)

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| DESK-01 | `fabweave check | stats | export` (calcul aux valeurs par défaut et aux bornes, `--json` ; aux bornes, pièce hors plateau et `fail` du modèle tolérés ; `--set` garde en texte la valeur d'un `choice`) | v0.2 | fait |
| DESK-02 | Rechargement à chaud de `models/` et `profiles/` en développement (fichier modifié ou ajouté, même dans un nouveau dossier) | v0.2 | fait |
| DESK-03 | Application Tauri : macOS faite (v0.9-beta1) ; dialogues natifs Ouvrir / Enregistrer sous, ⌘S au même endroit, fichiers récents, dossier de modèles surveillé (17/11, non essayés) ; Windows et Linux construits par le workflow de publication (`release.yml`), jamais lancés ; liens `https://` ouverts dans le navigateur du système | v0.6 | en cours |
| DESK-04 | Projet `.fabweave.json` (menu Fichier, ⌘S, nom du projet), projet embarqué dans le G-code et le `.gcode.3mf` ; dépôt d'un projet ou d'un G-code de FabWeave rouvre la préparation (ADR-0009) ; interface non essayée dans un navigateur | v0.6 | en cours |
| DESK-05 | Envoi à l'imprimante (PrusaLink, OctoPrint, Moonraker) | — | non retenu (28/11/2026, R-013) |
| DESK-06 | Serveur MCP (stdio) : `fabweave mcp`, sept outils (catalogue, profils, spécification, modèle, vérification, image PNG, export), catalogue intégré au binaire ; [docs/MCP.md](MCP.md) (R-014) | v1.0 | fait |
| DESK-07 | CI : workflow « Contrôles » à chaque push et pull request sur main (tests, Clippy sans avertissement, WebAssembly, `npm run check`) ; builds de bureau manuels (R-009, AUD-011) ; tests de l'éditeur de nœuds, du guide et des fiches (`npm run test:nodes`) | v0.7 | fait |
| DESK-08 | Bibliothèque du poste : export et import (`fabweave.library`), bandeau si l'enregistrement échoue, données abîmées mises de côté ; modèles personnels : même nom = mise à jour annulable, sinon suffixe ; export CLI atomique (R-009 ; interface non essayée dans un navigateur) | v0.7 | fait |
| DESK-09 | Publication : un tag `v*` vérifie le numéro de version, construit DMG, NSIS, AppImage et .deb et les publie ensemble (brouillon publié quand les cinq paquets sont là ; pré-publication si le numéro a un tiret) ; installeurs non signés, marche à suivre dans les notes (R-011) | v1.0 | fait, jamais lancé |
| DESK-10 | Guide d'utilisation FR / EN (`docs/guide/`), mêmes pages et sections, liens et exemple vérifiés par un test ; ouvert depuis l'aide et À propos (R-011) | v1.0 | fait |
| DESK-11 | Fiches de validation : une par modèle et par motif (`docs/validation/`), même gabarit, tableau récapitulatif, vérifiées par un test (R-011) | v1.0 | fait, à remplir |

## Habiller un volume (FORM)

Essai du 29/10/2026 sur la branche `essai/habillage` ; jalon v1.1 ([ROADMAP.md](../ROADMAP.md)).

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| FORM-01 | Volume STL (binaire, texte) coupé en tranches ; un contour fermé par hauteur, sinon refus nommant la hauteur ; repère (u, z) aligné d'une tranche à l'autre, torsion comprise ; 200 000 triangles en ≈ 0,5 s dans le navigateur | v1.1 | fait |
| FORM-02 | Volume 3MF (maillage de `3D/3dmodel.model`) ; axe vertical au choix (`x`, `y`, `z`, `-x`, `-y`, `-z`) | v1.1 | fait |
| FORM-03 | Motif : `.weave` avec `[meta] motif = true` qui reçoit la forme (`form.at`, `normal`, `perimeter`, `contour`, `length_at`, `z_at_length`…) ; refusé sans forme ; forme enregistrée dans le projet (version 2) | v1.1 | fait |
| FORM-04 | Formes paramétriques (silhouette, section, torsion de R-020 et R-023) habillées par les mêmes motifs | v1.1 | fait |
| FORM-05 | Spirale le long de la surface (montée d'une hauteur de boudin le long de la paroi), dégagement vérifié par le garde-buse (SAFE-03) | v1.1 | fait |
| FORM-06 | Motifs : maille, ondulations, écailles, gouttes, vermicelles, abat-jour (`motifs/`) | v1.1 | fait |
| FORM-07 | Interface : volume déposé ou ouvert (⌘O), panneau « Forme à habiller » (mesures, axe, forme paramétrique, retirer), aperçu du volume dans la vue, motifs au catalogue | v1.1 | fait |
| FORM-08 | Options `--form`, `--axis`, `--form-param` de l'outil `fabweave` | v1.1 | fait |

## Atelier de formes (PLAY)

| Id | Fonction | Jalon | État |
| --- | --- | --- | --- |
| PLAY-01 | Atelier : éditeur de code (CodeMirror 6, TOML puis Rhai), brouillon calculé à chaque modification et mémorisé sur le poste, erreurs du moteur soulignées à leur ligne, « Enregistrer » dans Mes modèles, export `.weave` | v2 | fait |
| PLAY-02 | Complétion des fonctions de l'API, des variables de `printer` et des paramètres déclarés | v2 | fait |
| PLAY-03 | Éditeur de nœuds (programmation visuelle : paramètres, calcul, logique, boucles, points, transformations, formes natives, effets, remplissages, actions) qui écrit un `.weave` lisible ; graphe rangé dans le modèle (`# fabweave.graph`) et rouvert seulement s'il réécrit le texte à l'identique | v2 | fait |
| PLAY-04 | Tracés importés (SVG → parcours), texte | v2 | à décider |

---

## Référence : fullcontrol.xyz (étudié le 24/10/2026)

- **Bibliothèque** : 16 modèles en grille de vignettes 3D (liste `CAT` ci-dessus), chacun avec une infobulle ⓘ.
- **Fiche d'un modèle** (exemple « Nonplanar Spacer ») : titre ; à gauche *Design Parameters* (3 curseurs : vagues, épaisseur, diamètre du trou) et *Advanced Design Parameters* (rapport de diamètres, épaisseur de matière, rapport d'aspect du boudin, recouvrement %, facteur de contraction des vagues, quantité) ; bouton **Regenerate Design** ; au centre une vue 3D en lignes avec des **annotations** (« Start », « End », conseils comme « A pointy nozzle is best ») ; à droite *Visual Controls* (annotations, couleur : ordre d'impression, gradient en Z, aléatoire ; épaisseur des lignes, recentrer la vue) et *Printer Parameters* (imprimante : Generic, Prusa i3, Ender 3, Ultimaker 2+, Bambu Lab X1, changeur d'outils E3D T0–T3, CR-10 ; température buse et plateau, ventilateur %, débit matière %, vitesse %) ; **Download GCode** ; lien vers le code Python du modèle.
- **Limites relevées** : recalcul manuel (bouton), profils réduits à un nom de machine et quatre pourcentages, aucune mesure (temps, matière, débit), aucun contrôle de sécurité affiché.
- **Bibliothèque Python** (`FullControlXYZ/fullcontrol`, GPL-3.0) : les modèles sont des notebooks (`models/*.ipynb`), utiles comme source pour les ports.
