"""Calculs déterministes de référence et contrôles de cohérence.
Pont de valeur par participation, MOIC, TRI (XIRR), vue fonds, vue IA."""
import sqlite3
from datetime import date

con = sqlite3.connect("horizon_iii.db"); con.row_factory = sqlite3.Row
q = lambda s, *a: con.execute(s, a).fetchall()

def d(s): y, m, dd = map(int, s.split("-")); return date(y, m, dd)
def xirr(flows):
    t0 = min(x[0] for x in flows)
    f = lambda r: sum(a / (1 + r) ** ((t - t0).days / 365.25) for t, a in flows)
    lo, hi = -0.99, 10.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if f(mid) > 0: lo = mid
        else: hi = mid
    return mid

fund = q("SELECT * FROM fund")[0]
print(f"{fund['name']}  |  taille {fund['size_keur']/1000:.0f} M€  |  valorisation au {fund['as_of_date']}\n")
print(f"{'Participation':28}{'Investi':>9}{'Valeur':>9}{'Distrib':>9}{'MOIC':>7}{'TRI':>8}   Pont (M€, à 100 %) : orga | add-ons | multiple | dette | distrib - réinj")
all_flows = []; tot_inv = tot_val = tot_dist = 0
for p in q("SELECT p.*, d.* FROM portcos p JOIN deals d ON d.portco_id=p.id ORDER BY d.entry_date"):
    v = q("SELECT * FROM valuations WHERE portco_id=?", p["id"])[0]
    cfs = q("SELECT date, amount, type FROM fund_cashflows WHERE portco_id=?", p["id"])
    inv = -sum(c["amount"] for c in cfs if c["amount"] < 0)
    dist = sum(c["amount"] for c in cfs if c["amount"] > 0)
    val = v["fund_equity_value"]
    flows = [(d(c["date"]), c["amount"]) for c in cfs]
    if val > 0: flows.append((d(v["as_of_date"]), val))
    all_flows += flows
    irr = xirr(flows); moic = (val + dist) / inv
    tot_inv += inv; tot_val += val; tot_dist += dist
    # pont de valeur à 100 %
    rev_basis = p["valuation_method"] == "ev_revenue"
    b0 = p["ltm_revenue_entry"] if rev_basis else p["ltm_ebitda_entry"]
    b1 = v["ltm_revenue"] if rev_basis else v["ltm_ebitda"]
    adds = q("SELECT * FROM add_ons WHERE portco_id=?", p["id"])
    b_add = sum(a["ltm_revenue"] if rev_basis else a["ltm_ebitda"] for a in adds)
    inj = sum(a["equity_injected_100"] for a in adds)
    dist100 = dist / p["fund_ownership"] - (v["equity_100"] if v["basis"] == "exit" else 0)
    organic = (b1 - b0 - b_add) * p["entry_multiple"]
    addon = b_add * p["entry_multiple"]
    multiple = (v["multiple"] - p["entry_multiple"]) * b1
    debt = p["net_debt_entry"] - v["net_debt"]
    created = v["equity_100"] - p["equity_entry_100"]
    gap = organic + addon + multiple + debt - created
    assert abs(gap) < 1, f"Pont incohérent {p['id']} : {gap}"
    print(f"{p['name'][:27]:28}{inv/1000:9.1f}{val/1000:9.1f}{dist/1000:9.1f}{moic:7.2f}{irr*100:7.1f}%   "
          f"{organic/1000:6.1f} | {addon/1000:6.1f} | {multiple/1000:6.1f} | {debt/1000:6.1f} | {dist100/1000:5.1f} - {inj/1000:4.1f}")

print(f"\nFonds : investi {tot_inv/1000:.1f} M€ | valeur résiduelle {tot_val/1000:.1f} M€ | distribué {tot_dist/1000:.1f} M€ "
      f"| MOIC brut {(tot_val+tot_dist)/tot_inv:.2f}x | TRI brut {xirr(all_flows)*100:.1f} % | DPI {tot_dist/tot_inv:.2f}x")

# vue IA
print("\nInitiatives IA")
ai = q("""SELECT i.id, p.name pc, i.name, i.stage, i.status, i.conversion_mechanism m, i.ebitda_target_keur t,
          i.ebitda_forecast_keur f, i.ebitda_validated_keur v, i.cash_impact_keur c, i.decision_signed s,
          a.build_cost_keur b, a.run_cost_keur_yr r, a.token_cost_keur_yr tk, a.users_active ua, a.users_target ut,
          a.measurement_status ms, a.hours_saved_yr h
          FROM initiatives i JOIN ai_initiatives a ON a.initiative_id=i.id JOIN portcos p ON p.id=i.portco_id ORDER BY i.id""")
for r in ai:
    print(f" {r['id']} {r['pc'][:14]:15}{r['name'][:42]:43}{r['stage']} {r['ms']:13} cible {r['t']:>5} | validé {r['v'] or 0:>5} | run+tokens {r['r']+r['tk']:>4} k€/an | adoption {r['ua']}/{r['ut']}")
spend = sum(r["r"] + r["tk"] for r in ai); build = sum(r["b"] for r in ai)
val_ai = sum(r["v"] or 0 for r in ai); fc_ai = sum(r["f"] or 0 for r in ai)
hrs = sum(r["h"] for r in ai if (r["v"] or 0) == 0)
print(f"\n Dépense IA récurrente {spend} k€/an + build cumulé {build} k€")
print(f" EBITDA IA validé L5 {val_ai} k€ | en prévision {fc_ai} k€ | heures 'gagnées' sans conversion P&L : {hrs:,.0f} h/an")
print(f" Initiatives IA sans baseline : {sum(1 for r in ai if r['ms']=='no_baseline')} | décision managériale non signée : {sum(1 for r in ai if not r['s'])}")
