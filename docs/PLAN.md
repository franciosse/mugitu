# PLAN — Développement par étapes

Chaque étape est petite, livrable et testable. Donne-les **une par une** à Claude Code (le texte « Prompt » peut être collé tel quel). Coche l'étape une fois terminée.

---

## Phase 1 — MVP utilisable à la salle (sans Garmin)

### ☑ Étape 1 — Initialisation
**Prompt :** « Lis `docs/SPEC.md` et `CLAUDE.md`. Initialise le projet Next.js 16 (App Router, TypeScript strict, Tailwind v4, pnpm), installe shadcn/ui, configure ESLint, Vitest et un layout mobile-first en mode sombre avec une barre de navigation basse (Aujourd'hui, Semaine, Exercices, Réglages). Pas encore de base de données. »

> ✅ Fait — Next.js 16.5 (Cache Components), Tailwind v4, shadcn/ui (Base UI), ESLint, Vitest 4 (compatible Node 20), mode sombre, barre de navigation basse.

### ☑ Étape 2 — Base de données et schéma
**Prompt :** « Ajoute Drizzle + Neon. Crée le schéma décrit dans la section *Modèle de données* de `docs/PLAN.md`, les scripts `db:generate`, `db:migrate`, `db:seed`, et un `.env.example`. »

> ✅ Fait — Drizzle + postgres.js (Neon ou PostgreSQL local), migration `drizzle/0000_init.sql`, `.env.example`. Ajouts au modèle : `goal_milestones`, `session_blocks.unilateral_mode`, `sessions.user_id/optional`, `session_logs.distance_m/avg_hr`, réglages VMA/sortie longue/vibration.

### ☑ Étape 3 — Bibliothèque d'exercices
**Prompt :** « Crée le seed de la bibliothèque d'exercices à partir de l'annexe A de la SPEC : au moins 40 exercices, chacun avec objectifs, catégorie, niveau 1–5, matériel, 2–3 consignes courtes (≤ 60 caractères) et une consigne respiratoire. Ajoute l'écran `/exercises` (liste filtrable par objectif + fiche). »

> ✅ Fait — 59 exercices (16 MUSCLE_UP, 15+ mobilité, 12 posture/respiration, 12 échauffement, jambes), consignes ≤ 60 caractères vérifiées par test ; `/exercises` filtrable par objectif et catégorie + fiche.

### ☑ Étape 4 — Logique métier pure
**Prompt :** « Dans `lib/domain/`, implémente et teste : `pace.ts` (allures, vitesses, distances depuis la VMA), `timeline.ts` (séance → étapes temporisées), `generator.ts` (génération déterministe de la semaine selon la section 4.2 de la SPEC, PRNG seedé, sans répétition par rapport à la semaine précédente). Couverture de tests élevée, aucun accès base dans ces fichiers. »

> ✅ Fait — `pace.ts`, `run.ts`, `timeline.ts`, `generator.ts`, `progression.ts`, `dates.ts`, `rng.ts` ; ~98 % de couverture.

### ☑ Étape 5 — Écrans Semaine et Aujourd'hui
**Prompt :** « Crée `/week` (7 cartes, navigation entre semaines, génération à la volée si la semaine n'existe pas encore) et `/` (séance du jour avec bouton Démarrer). Ajoute `/session/[id]` avec la liste des blocs, et un bouton « Changer » par exercice qui propose 3 alternatives compatibles. »

> ✅ Fait — génération à la volée, navigation entre semaines, bouton « Régénérer » (si rien n'est fait), « Changer » avec 3 alternatives, « Sauter ».

### ☑ Étape 6 — Player (mode séance)
**Prompt :** « Implémente `/session/[id]/play` selon la section 5 de la SPEC : plein écran, couleur EFFORT/REPOS, compte à rebours géant, consignes, aperçu de l'exo suivant pendant le repos, bips 3-2-1 (Web Audio), vibration, Wake Lock, annonce vocale optionnelle en français, contrôles Pause/Précédent/Suivant/Quitter. Minuteur basé sur des horodatages (pas de dérive). Ajoute un test Playwright qui accélère le temps et vérifie l'enchaînement des phases. »

> ✅ Fait — test Playwright `e2e/player.spec.ts` (horloge simulée : transition → effort → pause → repos → fin → retour enregistré).

### ☑ Étape 7 — Fin de séance et historique
**Prompt :** « Ajoute l'écran de fin de séance (RPE 1–10, ressenti facile/ok/dur par exercice, note), l'enregistrement en base, la page `/history`, et la règle de progression de niveau de `progression.ts` (section 4.3 de la SPEC). »

> ✅ Fait — écran de fin dans le Player et `/session/[id]/log`, `/history`, progression appliquée à l'enregistrement ; `/goals` (paliers muscle-up + niveaux ajustables).

### ☑ Étape 8 — Séances de course
**Prompt :** « Affiche les séances de course (VMA, récup, côtes, sortie longue) avec allures/distances calculées depuis la VMA, la rotation 15/15 → 30/30 → 45/45 → 1/1 sur 4 semaines, la progression des côtes et de la sortie longue. Ajoute la saisie manuelle du réalisé (distance, durée, FC moyenne). »

> ✅ Fait — allures/vitesses/distances depuis la VMA, rotation sur 4 semaines, côtes +1 rép./semaine, sortie longue +5 min puis −20 %, options 2×10 min et pyramide, saisie du réalisé.

### ☑ Étape 9 — Authentification et déploiement
**Prompt :** « Ajoute Better Auth (Google) avec la liste blanche `ALLOWED_EMAILS`, protège toutes les routes `(app)`, puis prépare le déploiement Vercel (variables d'environnement, migrations au build, README de déploiement). »

> ✅ Fait (reste à faire côté comptes : créer la base Neon, l'ID client Google et les variables Vercel — voir README). Bypass de dev `DEV_AUTH_BYPASS`, inactif en production.

### ☑ Étape 10 — PWA hors ligne
**Prompt :** « Rends l'app installable (manifest, icônes) et fais fonctionner le Player hors ligne une fois la séance ouverte (Serwist). Les retours de fin de séance faits hors ligne sont mis en file et envoyés au retour du réseau. »

> ✅ Fait — manifest + icônes, service worker Serwist (mode CLI, compatible Turbopack), Player disponible hors ligne une fois ouvert, file d'attente des retours testée en production.

### ☑ Étape 10 bis — Objectifs de course et périodisation
**Prompt :** « Par défaut le programme est en fondation. Permets d'ajouter des objectifs de course dans l'app ; les semaines qui précèdent s'adaptent. »

> ✅ Fait — table `race_goals`, `lib/domain/periodization.ts` (testé) : fondation → spécifique (seuil un mardi sur deux, sortie longue croissante avec bloc à allure course) → pic → affûtage (volume −30 à −55 %, renfo à 2 tours) → semaine de course (activation, repos la veille, séance « Course objectif ») → récupération. Fenêtres selon la distance (≤ 12 km : 7 sem., ≤ 25 km : 8 sem., au-delà : 12 sem.). Allure course issue du temps visé, sinon de la VMA. Ajout/suppression depuis `/goals` : les semaines à venir non entamées sont régénérées.

---

## Phase 2 — Garmin (lecture)

### ☑ Étape 11 — Interface ActivityProvider + import .FIT manuel
**Prompt :** « Crée l'interface `ActivityProvider` et un premier fournisseur « import de fichier .FIT » (upload). Rapproche l'activité importée de la séance prévue du même jour et affiche prévu vs réalisé. »

> ✅ Fait — interface `ActivityProvider`, décodage .FIT avec le SDK officiel `@garmin/fitsdk` (fichier brut ou ZIP), import depuis Réglages ou depuis la séance, rapprochement avec la séance de course du jour, « réalisé » rempli automatiquement, comparatif prévu/réalisé fraction par fraction.

### ☑ Étape 12 — API personnelle Garmin
**Prompt :** « Vérifie la documentation actuelle de l'API personnelle Garmin Connect (accès aux données de son propre compte). Implémente le fournisseur `garmin` : stockage chiffré du jeton, import des activités de course, bouton Synchroniser et cron Vercel quotidien. »

> ✅ Fait — chemins vérifiés dans le client officiel Garmin (`connect-personal-api-python`) : échange clé → JWT, liste des activités, téléchargement du fichier original (ZIP). Les champs JSON de la liste n'étant pas documentés, toutes les données viennent du .FIT. Clé chiffrée AES-256-GCM (`TOKEN_ENCRYPTION_KEY`), bouton Synchroniser, cron Vercel quotidien (`CRON_SECRET`). Testé contre un faux serveur Garmin, pas encore contre le vrai service.

### ☑ Étape 13 — Suggestion d'ajustement de VMA
**Prompt :** « À partir des fractions importées, implémente la règle de suggestion de VMA de la section 7.2 de la SPEC (fonction pure testée) et une carte « Suggestion » dans les réglages que l'utilisateur accepte ou refuse. »

> ✅ Fait — `suggestVma` (pure, testée) : fractions > 3 % plus rapides que la cible sur au moins 2 des 3 dernières séances analysées, FC maîtrisée (dérive ≤ 5 %, et ≤ 95 % de la FC max si renseignée) → +0,5 km/h proposé dans une carte Accepter/Refuser (Aujourd'hui et Réglages). Jamais d'ajustement silencieux.

---

## Phase 3 — Pistes (optionnel)
- Export des séances fractionnées en fichier workout .FIT pour la montre.
- Génération ou réécriture des consignes par IA.
- Multi-utilisateurs avec invitations.

---

## Modèle de données (Drizzle)

```
users                (Better Auth)
user_settings        userId, vmaKmh, equipment[], hiitWorkSec=30, hiitRestSec=30,
                     soundOn, voiceOn, timezone
user_goal_levels     userId, category, level (1–5)

exercises            id, slug, name, goals[], category, level, equipment[],
                     cues[], breathing, unilateral, mediaUrl, contraindications

week_templates       id, userId, name, isActive
day_templates        id, weekTemplateId, weekday (1–7), sessionType, params (jsonb)
                     -- params : nb tours, nb exos par catégorie, durées…

weeks                id, userId, isoYear, isoWeek, cycleWeek (1–4), seed, generatedAt
sessions             id, weekId, date, sessionType, status (planned|done|skipped),
                     estimatedMin, runPlan (jsonb, pour les séances de course)
session_blocks       id, sessionId, order, kind (warmup|breathing|circuit|mobility|cooldown|run),
                     rounds, workSec, restSec, restBetweenRoundsSec
session_items        id, blockId, order, exerciseId, side (null|left|right|alternate)

session_logs         id, sessionId, completedAt, rpe, notes, durationSec
item_feedback        id, sessionLogId, sessionItemId, rating (easy|ok|hard)

activity_connections id, userId, provider, encryptedToken, lastSyncAt
activities           id, userId, provider, externalId, startAt, type, distanceM,
                     durationSec, avgHr, laps (jsonb), matchedSessionId
vma_suggestions      id, userId, currentVma, suggestedVma, reason, status, createdAt
```
