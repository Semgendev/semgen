# Comptes des services — quel compte pour quoi

> Carte des comptes de SemGen. **Aucune clé ni aucun mot de passe ici.**
> « semgen.dev » = l'adresse Gmail du projet (semgen.dev@gmail.com).
> « Perso » = l'adresse Gmail personnelle d'Ashanti.
> Avant de se connecter à un service, regarder cette fiche. Claude doit corriger Ashanti s'il se trompe de compte.

| Service | Se connecter avec | Où / nom dans le tableau de bord | Sert à |
|---|---|---|---|
| GitHub | compte **Semgendev** (semgen.dev) | dépôt `Semgendev/semgen` | code ; ⚠️ le PC est aussi connecté à `lokatydev-sys` : vérifier que c'est bien Semgendev |
| Supabase | « Continue with GitHub » → **Semgendev** | organisation **Semgen-dev** ; DEV = « Semgendev's Project », PROD = « semgen-prod » (badge PRODUCTION) | base de données + connexion des utilisateurs |
| Netlify | **Perso** | équipe **« Queen Créatif »** → projet **semgen** | fait tourner le site (caché derrière likolight.com/semgen) ; ⚠️ si la page « Welcome to Netlify » apparaît = mauvais compte, ne rien remplir |
| Trigger.dev | **Semgendev** | organisation `semgen-b286`, projet Semgen ; menu en haut à gauche : Development / **Production** | tâches longues (transcription, traduction, export) |
| Cloudflare (agence) | **Perso** | compte de l'agence : domaine **likolight.com** (DNS), Worker `liko-site` | adresse likolight.com/semgen + DNS des e-mails |
| Cloudflare (captcha) | « Default account » | Turnstile → widget **Semgen** | captcha de la page de connexion |
| Resend | **semgen.dev** | équipe « semgen.dev » ; domaine **mail.likolight.com** (Irlande) | e-mails de connexion (expéditeur `noreply@mail.likolight.com`) |
| AWS | compte « Do the Thing » (semgen.dev) | région **Stockholm (eu-north-1)** | export vidéo (Remotion Lambda) + copies de travail |
| Google Cloud (connexion Google) | compte Google **semgen.dev@gmail.com** | projet **SemGen** (ID semgen-516813), sans organisation, PAS d’essai payant | identifiant OAuth « Continuer avec Google » (secret collé dans Supabase DEV + PROD, jamais dans le code) |
| Anthropic (Claude API) | **Perso** | « Ashanti's Individual Org » | traduction |
| AssemblyAI, Sentry, PostHog | à confirmer | — | transcription, erreurs, statistiques |

## Règles
- Les **valeurs** des clés vivent dans `.env.local` (local), Trigger.dev Production et Netlify. Jamais dans le chat, jamais dans Git.
- Base de **PROD** ≠ base de **DEV** : la clé Supabase de `.env.local` est celle de DEV.
- Le nom « SemGen » changera : rien de visible par les clients ne doit dépendre du mot « semgen » sans pouvoir être changé (adresse d'envoi = `mail.likolight.com`, nom d'expéditeur modifiable dans Supabase).
