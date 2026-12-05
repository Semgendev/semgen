# Analyse de cardboard.ai (2026-12-05)

> Demande d'Ashanti : tout analyser, image par image, pour pousser SemGen « très très loin ». On s'**inspire des idées**, on ne copie **jamais** (ni visuels, ni textes, ni noms de modèles) — voir CLAUDE.md §10.

## Méthode
- Site parcouru dans un vrai navigateur : 90 pages (accueil, Mac, tarifs, plugins ChatGPT/Claude, ~45 « recettes », 13 tutoriels, historique des nouveautés).
- **168 vidéos** de démonstration téléchargées (copie locale, non versionnée) ; chacune découpée en 12 images et décrite une par une (montage, sous-titres, effets, interface).
- Fiches détaillées vidéo par vidéo : rapports d'analyse de la session du 05/12 (résumés ci-dessous).

## Ce qu'est Cardboard
- Éditeur vidéo **piloté par un agent IA** (« le Director ») : on décrit le montage en chat, il fait un plan, coupe, vérifie lui-même les images. Web + appli Mac + plugin ChatGPT/Claude. Pas de mobile.
- **« Recettes »** : modèles de montage remixables (on dépose ses clips + un champ texte → montage complet), partageables par lien.
- Tarifs : Lite 8 $/mois (filigrane, 3 exports, 1080p) · Starter 29 $ · Creator 59 $ (4K, clonage de voix) · Pro 175 $. Crédits d'usage + crédits « génératifs » (vidéo IA Kling/Veo, musique, sons).
- Collaboration : espaces d'équipe, un seul éditeur à la fois, liens de relecture avec commentaires horodatés que l'IA applique.

## Ce qu'ils font et que SemGen n'a pas (classé par impact)

### 1. Sous-titres — leur vraie force : la typographie « éditoriale »
| Idée | Ce qu'on voit | Fréquence | Difficulté |
|---|---|---|---|
| **Hiérarchie mot-clé** | petits mots de liaison en sans-serif + **mot-clé géant** (×2 à ×3), souvent en serif italique | ~20 vidéos (le plus courant) | facile |
| **2 polices dans une phrase** | sans + serif italique / script manuscrit, mot-clé en couleur d'accent (jaune, rouge, orange) | ~12 | facile |
| **Placement selon le visage** | texte à gauche/droite du visage, ou en haut quand il gênerait le visage | ~8 | moyen (on a déjà le suivi du visage) |
| Style « défi » | MAJUSCULES italiques blanches contour noir, **mots-clés en rouge** | 3 | facile |
| Bulle de BD / bulle de chat | bulle qui grandit, mots-clés agrandis ; onomatopées tournées (WHOOSH, SNAP!) | 3 | facile |
| Lettres gonflées 3D | « ballon » brillant rose, couleur de la marque | 3 | moyen |
| Marqueur manuscrit | jaune, légère ondulation | 3 | facile |
| Cinéma : 1 mot par plan | serif fin, majuscules très espacées, centré | 4 | facile |
| Puce sombre | sous-titre dans une petite boîte arrondie (serif italique ou police « pixel ») | 4 | facile |
| Chrome / métal + compteur qui roule | chiffres qui défilent (13 694 → …) | 2 | moyen |
| Décodage de lettres | lettres mélangées qui se remettent en ordre | 3 | facile |
| Mot fantôme | dernier mot qui s'efface en transparence | 4 | facile |
| Texte sur un arc / un cercle, lettre géante qui sert de fenêtre vidéo | | 2 | moyen |
| Galerie de styles avec aperçu en direct + « Appliquer à tout » + « Annuler » | | 2 | facile |

### 2. Détourage de la personne — UN modèle débloque ~15 effets
| Effet | Fréquence | Difficulté |
|---|---|---|
| **Texte derrière la personne** (titre géant, fonds de couleur qui changent sur le rythme) | ~8 (leur effet vedette) | moyen |
| Contour « autocollant » blanc autour de la personne | 4 | moyen |
| Écho / clones décalés dans le temps | 5 | moyen |
| Double exposition (silhouette remplie d'une autre vidéo) | 3 | moyen |
| Flash de silhouette blanche, lueur | 2 | moyen |
| Cartes ou fenêtres qui passent devant ET derrière la personne | 2 | difficile |
| Silhouette en points lumineux (ASCII), carte thermique | 2 | moyen |
| Personne en verre / chrome liquide, portail suivi aux mains | 4 | difficile — à éviter |

### 3. Montage, mises en page, transitions
- **Cartes vidéo arrondies** sur fond noir (1, 2 ou 4 à la fois) qui alternent avec la personne qui parle ; **écran partagé** produit en haut / personne en bas ; incrustation (PiP). Facile–moyen.
- **Transitions** : stores / lamelles, cases de grille en escalier, iris (cercle), balayage flou rapide, fenêtre qui s'agrandit ; réglage durée + direction + courbe (fondu / retournement / poussée). Facile–moyen.
- **Barre de progression** fine en bas ; **étiquettes fixes** (« JOUR 26 », catégorie, nom de l'invité) ; **compteurs animés** façon jeu vidéo ; **chapitres / lieux automatiques** (« 1. … · 2:58 »). Facile.
- **Looks** : grain, vignette, rayures, halo (halation), N&B, vintage, duotone, bandes cinéma, effet papier découpé, trame (halftone). Facile.
- Coupes rapides sur le rythme de la musique, raccords (match cuts), accélérés. Moyen.
- **B-roll automatique** (banques gratuites) et infographies générées à partir de ce qui est dit. Difficile.

### 4. Produit / IA
- **Recettes** = nos styles, mais en **montages complets en 1 clic** (sous-titres + effets + transitions + mise en page). Très bonne idée pour SemGen.
- Bouton « Améliorer ma demande » (une baguette qui réécrit la consigne). Facile.
- Montage par chat (« ralentis cette partie », « fais comme cette vidéo »). Difficile, plus tard.
- Liens de relecture avec commentaires horodatés. Moyen, plus tard.
- Page de connexion sombre, titre serif, gros bouton Google (→ tâche dédiée).

## Ce qu'on ne copie pas / n'adopte pas
- Avatars IA, visages générés, imitation de vraies personnes (règles éthiques CLAUDE.md §8).
- Effets très coûteux (verre liquide, portail suivi aux mains, collage multi-objets).
- Leurs noms de recettes, visuels, textes, marques montrées dans leurs démos.

## Nos avantages à garder
- **118 langues** avec le style conservé (Cardboard montre de l'hindi, mais n'a que 10+ langues de transcription).
- Mobile (Cardboard ne marche pas sur téléphone), Mobile Money, prix africains.
- Vitesse et qualité des sous-titres animés mot par mot.

## Plan proposé (dans l'ordre, une tâche à la fois)
1. **Sous-titres « éditoriaux »** : hiérarchie mot-clé + 2 polices + couleur d'accent (mots-clés choisis par IA), placement selon le visage, ~8 nouveaux styles (défi rouge, bulle, gonflé, marqueur, cinéma 1 mot, puce sombre, décodage, fantôme), galerie avec aperçu en direct. *(Sonnet, rapide)*
2. **Détourage + texte derrière la personne** : modèle de segmentation côté serveur (licence MIT/Apache à vérifier), masque stocké, 3 couches dans Remotion ; puis contour autocollant, écho, double exposition. *(Opus)*
3. **Mises en page + transitions + looks** : cartes arrondies, écran partagé, barre de progression, étiquettes, compteurs, chapitres, stores/grille/iris, grain/vignette/N&B. *(Sonnet)*
4. **Recettes SemGen** : montages complets en 1 clic à partir de nos briques. *(Sonnet/Opus)*
5. Plus tard : B-roll automatique, montage par chat, liens de relecture.
