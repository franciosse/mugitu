# SPEC — App d'entraînement hebdomadaire

> Document de référence pour Claude Code. À placer à la racine du dépôt (`/docs/SPEC.md`).
> Langue de l'interface : **français**. Langue du code (noms de variables, commits) : anglais.

---

## 1. Vision

Une petite application web personnelle (1 utilisateur au départ, quelques-uns plus tard) qui structure une semaine d'entraînement sportif général : renforcement, mobilité, course à pied.

L'app doit :
1. **Générer chaque semaine** les séances selon un gabarit fixe (lundi → dimanche).
2. **Faire varier** les exercices de renfo et de mobilité d'une semaine à l'autre, tout en servant trois objectifs.
3. **Guider la séance en direct** avec un minuteur HIIT 30 s / 30 s, lisible d'un coup d'œil, téléphone posé par terre, qui permet de suivre le timing
4. **Calculer les allures de course** à partir de la VMA, puis (plus tard) les ajuster grâce aux données Garmin.

### Objectifs d'entraînement (pilotent la variation)

| Code | Objectif | Ce que ça implique |
|---|---|---|
| `MUSCLE_UP` | Passer un muscle-up aux anneaux | Tirage (tractions, tractions explosives, rowing anneaux), false grip, poussée (dips anneaux, support anneaux), transition |
| `HIP_ANKLE_MOBILITY` | Mobilité hanches et chevilles | 90/90, cossack squat, couch stretch, genou au mur, squat profond, etc. |
| `POSTURE_BREATHING` | Décambrer le dos, respiration diaphragmatique nasale | Dead bug, hollow body, respiration 90/90, rétroversion du bassin, pont fessier, gainage avec expiration complète |

---

## 2. Gabarit hebdomadaire

Le gabarit est **stocké en base** (modifiable plus tard), mais seedé ainsi :

| Jour | Type de séance (`SessionType`) | Contenu |
|---|---|---|
| Lundi | `STRENGTH_UPPER_A` | Renfo haut du corps (orienté tirage / muscle-up) + mobilité |
| Mardi | `RUN_VMA` | Échauffement + 20 min de VMA fractionnée |
| Mercredi | `RUN_RECOVERY_CORE` | Footing de récupération + bloc abdos / posture |
| Jeudi | `STRENGTH_UPPER_B` | Renfo haut du corps (orienté poussée / gainage) + mobilité |
| Vendredi | `RUN_HILLS` | Séance courte en côtes |
| Samedi | `REST_MOBILITY` | Repos, ou yoga / mobilité douce (optionnel) |
| Dimanche | `RUN_LONG` | Sortie longue |

> Lundi et jeudi sont deux variantes A/B du haut du corps pour éviter de répéter exactement le même stimulus deux fois par semaine.

---

## 3. Structure des séances

### 3.1 Séances de renfo (lundi, jeudi) — format HIIT 30/30

```
1. Échauffement articulaire  (5 min, guidé, 30 s par mouvement, sans repos)
2. Bloc respiration          (2 min : respiration diaphragmatique nasale, 90/90)
3. Circuit principal HIIT    (3 tours × 5 exercices, 30 s effort / 30 s repos)
                              + 1 min de repos entre les tours  → ~17 min
4. Bloc mobilité HIIT        (1 tour × 4–6 exercices, 30 s / 30 s) → ~5 min
5. Retour au calme           (respiration, 1–2 min)
```
Durée totale cible : **30 à 35 min**.

Répartition du circuit principal (5 exercices) :
- 3 exercices `MUSCLE_UP` (adaptés au niveau de progression)
- 1 exercice `POSTURE_BREATHING` (gainage anti-extension)
- 1 exercice complémentaire (jambes / hanches, cf. mobilité active)

Les durées (effort, repos, nb de tours) sont des **paramètres** de la séance, pas des constantes en dur.

### 3.2 Mardi — VMA

```
1. Échauffement : 15 min footing lent + 3 lignes droites progressives
2. Corps de séance : 20 min de fractionné
3. Retour au calme : 5–10 min footing lent
```

Le format du fractionné **tourne chaque semaine** (cycle de 4 semaines) :

| Semaine du cycle | Format | % VMA effort | Récup |
|---|---|---|---|
| 1 | 15 s / 15 s | 105–110 % | trot ou marche |
| 2 | 30 s / 30 s | 100–105 % | trot ~50 % VMA |
| 3 | 45 s / 45 s | 95–100 % | trot ~50 % VMA |
| 4 | 1 min / 1 min | 95 % | trot ~50 % VMA |

Les 20 min peuvent être découpées en 2 blocs de 10 min avec 2–3 min de récup (paramètre).
Pour chaque répétition, l'app affiche **l'allure cible (min/km), la vitesse (km/h) et la distance à parcourir** :
`distance = VMA_kmh / 3.6 × % × durée_s`.
Ex. : VMA 16 km/h, 30/30 à 100 % → 133 m par répétition.

> Hypothèse : « variation 15/15, 30/30, 45/45, 1/1 » = rotation d'une semaine à l'autre. Une option permet de choisir à la place un format « pyramide » dans la même séance (5 min de chaque).

### 3.3 Mercredi — Récup + abdos
- Footing 30–45 min à 60–70 % VMA (allure affichée).
- Bloc abdos / posture en HIIT 30/30 : 2 tours × 4–5 exercices `POSTURE_BREATHING` (≈ 10 min).

### 3.4 Vendredi — Côtes (séance courte)
- Échauffement 15 min.
- 8 à 12 × 20–30 s en côte (pente 5–8 %), récup en descente au trot.
- Retour au calme 5 min.
- Progression : +1 répétition par semaine sur un cycle de 4 semaines, puis on revient au départ.

### 3.5 Samedi — Repos / yoga / mobilité
- Par défaut « repos ». Bouton « Faire une séance mobilité » : flow de 15–20 min, exercices `HIP_ANKLE_MOBILITY` + `POSTURE_BREATHING`, 45 s par posture, sans repos.

### 3.6 Dimanche — Sortie longue
- Durée paramétrable (défaut 60 min), allure 65–75 % VMA.
- Progression : +5 min par semaine sur 3 semaines, semaine 4 = allègement (−20 %).

---

## 4. Variation des exercices

### 4.1 Bibliothèque d'exercices
Chaque exercice possède :
- `slug`, `name` (FR), `goals[]` (un ou plusieurs objectifs), `category` (`pull`, `push`, `core`, `mobility_hip`, `mobility_ankle`, `breathing`, `legs`, `warmup`)
- `level` (1 à 5) — difficulté dans la progression
- `equipment[]` (`rings`, `bar`, `band`, `none`, `mat`, `wall`)
- `cues[]` : **2 à 3 consignes courtes** (≤ 60 caractères chacune), lisibles en séance
- `breathing` : consigne respiratoire courte (ex. « Expire par la bouche en montant, inspire par le nez »)
- `unilateral` (bool) : si oui, l'app alterne côté gauche / droit sur les tours, ou coupe les 30 s en 2 × 15 s
- `media` (optionnel) : URL d'une image ou d'un schéma
- `contraindications` (optionnel)

Seed initial : **au moins 40 exercices** (≈ 15 `MUSCLE_UP`, 15 mobilité, 10 posture/respiration). Liste de départ dans l'annexe A.

### 4.2 Algorithme de génération hebdomadaire
Déterministe et testable (pas d'IA dans la V1) :
1. Entrée : semaine ISO, gabarit, niveau de l'utilisateur par objectif, historique des 2 dernières semaines.
2. Pour chaque emplacement d'un circuit (« 1 exo `pull` niveau 2–3 », etc.), tirer un exercice compatible :
   - ne pas réutiliser un exercice utilisé la **semaine précédente au même emplacement** ;
   - pas deux fois le même exercice dans la même séance ;
   - respecter le matériel disponible (paramètre utilisateur).
3. Graine aléatoire = `userId + isoWeek` → même semaine = même résultat (reproductible).
4. L'utilisateur peut **remplacer** un exercice manuellement (bouton « Changer ») avant ou pendant la séance.

### 4.3 Progression
- Après chaque séance, l'utilisateur note chaque exercice : `trop facile` / `ok` / `trop dur`.
- Règle simple : 2 séances consécutives « trop facile » sur une catégorie → niveau +1 pour cette catégorie ; 2 « trop dur » → niveau −1.
- Palier muscle-up affiché sur un écran « Objectifs » (ex. : 8 tractions strictes ✔, 5 dips anneaux ✔, false grip 20 s ✔, transition au sol ✖…).

---

## 5. Mode séance (« Player ») — exigence clé

C'est l'écran le plus important. Il doit être utilisable **téléphone posé au sol, à 2 m**, mains occupées.

- **Plein écran**, une seule information principale :
  - phase en cours (EFFORT / REPOS) avec **couleur de fond** différente (ex. orange vif / bleu calme) ;
  - **compte à rebours géant** (au moins 30 % de la hauteur d'écran) ;
  - nom de l'exercice en très gros ;
  - 2–3 consignes courtes + consigne respiratoire ;
  - pendant le REPOS : **aperçu de l'exercice suivant** ;
  - progression : « Tour 2/3 · Exo 4/5 ».
- **Signaux** : bip à 3-2-1 et au changement de phase, vibration (si supportée), annonce vocale optionnelle (Web Speech API, voix FR) du nom de l'exercice.
- **Wake Lock API** pour garder l'écran allumé.
- Contrôles larges : Pause / Reprendre, Précédent, Suivant, Changer d'exo, Quitter.
- Fonctionne **hors ligne** une fois la séance chargée (PWA).
- Pour les séances de course : affichage des allures cibles et des intervalles (minuteur optionnel ; la montre reste la référence).
- Fin de séance : écran récap + saisie du ressenti (RPE 1–10 par séance, facile/ok/dur par exo, note libre).

---

## 6. Écrans

| Route | Écran |
|---|---|
| `/` | **Aujourd'hui** : la séance du jour, bouton « Démarrer » |
| `/week` | **Semaine** : 7 cartes (jour, type, durée estimée, statut fait/à faire), navigation semaine précédente/suivante |
| `/session/[id]` | Détail d'une séance (liste des blocs et exercices, bouton Démarrer, bouton Changer par exo) |
| `/session/[id]/play` | Mode séance (Player) |
| `/exercises` | Bibliothèque (filtre par objectif/catégorie), fiche exercice |
| `/goals` | Objectifs et paliers de progression |
| `/settings` | VMA, matériel disponible, paramètres HIIT par défaut, sons/voix, connexion Garmin |
| `/history` | Historique des séances réalisées |

Design : mobile-first, mode sombre par défaut, gros boutons (≥ 48 px), contraste fort.

---

## 7. Course et Garmin

### 7.1 V1 (sans Garmin)
- L'utilisateur saisit sa **VMA** (km/h) dans les réglages.
- L'app calcule toutes les allures : `allure (min/km) = 60 / (VMA × %)`.
- Saisie manuelle possible de la séance réalisée (distance, durée, FC moyenne).

### 7.2 V2 — Lecture des activités Garmin
État au 18/12/2026 (à revérifier au moment du développement) :
- Garmin propose depuis octobre 2026 une **API personnelle** (clé générée depuis les réglages Garmin Connect, accès à **ses propres données uniquement**) : activités en JSON + fichiers .FIT, données santé. **Lecture seule.**
- Les API **Training** (envoi d'entraînements vers la montre) et **Courses** restent réservées aux développeurs **professionnels approuvés**.

Fonctionnalités V2 :
- Import des activités course (date, distance, durée, allure, FC, laps).
- Rapprochement automatique activité ↔ séance prévue (même jour, type course).
- Comparaison prévu / réalisé (allures des fractions vs cible).
- **Suggestion d'ajustement de VMA** : si les fractions sont réalisées de façon répétée > 3 % plus vite que la cible avec une FC maîtrisée → proposer +0,5 km/h ; l'utilisateur valide (jamais d'ajustement silencieux).
- Synchronisation : bouton « Synchroniser » + cron Vercel quotidien.
- Isoler toute la logique Garmin derrière une interface `ActivityProvider` (permet d'ajouter Strava ou import .FIT manuel).

### 7.3 V3 (optionnel)
- Envoi des séances fractionnées vers la montre : soit via la Training API si l'accès pro est obtenu, soit via **export d'un fichier de workout .FIT** à copier sur la montre. À étudier.

---

## 8. Utilisateurs et sécurité
- Authentification requise (même pour un seul utilisateur).
- Liste blanche d'e-mails autorisés (variable d'environnement `ALLOWED_EMAILS`).
- Toutes les données sont rattachées à un `userId` ; aucune donnée partagée entre utilisateurs, sauf la bibliothèque d'exercices.
- Les jetons Garmin sont chiffrés en base (clé dans une variable d'environnement).

---

## 9. Hors périmètre V1
- Génération des séances par IA.
- Application mobile native.
- Social / partage.
- Nutrition, sommeil.

---

## Annexe A — Exercices de départ (à compléter par Claude Code)

**MUSCLE_UP (tirage / poussée / transition)**
Rowing aux anneaux (pieds au sol) · Tractions australiennes · Suspension active (scapula pull-ups) · Tractions strictes · Tractions négatives lentes · Tractions explosives poitrine à la barre · Suspension en false grip · Rowing en false grip · Support aux anneaux (bras tendus) · Dips aux anneaux · Dips négatifs · Transition muscle-up au sol (pieds en appui) · Muscle-up négatif · Pompes aux anneaux · Pompes pseudo-planche.

**HIP_ANKLE_MOBILITY**
90/90 hanches (transitions) · Cossack squat · Couch stretch · Fente basse avec rotation thoracique · Squat profond tenu (avec appui) · Pigeon actif · Genou au mur (dorsiflexion cheville) · Cercles de cheville en charge · Marche sur talons / pointes · Frog stretch · Ouverture de hanche en quadrupédie (fire hydrant) · Pont fessier unilatéral · Good morning jambe tendue · Hip CARs · Squat profond avec rebonds.

**POSTURE_BREATHING**
Respiration 90/90 (pieds au mur) · Dead bug avec expiration complète · Hollow body tenu · Hollow rocks · Rétroversion du bassin au sol · Pont fessier avec rétroversion · Gainage ventral avec expiration · Bird dog · Cat-cow lent · Respiration en position de l'enfant (expansion dorsale).

Chaque exercice doit avoir des consignes **courtes et concrètes**, par exemple pour « Dead bug » :
- « Bas du dos plaqué au sol »
- « Bras et jambe opposés descendent lentement »
- Respiration : « Expire longuement par la bouche en allongeant, inspire par le nez en revenant »
