# PortCo AI Value Navigator

Cockpit de création de valeur pour un fonds de PE, centré sur la preuve
de l'impact P&L des initiatives IA. Données fictives : data/horizon_iii.db.

## Stack
Next.js (App Router), TypeScript, Tailwind, shadcn/ui, Recharts,
better-sqlite3, SDK Anthropic. Interface en français.

## Règles non négociables
- Aucun chiffre n'est calculé par le LLM. Tous les calculs sont dans
  lib/metrics.ts, en fonctions pures, testées.
- Les tests reproduisent exactement data/checks_output.txt
  (MOIC, TRI, pont de valeur par participation, totaux IA).
- Module Sourcing : les calculs de scoring sont dans lib/sourcing/scoring.ts,
  fonctions pures testées ; Claude ne rédige que la prose des fiches et lettres.
- Seul le stade L5 (validé par le DAF) compte comme EBITDA prouvé.
- Les heures gagnées sont une métrique d'activité, jamais un gain P&L.
- Montants stockés en k€, affichés en M€ avec une décimale.

@AGENTS.md
