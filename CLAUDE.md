# CLAUDE.md

Instructions permanentes pour Claude Code sur ce dépôt. La spec fonctionnelle complète est dans `docs/SPEC.md`, le plan de développement dans `docs/PLAN.md`. **Lis-les avant toute tâche importante.**

## Projet
App web personnelle d'entraînement hebdomadaire : génération de séances (renfo HIIT 30/30, mobilité, course à pied), mode séance plein écran avec minuteur, calcul d'allures depuis la VMA, import Garmin plus tard.

## Stack
- **Next.js 16** (App Router, Server Components, Server Actions), **TypeScript strict**
- **Tailwind CSS v4** + **shadcn/ui** ; icônes `lucide-react`
- **PostgreSQL** via **Neon** (installé depuis le Vercel Marketplace) + **Drizzle ORM** et `drizzle-kit` pour les migrations
- **Better Auth** (fournisseur Google ou magic link) + liste blanche `ALLOWED_EMAILS`
- **zod** pour valider toutes les entrées (Server Actions, route handlers)
- **Vitest** pour les tests unitaires, **Playwright** pour quelques tests e2e (Player)
- PWA via **Serwist** (`@serwist/next`) pour le mode hors ligne du Player
- Déploiement **Vercel** ; tâches planifiées via **Vercel Cron**
- Gestionnaire de paquets : **pnpm**

Vérifie les versions actuelles des paquets avant de les installer et suis la doc officielle en cas de doute (APIs Next.js 16 notamment).

## Arborescence cible
```
app/
  (auth)/login/
  (app)/page.tsx                 # Aujourd'hui
  (app)/week/
  (app)/session/[id]/            # détail
  (app)/session/[id]/play/       # Player (client component)
  (app)/exercises/
  (app)/goals/
  (app)/history/
  (app)/settings/
  api/cron/garmin-sync/route.ts  # V2
components/
  player/                        # Timer, PhaseScreen, Controls…
  ui/                            # shadcn
lib/
  db/schema.ts                   # schéma Drizzle
  db/seed/exercises.ts           # bibliothèque d'exercices
  domain/                        # logique métier PURE (sans I/O)
    generator.ts                 # génération hebdo
    progression.ts
    pace.ts                      # calculs VMA / allures / distances
    timeline.ts                  # séance -> liste d'étapes temporisées
  providers/activity/            # interface ActivityProvider + garmin.ts (V2)
  auth.ts
docs/SPEC.md, docs/PLAN.md
```

## Règles
- **La logique métier vit dans `lib/domain/`**, en fonctions pures, testées avec Vitest. Les composants et actions ne font qu'appeler ces fonctions.
- Le générateur de semaine est **déterministe** (graine = userId + semaine ISO). Pas de `Math.random()` direct : utiliser un PRNG seedé.
- Les durées HIIT (effort, repos, tours) sont des paramètres, jamais des constantes en dur dans les composants.
- Une séance est convertie en **timeline** (liste d'étapes `{ kind: 'work'|'rest'|'transition', durationSec, exerciseId?, label }`) ; le Player ne fait que lire cette timeline. Le minuteur se base sur `performance.now()` / horodatages, pas sur l'accumulation de `setInterval` (pas de dérive).
- Interface **en français**, code et commits en anglais.
- Mobile-first, mode sombre par défaut, cibles tactiles ≥ 48 px, contraste fort.
- Toute requête en base filtre par `userId` de la session.
- Secrets uniquement en variables d'environnement ; tenir `.env.example` à jour.
- Ne jamais ajuster la VMA automatiquement : toujours proposer, l'utilisateur valide.

## Commandes
```
pnpm dev          # serveur local
pnpm test         # vitest
pnpm lint
pnpm db:generate  # drizzle-kit generate
pnpm db:migrate   # drizzle-kit migrate
pnpm db:seed      # bibliothèque d'exercices + gabarit hebdo
```

## Définition de « terminé » pour une étape
1. `pnpm lint` et `pnpm test` passent.
2. Les nouvelles fonctions de `lib/domain/` ont des tests.
3. L'écran concerné fonctionne sur mobile (viewport 390 px).
4. Tu résumes ce qui a été fait et ce qui reste dans `docs/PLAN.md` (cocher l'étape).

## Notes d'implémentation (à respecter)
- **Cache Components est activé** (défaut de Next 16.5) : toute lecture de session / BDD / `params` / `searchParams` se fait dans un composant enfant enveloppé par `<Suspense>` dans la page (voir les pages existantes : `XPage` → `<Suspense><XContent/></Suspense>`). `getCurrentUser()` lit `headers()` en premier.
- Ne pas monter un `Dialog` Base UI au rendu serveur (il génère des ids avec `Math.random()`) : le monter à l'ouverture (cf. `components/swap-button.tsx`).
- Le middleware s'appelle `proxy.ts` (Next 16) et ne fait qu'un contrôle optimiste du cookie ; l'autorisation réelle est dans `lib/session.ts` et chaque Server Action.
- Après une mutation : `revalidatePath("/", "layout")`.
- Service worker : `app/sw.ts`, compilé par `serwist build serwist.config.mjs` après `next build` (pas de plugin webpack : Turbopack).
- Vitest est épinglé en v4 (Vitest 5 exige Node ≥ 22).
- Le gabarit hebdo est copié en base par utilisateur à sa création : modifier `DEFAULT_WEEK_TEMPLATE` n'affecte pas les utilisateurs existants.
