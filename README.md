# PortCo AI Value Navigator

Cockpit de création de valeur du fonds fictif **Horizon Capital III**, centré sur la preuve de l'impact P&L des initiatives IA.
Les données de démonstration sont dans `data/` (voir `data/DATA_README.md`).

## Démarrer

```bash
npm install
cp .env.example .env.local   # renseigner ANTHROPIC_API_KEY pour l'assistant
npm run dev                  # http://localhost:3000
npm test                     # calculs + non-régression vs data/checks_output.txt
npm run test:e2e             # parcours navigateur (build + serveurs lancés automatiquement)
```

Première exécution des tests navigateur en local : `npx playwright install chromium`.

## Pages

| Route | Contenu |
|---|---|
| `/` | Vue fonds : investi, valeur, distribué, MOIC, TRI, DPI ; synthèse IA ; tableau et MOIC par participation |
| `/participations/[id]` | Pont de valeur en cascade (organique, add-ons, multiple, dette) avec contrôle de cohérence, EBITDA réel / budget / BP, add-ons, plan de création de valeur |
| `/registre` | Registre des 24 initiatives, filtrable (participation, stade, IA), entonnoir L0 → L5 |
| `/ia` | Preuve IA : EBITDA prouvé L5 vs prévision, dépense récurrente, heures « gagnées » isolées comme activité, pilote vs témoin (différence de différences) |
| `/initiatives/[id]` | Fiche initiative : échelle L0 → L5, conversion P&L, dispositif IA, pilote vs témoin, piste d'audit |
| `/journal` | Journal d'audit complet ; chaque validation L5 est contrôlée (signée par le DAF, même montant, avant cession) |
| `/synthese` | Synthèse pour le comité, imprimable en PDF ; exports CSV (participations, registre, journal) |
| `/import` | Import du reporting mensuel d'une participation (CSV) : contrôles qualité, aperçu des changements, intégration journalisée ; modèle pré-rempli téléchargeable |
| `/sourcing` | Origination : thèses d'investissement (niches NAF, effectif, régions, bande de CA) |
| `/sourcing/[thèse]` | Univers importé des registres publics français, classé (taille & rentabilité, dynamique, transmission), alertes BODACC, vues prioritaires / transmission / en suivi |
| `/sourcing/[thèse]/[siren]` | Fiche cible : notes détaillées, comptes publiés, dirigeants (y compris derrière la holding), annonces BODACC, suivi, fiche comité et lettre d'approche rédigées par Claude |
| `/assistant` | Chat Claude avec outils : le modèle cite les résultats des fonctions de calcul, il ne calcule rien. Sans clé API, réponses automatiques construites sur les mêmes outils |

## Saisie

Le sélecteur « Vous agissez en tant que » (barre latérale) choisit l'utilisateur : associé, équipe opérations ou DAF d'une participation (prototype sans authentification ; les droits sont vérifiés côté serveur).

Sur la fiche d'une initiative : passer d'un stade à l'autre (un cran à la fois, avec conditions), mettre à jour KPI et prévision, signer la décision managériale, et pour le DAF de la participation uniquement : valider en L5 ou révoquer. Le registre permet de créer une initiative. Chaque écriture est inscrite au journal d'audit.

Les saisies vont dans une base de travail (`data/navigator.db`, copie de `data/horizon_iii.db` créée au premier lancement, ignorée par git). « Réinitialiser les données de démo » la remet à zéro. La base de référence n'est jamais modifiée.

## Connexion

- **Sans variable** : mode démo, on choisit qui on est dans la barre latérale.
- **`NAVIGATOR_PASSWORD`** défini : connexion obligatoire (page `/login`), session signée de 12 h, sélecteur et réinitialisation désactivés. Les API répondent 401 sans session.
- **`NAVIGATOR_PASSWORDS`** (facultatif) : mots de passe individuels, prioritaires sur le mot de passe commun, au format JSON `{"Marc Delorme": "…", "Sophie Laurent": "…"}`. À utiliser pour que seul le vrai DAF puisse valider en L5.
- **`NAVIGATOR_SECRET`** (facultatif) : clé de signature des sessions ; à défaut, dérivée du mot de passe (le changer déconnecte tout le monde).

## Mettre en ligne (Vercel)

1. Pousser le projet sur un dépôt GitHub.
2. Sur vercel.com : *Add New → Project*, importer le dépôt (framework Next.js détecté, aucun réglage).
3. Variables (*Settings → Environment Variables*) : `NAVIGATOR_PASSWORD` (recommandé dès que l'adresse est partagée), `NAVIGATOR_PASSWORDS` (facultatif), `ANTHROPIC_API_KEY` (facultatif, assistant complet). Redéployer après modification.

Sur Vercel, la base de travail vit dans `/tmp` : les saisies sont propres à chaque instance et repartent des données de démo à chaque redémarrage. Pour des saisies durables, passer à une base hébergée (Postgres, le schéma est compatible).

## Architecture

- `lib/db.ts` : lecture seule de la base SQLite (better-sqlite3), aucune logique.
- `lib/metrics.ts` : **tous les calculs**, en fonctions pures (TRI par dichotomie identique à `checks.py`, MOIC, pont de valeur, totaux IA, entonnoir, pilote vs témoin, réel vs budget).
- `lib/portfolio.ts` : assemble données et calculs pour les pages et le chat.
- `lib/chat-tools.ts` : outils du chat (`get_fund_overview`, `get_value_bridge`, `list_initiatives`, `get_ai_overview`, `get_pilot_vs_control`, `get_audit_trail`). Chaque montant est renvoyé en k€ et déjà formaté en M€.
- `app/api/chat/route.ts` : boucle d'appels d'outils avec le SDK Anthropic (`claude-opus-5-5`, effort `low`, repli serveur en cas de refus activé).
- `lib/checks-report.ts` + `tests/metrics.test.ts` : régénère la sortie de `data/checks.py` et la compare **au caractère près** à `data/checks_output.txt`.

### Module Sourcing (marché français, données réelles)

- `lib/sourcing/registre.ts` : clients de l'[API Recherche d'entreprises](https://recherche-entreprises.api.gouv.fr) (Sirene + RNE + comptes publiés, sans clé, ≤ 7 req/s) et du BODACC (open data DILA), normalisation en k€. Les holdings présidant une cible sont interrogées pour remonter au dirigeant personne physique.
- `lib/sourcing/scoring.ts` : **tous les calculs du sourcing**, fonctions pures testées (`tests/sourcing.test.ts`). Note globale = 30 % taille & rentabilité + 30 % dynamique (TCAM du CA) + 40 % transmission (âge du dirigeant exécutif le plus âgé, ancienneté, actionnariat), renormalisée sur les composantes disponibles. Exclusion si procédure collective publiée depuis moins de 5 ans.
- `lib/sourcing/brief.ts` : fiche comité et lettre d'approche. Les faits sont formatés de façon déterministe ; Claude rédige la prose sans produire de chiffre. Sans clé API : gabarit. Pas de lettre pour une entreprise opposée à la prospection commerciale (Sirene).
- `lib/sourcing/store.ts` : base `data/sourcing.db` (non versionnée, créée au premier accès avec une thèse d'exemple). L'API ne publie que le dernier exercice : l'historique de CA, donc la note de dynamique, se constitue au fil des imports.
- Derrière un proxy d'entreprise (`HTTPS_PROXY`), les appels passent par `undici` avec `EnvHttpProxyAgent`.

## Règles appliquées

- EBITDA prouvé = stade L5, `validated_by` égal au DAF de la participation **et** piste d'audit conforme (`provenEbitda`). Une validation douteuse (I24, validée après la cession de Clarem) est écartée et affichée comme telle. Cible et prévision sont toujours affichées comme non prouvées.
- Passage de stade (`stageTransitionCheck`) : un cran à la fois, L1 = KPI défini, L2 = baseline mesurée, L3 = cible chiffrée, L4 = KPI actuel et prévision renseignés. L5 (`validateL5Check`) : DAF de la participation, depuis L4, décision signée, montant positif, mesure contre témoin pour une initiative IA, participation non cédée.
- Piste d'audit (`l5Evidence`) : une validation L5 doit figurer au journal, signée par le DAF, au montant validé, avant une éventuelle cession ; une révocation annule la validation précédente.
- Prévision IA : somme des prévisions de toutes les initiatives IA, y compris celles déjà en L5 (même définition que `checks.py`).
- Les heures gagnées ne sont jamais converties en euros ; elles apparaissent dans des encadrés en pointillés marqués « activité ».
- Montants stockés en k€, affichés en M€ avec une décimale (`lib/format.ts`). Un montant non nul inférieur à 50 k€ s'affiche « < 0,1 M€ » plutôt que 0,0 M€.
