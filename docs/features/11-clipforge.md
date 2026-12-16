# ClipForge Studio (module de SemGen)

Adresse : `/[locale]/forge` (français par défaut). Entrée publique : `likolight.com/clipping` → `/semgen/fr/forge`.

## Parcours (9 étapes)

1. **Références** : 1 à 4 vidéos (lien ou envoi). Elles servent à l'analyse **uniquement**, jamais comme images du montage.
2. **Analyse** (`forge-analyze`, Trigger) : images clés + transcription → analyse visuelle multimodale (scènes, actions, rythme, même sans parole) → rapport combiné.
3. **Direction** : durée, langue (FR/EN/DE), pays, niche, ton.
4. **Script** (`forge-script`) : plusieurs scripts notés par critères de rétention, éditables, à approuver.
5. **Sous-titres** : générés depuis le script ou collés ; styles SemGen.
6. **Voix** (`forge-voice`) : ElevenLabs, 30 voix recommandées (`src/features/forge/voices.ts`, 10 FR / 10 EN / 10 DE), écoute gratuite ; une voix de bibliothèque parle sans être ajoutée au compte.
7. **Audio** : musique + bruitages Freesound filtrés **CC0 ou CC BY** (jamais NC) avec statut de licence affiché.
8. **Production** (`forge-produce`) : images de l'utilisateur (droits déclarés), liste de vérification bloquante, plans choisis par Claude sur l'histoire, rendu FFmpeg, mixage.
9. **Export** : la vidéo devient un projet SemGen normal (sous-titres stylés, export MP4 1080×1920).

## Code

- `src/features/forge/` (schemas, pacing, align, edit, compliance, prompts, voices, actions, service, ui/)
- `src/trigger/forge-{analyze,script,voice,produce}.ts`, `src/lib/{elevenlabs,freesound}.ts`
- Migrations : `20261216120000_forge.sql`, `20261216130000_forge_stale_jobs.sql`

## Robustesse

- Tâche morte → `onFailure` marque l'échec et rembourse ; la base libère une tâche sans nouvelles depuis 50 min.
- Si le travailleur meurt pendant le rendu, l'état « en cours » du montage est affiché comme « échoué » (`service.ts`) pour pouvoir relancer.

## Crédits (à valider par Ashanti)

Analyse 1 crédit/référence · voix 1 crédit/700 caractères · montage 2 crédits/minute · script gratuit.

## Variables

`ELEVENLABS_API_KEY`, `FREESOUND_API_KEY` : serveur seulement (Trigger + secrets Cloudflare).
