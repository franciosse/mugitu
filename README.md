# Mugitu

App web personnelle d'entraînement hebdomadaire : génération des séances (renfo HIIT 30/30, mobilité, course à pied), mode séance plein écran avec minuteur, allures calculées depuis la VMA, fonctionnement hors ligne.

- Spécification fonctionnelle : [docs/SPEC.md](docs/SPEC.md)
- Plan de développement et avancement : [docs/PLAN.md](docs/PLAN.md)
- Règles pour Claude Code : [CLAUDE.md](CLAUDE.md)

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript strict · Tailwind CSS v4 + shadcn/ui (Base UI) · PostgreSQL (Neon) + Drizzle ORM · Better Auth (Google) · zod · Vitest + Playwright · Serwist (PWA) · pnpm.

## Démarrage en local

Prérequis : Node.js ≥ 20.9, pnpm 10, Docker (ou n'importe quel PostgreSQL).

```bash
pnpm install
docker compose up -d                 # PostgreSQL local sur le port 5433
cp .env.example .env.local           # puis remplir les valeurs
pnpm db:migrate                      # crée les tables
pnpm db:seed                         # bibliothèque d'exercices (59) + gabarit hebdo
pnpm dev                             # http://localhost:3000
```

Valeurs minimales dans `.env.local` pour développer sans Google :

```bash
DATABASE_URL="postgres://mugitu:mugitu@localhost:5433/mugitu"
BETTER_AUTH_SECRET="<openssl rand -base64 32>"
BETTER_AUTH_URL="http://localhost:3000"
ALLOWED_EMAILS="dev@localhost"
DEV_AUTH_BYPASS="true"               # connexion automatique avec un utilisateur de dev
```

`DEV_AUTH_BYPASS` n'a **aucun effet en production** (`NODE_ENV=production`).

## Commandes

| Commande | Rôle |
|---|---|
| `pnpm dev` | serveur local |
| `pnpm build` | build Next.js puis génération du service worker (`public/sw.js`) |
| `pnpm test` | tests unitaires (Vitest) |
| `pnpm test:e2e` | tests Playwright du Player (base `mugitu_e2e`, voir `playwright.config.ts`) |
| `pnpm lint` / `pnpm typecheck` | ESLint / TypeScript |
| `pnpm db:generate` | nouvelle migration après modification de `lib/db/schema.ts` |
| `pnpm db:migrate` | applique les migrations |
| `pnpm db:seed` | met à jour la bibliothèque d'exercices et le gabarit des utilisateurs |

Pour les tests e2e, définis `E2E_DATABASE_URL` (une base dédiée, vidée des semaines générées à chaque lancement), puis `pnpm exec playwright install chromium` la première fois.

## Déploiement sur Vercel

1. **Base de données** : dans le projet Vercel, *Storage → Marketplace → Neon* ; `DATABASE_URL` est ajoutée automatiquement (utiliser l'URL *pooled*).
2. **Google OAuth** : console Google Cloud → *API et services → Identifiants → ID client OAuth* (application Web).
   - Origine JavaScript autorisée : `https://<ton-domaine>`
   - URI de redirection autorisée : `https://<ton-domaine>/api/auth/callback/google`
3. **Variables d'environnement** (Production + Preview) :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_URL` | fournie par Neon |
   | `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
   | `BETTER_AUTH_URL` | `https://<ton-domaine>` |
   | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | identifiants OAuth |
   | `ALLOWED_EMAILS` | ton adresse Gmail (liste séparée par des virgules) |
   | `TOKEN_ENCRYPTION_KEY` | `openssl rand -base64 32` (chiffre la clé API Garmin) |
   | `CRON_SECRET` | chaîne aléatoire (protège la synchro Garmin quotidienne) |

4. **Déployer** : `vercel.json` lance `pnpm db:migrate && pnpm db:seed && pnpm build`. Les migrations et la bibliothèque d'exercices sont donc appliquées à chaque déploiement (opérations idempotentes).

Seules les adresses de `ALLOWED_EMAILS` peuvent créer un compte ou ouvrir une session.

## Architecture

```
app/(auth)/login                 connexion Google
app/(app)/…                      écrans (Aujourd'hui, Semaine, Séance, Player, Exercices, Objectifs, Historique, Réglages)
app/sw.ts                        service worker (Serwist)
components/player/               Player : minuteur, signaux (bips, vibration, voix), Wake Lock
lib/domain/                      logique métier pure et testée (générateur, timeline, allures, progression)
lib/data/                        accès aux données (server-only, toujours filtré par userId)
lib/actions.ts                   Server Actions (validées par zod)
lib/db/                          schéma Drizzle, client, seed
drizzle/                         migrations SQL
e2e/                             tests Playwright
```

Points clés :

- **Générateur déterministe** : graine = `userId + semaine ISO`, PRNG seedé (`lib/domain/rng.ts`). Un exercice n'est jamais repris la semaine suivante au même emplacement. Les semaines sont générées à la première consultation puis stockées.
- **Timeline** : une séance devient une liste d'étapes `{ kind: work | rest | transition, durationSec, … }` ; le Player ne fait que la lire. Le minuteur dérive l'étape courante de `performance.now()` (pas d'accumulation, pas de dérive, rattrapage correct si l'onglet a été mis en veille).
- **Hors ligne** : le Player se met en cache dès son ouverture ; les retours de fin de séance faits sans réseau sont stockés dans `localStorage` et envoyés automatiquement au retour du réseau.
- **Objectifs de course** (`/goals`) : sans objectif proche, le programme est en *fondation* (cycles de 4 semaines). Un objectif adapte les semaines qui le précèdent : spécifique → pic → affûtage → semaine de course → récupération (`lib/domain/periodization.ts`). Ajouter ou supprimer un objectif régénère les semaines à venir où rien n'est encore fait.
- **Garmin** (Réglages) : clé API personnelle Garmin Connect (lecture seule), synchro à la demande et chaque matin (cron Vercel, 5 h UTC). Sans clé, import manuel d'un fichier .FIT. Chaque course est rattachée à la séance du jour, le réalisé est rempli et les fractions sont comparées à la cible (il faut un tour par fraction : entraînement lancé sur la montre ou bouton « Lap »).
- **Suggestion de VMA** : si les fractions sont répétées > 3 % plus vite que la cible avec une FC maîtrisée, l'app propose +0,5 km/h ; rien ne change sans ton accord.
- **VMA** : jamais modifiée automatiquement ; les allures sont recalculées à l'affichage depuis la VMA courante.
