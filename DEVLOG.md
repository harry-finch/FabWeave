# Journal de développement

## 2026-10-24 — v0.0 : fondations

**Entrées.** Conversation de recherche avec Gemini du 23/10/2026 (`docs/research/2026-10-23-conversation-gemini-fabweave.md`, hors dépôt) : format `.weave` (TOML + Rhai), structure `WayPoint`, physique de l'extrusion, profils imprimante et filament, post-processeur G-code, modèles de départ. Étude de fullcontrol.xyz dans le navigateur (bibliothèque de 16 modèles, fiche « Nonplanar Spacer » : paramètres, avancés, annotations 3D, réglages imprimante, téléchargement). FabVents comme référence d'architecture et de documentation ; skill `fab-design-system` pour l'interface.

**Choix.**
- Interface Svelte 5 de la famille Fab au lieu de l'`egui` proposé par la recherche ; moteur Rust en WebAssembly dans un Web Worker, comme FabVents (ADR-0001).
- Format `.weave` repris de la recherche, avec en plus : fonctions mathématiques `libm` (même résultat en natif et en WebAssembly), bac à sable Rhai, fonctions natives pour les boucles lourdes, versionnement (ADR-0002).
- Vue 3D WebGL avec three.js, proposée (ADR-0003).
- Licence GPL-3.0-or-later, compatible avec FullControl (GPL-3.0) dont des modèles seront portés en citant la source.
- Le catalogue (v1) passe avant l'atelier de formes (v2), à la demande de l'utilisateur.
- Réponses de l'utilisateur : Prusa MK4S / Core One en v0.1 et Bambu Lab A1 / P1 / X1 en v0.3 ; vase à ondulations seul pour la v0.1 ; web d'abord, Tauri en v0.6 ; dépôt GitHub public.
- Bambu Lab : le G-code brut depuis la carte SD ignore l'AMS et les contrôles du firmware d'après les forums ; le format `.gcode.3mf` porte des sommes MD5 et des métadonnées de plaque (outil `bambox`). Étude au début de la v0.3, l'envoi réseau reste hors périmètre.

**Non fait.** Aucun code : la feuille de route attend sa validation.

## 2026-10-24 — v0.1, étapes 1 et 2 : squelette, format, moteur, premier G-code

v0.0 validée par l'utilisateur.

**Entrées.** Notebook `ripple_texture.ipynb` de FullControl (port du vase) ; profils « Original Prusa MK4S 0.4 nozzle », « Prusa CORE One 0.4 nozzle », « Generic PLA / PETG @PG, @PGIS, @COREONE » de PrusaSlicer (PrusaResearch 2.5.13).

**Choix.**
- Workspace `fabweave-core` + `fabweave-wasm`, Rhai 1.27 sans modules ni horloge, `toml` 0.9 (`preserve_order`), `libm`.
- En-tête lu par serde avec `deny_unknown_fields` et `Spanned` : toute faute est positionnée (ligne, colonne). Textes par langue dès la v0.1 (`{ fr, en }`), `advanced`, `help`.
- Script compilé une fois par modèle (`compile_with_scope`, variables strictes) ; `params` et `printer` déclarés non constants à la compilation pour que l'optimiseur ne fige pas leurs valeurs.
- API à arguments `Dynamic` : entiers et flottants acceptés partout (erreur fréquente des IA). Erreurs de l'API levées avec un code stable, retrouvé derrière les enveloppes de Rhai.
- Vitesse : `set_speed` (mm/s) en plus de `set_speed_factor` (le vase de FullControl impose 8 mm/s).
- Plan : premier point rejoint par un déplacement ; première couche = Z < Z minimal + hauteur de première couche (vase en spirale compris) ; plafonds appliqués dans l'ordre première couche, machine, débit, axe Z, le dernier qui réduit est retenu et compté.
- Gabarits des profils en expressions Rhai (ADR-0004) : les macros de PrusaSlicer (`M555` par zone, températures selon la matière, parcage) se réécrivent sans précalcul propre à une machine.
- Interface : kit copié tel quel, en-tête de barre simplifié (pas de projet avant la v0.6), catalogue et profils importés par `import.meta.glob` (rechargement à chaud de `models/` en développement), vue three.js en lignes (ADR-0003, proposée).

**Vérification.**
- 30 tests ; catalogue calculé sur MK4S et CORE One, en PLA et PETG, déterministe, aux bornes de chaque curseur.
- G-code du vase : 16 766 points, 55 min 46 s, 7,5 g ; relu par un analyseur indépendant (largeur déduite 1,00 mm, `E` et durée identiques) ; `M555 X108.32 Y84.361 W33.339 H37.351` conforme à la formule de PrusaSlicer.
- Mesures natives et WebAssembly : voir ADR-0002.
- Navigateur : calcul en direct, export, langues, thèmes, pouces, 1 100 px.

**Défauts trouvés et corrigés.**
- Banc d'essai : `i / n` entre entiers donnait 0 (division entière de Rhai) ; 49 999 points confondus étaient signalés en simple info. Désormais : parcours vide après fusion = erreur `path.empty`, plus d'un point sur dix confondu = avertissement ; piège documenté dans la spécification.
- Paramètres affichés par ordre alphabétique : `serde_json` triait les clés (`preserve_order` activé).
- Libellés trop longs pour la colonne de 100 px : libellés du vase raccourcis, règle de 16 caractères dans la spécification.

**Non fait.** Visualiseur de PrusaSlicer, impression ; annuler / rétablir ; logo.

**Validation (24/10/2026).** Spécification, mesures et premier G-code validés par l'utilisateur ; choix confirmés : `set_speed` en mm/s, libellés de 16 caractères au plus, gabarits en expressions Rhai (ADR-0004 acceptée), division entière de Rhai documentée et signalée ; parades de performance retenues (fonctions natives en v0.2, calcul au relâchement au-delà de ≈ 60 ms). **Vase à ondulations imprimé sur la CORE One : « ça marche très bien ».**

## 2026-10-24 — v0.1, étapes 3 à 5 : G-code complété, interface, planche de logos

**Choix.**
- Étape 3 : l'essentiel était en place ; tests ajoutés pour la machine à états (déplacement court sans rétraction, déplacement long avec rétraction et saut au-dessus du plus haut des deux Z, détente avant l'impression, ventilateur coupé en première couche puis du script puis du filament, température de croisière écrite une fois, `F` seulement au changement) et pour les gabarits de la CORE One (enceinte, attente, parcage). Consigne de ventilateur en entiers : 50 % → `M106 S128` (le calcul flottant donnait 127).
- Étape 4 : historique par instantanés du document (`edit(fn, mergeKey)`, fusion des modifications d'un même champ, `begin` / `end` pour un défilement de libellé), comme prescrit par la skill ; `NumField` ne borne plus aux bornes du modèle (règle de la skill : les limites métier sont signalées par le moteur) ; ↺ à côté du libellé d'une valeur modifiée (extension de `NumField` : `modified`, `onreset`, `resetHint`) ; calcul au relâchement si le premier calcul d'un geste dépasse 60 ms ; dimensions en mm ou en pouces ; listes d'imprimantes et de filaments lues par le moteur (`read_profile`), noms de filament par langue (`name = { fr, en }`).
- Libellés de paramètres : 14 caractères au plus (au lieu de 16), la colonne de 100 px accueillant aussi ⓘ et ↺ ; libellés du vase raccourcis (« Rayon de base », « Points/onde », « Pas vertical », « Surplus départ »).
- ADR-0003 acceptée : 200 195 segments rendus en 1,9 ms par image.
- Étape 5 : planche de 4 symboles × 4 couleurs générée par script (arcs exacts) ; deuxième passe pour la lisibilité à 16 px (traits de 9 à 10 unités, vides ≥ 5, spirale ramenée à 2,5 tours, vase à 3 couches).

**Vérification.** 33 tests ; navigateur : voir STATUS. La première mesure d'orbite (rAF) était faussée par le panneau masqué (bridage à 1 image/s) : mesure refaite en rendu synchrone.

**Logo (24/10/2026).** L'utilisateur écarte le premier tour et demande « deux cercles ondulés entrelacés » en bleu FabCAM (« les deux génèrent du G-code »). Deuxième tour : maillons, couronne tressée à 4 ondes, entrelacs à 3 ondes ; anneaux r(θ) = R + A·sin(nθ + φ), brin du dessous coupé net à 4,5–5 unités du brin du dessus, dessus-dessous alternés ; premières versions trop rasantes (coupes longues, effet « icône de chargement »), corrigées par des ondes plus marquées. **Retenu : entrelacs à 3 ondes.** Bleu `#58B5F5`, variante claire `#438ABA` ; ΔE 18 avec le bleu d'action, accepté (identité réservée au logo et au liseré). Favicons rendus directement à chaque taille.

**Jalon v0.1 validé par l'utilisateur (24/10/2026).** Skill `fab-design-system` complétée par une session annexe (identité de FabWeave, ↺ de `NumField`, libellés de 14 caractères, vue 3D WebGL) ; commitée dans FabWeave seulement, à la demande de l'utilisateur (la copie de FabVents reste à sa main).

## 2026-10-24 — v0.2, étape 1 : format et API

**Choix.**
- Paramètre `choice` (`options` en chaînes ou en `{ value, label }`) ; le script reçoit la chaîne ; interface : sélecteur à côté du libellé (2 options), pleine largeur (3), liste (plus).
- `warn(texte)` et `fail(texte)` : texte libre de l'auteur, chaîne ou `#{ fr, en }`, porté par le champ `text` des messages (codes `model.warning`, `model.failure`), avec la ligne du script.
- `path.note` / `note_at` (50 au plus) ; `bridge_to` et `bridge_points` (débit 0 à 2, ventilateur des ponts du filament).
- Listes de points natives sur le modèle des fonctions géométriques de FullControl (`circleXY`, `arcXY`, `helixZ`, `move` avec copies) pour porter ses modèles presque ligne à ligne ; angles en radians comme `sin` et `print_polar`. Les méthodes du parcours s'appellent `print_points` / `bridge_points` : `print` est réservé par Rhai.
- Mesures : `helix()` ≈ 70 × plus rapide qu'une boucle de script ; `modulate_r()` limité par les rappels du script (ADR-0002).

**Vérification.** 41 tests, dont l'exemple de la spécification exécuté tel quel ; l'exemple a été corrigé à la relecture (grille carrée qui débordait d'un anneau rond : tamis carré à fils ancrés sur le cadre).

**Non fait.** Affichage des annotations dans la vue 3D (étape 3) ; vérification de `choice` dans le navigateur (aucun modèle ne l'utilise encore).

## 2026-10-24 — v0.2, étape 2 : CLI, prompt pour IA, essai de génération

**Choix.**
- `fabweave-cli` (binaire `fabweave`) sans dépendance de lecture d'arguments : `check` calcule aux valeurs par défaut puis aux bornes de chaque paramètre (pièce trop grande aux bornes tolérée), explique les codes fréquents, sort en 1 s'il reste une erreur ; `stats`, `export`, `--json` ; profils MK4S et PLA embarqués par défaut.
- `docs/PROMPT_MODELE_IA.md` : prompt système autonome (format, API, pièges, règles d'impression, deux modèles complets, liste de vérification) ; ses exemples sont exécutés par les tests.
- `print_points` / `bridge_points` sautent un premier point confondu avec la position courante (`travel_to(pts)` puis `print_points(pts)` ne crée plus de point en double).

**Essai.** Trois agents (Sonnet), avec le seul prompt, sans terminal : abat-jour à côtes torsadées, ressort non planaire, panier tressé avec fond au choix (`choice`). **Trois sur trois valides au premier essai** (`fabweave check`). Constats : l'abat-jour et le panier sont plausibles (warn de porte-à-faux, deux fonds) ; le ressort est valide mais n'est pas un ressort (montée de 0,3 mm par tour : 1,7 mm de haut) : `check` vérifie la cohérence, pas l'intention. Prompt complété d'après leurs questions et un essai dans le moteur : « chaque passage s'appuie sur le précédent ; une pièce haute = beaucoup de tours », `z` = dessus du boudin, `0..=n`, réaffectation, fermetures, et le piège des `fn` qui ne voient ni `params` ni `printer`. Les trois modèles sont gardés en fixtures de test.

## 2026-10-27 — v0.2, étape 3 : interface du catalogue

**Choix.**
- Catalogue en sélecteur riche (`CatalogPicker`, `Popover` du kit) au lieu de la liste déroulante : vignette et nom du modèle affiché ; panneau avec recherche (tous les mots, sans accents, dans le nom, la description, la catégorie, les étiquettes et le nom de fichier), groupes par catégorie puis « Mes modèles ».
- Vignettes rendues par l'application : `Engine.thumbnail` calcule le modèle aux valeurs par défaut sur un poste séparé (le modèle courant reste chargé) et rend au plus 6 000 points ; dessin Canvas 2D en vue oblique, dégradé `--path-low` → `--path-high` en huit tranches de Z. Traits fins et semi-transparents : à 44 px, des traits opaques saturaient la silhouette en blanc ; le recouvrement des tours donne maintenant le relief. Calcul une à une, sans doublon (un appel pendant le calcul relance un tour), recalculées au changement de thème.
- Modèles de l'utilisateur : `⌘O`, menu du catalogue, ou dépôt n'importe où dans la fenêtre (voile pointillé) ; texte complet mémorisé sur le poste, identifiant tiré du nom de fichier (redéposer le même fichier le remplace et le relit). Retrait sans confirmation, avec « Annuler » dans le message (règle de la skill) ; les messages passagers acceptent désormais une action.
- Fiche du modèle : étiquettes, buses conseillées (en orange si la buse de l'imprimante n'en fait pas partie), fichier d'origine pour « Mes modèles ».
- Annotations (`path.note`) : pastille et point dans la vue 3D, bouton pour les masquer (mémorisé), texte dans la langue de l'interface. Vase à ondulations annoté (départ, fin de la spirale).

**Vérification.** 45 tests, clippy et `npm run check` sans erreur. Navigateur : voir STATUS.

**Défauts trouvés et corrigés.** Vignettes jamais calculées avant la première ouverture du catalogue (l'effet partait avant le chargement du profil imprimante) ; annotations restées en français après le passage en anglais (rendu seulement au calcul suivant) ; modèle dont le script échoue affiché avec une vignette vide sans marque.

**Non fait.** Fiche avec temps et matière estimés pour chaque modèle du catalogue (le temps et la matière du modèle affiché sont dans « Mesures ») ; vérifié avec un seul modèle livré : catégories multiples à revoir à l'étape 4.

## 2026-10-27 — v0.2, étape 4 : catalogue de départ

Étape 3 validée par l'utilisateur.

**Entrées.** Notebooks de FullControl (dépôt `FullControlXYZ/fullcontrol`, dossier `models/`) : entretoise non planaire, adaptateur hexagonal, treillis en polygones étoilés, moteur de motifs polaires, impression par gouttes ; abat-jour (gist de FullControl). Le défi porte-à-faux, le défi des picots et le porte-savon en serpentin ne sont publiés que dans l'application web de FullControl : seul le principe du porte-à-faux (arcs concentriques qui s'accrochent les uns aux autres, repris par ArcOverhangs) est documenté ; ces trois modèles sont écrits pour FabWeave « d'après » FullControl, sans prétendre au port.

**Choix.**
- API-13 `contour.fill_lines(spacing, angle[, inset])` (module `fill.rs`) : lignes de balayage dans le repère tourné, intervalles par règle pair-impair (contour quelconque), retrait mesuré perpendiculairement au bord rencontré (plafonné pour un bord presque parallèle), chaînage en zigzag tant que le lien est court (3 × écart) et ne coupe aucun bord ; résultat en tableau de chaînes, que le script rejoint par des déplacements. Anneaux concentriques reportés (API-14, v0.3) : un décalage de polygone non convexe sûr demande une bibliothèque ou un travail à part.
- `pts.slice(from, to)` : sans elle, `a + b` répétait un point (« points confondus ignorés » dans les messages). `floor`, `round`, `ceiling` acceptent un entier : l'écriture `floor(200 / n)` (division entière voulue) échouait ; piège rencontré deux fois en écrivant le catalogue.
- Fond du vase à ondulations (CAT-23) : contour de la couche j = tour (j − nb) de la formule de la spirale, ce qui continue le tissage ; dernière couche : remplissage puis contour, qui s'achève au point de départ de la spirale (aucune couture, aucun déplacement) ; sur le fond, la hauteur du boudin du premier tour part de 0,1 × et grandit avec l'écart réel. Vitesse nominale du filament pour le fond (à la vitesse du vase, 4 mm/s, une couche prenait 9 min). Défaut : « Aucun », comme l'original imprimé et validé.
- `fabweave check` et le test du catalogue tolèrent un `fail` du modèle **aux bornes** (combinaison impossible avec les autres valeurs par défaut : trou de 40 mm dans un hexagone de 16) ; jamais aux valeurs par défaut. `--set` garde en texte la valeur d'un `choice`.
- Ressort (CAT-04) : la proposition de la recherche (hélice de 4,5 mm de pas, en l'air) n'est pas imprimable ; remplacée par un ressort-soufflet en spirale continue, plis en dents de scie (pente constante, avertissement au-delà de 50°), en anneaux ou en hélice.
- Abat-jour : la cellule entre deux branches est symétrique ; elle est évaluée directement (même résultat que la réflexion de l'original) puis copiée en rotation en natif : 50 évaluations de script par couche au lieu de 300, 232 000 points en 80 ms en natif, 170 ms dans le navigateur.
- Motifs polaires : les listes d'angles et de rayons de l'original deviennent branches, rayon intérieur (négatif : double étoile) et saut (polygones étoilés) ; treillis : sous-famille M1 seulement.
- Picots verticaux extrudés par tronçons de 1 mm, tous les picots à chaque passage, pour que le bloc de chauffe ne redescende jamais près d'un picot déjà haut (pas encore de garde-buse, v0.5).
- Porte-savon : serpentin = `fill_lines` sur une ellipse ; une couche sur deux à l'envers, donc aucun déplacement sur toute la pièce ; épaisseur de couche variable (non planaire) pour creuser le dessus.
- Rubriques : Défis d'impression, Grilles et treillis, Maison, Mécanique, Motifs, Vases et luminaires.
- Développement : Vite ne surveillait que `ui/` ; un `.weave` ajouté dans un nouveau dossier de `models/` n'apparaissait qu'au redémarrage. `models/` et `profiles/` ajoutés à la surveillance.

**Vérification.** 51 tests (dont 5 sur le remplissage et un sur l'API au niveau du script ; tous les blocs `rhai` de la spécification sont désormais exécutés) ; chaque modèle passe `fabweave check` et le test du catalogue (MK4S et CORE One, PLA et PETG, bornes). Navigateur : les onze modèles et leurs vignettes, fond du vase vu de dessous.

**Défauts trouvés et corrigés.** Point du fond confondu avec le premier de la spirale ; déplacement inutile au premier picot de chaque passage ; avertissement du porte-savon déclenché aux valeurs par défaut (nombre de couches désormais calculé sur la hauteur moyenne) ; annotations trop longues pour la vue.

**Non fait.** Impression par gouttes (CAT-12, extrusion à l'arrêt : API-15, v0.3) ; anneaux concentriques (API-14) ; sous-familles M2 à M4 du treillis ; impressions de validation.

**Validation (27/10/2026).** Étape 4 et jalon v0.2 validés par l'utilisateur : trois modèles du catalogue imprimés, « bien passés ». Pour la v0.3, le fablab dispose d'une **Bambu Lab X1E**, alimentée par la carte SD.

## 2026-10-27 — v0.3, étape 1 : Bambu Lab X1E par la carte SD

**Entrées.** Profils de Bambu Studio (`bambulab/BambuStudio`, `resources/profiles/BBL/machine` : « Bambu Lab X1E 0.4 nozzle », gabarits de démarrage du 31/10/2025, de fin du 02/04/2024, de changement de couche) ; outil `bambox` (estampo, MIT) pour la structure du paquet `.gcode.3mf` et les marqueurs que le firmware attend ; retours d'utilisateurs (export « fichier tranché de la plaque » lu depuis la carte SD).

**Choix** (ADR-0005, proposée).
- Dialecte Bambu : en-tête `HEADER_BLOCK` en tête de fichier, `M73 L` + `M991` à chaque couche, progression `M73 P R`. Une « couche » = palier de hauteur atteinte (dépassement d'une hauteur de couche du profil), seule définition qui tienne pour les spirales et le non planaire. Le plan garde désormais la durée de chaque mouvement.
- Paquet `.gcode.3mf` écrit par le moteur (module `package.rs`) : ZIP déterministe (date fixe), CRC-32 et PNG écrits à la main, `md-5` et `miniz_oxide` en dépendances (Rust pur) ; vignettes 512 et 128 px du parcours, fond transparent. Sans `project_settings.config` (544 clés chez `bambox`) : l'essai dira s'il faut l'ajouter.
- Identifiant de la X1E : `C13` (profil de Bambu Studio) et non `BL-P003` (table de `bambox`, non confirmée).
- Profil X1E : 645 lignes de gabarit converties par script (variables) puis blocs `{if}…{endif}` réécrits à la main en expressions Rhai ; chaînes multi-lignes entre accents graves, profil en chaînes TOML littérales `'''`. Nouvelle fonction de gabarit `num()` et variables `bed_type`, `max_volumetric_speed`. Retirés : scan lidar de la première couche et détection d'impression dans le vide (fausses alertes sur un parcours non planaire). Conservés tels quels : purge à 290 °C, refroidissement de l'enceinte pour le PLA et le PETG, nivellement limité à la zone de la première couche, abaissement de 0,04 mm sur plaque texturée, calibrations conditionnées par le firmware (`M1002 judge_flag`).
- Interface : l'export devient un menu d'une ligne par format (règle de la skill, repris de FabVents) quand l'imprimante en propose plusieurs ; sur les Prusa, le bouton reste simple.

**Vérification.** 55 tests (paquet relu : CRC, MD5, métadonnées, vignette ; G-code de la X1E : en-tête, autant de `M73 L` que de couches annoncées, gabarits rendus sans macro restante) ; le catalogue entier passe sur la X1E. Paquet relu indépendamment par `zipfile` de Python (CRC et MD5 justes). Navigateur : menu d'export sur la X1E, les deux fichiers produits (téléchargements interceptés, rien d'écrit sur le poste), bouton simple sur la MK4S.

**Défauts trouvés et corrigés.** Infobulle du bouton qui masquait le menu ; volume de filament de l'en-tête écrit en mm³ sous une étiquette en cm³ (d'après un souvenir non vérifié du format de Bambu Studio : corrigé en cm³). En nettoyant après les essais du catalogue, le fond du vase était resté sur « 2 couches » dans le navigateur de l'utilisateur : remis sur « Aucun ».

**Non fait.** Essai sur la machine (⏸) ; zone de purge à l'avant du plateau non protégée par le moteur (Y < 15 mm, atteinte seulement par une pièce de plus de 226 mm de profondeur ; zones exclues à l'étape 2) ; profils A1, P1, X1.

**Suite (27/10/2026).** Essai sur la X1E reporté par l'utilisateur, non bloquant : il se fera avec l'impression de validation de l'étape 6.

## 2026-10-27 — v0.3, étape 2 : profils complets et dialectes

**Entrées.** Profils PrusaSlicer (PrusaResearch 2.5.13) : vignettes `16x16/QOI, 313x173/QOI, 480x240/QOI, 380x285/PNG` de la MK4S et de la CORE One, accélérations des profils 0.20mm STRUCTURAL (parois extérieures 1 500 mm/s², première couche 500, déplacements 4 000 / 7 000), jerk 8 / 10. Bambu Studio (X1E) : `bed_exclude_area` (coin avant gauche 18 × 28 mm), jerk 9, déplacements plafonnés à 9 000 mm/s², parois extérieures 5 000. Spécification QOI (qoiformat.org) ; documentation de Klipper (`SET_PRINT_STATS_INFO`, `SET_PRESSURE_ADVANCE`, `M73`).

**Choix.**
- Profil imprimante **v2**, champs ajoutés tous facultatifs : un profil v1 se lit tel quel (la « migration » n'a rien à changer), et un lecteur v1 refuse un profil v2 sur son numéro de version plutôt que sur un champ inconnu. Profil MK4S de la v0.2 gardé comme fixture de lecture. `firmware` devient une énumération (nom inconnu refusé) ; `name` accepte une table par langue.
- **Zones exclues** (`[bed] exclude`) : erreur `path.excluded_zone` (export bloqué) si un mouvement imprimé y passe (Liang–Barsky, bords tolérés) ; nom de la zone par langue porté par le message (nouveau champ `name` des messages). « Ligne de purge hors pièce » réglée ainsi : chaque gabarit purge dans une zone déclarée exclue (bord gauche pour Marlin et Klipper, bande avant Y < 13 mm et coin de Bambu Studio pour la X1E ; les Prusa purgent hors plateau, Y < 0). Zones hachurées sur le plateau de la vue 3D (jeton `--view-bed-exclude`).
- **Temps avec accélérations** (ENG-15, avancé de la v0.4 parce que la progression `M73 R` en dépend) : trapèze de vitesse par mouvement, vitesse de passage d'un angle limitée par le jerk (écart des vecteurs vitesse, modèle de Marlin), passes arrière puis avant ; un déplacement rétracté part et finit à l'arrêt. Sans accélérations dans le profil, estimation inchangée.
- **Dialectes** : progression `M73 P R` pour tous, écrite quand le pourcentage ou les minutes changent ; couches `;LAYER_CHANGE` / `;Z:` / `;HEIGHT:` (Prusa, Marlin), `SET_PRINT_STATS_INFO` (Klipper), `M73 L` / `M991` (Bambu). Accélérations : `M204 P T` (Prusa, Marlin), `M204 S` réécrit à chaque passage impression ↔ déplacement (Klipper, Bambu). L'avance de pression reste dans les gabarits, un par dialecte.
- **Vignettes** (`[gcode] thumbnails`, syntaxe de PrusaSlicer) : rendu oblique du module `image.rs` (sorti de `package.rs`) à toute taille, encodeurs PNG et QOI et base64 écrits à la main (pas de dépendance) ; bloc `THUMBNAIL_BLOCK` de Bambu Studio pour la X1E.
- **Cône de la buse** : champs `cone_angle` (pente maximale depuis l'horizontale) et `cone_height`, transmis au script (`printer.nozzle_cone_angle`, 0 si inconnu). Aucune valeur mise dans les profils livrés : les fabricants ne la publient pas, elle est à mesurer.
- Profils **Marlin générique 220 × 220** (démarrage des profils Cura de l'Ender-3) et **Klipper générique 235 × 235** (gabarit explicite, appel d'une macro `PRINT_START` indiqué en commentaire) ; Bambu Lab A1, P1, X1 laissés de côté (pas de machine pour les essayer).

**Vérification.** 65 tests (lecture du profil v1, contrôles du format v2, aller-retour QOI avec un décodeur écrit d'après la spécification, base64 de la RFC 4648, trapèzes et angles, zones exclues, progression de 0 à 100 sur quatre dialectes, couches et accélérations par dialecte, vignettes) ; le catalogue entier passe sur les cinq imprimantes. Vignettes d'un G-code de la MK4S relues par un décodeur Python indépendant (QOI et PNG, longueurs annoncées justes) et regardées. Navigateur : noms des profils en FR et EN, zones de la X1E hachurées, modèle d'essai traversant la bande de purge refusé avec le nom de la zone en FR et EN, export désactivé ; état remis (MK4S, vase, français) et modèle d'essai supprimé.

**Défauts trouvés et corrigés.** Hachures mal coupées sur un côté de la zone ; message « 1 segments » (compte retiré du texte).

**Non fait.** Valeurs du cône des machines du fablab ; temps estimé comparé à PrusaSlicer (critère ± 15 %) ; vignettes vues sur l'écran d'une Prusa ; profils A1, P1, X1.

## 2026-10-27 — v0.3, étape 3 : buse, placement, adhésion

**Entrées.** PrusaSlicer (PrusaResearch 2.5.13) : buses de la MK4S et de la CORE One (0,25 à 0,8 mm, HF 0,4 à 0,8), hauteur de couche du profil d'impression par défaut de chaque buse, débit maximal des filaments génériques par buse (`@PG 0.6 / 0.8`, `@COREONE HF0.4` à `HF0.8`), dégagement de la tête (`extruder_clearance_radius` / `_height` : 45 / 13 mm MK4S, 75 / 33 mm CORE One). Bambu Studio : buses 0,2 à 0,8 de la X1E et leurs profils « Standard », dégagement 57 / 34 mm. Transformée de distance exacte de Felzenszwalb et Huttenlocher ; carrés marchants ; Douglas–Peucker.

**Choix.**
- **Préparation hors du modèle** (`setup.rs`) : buse, placement, adhésion forment un `Setup` choisi par l'utilisateur, envoyé au moteur à part du modèle et des profils, contrôlé sans correction (`setup.out_of_range`), rappelé en tête du G-code. Le `.weave` n'en sait que `printer.*`, qui suit la buse montée ; il peut seulement conseiller une adhésion (`recommended_adhesion`).
- **Buse** : profils « effectifs » dérivés des profils livrés, jamais modifiés. Couches par buse (`layers.by_nozzle`) ; diamètre libre : interpolation entre les buses connues, dite (`nozzle.custom`). Débit maximal du filament par buse (`speed.by_nozzle`, l'entrée la plus précise l'emporte). Filament abrasif dans une buse qui ne l'est pas : avertissement. Choix mémorisé par imprimante dans le document (donc annulable).
- **Copies** pièce par pièce, seule façon générale pour des parcours continus ou non planaires (impossible de les entrelacer couche par couche) : écart d'au moins le rayon de dégagement de la tête (par défaut égal), pièce pas plus haute que l'espace libre sous le portique, sinon erreur. Grille en serpentin. Le compteur de couches du firmware repart du plateau à chaque copie, sauf pour la première pièce posée à la hauteur de la bordure (défaut trouvé par un test : une couche comptée deux fois).
- **Bordure et radeau** (`adhesion.rs`) sans bibliothèque de polygones : empreinte de la première couche tracée en grille (0,1 mm, agrandie au-delà de 2 millions de cellules), trous bouchés par remplissage depuis le bord (bordure à l'extérieur seulement, radeau plein), carte des distances exacte, contours par carrés marchants, simplifiés à 0,01 mm. Bordure de la boucle la plus éloignée à la plus proche ; radeau rempli par `fill_lines` (base et contact pleins, intermédiaires à 2 mm, sens alterné), pièce rehaussée de l'épaisseur et de l'écart de décollage. Ajoutés avant le placement : leur emprise compte dans les contrôles du plateau et des zones.
- **Placement** : centre de l'encombrement au point choisi. Une pièce hors plateau (ou dans une zone exclue) n'est plus escamotée : le plan est calculé, les segments en cause marqués et dessinés en rouge (jeton `--danger`), l'export reste refusé. Plateau rond (`shape = "circle"`), dépassement radial, dessiné rond.
- **Interface** : buse sous l'imprimante (liste du profil + « Autre… », HF et abrasive quand l'imprimante les propose), couches et débit maximal sous le filament ; section « 4 Plateau » : position, rotation, copies, écart (souligné sous le dégagement), adhésion en sélecteur segmenté avec ses réglages, conseil du modèle rappelé. `.metrics` et `.note` passés dans `app.css` (partagés). Ligne de commande : `--nozzle`, `--high-flow`, `--rotate`, `--copies NxM`, `--at x,y`, `--brim`, `--raft`.

**Vérification.** 77 tests (transformée de distance comparée à la force brute, bordure à la bonne distance d'un anneau et fermée, deux îlots séparés ou réunis, radeau couvrant l'empreinte plus son débord, simplification ; buse effective, rotation, copies et leurs refus, radeau qui rehausse, bordure en tête, valeurs refusées et non bridées ; placement demandé, plateau rond ; couches par copie et rappel de la préparation dans le G-code ; chaque modèle du catalogue avec bordure et avec radeau). Ligne de commande : `M862.1 P0.6 A0 F1` pour une buse 0,6 HF. Navigateur : buse 0,6 → couches de 0,25 mm, HF → 28 mm³/s, choix mémorisé pour la MK4S, ⌘Z ; deux copies du vase refusées (40 mm > 13 mm sous le portique de la MK4S), export désactivé ; bordure qui épouse les ondulations, radeau sous la pièce ; pièce poussée hors du plateau surlignée en rouge ; thème clair ; état remis à l'identique par annulation.

**Défauts trouvés et corrigés.** Couche de la bordure comptée deux fois au début de la première copie ; mesures de la buse d'abord placées avant le filament dont elles dépendent.

**Non fait.** Placement à la souris dans la vue (valeurs numériques seulement) ; ordre des copies selon la forme de la tête ; bordure intérieure (dans les trous) ; aucun modèle du catalogue ne conseille encore d'adhésion ; impressions d'essai de la bordure et du radeau.

## 2026-10-27 — v0.3, étape 4 : édition et import des profils

Étape 3 validée par l'utilisateur.

**Entrées.** `PrusaResearch.ini` de PrusaSlicer (prusa3d/PrusaSlicer-settings-prusa-fff) : préréglages « Original Prusa MK4S 0.4 nozzle », « Generic PLA @PG », « 0.20mm SPEED @MK4S 0.4 », aplatis comme le fait « Exporter la configuration ». Bambu Studio (`resources/profiles/BBL`) : `fdm_machine_common`, `fdm_bbl_3dp_001_common`, « Bambu Lab X1E 0.4 nozzle », `fdm_filament_common`, `fdm_filament_pla` (noms des clés, valeurs `nil`, listes par extrudeur, `bed_exclude_area` en plusieurs rectangles). Fichiers d'essai reconstitués dans `crates/fabweave-core/tests/fixtures/import/`, sources citées.

**Choix** (ADR-0006, proposée).
- Module `import.rs` (moteur pur) : `.ini` à plat ou en paquet (héritage multiple résolu dans le fichier, préréglages abstraits `*…*` ignorés), `.json` de Bambu Studio et d'OrcaSlicer ; un profil par préréglage. Chaque profil part d'un **profil livré de base** (même firmware, même matière, le profil choisi d'abord) ; ce qui est propre à une machine ou à un filament est laissé vide plutôt que repris. Rapport : valeurs reprises (clé, valeur), absentes (base, vide, estimée), clés ignorées, gabarits sans équivalent, parent `inherits` absent. Pour un export à plat, les clés ignorées sont comptées une fois, sur l'imprimante.
- **Traduction des gabarits** : lexique et analyseur des expressions des trancheurs vers Rhai ; blocs `{if}` en chaînes `` `…` `` (Rhai saute le saut de ligne qui suit l'accent grave ouvrant : doublé) ; conditions en chaîne `a ? b : c ? d : e` aplaties en `if … else if …` et profondeur des expressions de Rhai relevée à 128 (température de palpage des Prusa : six cas) ; réglages du fichier remplacés par leur valeur ; `layer_z` du gabarit de fin = `max_z`. Le découpage des gabarits suit désormais les chaînes `` `…` ``. Le non-traduisible reste tel quel et met le profil en erreur.
- **Relecture** : champ `[printer] review` (profil v2, facultatif), erreur `profile.review_pending` posée après le calcul (le parcours se voit, l'export attend).
- Profils : lecture séparée du contrôle (`read_printer` / `check_printer`) pour ouvrir dans l'éditeur un profil lisible mais faux ; écriture TOML (`printer_toml`, `filament_toml`, fonction `display` de `toml`) ; vignettes avant les gabarits dans `[gcode]`.
- Interface : menu « ⋯ » à côté de l'imprimante et du filament (modifier ou copier et modifier, dupliquer, importer, exporter en TOML, supprimer avec « Annuler ») ; listes « Livrés » / « Mes profils » ; éditeur en fenêtre décrit par un schéma de champs (`profileFields.ts`), contrôle par le moteur 150 ms après chaque saisie, ↺ par valeur, étiquette d'origine pour un import, tables (zones, couches et débits par buse), gabarits en zone de texte avec « J'ai relu » ; fenêtre d'import avec rapport et détail ; dépôt d'un `.toml`, `.ini` ou `.json` n'importe où. Profils de l'utilisateur mémorisés sur le poste ; un profil se recharge dans le moteur quand son texte change. `NumField` accepte une valeur facultative (`onclear`, `placeholder`). Champs des profils nommés dans les messages (« Filament › Débit (coef.) »).

**Vérification.** 86 tests : traduction rendue et comparée à la sortie attendue, morceaux non traduits signalés à leur ligne, avance de pression lue dans le gabarit de filament de PrusaSlicer, déséchappement du `.ini` ; export PrusaSlicer → imprimante Prusa et filament PLA conformes, gabarits entièrement traduits et valides ; G-code exporté avec ces profils refusé avant relecture, puis contenant `M862.3 P "MK4S"`, `M104 T0 S170` (palpage du PLA calculé par l'expression de PrusaSlicer), `M106 S100` ; machine X1E et filament de l'utilisateur de Bambu Studio ; fichiers refusés ; aller-retour TOML des profils livrés. Navigateur : voir STATUS.

**Défauts trouvés et corrigés.** Firmware des Prusa récentes non reconnu (`printer_notes` sans `PRINTER_VENDOR_PRUSA3D` : reconnu au modèle `MK4S`, `COREONE`…) ; « Expression exceeds maximum complexity » de Rhai sur la température de palpage ; `binary_gcode = 1` listé comme gabarit ; saut de ligne perdu en tête des blocs ; en-têtes de la table des zones non traduits ; libellés tronqués ; après suppression, retour au premier profil livré au lieu de la base de l'import.

**Non fait.** Fichiers réels d'utilisateurs (OrcaSlicer surtout) ; paquets `.bbscfg` / `.orca_printer` (archives ZIP) ; gabarits de changement de couche ; profils de l'utilisateur partagés entre postes (fichier TOML exporté seulement) ; impression avec un profil importé.

## 2026-10-28 — v0.3, étape 5 : anneaux concentriques et gouttes

Étape 4 validée par l'utilisateur ; ADR-0006 acceptée.

**Entrées.** Notebook `blob_printing.ipynb` de FullControl (tube de gouttes : taille 1,6 mm, hauteur moitié, chevauchement 33 %, volume = hauteur × taille², buse à 95 % d'une hauteur de goutte, deux rangées pleines en haut et en bas, une goutte sur deux entre les deux, 0,5 à 1 s par goutte conseillées). `i_overlay` 9.1, déjà employé par FabVents pour décaler les contours.

**Choix.**
- **Anneaux concentriques** (`fill_rings(spacing[, inset])`, API-14) : décalages de `i_overlay` en arithmétique entière (même résultat en natif et en WebAssembly), jonctions arrondies. Chaque anneau est décalé du précédent (érosion par un disque : deux décalages valent un décalage de leur somme) et simplifié à 0,01 mm près. Décaler le contour d'origine d'une grande distance coûte cher (29 ms pour 9,6 mm sur 400 points ; 250 ms le fond entier) ; décaler sans simplifier multiplie les points (800 000 au 15e anneau). Pas à pas avec simplification : 31 anneaux en 9 ms. Îlots d'un même niveau dans l'ordre du plus proche ; chaque anneau dans le sens du contour, commencé au sommet le plus proche du départ du précédent (coutures alignées).
- Vase à ondulations : paramètre « Motif du fond » (lignes ou anneaux, lignes par défaut : G-code inchangé) ; anneaux de la dernière couche du centre vers le bord, pour que le contour puis la spirale suivent.
- **Goutte** (`path.blob(volume, durée)`, API-15) : mouvement `Blob` au point courant, `G1 E… F…` sans coordonnées. `E` = volume × multiplicateur de débit ÷ section du filament. Une goutte plus rapide que le débit max dure plus longtemps (comptée dans `speed.limited_flow`) ; sous `F1`, elle est ralentie et signalée (`blob.too_slow`). Dans l'estimation du temps avec accélérations, une goutte est un arrêt complet. Volume de 0 à 1 000 mm³, durée de 0 à 60 s ; goutte sans position refusée. Aperçu : sphère de même volume, centrée une demi-goutte sous la buse (vue 3D en `InstancedMesh`, vignettes du moteur en disques) ; le WebAssembly transmet la largeur de chaque point.
- **Tube de gouttes** (CAT-12) : port du notebook, durée par goutte en secondes au lieu de la vitesse d'extrusion propre à chaque imprimante ; amorçage par la ligne de purge du profil au lieu des gouttes d'amorçage de l'original ; ventilateur à 100 % comme l'original.

**Vérification.** 93 tests : anneaux d'un carré (dix, fermés, dans le sens du contour, coutures alignées), contour horaire, col qui sépare en deux îlots, limite de points, déterminisme sur un contour ondulé ; `fill_rings` depuis le script ; goutte (position, diamètre, `E`, durée, débit plafonné, `G1 E… F…` dans le G-code, erreurs) ; parcours fait seulement de gouttes. Tube de gouttes : 406 gouttes, 5 min, 1,0 g ; G-code relu (`G1 E0.85146 F73` par goutte, rétraction entre les gouttes des rangées ajourées, plus espacées que `min_travel`). Navigateur : voir STATUS.

**Défauts trouvés et corrigés.** Décalages lents puis explosion du nombre de points (voir Choix) ; boucle signalée par clippy après l'ajout des arrêts sur goutte ; compte de calculs de `fabweave check` du vase (un paramètre de plus).

**Non fait.** Impression des gouttes et d'un fond en anneaux ; pas de dégradé d'éclairage sur les sphères (couleur à plat, comme les lignes) ; la vignette du catalogue dessine les gouttes à une taille fixe (elle ne reçoit pas leur diamètre).

## 2026-10-28 — Deux modèles d'après photos : photophore vermiculé, vase à écailles

En attendant les impressions de l'étape 6, à la demande de l'utilisateur (photo `tmp/nouveaux-modeles.png`, hors dépôt, deux pièces à reproduire).

**Lecture des photos.** À gauche, un cylindre couvert de petits reliefs en C, courts et serrés, éclairé de l'intérieur. À droite, un vase hexagonal aux faces creusées et à la taille resserrée, couvert d'écailles en quinconce : la texture de « ripple texture » de FullControl (un point sur deux sorti, nombre impair de points par tour).

**Choix.**
- **`noise(x, y, z)`** (API-17), bruit de gradient 3D natif : gradients tirés d'un hachage entier des nœuds (pas de table copiée), courbe de degré 5 ; pur et déterministe. Pris sur le cylindre en 3D, il n'a pas de couture.
- **Photophore vermiculé** (CAT-24) : paroi en spirale, rayon + relief. Relief = lignes de niveau zéro du bruit, épaissies (`1 − |n| / épaisseur`, profil adouci), coupées en tronçons là où un second bruit, 1,6 fois plus fin, est bas. Réglages comparés sur des cartes de hauteur de la paroi déroulée : un masque aussi large que le motif retire des zones entières ; 1,6 fois plus fin, il donne des vermicelles courts répartis partout, comme sur la photo. Fond en anneaux (2 couches par défaut). Prévu pour une bougie LED.
- **Vase à écailles** (CAT-25) : contour polygonal aux faces creusées en parabole, points répartis à pas égal le long du contour (écailles de même taille sur les faces et aux arêtes), sortie selon la normale à la paroi, taille en sablier, torsion facultative ; source FullControl citée pour la texture.
- Dans les deux scripts, le calcul de la boucle principale est écrit en ligne : appeler une fermeture qui renvoie un tableau à chaque point est nettement plus lent dans le navigateur (vase à écailles : 1,1 s → 0,75 s au premier calcul). Conseil ajouté à la spécification.

**Vérification.** `fabweave check` des deux modèles aux bornes de chaque paramètre ; catalogue sur cinq imprimantes ; test de `noise` (borné, centré, continu, valeur de référence) et depuis un script. Navigateur : formes comparées aux photos ; 380 ms (112 000 points) et 200 ms (76 000 points) par calcul, moteur chaud ; le premier calcul après chargement est 2 à 4 fois plus lent.

**Non fait.** Impression ; le rendu en lignes de la vue 3D ne montre pas bien un relief (pas d'ombrage).

## 2026-10-28 — Fond des vases : au contour sans texture

**Retour de l'utilisateur.** Sur les modèles avec fond, celui-ci « dépasse du modèle, on dirait un radeau ».

**Cause.** Le fond suivait le contour du premier tour, texture comprise (pointes des ondulations, écailles sorties, vermicelles du bas). Il ne sortait pas de la ligne médiane de la paroi, mais il formait une couche pleine aussi large que les pointes, tout autour, alors que la paroi au-dessus alterne creux et pointes. Sur le photophore, il reproduisait même les vermicelles de la base, là où la paroi au-dessus n'en a pas.

**Choix.** Fond au contour **sans texture** : creux des ondulations (vase à ondulations), contour sans écailles (vase à écailles), cercle de base (photophore). La texture naît sur les 6 premiers tours au-dessus du fond (environ 1,5 mm, profil adouci), sinon ses premières pointes déborderaient du fond dans le vide. Sans fond, rien ne change. Règle ajoutée à la spécification et au prompt pour IA.

**Vérification.** Rayon maximal du fond comparé à la paroi juste au-dessus : vase à ondulations 20,00 / 20,98 mm, photophore 35,01 / 35,95 mm, vase à écailles 35,00 / 35,16 mm (le fond ne dépasse plus). Pied du vase à écailles vu de face dans l'application. Fichiers d'essai régénérés (CORE One, photophore, vase à écailles).

## 2026-10-28 — Bordure d'un vase en spirale : le tour complet

**Retour de l'utilisateur.** Le « fond qui dépasse » de l'entrée précédente était en fait la bordure d'adhérence, restée active dans la section Plateau repliée ; et cette bordure ne faisait pas le tour complet d'un vase sans fond.

**Cause.** L'empreinte de la bordure et du radeau ne retenait que les boudins sous Z min + hauteur de première couche. Un vase en spirale monte en continu : son premier tour va de 0,19 à 0,43 mm (0,24 mm par tour) et dépasse ce seuil (0,39 mm) sur son dernier sixième. L'empreinte était un arc en C, que la bordure entourait sans faire le tour du centre.

**Choix.** Empreinte sous Z min + deux hauteurs de couche (la plus grande de la première et des suivantes, à 1 % près) : le premier tour entier d'une spirale y entre ; pour une pièce en couches, la deuxième couche, posée sur la première, s'y ajoute sans rien changer, la troisième reste dehors.

**Vérification.** Test : spirale de 10 mm de rayon montant de 0,24 mm par tour, la boucle de bordure contre la pièce fait un tour complet autour du centre (elle n'en faisait aucun). Cas de l'utilisateur recalculé (vase à ondulations, rayon 10, 3 branches, torsion 20 %, bordure 5 mm).

**Ouvert.** Adhésion commune à tous les modèles et invisible quand la section Plateau est repliée.

## 2026-10-28 — Radeau plus facile à décoller

**Retour de l'utilisateur.** Tube de gouttes imprimé sur un radeau : radeau soudé à la pièce, partout (l'interface le retire bien, c'est la pièce imprimée).

**Choix** (retenus par l'utilisateur parmi quatre propositions).
- Écart Z par défaut 0,2 → **0,3 mm** (valeur de Cura), modifiable de 0 à 1 mm comme avant ; constantes `RAFT_GAP` et `RAFT_MARGIN` partagées par le moteur, l'outil en ligne de commande et l'interface (qui marque ↺ un radeau mémorisé à 0,2 mm).
- **Couche de contact en lignes fines**, de la largeur de la buse (1,25 × avant), serrées d'autant : surface plus lisse, qui accroche moins.
- Non retenus : déconseiller le radeau dans la fiche du tube de gouttes, afficher l'adhésion dans l'en-tête replié de la section Plateau.

**Analyse.** Le dessous d'une goutte n'est qu'à 0,16 mm du radeau (buse à 0,96 mm, goutte de 0,8 mm), et une goutte est une masse chaude poussée sans bouger : elle s'étale et se soude. L'écart plus grand aide, sans garantie pour ce modèle.

**Vérification.** Test du radeau : couche de contact en lignes de 0,4 mm, plus nombreuses que celles de la base ; valeur par défaut lue à 0,3 mm. Non imprimé.

## 2026-10-28 — Photophore à vermicelles : de vraies boucles de buse

**Retour de l'utilisateur.** Le photophore vermiculé (relief tiré d'un bruit) n'est pas le rendu imaginé : sur la photo, chaque vermicelle est une vraie extrusion de la buse, et c'est le hasard de ces petites excroissances qui fait la texture. Nouveau modèle, l'ancien reste au catalogue.

**Choix** (CAT-26).
- Paroi fine en spirale continue (boudin de 1,5 × la buse, translucide) ; à des endroits tirés au hasard, la buse sort en arc (sinus) jusqu'à 1 à 2,5 mm, sur 2 à 5 mm, et revient, dans la même extrusion. Chaque tour tire de nouvelles positions : les boucles qui dépassent la largeur du boudin sont dans le vide et retombent sur celles d'en dessous, c'est l'effet cherché.
- Hasard reproductible : générateur de Park et Miller écrit dans le script (entiers sans dépassement), graine = « Tirage ». Pas de nouvelle fonction de l'API.
- Boucles plus lentes que la paroi (60 %), pour que le boudin refroidisse avant de trop retomber ; fond en anneaux au rayon de la paroi, boucles qui naissent au-dessus.
- Le dernier pas de paroi avant une boucle s'allonge jusqu'à elle (sinon, rarement, un segment de quelques microns) ; le départ de la spirale ne répète pas le dernier point du fond.

**Vérification.** `fabweave check` aux bornes ; 121 000 points, 105 min, 12,1 g ; vu de dessus dans l'application, arcs qui se chevauchent d'un tour à l'autre. L'affaissement n'est pas simulé : le rendu réel se jugera à l'impression.

## 2026-10-28 — v0.3, étape 7 : filaments TPU, ASA, PETG-CF

L'utilisateur demande de terminer la v0.3 pendant ses impressions. Fonctions encore « prévu » en v0.3 rangées en quatre étapes (7 à 10, voir ROADMAP), menées avant la validation du jalon (étape 6).

**Entrées.** `PrusaResearch.ini` (« Generic FLEX @MK4S / @COREONE / 0.6 / 0.8 », « Prusament ASA @MK4S / @COREONE / HF », préréglages abstraits `*C1_CH_ASA*`, `*C1_CH_FLEX*`, gabarit de démarrage de la CORE One avec préchauffe de l'enceinte) ; profils Bambu d'OrcaSlicer (`Generic PETG-CF @BBL X1C`, `Generic PETG-CF @base`, `fdm_filament_pet`).

**Choix.**
- Valeurs lues par l'import de FabWeave sur le paquet PrusaSlicer entier (7 155 filaments). Il nommait alors chaque filament « Filament importé » : le préréglage commun déclare `filament_settings_id = ""`, hérité par tous. Le nom de la section fait désormais foi (test).
- **TPU** : type `FLEX` comme PrusaSlicer (les gabarits Prusa rétractent de 4 mm au démarrage et palpent à 210 °C ; le X1E reconnaît `FLEX`) ; débit le plus bas des deux machines (2,5 mm³/s) ; vitesse nominale 20 mm/s ; rétraction de PrusaSlicer (2,5 mm), signalée dans le fichier.
- **ASA** : valeurs de la CORE One (plateau 110 °C, ventilateur 25 %) ; enceinte 55 °C, attendue à 40 °C. Nouveau champ facultatif `[temperature] chamber_min` et variable de gabarit `chamber_minimal_temperature` ; le gabarit de la CORE One reprend la préchauffe de PrusaSlicer (plateau à 115 °C, tête parquée, `M191`). Le X1E attend déjà son enceinte au-delà de 40 °C : avec l'ASA, il la chauffe à 55 °C.
- **PETG-CF** : valeurs de Bambu Studio (aucun PETG-CF générique chez PrusaSlicer), `abrasive = true` ; palpage et enceinte des PETG de PrusaSlicer, avance de pression du PETG générique.
- **Facteur des ponts** (PRF-06) : `[filament] bridge_flow`, de 0 à 2, multiplie le débit des ponts du modèle, 1 par défaut (toujours transmis à l'éditeur : omis à 1, le champ arrivait vide). Champs « Enceinte min » et « Ponts (coef.) » dans l'éditeur de profils.

**Vérification.** Tests : chaque filament livré se lit et survit à l'écriture TOML ; CORE One + ASA : `M140 S115`, `M191 S40`, `M141 S55`, puis `M140 S110` (séquence relue, conforme à PrusaSlicer) ; CORE One + PLA sans attente ; X1E + ASA : `M191 S55` ; MK4S + TPU : `G1 E-4`, `M109 T0 R210` ; PETG-CF dans une buse non trempée : `nozzle.not_abrasive` ; facteur des ponts appliqué aux seuls ponts, refusé hors de 0–2.

**Non fait.** Aucun de ces filaments imprimé avec FabWeave.

## 2026-10-28 — v0.3, étape 8 : Bambu Lab A1 et P1S

Étape 7 validée par l'utilisateur.

**Entrées.** Dépôt bambulab/BambuStudio (`resources/profiles/BBL`, branche principale du 28/10/2026) : `fdm_machine_common`, `fdm_bbl_3dp_001_common`, « Bambu Lab A1 0.4 nozzle », « Bambu Lab P1S 0.4 nozzle » et leurs gabarits désormais en fichiers séparés (`include` : « … template machine_start_gcode », démarrage de l'A1 daté du 13/05/2026, de la P1S du 31/10/2025) ; familles (`model_id` : N2S, C12) ; réglages d'impression « 0.20mm Standard @BBL A1 / X1C ».

**Choix.**
- Chaîne d'héritage fusionnée en un fichier par machine, passé à l'**import de FabWeave** (au lieu de la réécriture à la main faite pour la X1E à l'étape 1). Restaient non traduits : `outer_wall_volumetric_speed`, `flush_volumetric_speeds`, `flush_temperatures` (lignes de purge et de calibration), `first_layer_center_no_wipe_tower`, `spiral_mode`, `print_sequence` (fin de l'A1). Correspondances ajoutées au traducteur, comme les choix faits pour la X1E : débit maximal et température du filament, centre de la première couche, faux et « by layer ». Elles servent aussi aux imports de l'utilisateur. Plus rien de non traduit ni de constant.
- Profils : en-tête rédigé (sources, dates, AGPL), identifiant de modèle du firmware pour le paquet `.gcode.3mf` (N2S, C12), buses 0,2 à 0,8, acier trempé en option, dégagement de la tête de Bambu Studio. **P1S** : même mécanique que la X1E, mêmes zones exclues et limites. **A1** : lignes de calibration à l'avant (X 108 à 158) protégées, accélérations de son réglage « Standard ».
- Rendu relu : expressions toutes évaluées, débit de purge = débit max du filament / 2,4053 × 60, la branche PLA de l'A1 garde le `T220` écrit en dur par Bambu Studio.

**Vérification.** Tests : A1 et P1S lus comme profils v2 avec accélérations, gabarits rendus sans accolade restante, `printer_model` N2S et C12, purge `M620.1 E F374.174` en PLA, pièce dans les lignes de calibration de l'A1 refusée ; traduction des variables de purge (test du traducteur) ; catalogue entier en PLA sur les deux machines.

**Non fait.** Aucun essai sur machine (le fablab n'a qu'une X1E) ; P1P, X1 Carbon et A1 mini non livrés (importables).

## 2026-10-28 — v0.3, étape 9 : essuyage et pause

Étape 8 validée par l'utilisateur.

**Entrées.** `pause_print_gcode` de PrusaSlicer (`M601` pour les Prusa et Marlin 2), `machine_pause_gcode` de Bambu Studio (`M400 U1`), macro `PAUSE` de Klipper ; essuyage des trancheurs (retour sur le dernier tracé en rétractant).

**Choix.**
- Deux nouveaux mouvements, `Wipe` (4) et `Pause` (5), et `MoveKind::deposits()` (impression, pont, goutte) partout où le code supposait « pas un déplacement = de la matière » (empreinte de l'adhésion, première couche, couches, zones exclues, vignettes, vue 3D). Une pause est un point de longueur nulle, comme une goutte : les copies et l'adhésion la reportent sans indice à recaler ; son texte est rangé à part, dans l'ordre (`Toolpath::pauses`, la n-ième pause prend le texte `n % len`, les copies répétant les points).
- **Essuyage** (`path.wipe(longueur)`, 0 à 50 mm) : retour sur les derniers segments imprimés, à la hauteur courante (la buse ne redescend pas dans la matière d'une spirale). Rétraction répartie sur la suite d'essuyages ; vitesse limitée pour que le filament recule au plus à la vitesse de rétraction ; le déplacement suivant ne rétracte pas une seconde fois, l'impression suivante remet le filament.
- **Pause** (`path.pause()`, `path.pause(texte)`, 50 au plus) : nouveau gabarit `[gcode] pause` des profils, variable `pause_text` (texte sans accents pour l'écran) ; filament rétracté avant ; annotation « Pause : texte » dans la vue, hors du quota des annotations ; export refusé si le profil n'a pas de gabarit (`gcode.pause_missing`). L'import lit `pause_print_gcode` et `machine_pause_gcode`. Durée de l'attente non comptée ; nombre de pauses et de gouttes affiché dans les mesures. Infobulle de la durée corrigée (elle disait « sans les accélérations », comptées depuis l'étape 2).

**Vérification.** Tests : essuyage de 4 mm au bout d'une ligne (point à 6 mm, même hauteur, 0,7 mm rétractés à 200 mm/s plafonnés par les déplacements, pas de seconde rétraction, filament remis avant d'imprimer), erreurs ; pause avec texte accentué (`M117 Inserer l'ecrou`, `M601`, rétraction avant), une par copie, profil sans gabarit refusé. G-code relu sur MK4S et X1E (`M400 U1`).

**Non fait.** Essai sur machine ; essuyage automatique à chaque rétraction (réglage des trancheurs) : seulement à la demande du modèle.

## 2026-10-28 — v0.3, étape 10 : cinq modèles du catalogue

Étape 9 validée par l'utilisateur.

**Entrées.** Notebooks `nuts_and_bolts.ipynb` et `anyangle_phone_stand.ipynb` de FullControl ; fiches « Overhang Challenge Plus » et « 2000-Retractions Test » de fullcontrol.xyz (sans source publiée) ; notes de recherche du 23/10/2026 pour le panier tressé et la boîte à visser.

**Choix.**
- **Écrous et vis** (CAT-13, port) : filet en spirale continue au profil triangulaire, ailettes de Bézier de degré 4 calculées dans le script, M6 à M12 au pas ISO. Parois multiples (piste suggérée par l'original) : chaque paroi monte sur sa part de la couche, sinon la buse redescendrait contre la paroi voisine déjà imprimée ; l'angle du filet suit donc la hauteur réelle.
- **Support de téléphone multi-angle** (CAT-14, port) : dix arcs et demi-cercles par couche (arcs natifs), ondulations de profils différents par ligne, fentes, demi-ondulation qui monte d'une couche, resserrement à mi-hauteur, arc pincé, rotation ; points confondus aux raccords retirés.
- **Défi porte-à-faux plus** (CAT-16, d'après) : paroi verticale puis même spirale qui s'écarte de p·sin(angle) et monte de p·cos(angle) par tour (p = largeur × (1 − recouvrement)), 45 à 135°, quatre formes, vers l'intérieur ; refus expliqué si la descente au-delà de 90° atteindrait le plateau.
- **Panier tressé** (CAT-19) : brins dehors / dedans, plus larges et plus lents dehors (même débit), décalés d'un demi-pas à chaque rang de quelques tours ; évasement ; fond au rayon sans relief.
- **Boîte à visser** (CAT-20) : boîte et couvercle au choix, paroi en spirale de 2,25 × la buse, filet sinusoïdal à droite sur une hélice ; le couvercle, imprimé dessus en bas, suit le filet de la boîte décalé d'une largeur plus le jeu (un retournement est une rotation : même sens ; profil pair, jeu constant une fois aligné).
- **Non faits, décision demandée** : le test des rétractions (CAT-15) fait varier longueur et vitesse de rétraction, saut en Z et vitesse de déplacement dans une même impression ; la tour de température (CAT-22) fait varier la température. Un modèle ne parle jamais de rétraction ni de température (règle du projet).

**Vérification.** `fabweave check` de chaque modèle aux bornes ; catalogue sur sept imprimantes ; formes vues dans l'application (arc ondulé du support et ses fentes, ailettes et filet de la vis, cône du porte-à-faux, damier du panier, filet en haut de la boîte).

**Non fait.** Impression ; ajustement du jeu des filets sur pièce.

## 2026-10-28 — v0.3, étape 10 (suite) : réglages d'essai et modèles d'étalonnage

**Choix de l'utilisateur.** Parmi trois propositions (réglages d'essai dans les modèles, outil de calibration à part, report), les réglages d'essai : ADR-0007, règle d'AGENTS.md complétée.

**Choix.**
- `[meta] calibration = true` ; `path.set_temperature_offset` (±30 °C par rapport au filament), `set_retraction_length` (0–8 mm), `set_retraction_speed` (5–100 mm/s), `set_z_hop` (0–2 mm), `reset_temperature`, `reset_retraction`. D'abord une seule fonction `set_retraction(longueur, vitesse)` : un modèle ne connaît pas les valeurs du filament, donc chaque valeur se règle seule, les autres restant celles du filament (`Retraction::resolve`).
- Valeurs par point (`WayPoint::temp_offset`, `retraction`), contrôlées après l'exécution : refus `model.calibration_only` hors d'un modèle d'étalonnage, avertissement `model.calibration` sinon.
- Planificateur : décision de rétracter et durée avec la rétraction de chaque déplacement. G-code : longueur réellement retirée gardée (`State::retracted` en mm), remise à l'identique même si la rétraction d'essai change entre-temps ; consigne `M104` à chaque changement (première couche ou suivantes, plus le décalage), commentée « essai : ±n °C » (d'abord, le retour à 0 était commenté « après la première couche » : corrigé).
- **Tour de température** : deux piliers à double paroi, pont de trois fils en haut de chaque étage (même couche que le haut des piliers ; une première version sautait une couche de piliers), étages annotés.
- **Test de débit** (modèle ordinaire) : cylindre en spirale, vitesse = débit / section du boudin (formule du moteur) par étage, plafonné par le débit max du profil et signalé ; annotations limitées à 40.
- **Test des rétractions** (d'après FullControl) : cinq colonnes de murets de deux lignes, déplacements croissants, réglage testé au choix ; 25 rétractions par couche (et non 30 : le premier essai en comptait 1 674 pour 2 000 visées).
- Tests en mode debug : dépendances optimisées (Rhai surtout) et moteur à `opt-level = 1` ; catalogue de 463 s à 47 s.

**Vérification.** Test : réglage refusé dans un modèle ordinaire ; dans un modèle d'essai, avertissement, `M104 S205 ; essai : -10 °C`, rétraction de 2 mm remise de 2 mm malgré une longueur d'essai changée à 0,5 mm, bornes. Tour : consignes 230 → 195 °C relues ; test des rétractions : 1 999 rétractions, chaque longueur remise ; `fabweave check` des trois modèles.

**Non fait.** Impression des modèles d'étalonnage.

## 2026-10-28 — v0.4, étape 1 : rendu en volume

L'utilisateur lance la v0.4 pendant ses impressions de validation de la v0.3 (CORE One, X1E). Étapes de la v0.4 inscrites dans la feuille de route.

**Choix** (ADR-0003, prévu dès la v0.1).
- Une instance par segment imprimé (`InstancedBufferGeometry`) : extrémités, largeur, hauteur, couleur ; la section en stade (W × H) est construite dans le *vertex shader*, le boudin centré une demi-hauteur sous la buse, prolongé d'une demi-épaisseur à chaque bout et fermé par deux fonds plats (les bouts ouverts laissaient voir l'intérieur aux raccords). Éclairage dans le shader : ambiant et deux lumières fixées à la caméra, des intensités seulement ; couleurs des jetons du thème, conversion d'espace colorimétrique de three.js en sortie.
- Le moteur transmet aussi la hauteur de chaque boudin (`take_heights`). Déplacements toujours en lignes, gouttes en sphères, segments hors du volume en couleur d'erreur.
- Bascule volume / lignes dans la barre de la vue, mémorisée ; volume par défaut.
- Section de 8 côtés : 12,3 ms par image pour 200 195 segments contre 14,1 ms avec 10 (mesure dans l'ADR-0003).

**Vérification.** Navigateur : vase à ondulations en volume (tissage lisible de près), thème clair, aucune erreur WebGL ; mesure de 200 195 segments.

**Non fait.** Raccords arrondis entre segments (fonds plats seulement) ; mesure sur l'ordinateur d'atelier.

## 2026-10-28 — v0.4, étape 2 : coloration et légende

Étape 1 validée par l'utilisateur.

**Choix.**
- Huit colorations : hauteur Z (dégradé neutre du thème, par défaut : la vue reste calme), ordre d'impression, type de mouvement, vitesse obtenue, débit, largeur et hauteur du boudin, ventilateur. Valeur d'un point = celle du mouvement qui y arrive ; étendue mesurée sur les seuls mouvements qui déposent ; un point d'arrivée de déplacement prend la valeur du segment imprimé qui en part (en lignes, un segment garde une couleur). Le moteur transmet aussi le débit et le ventilateur de chaque mouvement.
- Palette (skill dataviz) : grandeurs en rampe d'une seule teinte, **violette** (le bleu est l'action et la sélection dans la famille Fab ; l'inspection de l'étape 4 surlignera en bleu), cinq jetons `--scale-1…5` ancrés sur le fond dans chaque thème ; un premier essai échouait au contraste du bout bas (1,9:1 et 1,5:1), revalidé à 2,36:1 (sombre) et 2,09:1 (clair). Type : impression neutre, pont `--path-bridge` (magenta), goutte `--path-blob` (violet clair), validés en couples (daltonismes compris) ; hors du volume toujours en couleur d'erreur.
- Choix « Couleur du parcours » en haut à gauche de la vue, mémorisé ; légende en bas à gauche : barre graduée et trois valeurs dans l'unité de la grandeur (longueurs en mm ou en pouces), ou pastilles des types présents.

**Vérification.** Navigateur : test de débit coloré par vitesse (les étages au-delà de 15 mm³/s ont la même teinte : le plafond du PLA se voit), tamis en type de mouvement (ponts), débit en thème clair ; `npm run check`.

**Non fait.** Raison d'un plafonnement par segment (étape 4, inspection).

## 2026-10-29 — Lampe à coussins, d'après une vidéo

**Demande.** Une vidéo de l'utilisateur : abat-jour de trois coussins empilés, une seule extrusion sans couture ; chaque tour de la spirale est posé « juste en dessous » du précédent, et le motif de couture remonte de temps en temps par-dessus la paroi pour les relier ; l'impression descend peu à peu, « tant que la buse a la place ». Gros plans : maillons ovales en quinconce. Sommet en tourbillon percé d'un petit trou, intérieur du sommet lisse : la lampe s'imprime à l'envers, sommet sur le plateau.

**Choix** (CAT-27).
- Méridien construit par arcs, à l'endroit puis retourné : pour chaque coussin, dessous qui part du col en descendant de « Descente », arrondi elliptique (« Galbe »), dessus plat, lèvre qui remonte vers le col suivant. Le dessous du coussin suivant reste 2 boudins au-dessus de ce dessus ; aucune forme ne se recoupe. Des tubes elliptiques empilés (premiers essais) se recoupaient ou ne descendaient presque pas.
- Spirale le long du méridien, `Pas` par tour mesuré le long de la surface. Maille : décalage le long du méridien d'une demi-onde à l'autre (nœuds aplatis, `tanh`), nombre impair de demi-ondes par tour pour que deux tours voisins soient en opposition et se touchent aux nœuds (écart = épaisseur du boudin dans la direction de la surface, corde de l'ellipse largeur × hauteur). Quand le rayon change, une paire de demi-ondes se dédouble ou deux paires se fondent en un seul endroit, comme les augmentations d'un tricot ; augmentations seulement quand le rayon croît, diminutions quand il décroît, 8 au plus par tour (le premier jet pouvait osciller sans fin).
- Disque plein au centre du sommet, sur le plateau ; maille qui naît sur 3 pas et s'efface sur le bord (bord plein). Ventilateur à fond et vitesse des mailles dès que la buse quitte le plateau.
- Dégagement : si le profil donne le cône de la buse, refus (`fail`) quand un tour déjà posé dépasse le cône (points du méridien tous les ~1 mm plus chaque creux et bosse, tours précédents seulement, un boudin de marge) ; sinon avertissement avec la chute et la pente. Défaut : 3,1 mm à 29°.
- Points estimés avant le calcul ; au-delà de 230 000 (≈ 260 000 réels font dépasser les 50 millions d'opérations), refus expliqué.

**Vérification.** `fabweave check` aux bornes (refus expliqués : sommet trop petit, trop de points ; trop haut) ; 134 000 points, 1 h 54, 7,6 g, 150 × 150 × 124 mm. G-code relu par un script : aucune portée sans contact entre deux tours au-delà de 8 mm (les plus longues, 6 à 7 mm, sur le plateau ou aux augmentations) ; coupe du parcours conforme au méridien. Test : une seule spirale, cône de 45° sur 3,5 mm accepté, 45° sur 3 mm et 30° refusés. Navigateur : calcul en 0,6 s, vignette, avertissement.

**Non fait.** Impression ; mesure du cône des buses du fablab (le modèle vérifierait alors le dégagement lui-même).

## 2026-10-29 — Jalon v1.1 « Habiller un volume » inscrit

À la demande de l'utilisateur : importer un volume 3D (révolutions, polygones extrudés ou torsadés, formes organiques peu détaillées) et l'habiller d'un motif du catalogue. Essai sur la branche `essai/habillage` (moteur, motifs, volumes d'essai, détail dans le journal de la branche) ; jalon v1.1 après la v1.0 dans la feuille de route, fonctions FORM-01 à FORM-08.

## 2026-10-29 — Lampe à coussins, seconde version : rien dans le vide

**Retour de l'utilisateur.** Impression d'essai ratée : « ça imprime dans l'air », malgré une vitesse réduite, d'autres réglages et un radeau.

**Analyse.** Script de relecture du G-code : distance de chaque point à la matière déjà posée (plus de 3 mm de tracé plus tôt). Première version : **63 % des points à plus de 0,7 mm de toute matière**, 31 % dès les 10 premiers millimètres, une portée de 75 mm sans appui. Faute de conception, pas de réglage : la maille ouverte (tours qui ne se touchent qu'aux nœuds) fait des ponts entre deux nœuds ; sur un flanc droit, ils reposent sur les nœuds du dessous, mais en porte-à-faux (le bol qui quitte le plateau, les dessus des coussins, les descentes) le fil n'a rien dessous. La vérification de la première version ne regardait que le contact aux nœuds, pas l'appui du reste.

**Choix.**
- Chaque tour s'appuie sur le précédent sur toute sa longueur : il avance de l'épaisseur du boudin le long de la surface (recouvrement porté à 30 %). C'est ce que dit la vidéo : chaque tour juste sous le précédent, la couture qui remonte par-dessus de temps en temps.
- Couture en relief, d'un seul côté : une demi-onde sur deux, la buse remonte vers le tour précédent et par-dessus (une hauteur de couche) en porte-à-faux ; sur un flanc droit, remonter vers le tour précédent serait descendre dedans : la couture y bombe vers l'extérieur, à cheval sur son bord. Passage progressif de 25° à 45° de la verticale. « Ajours » (maille ouverte) facultatif, sur les flancs presque droits seulement, 0 par défaut.
- Dessus des coussins en pente vers le col (« Pente dessus », 30°) : imprimés à l'envers, ils passent de 90° à 60° de porte-à-faux ; profil au-delà de 70° : 94 → 40 mm. Contrôle que deux coussins ne se traversent pas sous un col (segments croisés, 40 mm de part et d'autre).
- Porte-à-faux ralentis (50 % de la vitesse au-delà de 45°) ; avertissement donnant le porte-à-faux le plus fort et sa longueur.
- Paroi pleine : bien plus de tours. Deux points par demi-onde là où la paroi est pleine (la couture devient un chevron) ; valeurs par défaut ramenées à Ø 120 × 40 mm par coussin (170 000 points, 7 h 27, 24 g ; plafond des points estimés abaissé à 175 000, la limite d'opérations tombant vers 200 000 points réels). Pour une grande lampe : buse de 0,6.

**Vérification.** Même relecture : 0,2 % de points à plus de 0,7 mm de la matière posée, aucun à la suite ; coupe du parcours (sommet à plat, dessus à 60°, descente dans chaque col, écart entre coussins) ; vue de dessus des chevrons sur un flanc et en porte-à-faux ; `fabweave check` aux bornes ; test : moins de 1 % de points sans appui, cône de 45° sur 3 mm accepté, 2,5 mm et 30° refusés ; navigateur : calcul en 2,2 s. Mes scripts de rendu se centraient mal (G-code de démarrage compté) : corrigé, la géométrie était juste.

**Non fait.** Impression de la seconde version ; les porte-à-faux à 90° du bas de chaque coussin restent (inhérents à des coussins ronds), à juger à l'impression.

## 2026-10-29 — v0.4, étape 3 : avancement, buse simulée, coupe en Z

Reprise de la feuille de route pendant l'impression de la lampe à coussins.

**Choix** (VIEW-08).
- Barre de lecture en bas de la vue : bouton lecture / pause, curseur natif au mouvement près (flèches : un mouvement ; curseur de FabSpeed, `accent-color`), lecture « 62 % · 3 h 12 min / 7 h 27 min · Z 48,2 mm ». Le temps de chaque mouvement est longueur ÷ vitesse obtenue, rapporté au temps estimé par le moteur (accélérations comprises) ; pas de numéro de couche (sans sens pour une spirale ou du non planaire), la hauteur de la buse à la place. La légende remonte au-dessus de la barre.
- Le parcours se montre jusqu'au point courant par plages de dessin (`setDrawRange` des lignes, `instanceCount` des boudins, `count` des gouttes), en cherchant par dichotomie dans la liste des points d'arrivée de chaque famille : rien n'est reconstruit en avançant. Les effets qui reconstruisent la scène lisent l'avancement sans le suivre (`untrack`) ; un nouveau calcul garde l'avancement en proportion, ou le bout s'il y était.
- Lecture : la buse parcourt toute l'impression en 30 s, à sa vitesse relative (dichotomie sur le temps cumulé).
- Buse simulée : cône et bloc de chauffe, neutres et translucides (jetons `--view-nozzle`, `--view-nozzle-edge`, deux thèmes), visibles tant qu'on n'est pas au bout.
- Coupe en Z : curseur vertical à droite (`writing-mode: vertical-lr`), plan de coupe three.js (`localClippingEnabled`) sur les lignes, les gouttes et le shader des boudins (morceaux `clipping_planes` de three.js).
- Déplacements affichables (bouton `Route` de la barre d'outils, mémorisé) : la propriété existait sans bouton.
- Skill `fab-design-system` (copie du dépôt) : curseur, variante verticale et barre de lecture ajoutés aux composants, avancement et coupe à la vue 3D.

**Vérification.** `npm run check` ; navigateur : lampe à coussins à 40 % (buse au point courant), coupe à 61,7 mm, lecture, thème clair, aucune erreur dans la console.

**Non fait.** Annotations au-delà du point courant toujours affichées ; copie de la skill dans FabVents (source du lien de `~/.claude/skills`) non mise à jour.

## 2026-10-29 — v0.4, étape 4 : inspection du segment survolé

**Choix** (VIEW-09).
- Le moteur transmet en plus, pour chaque mouvement, la vitesse demandée, le plafond qui l'a limitée (code 0 à 4) et la durée estimée (`take_requested`, `take_limits`, `take_times`). L'avancement de l'étape 3 utilise désormais cette durée (accélérations et rétractions comprises) au lieu de longueur ÷ vitesse rapportée au total.
- Choix à l'écran, sans lancer de rayons (three.js parcourt chaque segment d'une ligne, trop lent pour 200 000 segments à chaque mouvement de souris) : chaque point est projeté une fois (les segments se suivent), le segment visible le plus proche du pointeur à 8 px l'emporte, le plus près de la caméra s'il y en a plusieurs ; une recherche par image au plus. Seuls les segments montrés comptent (avancement, coupe en Z, déplacements masqués).
- Surlignage : le segment en `--accent` (sélection), ligne et deux points, sans test de profondeur. Fiche en pastille d'infobulle à côté du pointeur, retournée près des bords : type et numéro du mouvement, boudin (largeur × hauteur, ⌀ d'une goutte), vitesse obtenue, demandée si elle a été plafonnée, débit, ventilateur, Z, heure dans l'impression ; raison du plafonnement (`Gauge`) ; hors du volume en rouge (`CircleX`). La fiche disparaît pendant un glissement, une lecture, un nouveau calcul.

**Vérification.** `npm run check`, WebAssembly reconstruit ; navigateur : vase à ondulations, test de débit (mouvement plafonné par le débit), aucune erreur dans la console.

## 2026-10-29 — v0.4, étape 5 : image de la vue

**Choix** (VIEW-10). Bouton `ImageDown` de la barre d'outils de la vue : la scène est rendue à nouveau à un rapport de pixels qui donne ≈ 3 000 px sur le grand côté (8 192 au plus), lue aussitôt (`toDataURL`, avant que le tampon soit effacé, sans `preserveDrawingBuffer` qui ralentirait chaque image), puis la vue revient à sa taille. Telle qu'elle est (thème, coloration, avancement et buse, coupe), sans les étiquettes, la légende ni les barres (éléments HTML). Nom : `<modèle>_vue.png`, message de confirmation. Pas de fond transparent : les couleurs du parcours dépendent du thème, l'image doit rester lisible.

**Vérification.** `npm run check` ; navigateur, téléchargement intercepté dans la page : 3 000 × 2 087 px, 2,9 Mo, lampe à coussins sans étiquettes.

**Non fait.** Étape 6 (temps estimé comparé à PrusaSlicer) : elle demande de trancher les modèles du catalogue dans PrusaSlicer.

## 2026-10-30 — v0.4 validée ; v0.5, étape 1 : garde-buse

**Jalon.** L'utilisateur valide la v0.4. Le tableau des temps PrusaSlicer n'a pas été rempli : le critère de ± 5 % reste non vérifié et noté comme tel.

**Choix** (SAFE-03, ADR-0008, proposée). Carte des hauteurs de la matière le long du parcours préparé (`guard.rs`) : bout de la buse, cône si le profil le donne, tête dans son rayon, déplacements à leur vraie hauteur. Le dépôt des deux dernières largeurs de boudin n'entre dans la carte qu'une fois la buse passée. Un parcours dont Z ne redescend jamais n'est pas examiné. Au-delà d'une marge d'une hauteur de boudin : frôlement (avertissement, compté) jusqu'à deux marges d'excès, heurt ensuite (erreur, mouvements surlignés, export refusé). Le code `outside` transmis à la vue vaut 2 pour une collision ; un déplacement en collision se dessine en ligne rouge.

**Calibrage.** Une première version élargissait le méplat de tout le demi-boudin et bloquait la lampe à coussins, en cours d'impression chez l'utilisateur : la buse y passe à 0,5 mm du tour précédent, jusqu'à 0,47 mm plus haut, sous les cols. Le méplat ne compte plus que le dessus plat du boudin voisin, et ce contact léger devient un avertissement (3 317 mouvements, 0,28 mm). Seuils à confirmer par des impressions.

**Mesures.** Lampe à coussins, 170 000 points : 55 ms sur 600 ms de calcul en natif.

**Résultats sur le catalogue.** Aucun heurt aux valeurs par défaut, sept imprimantes. Aux bornes : lampe (descente de 50°, ajours de 3 mm), porte-savon (bord de 40 mm, heurt et tête), entretoise (trou de 3 mm). `fabweave check` tolère ces refus aux bornes, comme `model.failure`.

**Non fait.** Frôlements non surlignés dans la vue (comptés seulement). Cône absent des profils livrés, à mesurer : aucune valeur inventée.

## 2026-10-30 — v0.5, étapes 2 et 3 : qualité des segments, contrôles du parcours

**Choix** (SAFE-04, SAFE-05, API-11). `quality.rs` ne modifie rien et ne bloque rien : des messages comptés. La fusion n'est pas appliquée d'office, elle changerait le G-code de tout le catalogue et le tracé voulu par le modèle : `pts.simplify(tolérance)` est un choix du modèle (Douglas–Peucker). Seuils en constantes, règles d'atelier, sans champ de profil pour l'instant : segment court 0,05 mm, 500 mouvements/s sur 1 s, porte-à-faux 60°, pont 50 mm, largeur 0,5 à 2,5 buses, hauteur 1 buse, première couche.

**Calibrage sur le catalogue.** Porte-à-faux : seuil relatif ajouté (0,1 % du tracé), 19 mm sur le vase à ondulations étaient du bruit. Ponts : portée en ligne droite depuis l'appui, la somme donnait 1 271 mm sur le défi des picots. Hauteur : 1 buse et non 0,8, des modèles de FullControl vont à 1.

**Messages restants aux valeurs par défaut** (MK4S, PLA) : porte-à-faux sur le panier tressé, les photophores et la lampe à coussins, vrais et voulus par ces modèles ; largeur sur l'abat-jour ; hauteur sur le défi des picots ; segments courts en info. À juger à la validation.

**Non fait.** 500 mouvements/s est une valeur prudente non mesurée sur les machines. Comparaison des temps toujours en attente.

## 2026-10-30 — Envoi à l'imprimante et serveur MCP reportés

**Choix de l'utilisateur.** DESK-05 et DESK-06 sortent de la v0.6 et passent après la v1.0, sans jalon fixé. La v0.6 garde l'application de bureau, les projets et la CLI complète.

## 2026-10-30 — v0.9-beta1 : application macOS

**Choix de l'utilisateur.** Publier une bêta avec l'application macOS maintenant, et s'en servir pour tous les essais restants.

**Choix.** `crates/fabweave-desktop` sur le modèle de FabSpeed, sans serveur local : l'interface est statique et le moteur reste en WebAssembly. Crate hors du workspace : Tauri exige `ui/dist` à la compilation, les tests du moteur n'ont pas à en dépendre ; `resolver = "3"` pour rester en Rust 1.88. Gestionnaire de dépôt de Tauri coupé, sinon l'interface ne reçoit plus les `.weave` déposés. Exports dans Téléchargements, avec « (n) » si le nom existe. Version 0.9.0-beta.1 partout.

**Vérification.** Capture d'écran impossible sur ce poste (droits macOS) : auto-test temporaire injecté dans une build de distribution, retiré ensuite. Moteur prêt, calcul de 55 ms sur le test de débit, WebGL 2, G-code exporté, deuxième fichier renommé « (1) ». Fichiers et données de test effacés.

**Non fait.** Application non notarisée. Les liens `target="_blank"` (source d'un modèle) ne s'ouvrent probablement pas dans la fenêtre, non essayé.

## 2026-11-02 — Audit technique, lot 1 : sécurité de l'export

**Contexte.** Audit d'un agent tiers (AUDIT-01, gardé hors du dépôt). Quatre contre-exemples vérifiés dans le code : nom de modèle qui injecte une commande, saut en Z à 220,2 mm sur une MK4S de 220 mm, export en `M82` avec un gabarit modifié, consigne de 999 °C acceptée. Évaluation point par point avec l'utilisateur : lot 1 avant publication, lots 2 et 3 ensuite ; les optimisations proposées sont écartées faute de mesure qui les justifie, et la course à l'export (AUD-008) est ramenée à peu de chose, car le moteur traite les demandes dans l'ordre et refuse un export en erreur.

**Choix.**
- AUD-001 : caractères de contrôle refusés à la lecture (`model.control_character`, `profile.control_character`, choix d'un `choice`), et `one_line` sur tout texte écrit dans le G-code ou passé aux gabarits, au cas où.
- AUD-002 : le plan contrôle le Z des sauts (déplacement initial, déplacements avec rétraction) : `path.hop_too_high`, déplacements en rouge dans la vue. L'émetteur garde le Z le plus haut écrit et refuse au-delà de `max_height` (`gcode.out_of_volume`), en dernier rempart.
- AUD-003 : `G90` et `M83` écrits par le moteur avant le parcours et après chaque pause ; après une pause, X, Y, Z et F réécrits. Au passage : un `G1` sans mouvement retenait l'avance sans l'écrire, le mouvement suivant pouvait l'omettre ; corrigé.
- AUD-004 : `limits.max_nozzle_temperature` et `max_bed_temperature` (champs facultatifs du profil v2, éditeur compris) ; valeurs des fiches des fabricants validées par l'utilisateur (MK4S et CORE One 290 / 120, X1E 320 / 120, A1 et P1S 300 / 100, génériques 260 / 100). Sans elles, 300 / 120 et `temperature.limit_unknown`. Contrôle de toutes les consignes du filament, décalages d'essai compris, et des consignes écrites en clair dans les gabarits rendus (`profile.template_temperature`). SAFE-02 annonçait les températures « faites » sans plafond : corrigé dans FEATURES.
- AUD-012 : README (état, Node exact, application macOS) ; STATUS (couverture exacte des tests du catalogue).

**Vérification.** Quatre tests rejouent les sondes de l'audit et leurs variantes (CR, CRLF, nom par langue, choix, profils ; saut initial et saut de déplacement ; gabarits en `M82` / `G91` et pause qui les change ; 999 °C, plateau, gabarit à 350 °C, profil sans plafond).

## 2026-11-02 — Publication de la v0.9-beta1

À la demande de l'utilisateur, pour la faire tester par un collègue : commit de l'application macOS et du lot 1 de l'audit, push de `main`, tag `v0.9.0-beta.1` et pré-version GitHub avec le DMG (Apple Silicon, signature ad hoc). Les essais de l'utilisateur continuent pendant la bêta. README : téléchargement et ouverture d'une application non notarisée (« Ouvrir quand même » dans Réglages Système ; le clic droit › Ouvrir ne suffit plus depuis macOS 15).

## 2026-11-09 — Application Windows

**Choix.** Tauri ne se compile pas pour Windows depuis macOS : workflow GitHub Actions manuel (`windows.yml`) sur `windows-latest`, qui construit l'installeur NSIS et l'ajoute à une version publiée. NSIS seul : le MSI refuse une version `0.9.0-beta.1`. Installation par utilisateur (pas de droits administrateur, utile au fablab), français et anglais. Non signé (SmartScreen avertit).

**Non fait.** Aucune exécution du workflow ni essai sous Windows. Signature de code (v1.0).


## 2026-11-12 — Détail conservé avant la mise en conformité documentaire

Les paragraphes suivants proviennent de STATUS.md avant son allègement. Ils conservent les contrôles et limites déjà rapportés ; ils ne constituent pas de nouveaux essais.


**Jalon** : **v0.9-beta1 publiée** le 02/11/2026 (pré-version GitHub `v0.9.0-beta.1`, DMG pour Apple Silicon) : application macOS construite le 30/10, lot 1 de l'audit (sécurité de l'export) fait le 02/11 ; essais de l'utilisateur et d'un collègue en cours. **v0.5 : étapes de code faites** le 30/10/2026 (garde-buse, qualité des segments, contrôles du parcours), en attente de validation. **v0.4 validée** le 30/10/2026 (rendu en volume, coloration, avancement et coupe en Z, inspection, image de la vue ; comparaison des temps avec PrusaSlicer non relevée). **v0.1 validée** le 24/10/2026 (vase imprimé sur la CORE One). **v0.2 validée** le 27/10/2026 (trois modèles du catalogue imprimés). **v0.3 en cours** (imprimantes et filaments) : étape 1 (Bambu Lab X1E) faite, essai sur la machine reporté à l'étape 6 ; étapes 2 (profils complets et dialectes), 3 (buse, placement, adhésion), 4 (édition et import des profils, validée le 28/10), 5 (anneaux concentriques, gouttes) 7 (filaments TPU, ASA, PETG-CF), 8 (Bambu Lab A1 et P1S) et 9 (essuyage et pause) et 10 (catalogue, étalonnage) faites : toutes les étapes de code de la v0.3. Voir [ROADMAP.md](ROADMAP.md).

| Élément | État |
| --- | --- |
| Moteur (`fabweave-core`) | Lecture stricte des `.weave` (erreurs positionnées), paramètres FR / EN, Rhai en bac à sable (`libm`, variables strictes, limites), préparation hors du modèle (buse effective, rotation, copies pièce par pièce, bordure et radeau générés), plan physique (placement, plateau rond, zones exclues, `E` en stade, plafonds comptés, temps avec accélérations et jerk), G-code (gabarits en expressions Rhai, `M83`, machine à états : axes, `F`, ventilateur, températures, accélérations, rétraction et saut en Z ; dialectes Prusa, Marlin, Klipper, Bambu : couches, progression `M73`, vignettes PNG / QOI) |
| Profils | Format imprimante v2 (v1 lu tel quel) : zones exclues, accélérations, cône de buse, vignettes, buses proposées et couches par buse, dégagement de la tête, plateau rond ; filament v2 : débit max par buse. Prusa MK4S, Prusa CORE One (gabarits PrusaSlicer 2.5.13 réécrits), **Bambu Lab X1E** (gabarits Bambu Studio 02.08 réécrits, sans scan lidar, purge en zone exclue), **Bambu Lab A1 et P1S** (gabarits de Bambu Studio traduits par l'import, non essayés sur machine), Marlin générique 220 × 220, Klipper générique 235 × 235 ; PLA, PETG, TPU, ASA (enceinte attendue à 40 °C sur la CORE One) et PETG-CF (abrasif) génériques (noms FR / EN) ; facteur des ponts par filament. **Profils de l'utilisateur** : copie modifiée d'un profil livré, export TOML, import depuis PrusaSlicer (`.ini`), Bambu Studio et OrcaSlicer (`.json`) avec rapport (valeurs reprises, absentes, ignorées), gabarits traduits et relecture exigée avant l'export (ADR-0006) |
| Catalogue | Vingt-quatre modèles en sept rubriques. D'après une vidéo de l'utilisateur (29/10) : lampe à coussins (une spirale le long de la surface, imprimée à l'envers, chaque tour appuyé sur le précédent, couture en relief, descente sous chaque coussin ; reprise le 29/10 après un premier essai imprimé dans le vide). Étalonnage : tour de température, test de débit, test des 2 000 rétractions (réglages d'essai, ADR-0007). v0.3 : écrous et vis, support de téléphone multi-angle (ports de FullControl), défi porte-à-faux plus (d'après FullControl), panier tressé, boîte à visser en mode vase (FabWeave). D'après des photos de l'utilisateur : photophore vermiculé (relief tiré d'un bruit), photophore à vermicelles (boucles réelles de la buse, au hasard), vase à écailles (polygone creusé, texture de FullControl). Ports de FullControl : vase à ondulations (avec fond de 0 à 2 couches, en lignes ou en anneaux), tube de gouttes, abat-jour, entretoise non planaire, adaptateur hexagonal, treillis en étoiles (M1), motifs polaires. D'après FullControl : défis porte-à-faux et picots, porte-savon serpentin. FabWeave : tamis micro-maillage, ressort-soufflet. Chacun calculé aux valeurs par défaut sur les sept imprimantes en PLA (et en PETG sauf A1 et P1S), et aux bornes de chaque curseur sur la CORE One en PLA |
| Export | G-code ; pour une Bambu Lab, menu : paquet `.gcode.3mf` (MD5, métadonnées, vignettes rendues par le moteur) ou G-code seul, tous deux avec l'en-tête et les marqueurs de couche du firmware (ADR-0005, proposée) |
| Outils | `fabweave check | stats | export` (calcul aux valeurs par défaut et aux bornes, codes de sortie, `--json`) ; [prompt pour IA](docs/PROMPT_MODELE_IA.md) : 3 modèles générés sur 3 valides au premier essai |
| API | v0.3 : anneaux concentriques (`fill_rings`, 31 anneaux d'un fond ondulé en 9 ms en natif), gouttes à l'arrêt (`path.blob`, débit plafonné, sphères dans la vue), bruit 3D `noise(x, y, z)`, essuyage `path.wipe`, pause `path.pause` (gabarit de pause par profil, répétée par copie), réglages d'essai des modèles d'étalonnage (température ±30 °C, rétraction, ADR-0007). v0.2 : remplissage d'un contour (`fill_lines`, contour quelconque) ; `slice` ; arrondis acceptant un entier ; paramètres `choice` ; `warn` / `fail` (texte par langue, ligne) ; `path.note`, `note_at` ; `bridge_to` ; listes de points natives (`line`, `arc`, `circle`, `polygon`, `rectangle`, `spiral`, `helix`, `zigzag`, `sine`), transformations (`translate`, `rotate`, `scale`, `mirror_*`, `copies`, `repeat_z`, `polar_copies`, `subdivide`, `reverse`, `+`), modulations (`modulate_z`, `modulate_r`) ; `helix()` 50 000 points en 1,2 ms dans le navigateur |
| Interface | Kit `fab-design-system` ; catalogue en sélecteur riche (vignettes rendues par l'application, catégories, recherche, « Mes modèles »), fiche du modèle (étiquettes, buses conseillées), ouverture et dépôt de `.weave` (`⌘O`), annotations dans la vue 3D ; paramètres générés (↺ par valeur modifiée, bornes du modèle signalées et non bridées), vue 3D three.js (boudins en volume, coloration, avancement avec buse simulée, coupe en Z, inspection du segment survolé, image PNG), machine, mesures (mm / pouces), messages, export ; annuler / rétablir (`⌘Z` / `⇧⌘Z`), calcul au relâchement au-delà de 60 ms ; FR / EN, thèmes |
| Identité | Deux cercles ondulés entrelacés, bleu FabCAM `#58B5F5` / `#438ABA` ([branding/README.md](branding/README.md)) ; favicons 16 à 180 px |
| Tests | `cargo test --workspace` : 127 verts (88 unitaires dont 4 de sécurité de l'export, 7 du garde-buse et 6 de qualité, 6 d'import, 5 d'adhésion, 6 de préparation, 9 de remplissage, 2 de bruit, 4 d'images, 10 de G-code, 6 du planificateur ; 18 API, 5 de filaments, 5 catalogue sur sept imprimantes et avec bordure et radeau, dont la lampe à coussins (appui de chaque point, cône de la buse), 5 d'import, 4 de profils, 2 CLI) ; clippy : 0 avertissement ; `npm run check` : 0 erreur |
| Mesures | Moteur ([ADR-0002](docs/adr/0002-format-weave-toml-et-rhai.md)) : vase 54 ms, 50 000 points 81 ms, 200 000 points 324 ms (WebAssembly). Vue 3D ([ADR-0003](docs/adr/0003-vue-3d-webgl-three-js.md)) : 200 195 segments en 1,9 ms en lignes, 12,3 ms en volume (M4, Retina) |
| Lot 1 de l'audit (02/11) | Moteur, outil `fabweave` et tests vérifiés ; interface vérifiée par `npm run check` seulement (navigateur indisponible) : messages des nouveaux codes et champs « Buse max » / « Plateau max » de l'éditeur à voir pendant les essais |
| Application Windows | Installeur NSIS non signé construit par le workflow `.github/workflows/windows.yml` (lancement manuel), installation par utilisateur. Jamais exécuté : ni la construction ni l'installeur n'ont été essayés ; non essayés non plus le chemin Téléchargements, WebGL et le dépôt d'un `.weave` sous WebView2 |
| Application macOS | Tauri, Apple Silicon, signature ad hoc, non notarisée ; DMG de 3,85 Mo. Essayée par un auto-test temporaire : moteur chargé, WebGL, export du G-code et d'un fichier en double dans Téléchargements. Non essayés : dépôt d'un `.weave`, `⌘O`, `⌘Z`, liens externes, lancement depuis le DMG sur un autre poste |
| Vérifié dans le navigateur | Étapes 2 et 3 de la v0.5 (30/10) : messages de la lampe à coussins affichés (frôlement, porte-à-faux sur 370 mm), export actif, 1,1 s par calcul une fois le moteur chaud, aucune erreur dans la console ; état remis. Étape 1 de la v0.5 (30/10) : lampe à coussins en descente de 50° (493 mouvements en rouge sous le col, vus avec la coupe en Z, export désactivé, deux messages), aux valeurs par défaut (frôlement signalé, export actif), aucune erreur dans la console ; état remis. Étape 5 de la v0.4 (29/10) : image de la lampe à coussins, 3 000 × 2 087 px, 2,9 Mo, vue seule sans étiquettes (téléchargement intercepté dans la page, aucun fichier écrit). Étape 4 de la v0.4 (29/10) : vase à ondulations (fiche d'un mouvement imprimé, retournée près du bord), test de débit (mouvement plafonné : demandée 245,7 mm/s, obtenue 184,2 mm/s, 15,0 mm³/s, « Plafonnée : débit max du filament »), aucune erreur dans la console ; état remis. Étape 3 de la v0.4 (29/10) : lampe à coussins à 40 % (buse au point courant, 2 h 57 min / 7 h 26 min, Z 60,2 mm), coupe à 61,7 mm (boudins coupés net), lecture (14 % en 4 s, 27 % en 8 s), thème clair, aucune erreur dans la console ; état remis. Lampe à coussins, seconde version (29/10) : 170 000 points calculés en 2,2 s, paroi fermée en coussins, avertissements de descente et de porte-à-faux. Étape 2 de la v0.4 (28/10) : vitesse obtenue sur le test de débit (plafond du PLA visible au-delà de 15 mm³/s), ponts du tamis en type de mouvement, débit en thème clair, légendes ; état remis. Étape 1 de la v0.4 (28/10) : vase en volume, tissage lisible de près, fonds des boudins fermés, thème clair, bascule volume / lignes ; aucune erreur WebGL. Étape 10 de la v0.3 (28/10) : vingt-trois modèles affichés (support de téléphone, vis, porte-à-faux plus, panier, boîte, tour de température annotée par étage avec l'avertissement « Modèle d'étalonnage »), état remis. Étape 9 de la v0.3 (28/10) : pause annotée « Pause : Insérer l'aimant » dans la vue, « Pauses 1 » dans les mesures, état remis. Étape 7 de la v0.3 (28/10) : cinq filaments dans la liste, « Enceinte min » (40 °C pour l'ASA) et « Ponts (coef.) » dans l'éditeur, état remis. Photophore vermiculé et vase à écailles (28/10) : formes et textures comparées aux photos, 380 ms et 200 ms par calcul une fois le moteur chaud (112 000 et 76 000 points). Étape 5 de la v0.3 (28/10) : fond du vase en anneaux vu en coupe (bord ondulé, centre arrondi, coutures alignées) ; tube de gouttes en sphères, rangées ajourées, vignette du catalogue, thème clair ; aucune erreur dans la console ; état remis. Étape 4 de la v0.3 (27/10) : import de l'export PrusaSlicer (MK4S + PLA) et du profil X1E de Bambu Studio, rapport et détail, export bloqué puis débloqué après « J'ai relu » ; copie d'un profil livré, valeur fautive soulignée et enregistrement refusé ; suppression puis « Annuler » ; thème clair ; état remis. Étape 3 de la v0.3 (27/10) : choix de buse (couches, débit HF), mémorisé et annulable ; copies refusées pour une pièce trop haute ; bordure et radeau dessinés ; pièce hors plateau en rouge, export désactivé ; thème clair. Étape 2 de la v0.3 (27/10) : noms des profils en FR et EN, zones de la X1E hachurées, pièce traversant la purge refusée (nom de la zone dans les deux langues, export désactivé). Onze modèles affichés (27/10), abat-jour 232 000 points calculé en 170 ms ; fond du vase vu de dessous ; `.weave` ajouté dans un nouveau dossier de `models/` affiché sans redémarrage. Catalogue : vignettes au démarrage et au changement de thème, recherche à plusieurs mots, dépôt d'un modèle valide et d'un modèle en erreur (ligne du script, export bloqué, vignette marquée), retrait puis « Annuler », annotations en FR et EN. v0.1 : flèches fusionnées en une étape d'annulation, ↺, valeur hors bornes refusée (souligné, message, export désactivé), « Calcul au relâchement » pendant un défilement lent puis calcul au relâchement, un geste = une étape, mesures en pouces, libellés mesurés dans les deux langues |
| Validé par l'utilisateur | G-code relu dans PrusaSlicer ; vase imprimé sur la CORE One (PLA) ; v0.2 : trois modèles du catalogue imprimés ; v0.3 : **MK4S validée** (plusieurs modèles imprimés, vignette affichée par l'imprimante, 28/10) |
| Non vérifié | Seuils du garde-buse (ADR-0008, proposée) sur de vraies impressions ; cône de la buse absent des profils livrés, donc seuls le bout et la tête sont vérifiés ; Impression de la seconde version de la lampe à coussins (la première imprimait dans le vide : maille ouverte en porte-à-faux ; reste à juger les porte-à-faux à 90° des coussins, la descente sous les cols ; cône de la buse à mesurer pour que le modèle vérifie le dégagement) ; Impression des modèles de l'étape 10 (filets de la vis et de la boîte surtout) ; Impression du photophore à vermicelles (l'affaissement des boucles n'est pas simulé), du photophore vermiculé et du vase à écailles (le rendu du relief n'est jugé que sur la vue en lignes et une carte des hauteurs) ; Impression par gouttes et fond en anneaux sur une vraie machine (rétraction entre deux gouttes espacées de plus de `min_travel`, comme le veut le profil) ; import de fichiers réels d'utilisateurs (essayé sur des préréglages officiels reconstitués), OrcaSlicer en particulier ; impression avec un profil importé ; impression d'une bordure, d'un radeau, de copies ; Essai sur la X1E (`.gcode.3mf` et `.gcode`, carte SD)  ; profils Marlin et Klipper sur une vraie machine ; impression des modèles de la v0.2 non retenus pour la validation  ; temps estimé comparé à PrusaSlicer (critère ± 5 % de la v0.4, tableau prêt dans `.tmp/essais-v0.4/`, non relevé) ; défilement réel à la souris (testé par événements simulés) |

### Points ouverts

- 50 000 points en pur script : 81 ms ; fonctions natives faites (abat-jour : 232 000 points en 170 ms, cellule en script puis copies natives).
- Remplissage du fond en lignes : plusieurs chaînes (donc rétractions) dans les creux d'un contour en étoile ; l'option « Anneaux » l'évite.
- Taille du WebAssembly : 3,6 Mo non compressé, 1,1 Mo en gzip (3,4 Mo avant `i_overlay`, après l'import des profils ; 2,6 Mo à la v0.1).

### Attente rapportée avant mise en conformité

⏸ Essais de l'utilisateur avec l'application macOS (`crates/fabweave-desktop/target/release/bundle/dmg/`) : v0.5, dont la gravité de l'ADR-0008 ; comparaison des temps avec PrusaSlicer (`.tmp/essais-v0.4/temps.md`) ; impressions de la v0.3 sur la CORE One et la X1E (`.tmp/essais-v0.3/`) ; seconde version de la lampe à coussins ; cône des buses du fablab. Retours du collègue qui teste la bêta. Ensuite : lot 2 de l'audit.


## 2026-11-12 — Mise d'équerre avec FabBoard

**Choix de l'utilisateur.** Remise en forme documentaire et critères du jalon bureau R-007 validés, sans changement de statut. Mettre à jour professional-workshop-ui et project-documentation ; conserver fab-design-system, notamment les consignes locales sur la lecture du parcours, la coupe et les curseurs. Figure retenue : buse au-dessus d'une pièce tissée, le pointeur choisit la couche. Prévoir son usage dans l'application comme une idée séparée (R-019).

**Documentation.** AGENTS.md : section Feuille de route. STATUS.md : état actuel raccourci, références FabBoard, distinction du vérifié et du non vérifié ; ancien détail conservé ci-dessus. README.md et CLAUDE.md déjà conformes ; FEATURES et ADR inchangés, aucun comportement moteur modifié. Fiche projet : DMG local et web sur le port 5175 ajoutés aux versions à tester.

**Figure.** `branding/illustrations/woven-nozzle.js`, page autonome et README de reprise. Skills fab-illustration-system et hairline-create lues dans leurs copies locales disponibles ; installation dans ce projet refusée. Page générée par build.mjs, puis acceptée par validate.mjs (moteur et bench intacts). Notice Hairline MIT copiée du paquet installé dans FabSpeed. Le contrôle look.mjs est bloqué : ni Chrome ni Chromium ; accès navigateur de la session indisponible. Figure non regardée dans un navigateur, donc provisoire, revue du code et contrôles à reprendre dans son README.

**Vérification.** `cargo test --workspace` : 127 tests réussis ; `cargo clippy --workspace --all-targets` sans avertissement ; `cd ui && npm run check` : 0 erreur, 0 avertissement. `fabboard roadmap lint` conforme, `git diff --check` sans erreur. Liens relatifs contrôlés dans les documents de session et la feuille de route ; les liens de roadmap/intro.md s'interprètent depuis la vue générée à la racine. Aucun nouveau build bureau ni essai d'impression.

**Restant.** A-010 : droits pour .git/ et .agents/, mise à jour des deux skills approuvées et installation des skills d'illustration, branche et commits par étape. A-011 : contrôle visuel et jugement du parcours de la figure. A-012 : validation du bilan. Branche dédiée `fabboard/mise-d-equerre` impossible à créer dans cette session (écriture de .git/ interdite) ; fichiers préparés sur main, aucun commit, fusion ni push. Doctor ne signale plus que les trois différences de skills, dont une volontaire.


## 2026-11-12 — Figure : choix du vase ondulé

À la demande de l'utilisateur, le concept « vase ondulé sous une buse, le pointeur règle l'amplitude des ondulations » remplace la pièce tissée. Source `branding/illustrations/ripple-vase.js`, page autonome `hairline-ripple-vase.html`, référence FabBoard `ripple-vase`. Ancienne proposition conservée comme exploration, non utilisée par la carte. R-019, A-011 et le bilan A-012 mis à jour. Moteur et bench Hairline intacts, validation statique conforme ; contrôle visuel toujours en attente, faute de navigateur. Aucun changement de l'interface ni du moteur de FabWeave.


## 2026-11-12 — Reprise de la mise d’équerre

Le travail précédent est présent dans le commit `1175867` sur `main`. L’utilisateur autorise la poursuite en conservant hors de nos commits les deux modifications préexistantes de fab-roadmap (registre et référence equerre.md). Création de la branche `fabboard/mise-d-equerre` refusée (`cannot lock ref`) ; mise à jour déjà approuvée de professional-workshop-ui et project-documentation refusée (`Operation not permitted` dans `.agents/skills/`). Aucun nouveau commit ni push. A-010 et A-012 actualisées pour tenir compte du commit existant.

Accès navigateur indisponible ; contrôle natif de Vivaldi refusé par l’outil. Aucun contrôle visuel réalisé, figure toujours provisoire et A-011 maintenue. Validation statique Hairline relancée : moteur et page intacts, figure conforme. Doctor ne relève que les trois différences de skills, dont fab-design-system conservée volontairement ; lint roadmap conforme. Aucun changement de code, nouveau test Rust/Svelte, build bureau ou essai d’impression.


## 2026-11-17 — v0.6, étape 1 : projet `.fabweave.json` embarqué dans le G-code

**Reprise.** A-001 faite par l'utilisateur le 13/11 sans commentaire : CORE One validée pour la v0.3, reportée dans R-004 et STATUS ; reste la X1E (A-002).

**Choix de l'utilisateur.** Projet tout embarqué (modèle et profils recopiés), toujours embarqué dans le G-code, ordre de R-007 : projet, puis bureau (fichiers récents, dossier surveillé), puis Linux. Décision consignée dans l'ADR-0009.

**Moteur.** `project.rs` : format `fabweave.project` v1, lecture stricte, bloc deflate + base64 à la fin du G-code, lecture depuis un `.fabweave.json`, un G-code (ou sa fin) ou un `.gcode.3mf` (`Metadata/fabweave_project.json`, lecteur ZIP borné ajouté à `package.rs`) ; décodeur base64 dans `image.rs`. `Workbench` garde les textes chargés et le nom du projet ; `gcode()` et `gcode_3mf()` embarquent le projet. Une valeur refusée reste telle quelle dans le projet. Pont WebAssembly : `read_project`, `Engine::project`, `Engine::set_name`. Bloc de 15 Ko pour la lampe à coussins (G-code de 6,4 Mo).

**Interface.** Menu Fichier et encart du projet repris du kit `fab-design-system` ; ⌘S ; dépôt ou ⌘O d'un `.fabweave.json`, d'un `.gcode` (8 derniers Mio lus) ou d'un `.gcode.3mf` ; modèle et profils repris s'ils existent au même texte, sinon ajoutés sans remplacer ; une étape d'annulation ; noms des fichiers exportés d'après le nom du projet. Textes FR / EN, codes `project.*`.

**Vérification.** Tests du moteur : aller-retour JSON et bloc, fichiers étrangers ou abîmés, archive tronquée ; G-code exporté → projet relu → même G-code octet pour octet (Prusa et paquet X1E) ; valeur refusée conservée. `cargo clippy` sans avertissement, `npm run check` 0 erreur. **Non vérifié** : l'interface dans un navigateur (extension Chrome non connectée) ; essai confié à l'utilisateur.


## 2026-11-17 — v0.6, étapes 2 et 3 : bureau (dossier surveillé, récents, dialogues) et Linux

**Choix de l'utilisateur.** Un seul dossier de modèles, choisi dans le menu Fichier (aucun par défaut) ; fichiers récents et Enregistrer sous dans le menu Fichier de l'application, sans menu natif macOS. L'utilisateur a demandé de passer à cette étape avant d'essayer l'étape 1 (A-013).

**Bureau.** Commandes Tauri dans `crates/fabweave-desktop/src/main.rs` : dialogues natifs (`tauri-plugin-dialog`, appelé depuis nos commandes, sans permission côté interface), lecture d'un fichier ou de sa fin en octets bruts, écriture atomique (temporaire puis renommage), surveillance récursive du dossier (`notify`, rafales regroupées en 250 ms, 500 modèles de 2 Mio au plus, dossiers cachés exclus), envoi à l'interface par un événement de fenêtre. `ui/src/lib/desktop.ts` appelle l'IPC de Tauri directement, sans dépendance ; dans un navigateur il vaut `null`.

**Interface.** Groupe « Dossier … » du catalogue (relu seulement si le texte change ; modèle affiché relu, ou remplacé s'il disparaît) ; menu Fichier : Enregistrer sous (⇧⌘S), Récents (10), Effacer la liste, Choisir le dossier / Ne plus surveiller ; ⌘S réenregistre un projet ouvert ou déjà enregistré sans dialogue, jamais un G-code ; ⌘O par le dialogue natif. Dossier et récents mémorisés par poste.

**Linux.** `.github/workflows/linux.yml` : AppImage et .deb sur Ubuntu 22.04, lancement manuel comme Windows.

**Vérification.** Crate bureau : `cargo check` et `cargo clippy` sans avertissement ; `npm run check` 0 erreur ; application macOS reconstruite le 17/11 (`npm run desktop` : FabWeave.app de 8,2 Mio, DMG de 4,1 Mio, signature ad hoc, non notarisée). **Non vérifié** : aucun geste dans l'application (pas d'accès à l'écran), workflow Linux jamais lancé. Essais : A-014, A-015.


## 2026-11-17 — Analyse de ColiWorks, jalon v0.7 et R-020 (paramètre courbe)

**Analyse.** Studio en ligne brésilien de vases et luminaires imprimés (coliworks.com), étudié à partir de sa page d'accueil et des textes publics de son interface (lus comme du texte, sans exécuter le code téléchargé). Chaîne YouTube vide ; une seule vidéo de démonstration sur le site. L'utilisateur a retenu six idées, spécifiées et validées : jalon v0.7 « Formes et effets », R-020 à R-025, A-016 (cotes des douilles). Cage de déformation réglée par curseurs dans un premier temps.

**R-020.** `curve.rs` : silhouette `[rayon, hauteur]`, raccord lisse par interpolation cubique monotone (Fritsch et Carlson, aucun dépassement des points) ou droit ; contrôle sans correction (`param.curve_point_count`, `param.out_of_range`, `param.curve_not_increasing`). Format `.weave` version 2 : un paramètre `curve` exige `version = 2` (`param.requires_version`), les modèles de version 1 se lisent tels quels ; galerie `presets` contrôlée (`param.invalid_preset`). Script : objet `Curve` (`at`, `points`, `len`, `min_z`, `max_z`, `max_r`). Ligne de commande : `check` parcourt la galerie, `--set` accepte une liste JSON. Interface : `CurveField` (tracé à l'échelle dans le cadre des bornes, points glissés, ajout par clic sur le trait, retrait par double-clic ou Suppr, flèches, saisie chiffrée, galerie, ↺), `lib/curve.ts` reprend le calcul du moteur pour le tracé. Catalogue : « Vase à silhouette libre » (CAT-28) ; vase à ondulations avec une silhouette facultative, nulle par défaut : mêmes mouvements qu'avant, octet pour octet (seuls le commentaire du paramètre et le projet embarqué changent). WEAVE_FORMAT et prompt IA mis à jour, troisième exemple vérifié par les tests.

**Vérification.** Tests : courbe (interpolation, absence de dépassement, refus), lecture du format (version, bornes, galerie), vase qui suit la courbe, refus à code stable, aller-retour par le projet ; catalogue aux bornes (galeries comprises) ; `npm run check` 0 erreur. **Non vérifié** : l'éditeur dans un navigateur (extension Chrome non connectée), aucune impression.


## 2026-11-17 — R-023 : formes natives (section, torsion, cage, révolution)

**Moteur.** `shapes.rs` : `section` (ronde, facettes, pétales, étoile, cannelée, fleur, dents, goutte ; facteur du rayon entre 1 − profondeur et 1), `twist_angle` (régulière, en S, aller-retour), `cage` (2 à 8 anneaux de 3 à 24 points, interpolation Catmull-Rom mêlée de B-spline selon la douceur), `revolve` et `revolve_ring` (silhouette `Curve`, section et cage dans le repère tourné de la torsion, resserrement). Codes `shape.*` ; rayon sous 0,5 mm refusé. Décision de l'utilisateur : cage réglée par curseurs, la manipulation dans la vue viendra après.

**Catalogue.** « Forme libre » (CAT-30) : silhouette, section, côtés, profondeur, torsion et son rythme, resserrement, cage de 3 × 6 points (curseurs avancés), fond en anneaux à la section du pied. 112 600 points aux valeurs par défaut ; `check` : 70 calculs sans message bloquant.

**Vérification.** Tests : lobes et profondeur de chaque section, rythmes, cage au repos nulle et douceur, torsion de 90° mesurée sur le dernier tour (à 1° près), cage au repos identique au parcours sans cage, refus à code stable. Documentation : WEAVE_FORMAT (fonctions, messages), prompt IA, FEATURES (API-20, CAT-30). R-012 renvoie à ces fonctions. **Non vérifié** : rendu dans l'interface, impression.


## 2026-11-17 — R-021 : effets de parcours

**Moteur.** `effects.rs` : `effect(type, opts)` (vagues, trame, colonnes, picots, grain, dentelle, gros boudin), `pts.with_effect(e)`, `path.print_effect(pts, e, w, h)` ; angle déroulé le long de la liste, plage de hauteur avec transition ; dentelle : arches décalées d'un demi-motif par tour, crête ralentie par un facteur de vitesse (`ScriptPath::push_scaled`), pied rentré ; gros boudin : section libre. Code `effect.unknown`. Aucun `E` ni température dans l'effet.

**Catalogue.** « Vase à effets » (CAT-29) : silhouette, sept effets, intensité, répétitions, plage, transition, réglages de la dentelle ; `check` : 33 calculs, seule la plage vide refusée par le modèle (`fail`).

**Mesure.** Banc : hélice native de 50 000 points avec la trame, script en 2,8 ms (critère : moins de 100 ms).

**Vérification.** Tests : amplitude et nombre de motifs par tour (trame, colonnes, picots, vagues), demi-décalage de la trame, crête ralentie de la dentelle, plage, refus. **Non vérifié** : rendu dans l'interface, impression (dentelle surtout).


## 2026-11-17 — R-024 : débit en porte-à-faux et couches variables

**Moteur.** `overhang.rs` : inclinaison lue sur le parcours (segment parallèle le plus proche de la couche du dessous, entre 0,4 et 1,6 hauteur de boudin plus bas), débit multiplié par `1 + c · (1/cos θ − 1)` jusqu'à 60° ; remplissages croisés et porte-à-faux plus forts exclus ; plafond volumétrique inchangé ; message `flow.overhang_compensated` (nombre, facteur le plus grand). Réglage `filament.overhang_flow` (0 à 1, 0 par défaut), profil filament version 3, versions 1 et 2 lues telles quelles ; éditeur de filament et textes FR / EN. Choix de méthode : la carte des hauteurs (mailles de 0,25 mm au moins) était trop grossière pour mesurer un décalage de 0,2 mm.

**Couches variables.** `adaptive_layers(profile, start, min, max, nozzle)` (`h = min + (max − min) · cos² θ`, `max` ≤ 0,8 × buse) et option `layers` de `revolve` ; option « Couches var. » de « Forme libre » (de la moitié à 1,5 fois le pas) : 61 min au lieu de 85 aux valeurs par défaut.

**Vérification.** Tests : facteur à 45° (1/cos 45° à 0,01 près, et à 50 %), parois verticales et réglage nul sans effet, rien au-delà de 60° ; couches variables (maximum sur paroi droite, mi-chemin à 45°, bornes) ; filament v2 lu sans compensation, mouvements identiques à 0, compensation comptée à 1, valeur 1,5 refusée. **Non vérifié** : impression comparative (A-022), rendu.


## 2026-11-17 — R-025 : paramètre image (logo SVG ou PNG)

**Moteur.** `drawing.rs` : lecture pure et déterministe d'un SVG (chemins avec toutes leurs commandes, courbes et arcs aplatis, polygones, rectangles, cercles, ellipses, transformations des éléments et des groupes ; `defs`, masques ignorés) ou d'un PNG 8 bits non entrelacé (filtres, palette, transparence ; encre : opaque s'il y a de la transparence, sinon sombre sous le seuil ; contours le long des pixels par les milieux des arêtes, simplifiés à 0,35 pixel) ; dessin centré, plus grand côté à `size` mm ; codes `image.*`, limites (2 Mo, 2 048 px, 2 000 contours). Type de paramètre `image` (format version 2), objet `Drawing` dans le script ; `fill_lines` sur un tableau de contours (`fill_lines_multi`, règle pair-impair) : les fonctions internes du remplissage gèrent désormais plusieurs boucles, un contour seul donne le même résultat.

**Catalogue.** « Dessous de verre au logo » (disque, pause de changement de couleur, logo en relief) et « Plaque ajourée » (dessin découpé), rubrique Maison, étoile par défaut.

**Interface.** `ImageField` : choix d'un SVG ou d'un PNG, aperçu de la silhouette par un masque teinté du thème, ↺ ; textes FR / EN.

**Vérification.** Tests : carré percé en SVG (trou à 0,05 mm), même dessin en PNG à 0,25 mm par pixel (0,2 mm), fichiers étrangers ou abîmés refusés sans plantage, lecture du type ; trou du logo vide dans le parcours (anneau à 0,1 mm), refus à code stable, aller-retour par le projet (même G-code). Critère PNG de la spécification précisé : 0,2 mm n'est atteignable qu'à 0,25 mm par pixel ou plus fin. **Non vérifié** : champ et aperçu dans un navigateur, fichiers réels d'Inkscape ou d'Illustrator, impression.


## 2026-11-17 — R-022 : luminaires

**Cotes.** Données par l'utilisateur (A-016) : trou de 40 mm pour une douille E27, 30 mm pour une E14. Bague et filetage non fournis : la largeur d'appui de la bague est un paramètre (« Appui bague ») ou découle du collier, sans valeur inventée.

**Catalogue.** Rubrique « Luminaires » : suspension (toit percé imprimé sur le plateau, paroi en spirale par `revolve`, motif par `print_effect`), rosace (fond percé : câble et deux lumières de vis, remplissage multi-contours ; paroi au même motif), lampe à poser (pied tête en bas : toit percé, collier, épaule à 45°, corps selon la silhouette, encoche du câble au ras de la table ; abat-jour : anneau d'assise à collier + jeu, paroi au motif), applique (platine : douille, deux trous en serrure, collier ; diffuseur : manchon à collier + jeu, puis évasement). Tous en version 2 du format, `check` sans message bloquant. Abat-jour par défaut réduit à 200 mm pour tenir sur les plateaux de 220 mm. Leçon : une fermeture Rhai reçoit ses arguments par copie ; un parcours modifié dedans est perdu sans erreur, d'où les boucles dans le corps principal.

**Vérification.** Tests : trous E27 et E14 au diamètre donné à ±0,05 mm (suspension, pied, platine) ; emboîtements de la lampe et de l'applique qui diffèrent exactement du jeu (0,2 et 0,45 mm, à 0,01 mm). **Non vérifié** : impression et montage d'une douille (A-025, A-026).

**À noter.** Seize libellés de modèles plus anciens dépassent la limite de 14 caractères de WEAVE_FORMAT (défis, mécanique, calibration…) ; non modifiés, à reprendre à part.


## 2026-11-17 — R-009 : audit technique, lot 2

**Spécification** validée par l'utilisateur : CI à chaque push, 2 millions de points après préparation, bandeau et export de la bibliothèque, même nom = mise à jour, export CLI atomique (écrasement gardé).

**CI (AUD-011).** `.github/workflows/ci.yml` « Contrôles » : Clippy `-D warnings`, `cargo test --workspace`, `npm ci`, `npm run wasm`, `npm run check` sur Ubuntu, à chaque push et pull request sur main ; builds de bureau toujours manuels.

**Budgets (AUD-005).** `fill_lines_multi` refuse avant d'allouer (deux points par ligne au moins), `fill_rings` estime le nombre d'anneaux (huit points chacun) avant le premier décalage ; refus en quelques millisecondes pour un espacement de 0,000 001 mm. `arrange` refuse au-delà de 2 millions de points (copies, puis adhésion) avant de les construire : `setup.too_many_points`.

**Export CLI (AUD-010).** `write_atomic` : temporaire voisin, `sync_all`, renommage, temporaire retiré en cas d'échec ; test en dossier en lecture seule.

**Stockage du poste (AUD-006, AUD-009).** `storage.svelte.ts` : lectures contrôlées (forme), valeur mal formée recopiée sous une clé `.mise-de-cote-<date>` et signalée, jamais effacée ; écriture qui retient l'échec par clé ; bandeau « Non enregistré sur ce poste » avec « Exporter ma bibliothèque ». Menu Fichier : exporter / importer la bibliothèque (`fabweave.library`, version 1 ; import sans remplacement, doublons au même texte sautés). Modèles personnels : même nom exact = mise à jour avec « Annuler » ; nom différent au même identifiant = suffixe `-2`, `-3`…

**Vérification.** Tests : budgets du remplissage (refus en moins d'une seconde), copies au-delà du budget refusées sans être construites, export CLI atomique ; suite complète et Clippy strict. **Non vérifié** : bandeau, mise de côté, export / import de la bibliothèque et suffixes dans un navigateur (pas de tests de l'interface avant le lot 3 ; navigateur de l'agent indisponible).


## 2026-11-28 — Spécifications de la fin de la feuille de route ; R-026

**Choix de l'utilisateur** (questions groupées, développement à enchaîner sans relecture séparée) : G-code toujours demandé (R-026) ; envoi à l'imprimante écarté (R-013) ; serveur MCP dans l'outil `fabweave` (R-014) ; atelier avec éditeur de code et éditeur de nœuds de programmation visuelle complète (R-015) ; lot 3 de l'audit sans notarisation (R-010) ; v1.0 sans version web : documentation FR / EN, installeurs non signés publiés ensemble, fiches de validation (R-011) ; À propos avec la figure (R-019) ; ADR de R-012 sur la base de l'essai du 29/10, sans arrêt. R-007 passé à tester (code des trois étapes fait).

**R-026.** `lib/save.ts` : bureau, dialogue natif avec l'extension et le dernier dossier d'export (`export-dir.v1`), commande `write_bytes` (octets bruts dans le corps de la requête Tauri, chemin dans l'en-tête `x-path`, écriture atomique partagée avec `write_file`) ; web, `showSaveFilePicker` quand il existe, sinon Téléchargements ; annuler n'exporte rien. G-code, paquet `.gcode.3mf`, image PNG, profil TOML, bibliothèque et projet (web) passent par là. **Non vérifié** : dialogues dans l'application (pas d'accès à l'écran).


## 2026-11-28 — R-010 : audit technique, lot 3

**Moteur relançable (AUD-007).** `EngineClient` : `#fail` rejette toutes les demandes en cours (`engine.failed`), vide la file des calculs, prévient le store ; `restart()` termine le Worker et en crée un neuf. Le Worker répond à chaque demande même si le WebAssembly n'a pas pu se charger. Store : `restartEngine()` recharge tout, bandeau « Le moteur de calcul s'est arrêté » avec « Relancer le moteur ».

**Révisions (AUD-008).** Synchronisations en file (`#syncChain`), compteur `syncing` ; l'export et l'enregistrement du projet attendent la file ; bouton d'export désactivé pendant un chargement ou un calcul.

**CSP.** Greffon Vite qui écrit la politique dans la page : scripts, WebAssembly (`wasm-unsafe-eval`), Worker, images et polices de l'application seulement, aucune connexion extérieure ; IPC de Tauri permis dans la version construite, WebSocket de Vite en développement. Script de thème sorti de la page (`public/theme-init.js`).

**Tests de l'interface.** Playwright (Chromium sans fenêtre), `npm run test:ui`, dans la CI : export d'un G-code avec son projet, paramètre modifié, export après changement d'imprimante, projet enregistré puis rouvert, bibliothèque exportée puis réimportée, stockage plein signalé, panne du moteur et relance, connexion extérieure bloquée ; aucune violation de CSP tolérée. 8 réussis en 30 s.

**Non vérifié.** La CSP dans l'application de bureau (IPC de Tauri) : application non lancée par l'agent ; à vérifier à la première reconstruction (A-031).


## 2026-11-28 — R-019 : À propos et figure

Noyau Hairline et figure `ripple-vase` repris tels quels de la page autonome dans `ui/src/lib/figure/` (modules, déclarations de types minimales), composant `Figure.svelte` (scène 400 × 320, plaque et trait vif tirés des jetons `--hairline-*`, ajoutés à `app.css` comme dans le kit), fenêtre `AboutDialog` ouverte depuis le menu Fichier et l'aide. Test Playwright dans les deux thèmes ; **captures regardées** (Playwright, 1 440 × 900) : figure lisible dans les deux thèmes, pointeur qui lève le relief. Premier contrôle visuel de la figure, qui avance A-011 sans la clore (parcours et 240 px restent à juger par l'utilisateur).


## 2026-11-28 — R-014 : serveur MCP

`fabweave mcp` : JSON-RPC 2.0 sur stdio, un message par ligne, sans nouvelle dépendance ; `initialize`, `ping`, `tools/list`, `tools/call`, notifications ignorées, méthode inconnue → `-32601`. Sept outils : `list_catalog`, `list_profiles`, `read_spec`, `read_model`, `check_model`, `render_preview` (PNG de `image::thumbnail`, contenu image MCP), `export_gcode` (écriture atomique, refus en erreur). `build.rs` intègre catalogue, profils, WEAVE_FORMAT et prompt au binaire. Test : une session complète (succès et erreurs) ; image regardée (« Forme libre », pétales et torsion lisibles). Documentation `docs/MCP.md`. **Non vérifié** : branchement réel dans Claude Desktop ou Claude Code (A-033).


## 2026-11-28 — R-012 : habiller un volume (v1.1)

**Décision** : ADR-0010 (acceptée, sur la base de l'essai du 29/10) : motif = `.weave` avec `[meta] motif = true` qui reçoit `form` ; forme importée ou paramétrique ; suivi de la surface ; forme dans le projet (version 2).

**Moteur.** `form.rs` repris de `essai/habillage`, étendu : 3MF (`read_zip_entry`, maillage de `3D/3dmodel.model`), axe vertical, formes paramétriques (`ParamForm` : silhouette, section, torsion), longueur le long de la paroi (`length_at`, `z_at_length`), `FormSource` (maillage en base64 et axe, ou paramétrique) enregistrée dans le projet ; index des sommets en table de hachage (ordre de lecture gardé). Poste de travail : `set_form`, `set_form_built`, `form_missing`. Outil : `--form`, `--axis`, `--form-param`.

**Motifs.** `motifs/` : maille et ondulations (essai, passés au suivi de la surface), écailles, vermicelles, gouttes, abat-jour (nouveaux). La maille heurtait (garde-buse) sur des arêtes vives torsadées : ses tours voisins ne tombent plus en face au-delà d'un pas de 0,9 mm ; pas par défaut ramené à 0,8 mm, aide qui le dit.

**Interface.** Volume STL ou 3MF déposé ou ouvert (⌘O, dialogue du bureau), panneau « Forme à habiller » (nom, encombrement, durée du tranchage, pente, axe, forme paramétrique avec éditeur de courbe, retirer), aperçu du volume en traits fins dans la vue, motifs au catalogue (rubrique Motifs), forme rouverte avec le projet.

**Vérification.** Tests : six motifs × quatre familles (hexagone, pentagone torsadé, révolution, pétales torsadés) sans message bloquant, G-code déterministe, G-code d'un motif rouvert avec sa forme (même G-code), refus nommant la hauteur, 3MF et axe, forme paramétrique et longueur de paroi ; Playwright : volume déposé et habillé, 200 000 triangles lus et tranchés en 458 ms dans le navigateur (critère : 1 s) ; capture regardée (volume organique en ondulations). **Non vérifié** : impressions (une par famille), fichiers réels d'utilisateurs.


## 2026-11-28 — R-015 : atelier (code et nœuds)

**Choix** (de l'utilisateur, 28/11) : éditeur de code et éditeur de nœuds de programmation visuelle complète, dans un mode « Atelier ».

**Éditeur de nœuds.** `ui/src/lib/workshop/nodes.ts` : catalogue de 60 nœuds (paramètres curseur, entier, case, choix, courbe, image ; machine ; calcul, fonctions, bruit, courbe ; comparaisons et logique ; formes de points ; transformations et copies ; formes natives section, cage, révolution ; effets ; remplissages ; actions imprimer, déplacer, vitesse, ventilateur, note, pause, boucle, condition). Les données sont des expressions, les actions s'enchaînent par leur fil « suite » depuis Départ ; boucles et modulations ouvrent une portée (variables `i`, `t`, `x`, `y`, `z`), les expressions qui n'en dépendent pas sont hissées hors de la boucle. Erreurs à code stable (`no_start`, `unconnected`, `scope`, `cycle`…) qui marquent le nœud. Le graphe est rangé en tête du `.weave` (`# fabweave.graph <base64>`) et rouvert seulement s'il réécrit le texte à l'identique. Interface : glisser les nœuds et le fond, molette, fils tirés d'une sortie vers une entrée compatible (types vérifiés), clic sur un fil pour le retirer, cadrage automatique.

**Éditeur de code.** CodeMirror 6 : TOML puis Rhai (`StreamLanguage`), complétion de l'API, de `printer` et des paramètres déclarés, messages du moteur soulignés à leur ligne, lignes repliées à la largeur, graphe encodé replié en « ⋯ ». Code modifié à la main : le graphe est détaché (bandeau, « Réécrire le code depuis le graphe »).

**Brouillon.** Le store tient un brouillon (`atelier/brouillon`, mémorisé sur le poste, rubrique « Atelier » du catalogue) ; le modèle affiché se relit quand son texte change (comparaison du texte, plus seulement de l'identifiant). « Enregistrer » l'ajoute à Mes modèles, l'icône de téléchargement exporte le `.weave`.

**Vérification.** `npm run test:nodes` (5 tests, dans la CI) : code d'un graphe accepté par `fabweave check`, graphe « courbe → révolution → effet → impression » aux mêmes mesures que le modèle écrit à la main, graphe rouvert identique, boucle et modulation, erreurs de portée et d'entrée. Playwright, 4 scénarios : vase de départ calculé et enregistré, nœud ajouté et relié écrit dans le code, erreur soulignée et graphe détaché, complétion ; captures regardées (nœuds cadrés, code lisible). **Non vérifié** : impression d'une forme composée en nœuds, ergonomie sur un vrai poste (A-036, A-037).

**Correctif CI (même jour).** Node 22 de la CI refuse un dossier comme argument de `node --test` : `npm run test:nodes` passe le motif `tests/*.test.ts`.


## 2026-11-28 — R-011 : préparation de la v1.0

**Guide d'utilisation** `docs/guide/` : onze pages en français et en anglais, mêmes noms de fichiers et mêmes sections (installer, prise en main, catalogue et paramètres, imprimantes et filaments, préparation, projets et bibliothèque, export, messages, habiller un volume, atelier, écrire un modèle), libellés relus contre `fr.ts` et `en.ts`. Lien « Guide d'utilisation » dans l'aide, et « Guide » d'À propos, vers la langue de l'interface. Dans l'application de bureau, les liens `https://` ne s'ouvraient pas (la fenêtre les ignore) : commande `open_link` (https seulement, sans espace ni guillemet) qui les confie au navigateur du système.

**Fiches de validation** `docs/validation/` : 39 fiches (33 modèles, 6 motifs) au même gabarit, toutes « à imprimer », tableau récapitulatif.

**Publication** `.github/workflows/release.yml` (remplace `windows.yml` et `linux.yml`) : un tag `v*` vérifie que le numéro est le même partout (workspace, bureau, Tauri, interface), crée la version en brouillon, construit DMG (macOS 14), NSIS (Windows) et AppImage + .deb (Ubuntu 22.04), puis la publie seulement si les cinq paquets sont là ; pré-publication si le numéro a un tiret. Notes de version bilingues avec la marche à suivre des installeurs non signés (`.github/release-notes.md`).

**Vérification.** `npm run test:nodes` : 9 tests (dont 4 pour la documentation : pages et sections FR = EN, liens internes, exemple de « Écrire un modèle » accepté par `fabweave check`, une fiche par modèle au même gabarit et listée). `cargo check` du crate bureau. **Non vérifié** : le workflow de publication (jamais lancé : il attend le tag de pré-publication `v1.0.0-rc.1`), `open_link` sur les trois systèmes.
