# Motion design v3 — catalogue des techniques (étude du 2026-12-13)

Sources étudiées (fichiers d'étude hors git dans `capture/etude-wakoon/`, `capture/etude-refs/`) :
17 réalisations d'une agence de montage (shorts, pubs, VSL, YouTube, podcasts), puis les références
d'Ashanti (`capture/Vidéo inspiration…`, `capture/Exemples…`). Méthode : planches à 2–4 i/s pour repérer,
puis **toutes les images** (25/30 i/s) autour de chaque technique ; audio séparé (Demucs) + outil
`capture/etude-wakoon/outils/sfx_finder.py` pour les sons d'effet.

Règle : on reproduit les **techniques** (mouvements, timings, mises en page, rythme). On n'intègre aucun
fichier (image, son, vidéo) extrait de ces vidéos : nos visuels viennent de bibliothèques à licence OK
(Fluent Emoji 3D MIT, flag-icons MIT, Lucide MIT…), de l'utilisateur, ou sont générés ; nos sons d'effet
viennent de banques à licence commerciale vérifiée ou d'un générateur (ElevenLabs Sound Effects).

## A. Sous-titres

| # | Nom | Description précise (mesurée image par image) | Polices (déjà dans SemGen) |
|---|---|---|---|
| A1 | Éditorial duo | Sans gras serré blanc + **mot clé en serif italique**. Chaque nouveau mot arrive à ~35 % d'opacité, ~8 px plus bas, et monte à sa place en 5 images (≈170 ms, ease-out). Les lignes sont **décalées** (2ᵉ ligne poussée à droite). Le bloc change de place d'une phrase à l'autre (gauche / centre / droite, haut / bas du buste). | Manrope / Inter Tight 700 + Instrument Serif / Playfair Italic |
| A2 | Mot surligné | Le mot clé serif italique foncé apparaît dans une **boîte claire** (menthe/blanc cassé) : d'abord un trait vertical, la boîte s'ouvre de gauche à droite en 4 images (≈130 ms), le texte fond dedans en 2 images. Pas d'arrondi, pas d'ombre. | Instrument Serif Italic |
| A3 | Gros mot clé | Un mot clé seul (« oui ») en serif italique 2,5× plus grand, posé sous la ligne, avec un petit point décoratif. | Playfair Display Italic |
| A4 | Titre en haut | Un titre de 2–3 mots en haut de l'image (« l'analyse **fondamentale** », « ne suffit pas » en boîte), indépendant des sous-titres du bas. | idem A1/A2 |
| A5 | Un mot à la fois, MAJUSCULES | Un seul mot à l'écran, blanc gras ; les mots forts en capitales condensées plus grandes avec **halo lumineux** (glow doux). | Bebas Neue / Anton + Montserrat 700 |
| A6 | Capitales larges | Capitales très larges blanc + 2ᵉ ligne en couleur (bleu électrique), 2 lignes serrées. | Unbounded 800 / Dela Gothic One |
| A7 | Typo cinétique empilée | Mots de tailles très différentes empilés (« Pour / **savoir** / si ton / **contenu** / est vraiment / **clair** »), chaque mot pousse les autres, couleur d'accent (cyan) sur les mots forts, léger glow. | Poppins / Sora 800 |
| A8 | Texte dégradé / crochets | Mots clés remplis d'un dégradé (cyan→vert, ou multicolore « 24h/24 ») ; précisions entre crochets « [3 piscines] » en italique. | Inter / Sora |

## B. Pages graphiques (plein écran, la personne disparaît 1,5–4 s)

| # | Nom | Description |
|---|---|---|
| B1 | Page couleur unie | Fond uni (vert foncé, menthe). Coupe sèche. Texte A1 en haut, **image produit** en carte arrondie au centre, qui entre en fondu + échelle 1,03→1 en 6 images (200 ms). |
| B2 | Page texte seul | Fond menthe, 2 lignes (sans + serif italique), lettres révélées de gauche à droite avec flou → net. |
| B3 | Objets flottants | Objets détourés (billets) dans les coins, **flous** (profondeur de champ), qui dérivent lentement. Fondu + flou de mouvement à l'entrée. |
| B4 | HUD sombre | Fond vert/bleu nuit avec brume, vignette, **règles pointillées** verticales sur les bords. Gros chiffres en contour qui défilent (compteur), puis chiffre plein vert lumineux. |
| B5 | Objet 3D + chiffre | Objet 3D (clé, passeport, avion) qui tombe/tourne + prix en vert lumineux ; prix barré puis remplacé (« ~~100000 FCFA~~ → 24H POUR L'OBTENIR »). |
| B6 | Épingles + trajet | 2 épingles de carte avec drapeaux entrent depuis la droite (flou de mouvement, petit rebond), puis une **ligne pointillée en arc** se dessine de l'une à l'autre (400 ms). Titre « ALLER-RETOUR » glow. |
| B7 | Étape (pastille iPhone) | Mur clair avec **ombres de fenêtre** + grille fine. « Étape 1 » en italique gras, puis une pastille sombre naît d'un trait vertical → carré → pastille large (≈600 ms), icône à gauche, texte qui s'écrit lettre par lettre. |
| B8 | Carte photo + légende | Même mur, photo en carte droite (jamais inclinée), légende capitales dessous (« PALM JUMEIRAH »). Changement de photo sur le mot. |
| B9 | Graphe qui se parcourt | Points (nœuds lumineux) reliés par des **pointillés qui se dessinent** ; la **caméra suit** le trajet de nœud en nœud (Fournisseur → Livraison → Entrepôt → Client), ondes autour du nœud final. |
| B10 | Cartes en verre | Cartes « Étape 1 / Étape 2 » en verre dépoli (glassmorphism), icône, titre, texte ; grand mot en contour qui défile derrière (« DROPSHIPPING »). Glisse latérale d'une carte à l'autre. |
| B11 | Frise 01-02-03 | Ligne verticale lumineuse avec nœuds 01/02/03 ; la caméra descend, une carte s'ouvre à chaque nœud (icône + titre + question). |
| B11-bis | Détail mesuré (frise) | Zoom caméra rapide (~70 ms, flou de mouvement) vers le nœud 01 ; la **carte apparaît vide d'abord** (contour lumineux arrondi), puis le titre se révèle avec flou → net, l'icône « pop », le sous-titre s'écrit mot par mot (≈500 ms en tout). Trait néon qui relie le nœud à la carte. |
| B12 | Interface | Faux écran (barre de recherche Instagram/Google, notification « Nouvelle commande Shopify », rangée d'icônes réseaux qui apparaissent une à une dans une pastille). |
| B13 | Carte 3D + itinéraire | Survol de ville, tracé lumineux qui se dessine, épingles, temps de trajet. (Pour plus tard : demande une vue satellite.) |
| B14 | Prix qui défile | Pastille blanche avec un montant qui monte (5 926 € → 112 600 €) sur une image du bien. |

## C. Sur la vidéo de la personne

| # | Nom | Description |
|---|---|---|
| C1 | Jump-zoom | Changement de cadrage **à chaque phrase** (plan large ↔ serré, parfois décalé à gauche/droite), plus un zoom lent continu dans le plan. |
| C2 | Image derrière la tête | Carte arrondie (drapeau qui flotte) en haut de l'image, **derrière la tête** de la personne (détourage), fondu en 6 images ; change sur le mot (USA → zone euro). Aussi : points d'interrogation 3D derrière la tête. |
| C3 | Noir et blanc qui rétrécit | Sur une répétition (« c'est cher… c'est très cher »), la vidéo passe en N&B dans un cadre qui **rétrécit par paliers** à chaque reprise (100 % → 90 % → 78 %), sur fond noir ; sortie par un **flash de pellicule** (light leak). |
| C4 | Montage d'accroche | 0–3 s : un plan b-roll différent par mot (0,5 s chacun), habillage caméscope (« PLAY ▸ »). |
| C5 | Objet à côté du sujet | Petit objet 3D/emoji à côté de la tête sur le mot (colis, chariot, check). |
| C2-bis | Détail mesuré (« ? » 3D) | Étincelle lumineuse au point d'apparition (1 image), puis 2 « ? » 3D cyan qui naissent par échelle 0 → 1,15 → 1 (≈170 ms) de part et d'autre de la tête, décalés de 4 images ; **anneau lumineux** en ellipse qui tourne autour du mot « demande-toi ». |
| C7 | Presse-papiers cinétique | Fond marbre clair, presse-papiers vu de dessus, léger zoom avant continu ; chaque mot arrive par en dessous (≈100 ms) et **pousse le bloc** vers le haut ; mots forts en cyan gras 2× plus grands, les autres noirs moyens. |
| C6 | Capture d'écran zoomée | Enregistrement d'écran assombri, zoom sur la zone utile. |

## D. Son (mesuré avec `sfx_finder.py` sur 8 shorts/pubs, 85 effets retenus)

**Règle n° 1 : un effet = un événement à l'écran.** 80 des 85 effets tombent sur un changement d'image
(coupe, page qui arrive, objet qui apparaît). Aucun effet « décoratif » au hasard.

**Dosage** : 0 à 13 effets par minute (médiane ≈ 8/min). Un short n'en a aucun : la musique porte tout
(la basse entre sur la phrase clé). Les effets restent **sous la voix** (jamais plus forts qu'elle).

| Type | Nb | Durée médiane | Quand | Calage mesuré |
|---|---|---|---|---|
| Impact / boom grave | 31 | 260 ms | coupe sèche vers une page graphique, jump-cut sur un mot fort, chiffre qui tombe | image **+20 ms** après le début du son (synchro) |
| Clic court | 20 | 65 ms | apparition d'un élément d'interface (pastille, carte, icône, chaque plan de l'accroche) | **+10 ms** (synchro image) |
| Pop / tap | 14 | 130 ms | objet 3D ou icône qui naît (échelle 0 → 1,15 → 1) | l'objet apparaît **60 ms avant** le pop (le pop tombe sur le rebond) |
| Whoosh qui descend / swoosh | 5 | 340 ms | glisse ou transition vers la personne | la coupe arrive **100 ms après** le début du whoosh |
| Riser (monte) | 5 | 310 ms | juste avant un temps fort / une page | coupe **≈100 ms** après le début |
| Souffle long | 4 | 725 ms | mouvement de caméra (zoom vers un nœud, survol) | synchro au début du mouvement |
| Effet long (flash pellicule…) | 5 | ≈1 s | transition flash / light leak | flash **≈150 ms** après le début |
| Ding | 1 | — | notification (« nouvelle commande ») | synchro |

Écoute : `capture/etude-wakoon/sfx/<n°>/index.html` (extraits d'étude, hors git, **jamais dans le produit**).
Pour SemGen : mêmes **types** et mêmes **calages**, avec des sons de banques à licence commerciale
vérifiée ou générés, mixés ≈ −18 à −12 dB sous la voix.

## E. Ce qu'il faut pour le faire dans SemGen

1. **Détourage** (déjà planifié, `docs/BRIEF-FABLE.md` §3) → C2, texte derrière la tête.
2. **Moteur de « pages »** Remotion paramétrable (B1–B12) : Claude choisit la page et remplit les textes,
   chiffres, icônes ; images de l'utilisateur ou bibliothèques libres.
3. **Bibliothèque d'objets** : Fluent Emoji 3D (MIT) pour les objets, flag-icons (MIT) pour les drapeaux,
   Lucide (MIT) pour les icônes d'interface.
4. **Styles de sous-titres** A1–A8 (polices déjà présentes).
5. **Sons d'effet** : bibliothèque à licence vérifiée, posée selon les règles tirées de l'étude.
