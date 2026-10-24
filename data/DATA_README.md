# PortCo AI Value Navigator : données de démonstration

Fonds fictif **Horizon Capital III** (millésime 2021, 380 M€) : 9 participations, dont une cédée. Montants en k€. Toutes les données sont inventées.

## Fichiers

- `schema.sql` : le modèle de données (SQLite et Postgres)
- `generate_seed.py` : génère la base de façon reproductible (graine fixe)
- `horizon_iii.db` : la base SQLite prête à l'emploi
- `csv.zip` : les mêmes tables en CSV
- `checks.py` : calculs de référence (pont de valeur, MOIC, TRI) et contrôles de cohérence
- `checks_output.txt` : la sortie des contrôles

## Ce que contient le portefeuille

| Participation | Profil | Ce qu'elle permet de montrer |
|---|---|---|
| Bativia Services | Buy-and-build, 3 add-ons | Pont de valeur avec acquisitions, IA bloquée par une décision non signée |
| Céramiques Lumen | Industrie premium, recap 2025 | Distribution intermédiaire, IA qualité mesurée contre témoin |
| Clarem Ingénierie | Cédée en 2025 | Réalisation, DPI |
| Transalp Logistique | Transport, 1 add-on | IA validée en L5 avec preuve pilote contre témoin |
| Nordis Pharma | Distribution | Copilote très utilisé sans conversion P&L (le piège des heures gagnées) |
| Velo Packaging | En difficulté | MOIC inférieur à 1, initiatives en retard |
| Oxalis Formation | Multiple en baisse | Effet multiple négatif, IA sans baseline |
| Shiftly | SaaS, valorisé sur le CA | Coût d'inférence dans la marge, prix indexé sur la valeur |
| Aurore Santé Domicile | Services | Coût évité par gel de recrutements |

## Règles du modèle

1. Les chiffres sont calculés de façon déterministe. Le LLM n'en calcule aucun : il appelle des fonctions.
2. Seul le stade L5, validé par le DAF de la participation, entre dans l'EBITDA prouvé.
3. Les heures gagnées sont suivies comme activité, jamais comptées comme gain P&L.
4. Le pont de valeur se vérifie : effet organique + add-ons + multiple + dette = variation d'equity (contrôle dans `checks.py`).

## Prochaines étapes

1. Brancher une interface sur la base (vue fonds, participation, registre, vue IA)
2. Écrire les fonctions appelées par le chat (`get_value_bridge`, `list_initiatives`, etc.) en réutilisant `checks.py`
3. Remplacer progressivement la génération par l'ingestion de vrais reportings
