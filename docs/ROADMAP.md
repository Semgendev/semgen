# Roadmap — tâches dans l'ordre (une à la fois)

Légende modèle conseillé : 🟣 Opus · 🔵 Sonnet · 🟢 Haiku

## Chantiers en cours (audit du 2026-12-06 : `docs/AUDIT-2026-12.md`)
- [x] C0 Audit complet de SemGen
- [ ] C1 🟣 B-roll v2 : catalogue image par image des références + ≥ 12 mises en page calées sur la voix
- [ ] C2 🟣 Détourage MODNet + texte derrière la personne (aperçu iPhone = export)
- [ ] C3 🔵 Accueil vitrine + passe design du site et de l'éditeur
- [ ] C4 🟣 Paiement (T8.1 → T8.3) — juste après C3, prix = décision d'Ashanti
- [ ] C5 🔵 Gros fichiers R2 (> 50 Mo / 3 min), e-mails Resend, sound design refait

## Phase 0 — Fondations
- [x] T0.1 🔵 Initialiser Next.js + TypeScript strict + Tailwind + shadcn/ui + ESLint/Prettier + Vitest + Playwright
- [x] T0.2 🔵 Thème clair/sombre (`next-themes`) + design system (couleurs, typos, composants de base)
- [x] T0.3 🟢 i18n FR/EN (`next-intl`) + sélecteur de langue
- [x] T0.4 🔵 CI GitHub Actions (lint, typecheck, tests) + déploiement Netlify preview
- [x] T0.5 🔵 Sentry + PostHog
- [x] T0.6 🟣 Système de thèmes v2 : 3 palettes × clair/sombre (D15), tokens, Paramètres › Apparence, `/dev/themes`, tests de contraste et « aucune couleur en dur » (voir `docs/DESIGN.md`)
- [x] T0.7 🔵 Refonte visuelle des écrans existants avec le nouveau design (page projet, liste, upload, compte, connexion)

## Phase 1 — Comptes et crédits (F1)
- [x] T1.1 🟣 Schéma Supabase + RLS + `credit_ledger` + fonctions `reserve_credits` / `refund_credits`
- [x] T1.2 🔵 Auth email + Google, pages connexion/inscription, 10 crédits offerts à l'inscription
- [x] T1.3 🔵 Affichage du solde + historique des crédits

## Phase 2 — Upload et projets (F2)
- [x] T2.1 🔵 Upload multipart vers R2 (URL signée), barre de progression, contrôle taille/type/durée
- [x] T2.2 🔵 Tableau de bord des projets (liste, renommer, supprimer)
- [x] T2.3 🟣 Mise en place Trigger.dev + table `jobs` + progression en temps réel
- [x] T2.4 🔵 Aperçu vidéo lisible partout (copie H.264, HDR iPhone)
- [x] T2.5 🔵 Aperçu **instantané** : la vidéo s'affiche dès qu'elle est choisie (fichier local) pendant que l'envoi continue en arrière-plan (D17)

## Phase 3 — Transcription (F3)
- [x] T3.1 🔵 Extraction audio FFmpeg + AssemblyAI + détection langue + intervenants (+ interface : texte synchronisé, SRT/TXT)
- [x] T3.2 🔵 Éditeur de transcription (corriger un mot, fusionner/scinder)

## Phase 4 — Sous-titres animés (F4, F8)
- [x] T4.1 🟣 Composition Remotion unique (aperçu = export) + moteur de styles
- [x] T4.2 🔵 20 styles premium + personnalisation (police, couleurs, contour, ombre, mots forts, emojis)
- [x] T4.3 🔵 Éditeur : timeline, glisser la position, ajuster le timing
- [x] T4.4 🔵 Export Remotion Lambda (9:16, 1:1, 16:9) + filigrane plan gratuit

## Phase 5 — Traduction (F5)
- [x] T5.1 🔵 Traduction par segment (Claude Haiku) + redistribution du timing
- [x] T5.2 🔵 (2026-12-05, complet : 118 langues, packs, polices de toutes les écritures, correction à la main) Sélecteur multi-langues « tout traduire en 1 clic » (100+ langues, groupes par région, langues africaines) + bascule de langue dans l'éditeur
- [ ] T5.3 🟢 Interface en plusieurs langues : ES, PT, AR (droite à gauche) d'abord, puis la liste de `docs/features/languages.md`

## Phase 6 — Montage automatique (F6)
- [x] T6.1 🔵 Détection silences + mots de remplissage
- [x] T6.2 🟣 Détection répétitions / prises ratées (Claude) + score de confiance
- [x] T6.3 🔵 Interface de validation des coupes (avant/après, annuler une coupe) + export

## Phase 6b — Recadrage intelligent (F12)
- [x] T6b.1 🔵 Recadrage manuel : choix du format (9:16, 1:1, 4:5, 4:3, 16:9, 21:9) + cadre déplaçable + fond flou / couleur
- [x] T6b.2 🟣 Recadrage auto : suivi du visage / de la personne qui parle, mouvements de caméra lissés
- [ ] T6b.3 🔵 Export multi-formats en un clic (même projet, plusieurs formats)

## Phase 7 — Doublage (F7)
- [ ] T7.1 🔵 Intégration ElevenLabs Dubbing + piste audio par langue
- [ ] T7.2 🔵 Consentement voix + mention « audio généré par IA »

## Phase 8 — Paiements (F9)
- [ ] T8.1 🟣 Interface `PaymentProvider` + FedaPay (cartes + MTN/Moov) + webhook signé + idempotence
- [ ] T8.2 🟣 pawaPay (Mobile Money autres pays d'Afrique) + sélection auto selon le pays
- [ ] T8.3 🔵 Page tarifs + packs + devises locales

## Phase 9 — Lancement
- [ ] T9.1 🔵 Landing page premium + démo vidéo + SEO
- [ ] T9.2 🟢 Pages légales (CGU, confidentialité, remboursement, cookies), emails Resend
- [ ] T9.3 🟣 Audit sécurité complet (`security-auditor`) + tests E2E sur tous les écrans (`qa-tester`)
- [ ] T9.4 🔵 Mise en production + monitoring

## Après la V1
V2 → V5 : voir `PRD.md` section 5.
