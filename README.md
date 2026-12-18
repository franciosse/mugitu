# Mugitu

App web personnelle d'entraînement hebdomadaire : renfo HIIT, mobilité et course à pied. L'app génère les séances de la semaine, guide chaque séance en plein écran avec un minuteur, calcule les allures depuis la VMA, prépare tes objectifs de course et lit tes activités Garmin.

- Spécification fonctionnelle : [docs/SPEC.md](docs/SPEC.md)
- Plan de développement et avancement : [docs/PLAN.md](docs/PLAN.md)
- Règles pour Claude Code : [CLAUDE.md](CLAUDE.md)

## Fonctionnalités

**Semaine d'entraînement**
- Gabarit fixe du lundi au dimanche : renfo A (tirage), VMA, footing récup + abdos, renfo B (poussée), côtes, repos/mobilité (optionnel), sortie longue.
- Exercices variés d'une semaine à l'autre selon trois objectifs : muscle-up, mobilité hanches/chevilles, posture/respiration. La bibliothèque compte 59 exercices.
- Bouton « Changer » sur chaque exercice (3 alternatives compatibles), « Sauter » une séance, « Régénérer » une semaine pas encore entamée.
- Niveaux ajustés automatiquement : 2 séances « trop facile » de suite → +1, 2 « trop dur » → −1. Paliers muscle-up à cocher.

**Mode séance (Player)**
- Plein écran, lisible téléphone posé au sol : couleur par phase (orange effort, bleu repos), compte à rebours géant, consignes et respiration, aperçu de l'exercice suivant.
- Bips 3-2-1, vibration, annonce vocale en français (optionnelle), écran maintenu allumé.
- Pause, précédent, suivant, changer d'exercice. En fin de séance : RPE (effort perçu sur 10), ressenti par exercice, note libre.
- Fonctionne hors ligne une fois la séance ouverte. Le retour de fin de séance est envoyé au retour du réseau.

**Course à pied**
- Allures, vitesses et distances par répétition calculées depuis ta VMA.
- Cycle de 4 semaines :
  - VMA : 15/15 → 30/30 → 45/45 → 1/1 ;
  - côtes : +1 répétition par semaine ;
  - sortie longue : +5 min par semaine, puis −20 % la 4e semaine.
- **Objectifs de course** : sans objectif proche, le programme reste en *fondation* (les cycles ci-dessus). Un objectif adapte les semaines qui le précèdent : préparation spécifique (seuil, sortie longue avec un bloc à allure course), pic, affûtage, semaine de course, puis récupération. L'allure course vient du temps visé, ou à défaut de la VMA.

**Garmin**
- Connexion par clé API personnelle Garmin Connect, en lecture seule. Synchro à la demande et automatique chaque matin.
- Sans clé : import manuel d'un fichier `.FIT` (export « fichier original » de Garmin Connect, ou n'importe quelle montre).
- Chaque course est rattachée à la séance prévue du jour et le réalisé est rempli. Sur les séances de fractionné et de seuil, un tableau compare la cible et le réel, fraction par fraction.
- **Suggestion de VMA** : si tes fractions sont régulièrement plus de 3 % plus rapides que la cible avec une FC maîtrisée, l'app propose +0,5 km/h. La VMA ne change jamais sans ton accord.

## Premiers pas (utilisation)

1. **Réglages** :
   - VMA ;
   - matériel disponible ;
   - durées effort/repos du HIIT ;
   - durée de base de la sortie longue ;
   - sons, voix, vibration ;
   - FC max (optionnelle, sert à juger si la FC est maîtrisée avant une suggestion de VMA).
2. **Objectifs** (depuis Réglages ou Aujourd'hui) : ajoute tes courses (nom, date, distance, temps visé optionnel). Tu peux les supprimer à tout moment.
3. **Garmin** (en bas des Réglages) :
   - crée une clé sur https://connect.garmin.com/app/settings/personalApiToken. Elle n'est affichée qu'une fois et expire (durée choisie à la création) ;
   - colle-la dans l'app ;
   - pour la comparaison fraction par fraction, la montre doit enregistrer un tour par fraction : lance la séance comme entraînement sur la montre, ou appuie sur « Lap » à chaque fraction.
4. **Sur le téléphone** : ouvre l'app dans le navigateur puis « Ajouter à l'écran d'accueil » pour l'installer.

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript strict · Tailwind CSS v4 + shadcn/ui (Base UI) · PostgreSQL (Neon) + Drizzle ORM · Better Auth (Google) · zod · Vitest + Playwright · Serwist (PWA) · `@garmin/fitsdk` · pnpm.

## Développement en local

Prérequis : Node.js ≥ 20.9, pnpm 10, Docker (ou n'importe quel PostgreSQL).

```bash
pnpm install
docker compose up -d                 # PostgreSQL local sur le port 5433
cp .env.example .env.local           # puis remplir les valeurs
pnpm db:migrate                      # crée les tables
pnpm db:seed                         # bibliothèque d'exercices + gabarit hebdo
pnpm dev                             # http://localhost:3000
```

Valeurs minimales dans `.env.local` pour développer sans Google :

```bash
DATABASE_URL="postgres://mugitu:mugitu@localhost:5433/mugitu"
BETTER_AUTH_SECRET="<openssl rand -base64 32>"
BETTER_AUTH_URL="http://localhost:3000"
ALLOWED_EMAILS="dev@localhost"
DEV_AUTH_BYPASS="true"               # connexion automatique avec un utilisateur de dev
TOKEN_ENCRYPTION_KEY="<openssl rand -base64 32>"   # pour tester la connexion Garmin
```

`DEV_AUTH_BYPASS` n'a **aucun effet en production** (`NODE_ENV=production`).

Le service worker n'est généré qu'au build : pour tester le mode hors ligne, utilise `pnpm build && pnpm start`.

### Commandes

| Commande | Rôle |
|---|---|
| `pnpm dev` | serveur local |
| `pnpm build` | build Next.js puis génération du service worker (`public/sw.js`) |
| `pnpm start` | serveur de production local |
| `pnpm test` | tests unitaires (Vitest) |
| `pnpm test:e2e` | tests Playwright (voir ci-dessous) |
| `pnpm lint` / `pnpm typecheck` | ESLint / TypeScript |
| `pnpm db:generate` | nouvelle migration après modification de `lib/db/schema.ts` |
| `pnpm db:migrate` | applique les migrations |
| `pnpm db:seed` | met à jour la bibliothèque d'exercices et le gabarit des utilisateurs |
| `pnpm db:studio` | explorateur de base Drizzle |

### Tests

- **Unitaires** (`pnpm test`) : toute la logique métier de `lib/domain/` (générateur, timeline, allures, périodisation, progression, analyse des activités, suggestion de VMA), le décodage `.FIT`, le client Garmin, le chiffrement, les validations.
- **End-to-end** (`pnpm test:e2e`) :
  - **ce qui est testé** :
    - le Player, avec une horloge simulée ;
    - l'ajout et la suppression d'un objectif de course ;
    - l'import `.FIT` et la suggestion de VMA ;
    - la connexion et la synchro Garmin.
  - **base** : une base dédiée, `E2E_DATABASE_URL` (par défaut `postgres://postgres@127.0.0.1:5544/mugitu_e2e`). Les données de l'utilisateur de test y sont réinitialisées à chaque lancement.
  - **Garmin** : un faux serveur (`e2e/fake-garmin.ts`) remplace l'API ; aucun appel n'est fait vers le vrai service.
  - **première fois** : lance `pnpm exec playwright install chromium`.
  - **limite** : Next n'accepte qu'un serveur de dev par dossier ; arrête `pnpm dev` avant de lancer les tests e2e.

## Déploiement sur Vercel

1. **Base de données** : dans le projet Vercel, *Storage → Marketplace → Neon*. `DATABASE_URL` est ajoutée automatiquement (utiliser l'URL *pooled*).
2. **Google OAuth** : console Google Cloud → *API et services*.
   - Écran de consentement OAuth : audience *Externe*, en mode *Test*, et ajoute tes adresses dans *Utilisateurs test*.
   - *Identifiants → ID client OAuth* (application Web) :
     - origine JavaScript autorisée : `https://<ton-domaine>` ;
     - URI de redirection autorisée : `https://<ton-domaine>/api/auth/callback/google`.
3. **Variables d'environnement** (environnement *Production*). Ne mets **pas de guillemets** autour des valeurs sur Vercel :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_URL` | fournie par Neon |
   | `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
   | `BETTER_AUTH_URL` | `https://<ton-domaine>` (sans `/` final) |
   | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | identifiants OAuth |
   | `ALLOWED_EMAILS` | tes adresses Gmail, séparées par des virgules |
   | `TOKEN_ENCRYPTION_KEY` | `openssl rand -base64 32` (chiffre la clé API Garmin) |
   | `CRON_SECRET` | chaîne aléatoire (protège la synchro Garmin quotidienne) |

4. **Déployer** : `vercel.json` lance `pnpm db:migrate && pnpm db:seed && pnpm build`. Les migrations et la bibliothèque d'exercices sont appliquées à chaque déploiement (opérations idempotentes). Le cron `/api/cron/garmin-sync` tourne chaque jour à 5 h UTC.
5. **Après chaque changement de variable** : **Deployments → ⋯ → Redeploy**. Les variables ne sont prises en compte qu'au déploiement suivant, et la page de connexion est générée au build.

### Dépannage

| Symptôme | Cause probable |
|---|---|
| « Connexion Google non configurée » | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` absents, ou pas de redéploiement |
| `You are using the default secret` | `BETTER_AUTH_SECRET` absent pour l'environnement *Production* |
| « Adresse e-mail non autorisée » | adresse absente de `ALLOWED_EMAILS` (ou guillemets dans la valeur) |
| `redirect_uri_mismatch` (Google) | URI de redirection différente de `BETTER_AUTH_URL` + `/api/auth/callback/google` |
| « TOKEN_ENCRYPTION_KEY manquant » à la connexion Garmin | variable absente ou pas sur 32 octets |
| « Clé API Garmin refusée » | clé expirée ou révoquée : en créer une nouvelle dans Garmin Connect |
| Pas de tableau « Fractions » sous une course | la montre n'a pas enregistré un tour par fraction |

## Architecture

```
app/(auth)/login                 connexion Google
app/(app)/                       écrans : Aujourd'hui, Semaine, Séance, Player, Exercices,
                                 Objectifs (courses, paliers, niveaux), Historique, Réglages (dont Garmin)
app/api/auth/[...all]            Better Auth
app/api/cron/garmin-sync         synchro Garmin quotidienne (Vercel Cron)
app/sw.ts                        service worker (Serwist)
components/player/               Player : minuteur, signaux (bips, vibration, voix), Wake Lock
lib/domain/                      logique métier pure et testée :
  generator.ts, templates.ts       génération hebdo déterministe
  timeline.ts                      séance → étapes temporisées
  pace.ts, run.ts                  allures VMA, plans de course
  periodization.ts                 objectifs de course → phases et adaptation des semaines
  progression.ts                   niveaux et paliers
  activities.ts                    rapprochement, analyse des fractions, suggestion de VMA
lib/providers/activity/          ActivityProvider : décodage .FIT, client Garmin Personal API
lib/data/                        accès aux données (server-only, toujours filtré par userId)
lib/actions.ts                   Server Actions (validées par zod)
lib/db/                          schéma Drizzle, client, seed
drizzle/                         migrations SQL
e2e/                             tests Playwright + faux serveur Garmin
```

Points clés :

- **Générateur déterministe** : graine = `userId + semaine ISO`, PRNG seedé (`lib/domain/rng.ts`). Un exercice n'est jamais repris la semaine suivante au même emplacement. Les semaines sont générées à la première consultation puis stockées.
- **Périodisation** : la phase de chaque semaine (fondation, spécifique, pic, affûtage, course, récupération) est calculée à la génération selon l'objectif le plus proche. Ajouter ou supprimer un objectif régénère les semaines à venir où rien n'est encore fait.
- **Timeline** : une séance devient une liste d'étapes `{ kind: work | rest | transition, durationSec, … }` que le Player se contente de lire. Le minuteur déduit l'étape courante de `performance.now()` : pas de dérive, et un rattrapage correct si l'onglet a été mis en veille.
- **Hors ligne** : le Player se met en cache dès son ouverture. Les retours faits sans réseau sont stockés dans `localStorage`, puis envoyés automatiquement.
- **Garmin** : les chemins de l'API (clé → jeton JWT, liste des activités, téléchargement du fichier original en ZIP) viennent du [client officiel de Garmin](https://github.com/garmin/connect-personal-api-python). Les champs JSON de la liste n'étant pas documentés, toutes les mesures viennent du fichier `.FIT`, décodé par le SDK officiel. La clé API est chiffrée en AES-256-GCM.
- **VMA** : jamais modifiée automatiquement. Les allures sont recalculées à l'affichage depuis la VMA courante.

## Limites connues

- **Semaine partiellement faite** : si une séance de la semaine en cours est déjà faite, cette semaine n'est pas régénérée quand un objectif est ajouté ou supprimé.
- **Gabarit des utilisateurs existants** : il est copié en base à la création de l'utilisateur. Modifier `DEFAULT_WEEK_TEMPLATE` n'affecte que les nouveaux utilisateurs.
- **Cycle de 4 semaines** : il est calé sur le calendrier, pas sur ta date de début.
- **Garmin** :
  - au plus 15 activités téléchargées par synchro ;
  - la suggestion de VMA ne fonctionne qu'à la hausse ;
  - l'envoi d'entraînements vers la montre (API Training) est réservé par Garmin aux développeurs professionnels.
