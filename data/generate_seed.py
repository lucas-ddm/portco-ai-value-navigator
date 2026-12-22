"""Génère le fonds fictif « Fonds Démo I » : 9 participations, financiers mensuels,
flux du fonds, valorisations, registre d'initiatives (dont IA) et séries pilote/témoin.
Montants en k€. Usage : python generate_seed.py  ->  demo_fund.db + csv/
"""
import sqlite3, csv, os, random, math
from datetime import date

random.seed(42)
AS_OF = "2026-09"
AS_OF_DATE = "2026-09-30"
OUT_DB = "demo_fund.db"

def months(start, end):
    y, m = map(int, start.split("-")); ey, em = map(int, end.split("-"))
    out = []
    while (y, m) <= (ey, em):
        out.append(f"{y:04d}-{m:02d}"); m += 1
        if m == 13: y, m = y + 1, 1
    return out

def years_between(a, b):
    ya, ma = map(int, a.split("-")[:2]); yb, mb = map(int, b.split("-")[:2])
    return (yb - ya) + (mb - ma) / 12

SEASON = {
    "flat":      [1]*12,
    "logistics": [0.95,0.95,1.02,1.0,1.02,1.0,0.9,0.85,1.05,1.08,1.08,1.1],
    "retail":    [0.8,0.8,0.9,0.95,1.0,0.95,0.9,0.85,1.0,1.1,1.25,1.5],
    "building":  [0.85,0.9,1.0,1.05,1.05,1.05,0.95,0.8,1.05,1.1,1.05,1.15],
    "education": [1.0,1.0,1.0,1.0,1.0,0.9,0.6,0.6,1.3,1.2,1.2,1.2],
}

# ---------------------------------------------------------------- portefeuille
P = [
 # id, nom, secteur, ville, méthode, entrée, CA ltm, EBITDA ltm, multiple entrée, levier ND/EBITDA (ou ND absolu si ev_revenue),
 # détention, croissance organique, marge actuelle cible, saison, multiple actuel, CEO, CFO, partner, croissance BP, marge BP
 dict(id="TRA", name="Transalp Logistique", sector="Transport & logistique", city="Lyon", method="ev_ebitda",
      entry="2022-03", rev=85000, ebitda=7600, mult=8.0, lev=4.0, own=0.85, g=0.05, m_now=0.102, season="logistics",
      mult_now=8.0, ceo="Hélène Garnier", cfo="Marc Delorme", partner="Claire Moreau", g_bp=0.07, m_bp=0.115),
 dict(id="LUM", name="Céramiques Lumen", sector="Arts de la table premium", city="Limoges", method="ev_ebitda",
      entry="2021-09", rev=62000, ebitda=9300, mult=9.0, lev=3.5, own=0.70, g=0.04, m_now=0.165, season="retail",
      mult_now=9.5, ceo="Arnaud Vidal", cfo="Sophie Laurent", partner="Henri Vasseur", g_bp=0.06, m_bp=0.17),
 dict(id="BAT", name="Bativia Services", sector="Maintenance & rénovation multi-sites", city="Paris", method="ev_ebitda",
      entry="2021-06", rev=110000, ebitda=11000, mult=8.5, lev=4.5, own=0.80, g=0.09, m_now=0.115, season="building",
      mult_now=9.5, ceo="Julien Marchand", cfo="Anne Lefebvre", partner="Claire Moreau", g_bp=0.08, m_bp=0.12),
 dict(id="SHI", name="Shiftly", sector="SaaS RH santé", city="Paris", method="ev_revenue",
      entry="2024-01", rev=14000, ebitda=-900, mult=5.5, lev=-5000, own=0.60, g=0.32, m_now=0.04, season="flat",
      mult_now=5.0, ceo="Inès Robert", cfo="Thomas Petit", partner="Antoine Girard", g_bp=0.40, m_bp=0.08),
 dict(id="NOR", name="Nordis Pharma Distribution", sector="Distribution pharmaceutique", city="Lille", method="ev_ebitda",
      entry="2022-10", rev=140000, ebitda=9800, mult=9.5, lev=4.0, own=0.75, g=0.06, m_now=0.074, season="flat",
      mult_now=9.5, ceo="Philippe Renard", cfo="Laurent Caron", partner="Henri Vasseur", g_bp=0.07, m_bp=0.08),
 dict(id="OXA", name="Oxalis Formation", sector="Enseignement supérieur privé", city="Bordeaux", method="ev_ebitda",
      entry="2023-05", rev=48000, ebitda=9600, mult=12.0, lev=5.0, own=0.80, g=0.07, m_now=0.21, season="education",
      mult_now=11.0, ceo="Nathalie Brun", cfo="Olivier Masson", partner="Antoine Girard", g_bp=0.10, m_bp=0.22),
 dict(id="CLA", name="Clarem Ingénierie", sector="Services d'ingénierie", city="Toulouse", method="ev_ebitda",
      entry="2021-12", rev=70000, ebitda=7000, mult=9.0, lev=3.5, own=0.82, g=0.08, m_now=0.12, season="flat",
      mult_now=11.0, ceo="Pierre Dumas", cfo="Camille Roux", partner="Claire Moreau", g_bp=0.08, m_bp=0.12,
      exit="2025-11"),
 dict(id="VEL", name="Velo Packaging", sector="Emballages industriels", city="Nantes", method="ev_ebitda",
      entry="2023-02", rev=95000, ebitda=12350, mult=8.0, lev=4.0, own=0.78, g=-0.02, m_now=0.105, season="flat",
      mult_now=7.0, ceo="Bruno Lemaire", cfo="Julie Fontaine", partner="Henri Vasseur", g_bp=0.04, m_bp=0.14),
 dict(id="AUR", name="Aurore Santé Domicile", sector="Services à domicile", city="Marseille", method="ev_ebitda",
      entry="2024-06", rev=36000, ebitda=4300, mult=10.0, lev=4.5, own=0.72, g=0.10, m_now=0.125, season="flat",
      mult_now=10.0, ceo="Karima Haddad", cfo="Vincent Morel", partner="Antoine Girard", g_bp=0.12, m_bp=0.13),
]

ADDONS = [
 dict(id="ADD1", portco="BAT", name="Thermo Services Ouest", date="2022-09", rev=12000, ebitda=1200, mult=7.0, debt_share=0.7),
 dict(id="ADD2", portco="BAT", name="Couverture Pro IDF", date="2023-11", rev=8500, ebitda=900, mult=7.0, debt_share=0.7),
 dict(id="ADD3", portco="BAT", name="Plomberie Rhône Services", date="2025-04", rev=10000, ebitda=1100, mult=7.0, debt_share=0.7),
 dict(id="ADD4", portco="TRA", name="Fret Alpin", date="2024-06", rev=9000, ebitda=800, mult=7.0, debt_share=0.7),
]
RECAPS = [dict(portco="LUM", date="2025-06", amount=8000)]  # dividend recap financé par la dette

con = None
rows = {k: [] for k in ["fund","portcos","deals","add_ons","financials","fund_cashflows","valuations",
                        "initiatives","ai_initiatives","initiative_kpis","audit_log"]}

# ---------------------------------------------------------------- génération
summary = {}
for p in P:
    entry, end = p["entry"], p.get("exit", AS_OF)
    nd0 = p["lev"] if p["method"] == "ev_revenue" else p["lev"] * p["ebitda"]
    base = p["rev"] if p["method"] == "ev_revenue" else p["ebitda"]
    ev0 = p["mult"] * base
    eq0 = ev0 - nd0
    rows["portcos"].append(dict(id=p["id"], fund_id="HZ3", name=p["name"], sector=p["sector"], hq_city=p["city"],
        status="realized" if "exit" in p else "active", valuation_method=p["method"],
        ceo=p["ceo"], cfo=p["cfo"], deal_partner=p["partner"]))
    rows["deals"].append(dict(portco_id=p["id"], entry_date=entry+"-15", ltm_revenue_entry=p["rev"],
        ltm_ebitda_entry=p["ebitda"], entry_multiple=p["mult"], ev_entry=ev0, net_debt_entry=nd0,
        equity_entry_100=eq0, fund_ownership=p["own"], fund_invested_entry=round(eq0*p["own"],1)))
    rows["fund_cashflows"].append(dict(portco_id=p["id"], date=entry+"-15", type="investment", amount=-round(eq0*p["own"],1)))

    ms = months(entry, end)
    m0 = p["ebitda"] / p["rev"]
    total_y = max(years_between(entry, end), 0.5)
    rev_run = p["rev"]          # run-rate annuel
    nd = nd0
    addon_rev = 0; addon_ebitda = 0; inj_total = 0
    hist = []
    for i, per in enumerate(ms):
        t = years_between(entry, per)
        # add-ons
        for a in ADDONS:
            if a["portco"] == p["id"] and a["date"] == per:
                price = a["ebitda"] * a["mult"]; debt = price * a["debt_share"]; inj = price - debt
                nd += debt; addon_rev += a["rev"]; addon_ebitda += a["ebitda"]; inj_total += inj
                rows["add_ons"].append(dict(id=a["id"], portco_id=p["id"], name=a["name"], close_date=per+"-01",
                    ltm_revenue=a["rev"], ltm_ebitda=a["ebitda"], price_ev=price, debt_financed=debt, equity_injected_100=inj))
                rows["fund_cashflows"].append(dict(portco_id=p["id"], date=per+"-01", type="follow_on", amount=-round(inj*p["own"],1)))
        for r in RECAPS:
            if r["portco"] == p["id"] and r["date"] == per:
                nd += r["amount"]
                rows["fund_cashflows"].append(dict(portco_id=p["id"], date=per+"-30", type="distribution", amount=round(r["amount"]*p["own"],1)))
        org_rev_y = p["rev"] * (1 + p["g"]) ** t
        margin = m0 + (p["m_now"] - m0) * min(t / total_y, 1) + random.gauss(0, 0.004)
        rev_y = org_rev_y + addon_rev
        s = SEASON[p["season"]][int(per[5:]) - 1]
        rev = rev_y / 12 * s * (1 + random.gauss(0, 0.02))
        # marge des add-ons au niveau de leur marge d'origine
        org_part = org_rev_y / rev_y
        ebitda = rev * (org_part * margin + (1 - org_part) * (addon_ebitda / addon_rev if addon_rev else 0))
        gm = rev * (0.32 + random.gauss(0, 0.01))
        opex = gm - ebitda
        capex = rev * 0.025
        nd -= max(ebitda, 0) * 0.45 - (0 if ebitda > 0 else ebitda)   # conversion cash simplifiée
        hc = int(rev_y / 95 + random.gauss(0, 3))
        for k, v in dict(revenue=rev, gross_margin=gm, opex=opex, ebitda=ebitda, capex=capex, net_debt=nd, headcount=hc).items():
            rows["financials"].append(dict(portco_id=p["id"], period=per, version="actual", metric=k, value=round(v, 1)))
        hist.append((per, rev, ebitda))
        # business plan d'entrée
        bp_rev_y = p["rev"] * (1 + p["g_bp"]) ** t + addon_rev
        bp_margin = m0 + (p["m_bp"] - m0) * min(t / 5, 1)
        bp_rev = bp_rev_y / 12 * s
        rows["financials"].append(dict(portco_id=p["id"], period=per, version="bp", metric="revenue", value=round(bp_rev,1)))
        rows["financials"].append(dict(portco_id=p["id"], period=per, version="bp", metric="ebitda", value=round(bp_rev*bp_margin,1)))
        if per.startswith("2026"):
            rows["financials"].append(dict(portco_id=p["id"], period=per, version="budget", metric="revenue", value=round(rev*1.03,1)))
            rows["financials"].append(dict(portco_id=p["id"], period=per, version="budget", metric="ebitda", value=round(ebitda*1.05,1)))
    # budget 2026 jusqu'à décembre pour les actives
    if "exit" not in p:
        for per in months("2026-10", "2026-12"):
            s = SEASON[p["season"]][int(per[5:]) - 1]
            r = hist[-1][1] / SEASON[p["season"]][int(hist[-1][0][5:]) - 1] * s
            rows["financials"].append(dict(portco_id=p["id"], period=per, version="budget", metric="revenue", value=round(r*1.03,1)))
            rows["financials"].append(dict(portco_id=p["id"], period=per, version="budget", metric="ebitda", value=round(r*p["m_now"]*1.05,1)))
    ltm = hist[-12:]
    ltm_rev = sum(h[1] for h in ltm); ltm_ebitda = sum(h[2] for h in ltm)
    base1 = ltm_rev if p["method"] == "ev_revenue" else ltm_ebitda
    ev1 = p["mult_now"] * base1; eq1 = ev1 - nd
    if "exit" in p:
        rows["fund_cashflows"].append(dict(portco_id=p["id"], date=p["exit"]+"-28", type="distribution", amount=round(eq1*p["own"],1)))
        fund_val = 0.0; basis = "exit"; vdate = p["exit"]+"-28"
    else:
        fund_val = round(eq1*p["own"],1); basis = "ltm"; vdate = AS_OF_DATE
    rows["valuations"].append(dict(portco_id=p["id"], as_of_date=vdate, basis=basis, ltm_revenue=round(ltm_rev,1),
        ltm_ebitda=round(ltm_ebitda,1), multiple=p["mult_now"], ev=round(ev1,1), net_debt=round(nd,1),
        equity_100=round(eq1,1), fund_equity_value=fund_val))
    summary[p["id"]] = dict(eq0=eq0, eq1=eq1, nd0=nd0, nd1=nd, base0=base, base1=base1, m0=p["mult"], m1=p["mult_now"],
                            addon_base=(addon_rev if p["method"]=="ev_revenue" else addon_ebitda), inj=inj_total,
                            recap=sum(r["amount"] for r in RECAPS if r["portco"]==p["id"]), own=p["own"])

invested = -sum(c["amount"] for c in rows["fund_cashflows"] if c["amount"] < 0)
rows["fund"].append(dict(id="DEMO1", name="Fonds Démo I (fictif)", vintage=2021,
                         size_keur=round(invested*1.15/10000)*10000, currency="EUR", as_of_date=AS_OF_DATE))

# ---------------------------------------------------------------- registre d'initiatives
I = [
 # id, portco, nom, catégorie, IA, ligne, mécanisme, owner, début, stade, statut, kpi, base, cible, actuel, cible€, prévision€, validé€, cash€, décision, signée
 ("I01","TRA","Hausse tarifaire et révision des contrats","topline",0,"revenue","price_mix","Dir. commercial","2022-06","L5","done","Prix moyen €/t-km",0.118,0.126,0.125,1100,1050,980,0,"Grille tarifaire révisée validée en comex",1),
 ("I02","TRA","Optimisation IA des tournées","operations",1,"opex","cost_removed","Dir. opérations","2024-09","L5","on_track","Km à vide / km total",0.23,0.18,0.19,900,820,650,0,"Sous-traitance réduite de 4 tractions, objectif remplissage dans le variable des chefs d'agence",1),
 ("I03","TRA","Automatisation facturation et relances","cash",1,"working_capital","cash","DAF","2025-03","L4","on_track","Délai de paiement clients (jours)",58,50,53,80,70,None,1400,"Relances automatiques J+5 validées par le DAF",1),
 ("I04","TRA","Intégration Fret Alpin","build_up",0,"ebitda","revenue","CEO","2024-06","L4","on_track","Synergies achats (k€)",0,400,300,400,350,None,0,"Plan d'intégration signé",1),
 ("I05","LUM","Contrôle qualité par vision avant décor","operations",1,"gross_margin","cost_removed","Dir. production","2025-01","L4","on_track","Taux de premier choix",0.75,0.77,0.765,1030,880,None,0,"Contrôleurs reconvertis en techniciens qualité, objectif premier choix au variable du dir. production",1),
 ("I06","LUM","Accélération export États-Unis","topline",0,"revenue","revenue","Dir. export","2023-01","L5","done","CA États-Unis (k€)",14000,19000,18200,1200,1150,1100,0,"Recrutement d'un country manager US",1),
 ("I07","LUM","Renégociation achats or et kaolin","operations",0,"gross_margin","cost_removed","Dir. achats","2024-02","L5","done","Coût matière / CA",0.142,0.132,0.134,500,480,450,0,"Appel d'offres fournisseurs",1),
 ("I08","BAT","Détection travaux induits et devis 24 h","topline",1,"revenue","revenue","Dir. général délégué","2025-09","L3","at_risk","Devis émis / opportunités",0.40,0.60,0.44,2150,900,None,0,"Règle de partage de marge entre filiales non tranchée",0),
 ("I09","BAT","Contrôle IA des factures fournisseurs","operations",1,"opex","cost_removed","DAF","2025-02","L5","done","Écarts aux conditions d'achat récupérés (k€/an)",0,500,460,500,460,420,0,"Récupération systématique des écarts auprès des fournisseurs",1),
 ("I10","BAT","Programme buy-and-build","build_up",0,"ebitda","revenue","CEO","2022-01","L5","on_track","EBITDA acquis (k€)",0,3500,3200,3500,3200,3200,0,"Pipeline d'acquisitions validé par le board",1),
 ("I11","BAT","Plan BFR multi-filiales","cash",0,"working_capital","cash","DAF","2024-04","L4","on_track","Délai de paiement clients (jours)",72,60,64,0,0,None,4800,"Centralisation des relances",1),
 ("I12","SHI","Module de planification prédictive (option payante)","topline",1,"revenue","revenue","Dir. produit","2025-06","L4","on_track","Taux de souscription au module",0,0.20,0.11,1800,1100,None,0,"Prix indexé sur les économies d'intérim démontrées",1),
 ("I13","SHI","Ouverture Belgique","topline",0,"revenue","revenue","CEO","2025-01","L3","at_risk","Revenu récurrent annuel Belgique (k€)",0,2500,900,400,150,None,0,"Recrutement d'une équipe commerciale locale",1),
 ("I14","NOR","Prévision de la demande et réassort","cash",1,"working_capital","cash","Dir. supply chain","2026-03","L2","on_track","Jours de stock",42,35,41,300,300,None,6500,"Paramètres de stock de sécurité à valider",0),
 ("I15","NOR","Copilote de rédaction commerciale","digital",1,"opex","cost_avoided","Dir. commercial","2025-05","L1","at_risk","Heures gagnées / mois",0,1500,1300,0,0,None,0,"Aucune décision sur l'usage du temps libéré",0),
 ("I16","NOR","Massification des achats fournisseurs","operations",0,"gross_margin","cost_removed","Dir. achats","2023-06","L5","done","Remise arrière moyenne",0.031,0.036,0.035,700,650,620,0,"Référencement resserré",1),
 ("I17","OXA","Assistant d'admissions 24/7","topline",1,"revenue","revenue","Dir. admissions","2026-06","L1","on_track","Taux de transformation leads",None,None,None,0,0,None,0,"",0),
 ("I18","OXA","Ouverture de deux campus","topline",0,"revenue","revenue","CEO","2024-01","L4","at_risk","Étudiants inscrits",0,1200,780,2200,1400,None,0,"Baux signés",1),
 ("I19","VEL","Plan de performance énergétique","operations",0,"opex","cost_removed","Dir. industriel","2024-10","L4","off_track","kWh / tonne",410,360,395,900,400,None,0,"Investissement fours validé",1),
 ("I20","VEL","Restructuration du site de Cholet","organisation",0,"opex","cost_removed","CEO","2025-09","L3","at_risk","Effectif du site (temps plein)",180,140,172,1500,1200,None,-2500,"Projet présenté aux représentants du personnel",1),
 ("I21","AUR","Planification IA des intervenants","operations",1,"opex","cost_avoided","Dir. des opérations","2025-11","L3","on_track","Temps de trajet / visite (min)",24,18,21,450,400,None,0,"Gel de 12 recrutements de coordinateurs au budget 2026",1),
 ("I22","AUR","Recrutement et fidélisation des auxiliaires","organisation",0,"revenue","revenue","DRH","2024-09","L4","on_track","Turnover annuel",0.38,0.28,0.33,600,450,None,0,"Prime de fidélisation",1),
 ("I23","TRA","Décarbonation flotte (gaz et électrique)","esg",0,"opex","cost_removed","Dir. opérations","2025-01","L3","on_track","gCO2 / t-km",92,75,86,100,80,None,-3500,"Plan de renouvellement flotte",1),
 ("I24","CLA","Pilotage du taux d'occupation des consultants","operations",0,"revenue","revenue","CEO","2022-03","L5","done","Taux d'occupation",0.78,0.84,0.84,900,900,900,0,"Staffing centralisé",1),
]
for t in I:
    (iid,pc,name,cat,ai,line,mech,owner,start,stage,status,kpi,b,tg,cur,et,ef,ev,cash,dec,signed) = t
    rows["initiatives"].append(dict(id=iid, portco_id=pc, name=name, category=cat, is_ai=ai, pnl_line=line,
        conversion_mechanism=mech, owner=owner, start_date=start+"-01", stage=stage, status=status, kpi_name=kpi,
        kpi_baseline=b, kpi_target=tg, kpi_current=cur, ebitda_target_keur=et, ebitda_forecast_keur=ef,
        ebitda_validated_keur=ev, cash_impact_keur=cash, managerial_decision=dec, decision_signed=signed,
        validated_by=(next(p["cfo"] for p in P if p["id"]==pc) if stage=="L5" else None),
        validated_at=("2026-09-30" if stage=="L5" else None)))
    rows["audit_log"].append(dict(ts=start+"-01T09:00:00", actor=owner, entity="initiative", entity_id=iid,
                                  action="create", detail=f"Création (étape « Idée »)"))
    if stage == "L5":
        rows["audit_log"].append(dict(ts="2026-09-30T17:00:00", actor=next(p["cfo"] for p in P if p["id"]==pc),
            entity="initiative", entity_id=iid, action="validate_L5", detail=f"Impact EBITDA validé : {ev} k€"))

AI = [
 # id, use case, stack, build, run, tokens, users cible, actifs, statut mesure, pilote, témoin, heures/an
 ("I02","Optimisation des tournées et du remplissage","Solveur d'optimisation et modèles de prévision",180,45,2,140,128,"measured","Agences Lyon et Grenoble","Agences Annecy et Chambéry",9000),
 ("I03","Relances clients et rapprochements","Automatisation des relances + Claude",35,12,6,8,7,"pilot_running","Clients grands comptes","Clients PME",2200),
 ("I05","Vision qualité sur pièces blanches","Caméras + modèle de vision sur serveur local",250,60,0,25,22,"measured","Ligne 1","Ligne 2",4000),
 ("I08","Qualification d'opportunités et pré-devis","Application mobile + Claude",120,30,18,400,95,"pilot_running","4 filiales pilotes","4 filiales témoins",0),
 ("I09","Contrôle factures vs conditions générales","Extraction de documents + règles",20,8,4,6,6,"measured","Toutes filiales","Historique 2024",1500),
 ("I12","Planification prédictive des remplacements","Modèle de prévision + modèle de langage, intégré au produit",400,90,110,600,410,"pilot_running","Clients vague 1 (Hauts-de-France, Grand Est)","Clients vague 2",0),
 ("I14","Prévision de la demande par référence","Modèle de séries temporelles",90,25,0,12,4,"baseline","Entrepôt Lille","Entrepôt Rouen",0),
 ("I15","Rédaction d'offres et d'emails commerciaux","Licences copilote généraliste",15,72,0,90,74,"no_baseline","","",15600),
 ("I17","Réponse aux candidats et prise de rendez-vous","Agent conversationnel",40,10,15,20,0,"no_baseline","","",0),
 ("I21","Optimisation des plannings et trajets","Solveur d'optimisation + Claude",110,30,9,60,38,"pilot_running","Agences Marseille Nord et Aix","Agences Marseille Sud et Toulon",5200),
]
for a in AI:
    iid,uc,st,bc,rc,tc,ut,ua,ms_,pil,ctl,hrs = a
    rows["ai_initiatives"].append(dict(initiative_id=iid, use_case=uc, tech_stack=st, build_cost_keur=bc, run_cost_keur_yr=rc,
        token_cost_keur_yr=tc, users_target=ut, users_active=ua, measurement_status=ms_, pilot_scope=pil,
        control_scope=ctl, hours_saved_yr=hrs))

# séries pilote / témoin
def series(iid, start, base, pilot_end, control_end, noise=0.01):
    ms = months(start, AS_OF); n = len(ms)
    for i, per in enumerate(ms):
        f = min(i / max(n * 0.6, 1), 1)
        rows["initiative_kpis"].append(dict(initiative_id=iid, period=per, grp="pilot",
            value=round(base + (pilot_end - base) * f + random.gauss(0, abs(base)*noise), 4)))
        rows["initiative_kpis"].append(dict(initiative_id=iid, period=per, grp="control",
            value=round(base + (control_end - base) * f + random.gauss(0, abs(base)*noise), 4)))
series("I02", "2024-09", 0.23, 0.19, 0.225)
series("I03", "2025-03", 58, 53, 57)
series("I05", "2025-01", 0.75, 0.765, 0.752)
series("I08", "2025-09", 0.40, 0.44, 0.405)
series("I12", "2025-06", 0.62, 0.71, 0.63)     # taux de postes remplis en interne chez les clients
series("I21", "2025-11", 24, 21, 23.5)

# ---------------------------------------------------------------- écriture
if os.path.exists(OUT_DB): os.remove(OUT_DB)
con = sqlite3.connect(OUT_DB)
con.executescript(open("schema.sql").read())
os.makedirs("csv", exist_ok=True)
for table, data in rows.items():
    if not data: continue
    cols = list(data[0].keys())
    con.executemany(f"INSERT INTO {table} ({','.join(cols)}) VALUES ({','.join('?'*len(cols))})",
                    [tuple(d[c] for c in cols) for d in data])
    with open(f"csv/{table}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols); w.writeheader(); w.writerows(data)
con.commit(); con.close()
print("Tables :", {k: len(v) for k, v in rows.items()})
