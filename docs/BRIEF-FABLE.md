# Brief pour Fable — reprendre SemGen et monter le niveau (rédigé 2026-12-06 par Opus)

> À lire EN PREMIER, avant `docs/PROGRESS.md`. Puis lire `CLAUDE.md` (règles non négociables) et la mémoire.
> Ashanti (fondateur, débutant, Bénin) parle français simple. Mode autonome : tu fais tout jusqu'au bout
> sans demander, tu déploies à chaque tâche finie, tu vérifies toi-même en vidéo (Playwright + rendus).

## 0. Ce qu'Ashanti attend de toi (ses mots, 06/12)

- « Le but, c'est d'avoir des trucs de qualité **ultra avancée**. » Niveau monteur After Effects, jamais CapCut.
- Le **b-roll automatique actuel est jugé mauvais** (« tu ne t'en sors pas du tout bien ») alors qu'il a fourni
  des tonnes de vidéos de référence. C'est la priorité n°1 de qualité.
- Monter le niveau **du site** (design de l'app + pages) : « le design ce n'est pas encore ça ».
- Ne jamais copier un concurrent (Caption Studio, Submagic, cardboard.ai) : s'inspirer, faire mieux.

## 1. Ordre de travail

0. **Audit complet de tout SemGen + plan de montée en niveau** (section 1bis) — AVANT tout le reste.
1. **Refaire le b-roll au niveau pro** (section 2).
2. **Finir le détourage + texte derrière la personne** (section 3 — plan décidé, rien de codé sauf le modèle).
3. **Passe design du site et de l'éditeur** (section 4).
4. Ensuite : sound design à refaire avec ses exemples (`memory/project_sound-design-a-refaire.md`).

Une tâche à la fois ; `npm run lint && npm run typecheck && npm run test` verts ; commit ; déploiement ; vérif prod ;
mise à jour `docs/PROGRESS.md` + mémoire **tout de suite** (le chat peut être coupé à tout moment).

## 1bis. Chantier 0 — audit complet de SemGen (demande d'Ashanti, 06/12)

Ashanti veut « passer à un niveau supérieur » : tout le site, l'organisation, et des outils plus performants.
Avant de coder, faire un état des lieux honnête, sans complaisance, et en tirer un plan. Durée visée : une session.

1. **Parcours réel de bout en bout, en prod** (likolight.com/semgen), sur mobile ET ordinateur, avec une vraie
   vidéo (personne réelle) : connexion → envoi → transcription → correction → styles → montage auto → b-roll →
   traduction → export → téléchargement. Captures + chronomètre à chaque étape.
2. **Note sur 10 de chaque outil** (transcription, correction, styles de sous-titres, montage auto/coupes, zoom,
   recadrage, b-roll, traduction, export, tableau de bord, connexion, accueil) selon : qualité du résultat,
   facilité (Ashanti débutant = l'utilisateur type), vitesse, beauté, fiabilité. Pour chacun : ce qui est faible,
   ce que ferait un outil haut de gamme (Submagic, Caption Studio, cardboard.ai, CapCut desktop — s'inspirer, ne
   jamais copier), et ce que SemGen peut faire de MIEUX.
3. **Vitesse mesurée** : temps de chargement de chaque page (mobile 4G simulée), délai avant aperçu vidéo,
   durée transcription / montage / export pour 1 min de vidéo, poids du JavaScript. Fixer des objectifs chiffrés.
4. **Organisation du code et du projet** : dossiers en double ou morts, composants trop gros
   (`captioned-video.tsx` ≈ 2 000 lignes, l'éditeur), tests manquants (E2E du parcours principal), erreurs Sentry,
   dette à rembourser. Proposer un rangement simple, sans tout réécrire.
5. **Chemin vers le lancement payant** : ce qui manque pour encaisser (offres/abonnements, page de prix,
   FedaPay/pawaPay, crédits, e-mails Resend, mentions légales, filigrane IA) — voir `docs/ROADMAP.md`,
   `docs/COSTS.md`, `memory/project_idee-offres-abonnements.md`. Les prix restent la décision d'Ashanti.
6. **Livrable** : `docs/AUDIT-2026-12.md` = tableau des notes + top 10 des améliorations à plus fort effet
   (effet / effort / coût) + plan par étapes. Puis un **résumé en français simple pour Ashanti** (10 lignes max)
   et la mise à jour de `docs/ROADMAP.md`. Ensuite enchaîner directement sur les chantiers 1 à 3 en tenant compte
   de l'audit (l'ordre peut changer si l'audit le justifie : le dire clairement).

## 2. B-roll : ce qui ne va pas et ce qu'il faut faire

**Existant** (`src/features/broll/` + `src/trigger/place-broll.ts`) : l'utilisateur envoie photos/clips, Claude Haiku
choisit la phrase et 1 mise en page parmi **3 seulement** (plein écran zoom/volet + Ken Burns, carte Polaroid
inclinée, moitié haute) — `broll-layer.tsx`. Résultat : répétitif, générique, entrées/sorties banales, rien n'est
calé sur le rythme de la voix, pas de détourage, pas de composition avec les sous-titres.

**Méthode obligatoire avant de coder :**
1. Étudier IMAGE PAR IMAGE les références d'Ashanti :
   - `capture/Vidéo inspiration style, police et animation/` (21 vidéos ; analyses texte déjà faites dans
     `docs/features/inspiration/analyse-v01…v17.md` — les relire, puis regarder les moments b-roll eux-mêmes),
   - `capture/Exemples de style d'animation de texte sur vidéo/` (5 vidéos),
   - `docs/features/cardboard-analyse.md` (168 démos cardboard.ai analysées).
   Extraire les images avec FFmpeg (ex. `ffmpeg -i v.mp4 -vf "fps=6,scale=270:-1,tile=6x4" planche-%02d.jpg`)
   et noter pour CHAQUE apparition de média : durée, entrée (frame par frame : masque, échelle, flou, vitesse,
   courbe), cadre (forme, ombre, bord, rotation), position par rapport au visage et au texte, sortie, son associé,
   synchronisation avec le mot prononcé. Écrire le catalogue dans `docs/features/broll-catalogue.md`.
2. En tirer **au moins 12 mises en page** vraiment différentes (ex. : split écran animé, fenêtre qui se déplie,
   photo découpée qui passe derrière la personne une fois le détourage fini, grille de 2-3 médias, cadre arrondi
   qui suit le visage, « page de magazine » plein cadre avec titre, insert coin avec masque circulaire, transitions
   « match cut » sur le mot clé, etc.). Les choisir d'après le catalogue, pas d'après mon idée.
3. Le choix par l'IA doit varier (jamais deux fois la même mise en page d'affilée), caler l'entrée sur le **début du
   mot clé** (timestamps mot par mot dispo), régler la durée sur la phrase, et composer avec les sous-titres
   (les sous-titres se déplacent / changent de style pendant un b-roll plein écran).
4. Vérifier en rendant de vraies vidéos (personne réelle, JAMAIS la vidéo dessin animé N&B) et les mettre dans
   `VIDEOS-RESULTATS/<date>-broll-v2/` puis ouvrir le dossier pour Ashanti. Aperçu = export, toujours.

Pièges connus : ids des médias 8–32 caractères [a-z0-9] ; temps en temps SOURCE (suit les coupes) ;
le code lu par Remotion utilise des imports **relatifs** (pas `@/`) ; redéployer le site Remotion après changement.

## 3. Détourage + texte derrière la personne (plan décidé, à coder)

- Modèle **MODNet** (Apache-2.0, `Xenova/modnet`), **déjà téléchargé** : `models/modnet.onnx` (25 Mo) +
  `models/LICENSE-modnet`. Entrée `input` [1,3,H,W] RGB, normalisation (x/255−0.5)/0.5, H et W multiples de 32 ;
  sortie `output` [1,1,H,W] = masque 0..1. Déjà embarqué par `additionalFiles(models/*.onnx)` dans `trigger.config.ts`.
  Ajouter la ligne dans `docs/THIRD_PARTY.md`.
- **Mesures de vitesse (PC d'Ashanti, CPU)** : 288×512 → 515 ms (1 thread) / 309 ms (2 threads) ;
  224×384 → 294 / 184 ms ; 160×288 → 154 / 76 ms. ⇒ à 30 i/s c'est trop lent image par image.
  Solution : calculer le masque à ~10–15 i/s en 224×384 (ou essayer `onnx/model_quantized.onnx` / fp16, plus
  rapides), machine Trigger `large-1x` (4 vCPU) avec 2 sessions en parallèle, puis **agrandir et interpoler** les
  masques entre deux calculs ; adoucir le bord (flou 1–2 px) pour éviter le scintillement.
- Tâche Trigger `cutout-person` (copier le schéma de `src/trigger/track-faces.ts` : réclamation atomique,
  statut `cutout_status`, `onFailure`, règle des 20 min) : FFmpeg décode l'aperçu → masques MODNet → second FFmpeg
  `alphamerge` → **WebM VP9 avec alpha** (`-c:v libvpx-vp9 -pix_fmt yuva420p -deadline realtime -cpu-used 8`),
  même résolution que l'aperçu (règle : jamais dégrader l'export), stocké `videos/<user>/<projet>/cutout.webm`.
  Migration : colonnes `cutout_key`, `cutout_status` (DEV puis PROD, voir PROGRESS pour `supabase link`).
- Rendu : dans `EditedVideo` (`src/features/edit/remotion/edited-video.tsx`), ajouter un mode `cutout`
  (src = cutout, `OffthreadVideo transparent`, muet, pas de fond flou, pas de sons ni flash) avec les MÊMES coupes,
  zoom et recadrage ; le poser AU-DESSUS des sous-titres dans `captioned-video.tsx` quand le réglage
  « Texte derrière la personne » est actif ; masqué pendant les b-roll. Le texte doit alors être placé plus haut /
  plus gros (derrière la tête), comme dans les références cardboard.
- **Décision d'Ashanti (06/12) : le texte doit être DERRIÈRE la personne aussi dans l'aperçu iPhone** (il teste sur
  son téléphone ; aperçu = export). Safari ne lit pas le WebM alpha → produire plutôt un **masque noir et blanc en
  MP4 H.264** (`mask.mp4`, lisible partout) et, dans l'aperçu, redessiner la personne par-dessus le texte dans un
  `<canvas>` (image de la vidéo + masque, `globalCompositeOperation`) synchronisé sur l'image courante. À l'export
  (Lambda, Chrome), même rendu (même composant, ou WebM alpha si plus simple — le résultat doit être identique).
  Vérifier en vrai sur iPhone/Safari (Playwright WebKit) ET Chrome.
- Coût CPU ≈ 0,06 $ / 3 min ; gratuit avec limite par jour (le prix est une décision d'Ashanti, ne pas facturer).

## 4. Design du site et de l'éditeur

- Lire `docs/features/09-ui-ux.md`, `memory/project_editeur-mobile-tiroir.md`, `capture/design/`.
- Ashanti teste sur **son téléphone** : mobile d'abord. Pages : accueil, connexion (refaite façon sombre + serif +
  Google), tableau de bord, éditeur. Objectif : un rendu de studio haut de gamme (typo soignée, espaces,
  micro-animations Framer Motion sobres, états vides beaux, chargements élégants).
- Couleurs uniquement par tokens (aucun #hex dans les composants), textes dans `messages/fr.json` + `en.json`.
- Licences : MIT/ISC/Apache/BSD/OFL uniquement ; 21st.dev / rareui = inspiration seulement.
- Vérifier chaque écran en captures Playwright (desktop, tablette, mobile, clair/sombre) avant de rendre la main.

## 5. Mise en ligne (rappel)

- Site : `TMPDIR=<scratchpad> sh scripts/deploy-cloudflare.sh` (finit en « Filename too long » = sans gravité si
  « Current Version ID » s'affiche), puis `git worktree prune`.
- Remotion : `node --env-file=.env.local node_modules/@remotion/cli/remotion-cli.js lambda sites create src/remotion/index.ts --site-name semgen-captions --region eu-north-1`.
- Tâches : `npx trigger.dev@4.9.3 deploy` (version épinglée !) ; suivi `npx trigger.dev@4.9.3 runs list -e prod`.
- Ne jamais lire `.env*`. Toujours relier Supabase sur DEV (`lbigqadoaciuvvhdhitr`) après une action PROD.

## 6. État au moment du passage de relais (06/12 ~10 h 45)

- Tout est en ligne jusqu'au commit b-roll (00bc344) : Worker Cloudflare du 06/12 02 h 10, site Remotion et
  Trigger PROD redéployés le 06/12 matin.
- B-roll : pas encore testé EN PROD (testé en DEV seulement) → le tester en prod en premier.
- Détourage : modèle téléchargé (`models/modnet.onnx`) + aides pures testées `src/features/cutout/modnet.ts` (taille d entrée, conversion RGB → tenseur, masque → octets gris, mélange de 2 masques). Reste : tâche `cutout-person`, migration, rendu, réglage dans l éditeur.
