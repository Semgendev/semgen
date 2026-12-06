# Catalogue b-roll (étude des références d'Ashanti, 2026-12-06)

Source : planches 2 images/s de `capture/broll-etude/` (r01…r26, voir `index.txt`). Étudiées en détail :
r04, r05, r06, r09, r10, r11, r12, r14, r16, r22, r23, r24. But : s'inspirer des gestes de montage, jamais
copier un visuel.

## Ce que font les monteurs pro (constats)

1. **Le média tombe sur le mot** : l'image apparaît au moment exact où le mot qui la nomme est dit (r05
   « O EDITOR » sur « editor », r23 « MLP », r14 « loyal »). Jamais au début de la phrase par défaut.
2. **Le visage reste souvent visible** : bandeau en haut (r04), carte à côté de la tête (r05), moitié haute
   avec la personne dessous (r09), collage autour de la tête (r05). Le plein écran est réservé aux temps forts.
3. **Pages claires éditoriales** : fond papier / blanc / quadrillé, photo détourée ou carte arrondie, petit
   mot au-dessus + mot clé énorme en dessous (« sandwich » r10, r22, r23), titre serif italique (r10).
   Pendant ces pages, il n'y a pas de sous-titres classiques : le texte de la page EST le sous-titre.
4. **Entrées** : coupe sèche (r16), volet/fenêtre qui se déplie (r09 carte blanche), iris rond (r24),
   pop avec rebond (r05 carte), photo qui monte en fondu depuis le bas (r23 poignée de mains N&B),
   flash lumineux chaud entre deux plans (r09, r24).
5. **Cadres** : coins arrondis 4–8 %, ombre douce longue, légère rotation 2–6° (cartes), anneau blanc
   (médaillon), fondu en dégradé au lieu d'un bord net (bandeau, moitié haute, N&B).
6. **Durée** : 1,5 à 4 s, calée sur la phrase ; jamais deux mises en page identiques de suite ; alternance
   page claire / plan de la personne.
7. **Mouvement continu** : zoom lent (Ken Burns) ou dérive légère pendant tout le plan, jamais figé.

## Les 12 mises en page codées (`src/features/broll/remotion/broll-layer.tsx`)

| Id | Nom (FR) | Inspiré de | Entrée / sortie |
|---|---|---|---|
| full | Plein écran | r16 | coupe sèche + « punch » 1,05→1, zoom lent |
| card | Carte photo | r05 | pop incliné + flou → net |
| split | Moitié haute | r09 | glisse du haut, bord bas fondu |
| band | Bandeau | r04 | fondu + flou, dégradé vers la vidéo |
| side | Carte à côté | r05 | ressort depuis le côté, coins arrondis |
| corner | Médaillon | r24 | pop rond avec anneau blanc |
| window | Fenêtre | r09, r14 | la personne se floute, fenêtre qui se déplie d'une ligne |
| leak | Flash lumineux | r09, r24 | flash chaud qui révèle puis reprend le média |
| circle | Cercle | r24 | iris sur papier, mots autour |
| editorial | Magazine | r06, r10 | page qui monte, titre serif italique = mot clé |
| object | Papier quadrillé | r10, r22, r23 | photo qui tombe en rebond, mot clé gras dessous |
| mono | Noir et blanc | r23 | photo N&B qui monte et fond dans le blanc, mot clé en capitales serif |

Les 4 dernières écrivent elles-mêmes les mots prononcés (mot clé en grand, les suivants en petit, chacun à
son instant) ; les sous-titres s'effacent pendant ce temps (`CaptionVeil`).

## Règles de placement (`src/features/broll/plan.ts`)

- Claude Haiku choisit la phrase **et le mot clé** ; le plan démarre 100 ms avant ce mot, finit 250 ms après
  la phrase (1,8 s mini, 5 s maxi).
- `varyLayouts` : jamais deux fois la même mise en page de suite, pas plus de 2 fois la même, jamais deux
  pages claires de suite ; le remplaçant est choisi selon la forme du média (portrait / paysage).

## Pas encore fait (idées notées)

- Collage de 2–3 photos autour de la tête (r05) : demande plusieurs médias pour un même moment.
- Photo derrière la personne / mot derrière la tête (r14) : après le détourage (chantier C2).
- Son associé (whoosh, pop) à chaque entrée : avec le sound design à refaire.
