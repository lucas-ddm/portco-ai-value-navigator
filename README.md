# PortCo AI Value Navigator

Cockpit de création de valeur du fonds fictif **Horizon Capital III**, centré sur la preuve de l'impact P&L des initiatives IA.
Les données de démonstration sont dans `data/` (voir `data/DATA_README.md`).

## Démarrer

```bash
npm install
cp .env.example .env.local   # renseigner ANTHROPIC_API_KEY pour l'assistant
npm run dev                  # http://localhost:3000
npm test                     # calculs + non-régression vs data/checks_output.txt
```

## Pages

| Route | Contenu |
|---|---|
| `/` | Vue fonds : investi, valeur, distribué, MOIC, TRI, DPI ; synthèse IA ; tableau et MOIC par participation |
| `/participations/[id]` | Pont de valeur en cascade (organique, add-ons, multiple, dette) avec contrôle de cohérence, EBITDA réel / budget / BP, add-ons, plan de création de valeur |
| `/registre` | Registre des 24 initiatives, filtrable (participation, stade, IA), entonnoir L0 → L5 |
| `/ia` | Preuve IA : EBITDA prouvé L5 vs prévision, dépense récurrente, heures « gagnées » isolées comme activité, pilote vs témoin (différence de différences) |
| `/initiatives/[id]` | Fiche initiative : échelle L0 → L5, conversion P&L, dispositif IA, pilote vs témoin, piste d'audit |
| `/journal` | Journal d'audit complet ; chaque validation L5 est contrôlée (signée par le DAF, même montant, avant cession) |
| `/assistant` | Chat Claude avec outils : le modèle cite les résultats des fonctions de calcul, il ne calcule rien |

## Architecture

- `lib/db.ts` : lecture seule de la base SQLite (better-sqlite3), aucune logique.
- `lib/metrics.ts` : **tous les calculs**, en fonctions pures (TRI par dichotomie identique à `checks.py`, MOIC, pont de valeur, totaux IA, entonnoir, pilote vs témoin, réel vs budget).
- `lib/portfolio.ts` : assemble données et calculs pour les pages et le chat.
- `lib/chat-tools.ts` : outils du chat (`get_fund_overview`, `get_value_bridge`, `list_initiatives`, `get_ai_overview`, `get_pilot_vs_control`, `get_audit_trail`). Chaque montant est renvoyé en k€ et déjà formaté en M€.
- `app/api/chat/route.ts` : boucle d'appels d'outils avec le SDK Anthropic (`claude-opus-5-5`, effort `low`, repli serveur en cas de refus activé).
- `lib/checks-report.ts` + `tests/metrics.test.ts` : régénère la sortie de `data/checks.py` et la compare **au caractère près** à `data/checks_output.txt`.

## Règles appliquées

- EBITDA prouvé = stade L5 **et** `validated_by` égal au DAF de la participation (`provenEbitda`). Cible et prévision sont toujours affichées comme non prouvées.
- Piste d'audit (`l5Evidence`) : une validation L5 doit figurer au journal, signée par le DAF, au montant validé, avant une éventuelle cession. Les données de démo contiennent une anomalie : I24 (Clarem) validée le 30/09/2026, après la cession du 28/11/2025. Le contrôle la signale sans modifier les totaux.
- Les heures gagnées ne sont jamais converties en euros ; elles apparaissent dans des encadrés en pointillés marqués « activité ».
- Montants stockés en k€, affichés en M€ avec une décimale (`lib/format.ts`). Un montant non nul inférieur à 50 k€ s'affiche « < 0,1 M€ » plutôt que 0,0 M€.
