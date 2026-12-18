# Comment utiliser ces specs avec Claude Code (VS Code)

1. Crée un dossier vide pour le projet et ouvre-le dans VS Code.
2. Copie les fichiers :
   - `CLAUDE.md` → à la **racine** du projet (Claude Code le lit automatiquement à chaque session)
   - `SPEC.md` → `docs/SPEC.md`
   - `PLAN.md` → `docs/PLAN.md`
3. Ouvre Claude Code et lance les étapes de `docs/PLAN.md` **une par une**, en collant le « Prompt » de chaque étape. Relis et teste avant de passer à la suivante.
4. Avant l'étape 2, crée la base Neon depuis le Vercel Marketplace (ou neon.tech) pour obtenir `DATABASE_URL`.
5. Avant l'étape 9, crée un identifiant OAuth Google (console Google Cloud) pour la connexion.

Astuce : pour les étapes plus lourdes (4 et 6), demande d'abord à Claude Code de proposer un plan (mode plan) avant d'écrire le code.
