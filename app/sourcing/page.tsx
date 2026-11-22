import { connection } from "next/server";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { NewThesis } from "@/components/sourcing/forms";
import { Badge } from "@/components/ui/badge";
import { date, meur } from "@/lib/format";
import { EFFECTIF_TRANCHES, REGIONS } from "@/lib/sourcing/referentiels";
import { listTheses } from "@/lib/sourcing/store";

export default async function SourcingPage() {
  await connection();
  const theses = listTheses();
  return (
    <>
      <PageHeader
        kicker="Origination"
        title="Thèses de sourcing"
        subtitle="Marché français · registres publics Sirene, RNE et BODACC"
        message="Chaque thèse découpe un secteur en niches (codes NAF) et en boîte d'achat. L'univers est importé des registres publics, puis classé sur la taille, la dynamique et la probabilité de transmission."
      >
        <NewThesis />
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-2">
        {theses.map((t) => (
          <Link key={t.id} href={`/sourcing/${t.id}`} className="group">
            <Section
              title={t.name}
              className="h-full transition-colors group-hover:border-primary/50"
              footnote={t.refreshedAt ? `Univers importé le ${date(t.refreshedAt)} · ${t.totalResults ?? "?"} résultats au registre` : "Univers pas encore importé"}
            >
              {t.rationale ? <p className="mb-3 text-sm text-muted-foreground">{t.rationale}</p> : null}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                <div className="col-span-2">
                  <dt className="label-caps">Niches (NAF)</dt>
                  <dd className="mt-0.5 flex flex-wrap gap-1">
                    {t.nafCodes.map((c) => (
                      <Badge key={c} variant="muted">
                        {c}
                      </Badge>
                    ))}
                  </dd>
                </div>
                <div>
                  <dt className="label-caps">CA</dt>
                  <dd className="tabular">
                    {t.caMinKeur !== null ? meur(t.caMinKeur) : "0"} – {t.caMaxKeur !== null ? meur(t.caMaxKeur) : "∞"}
                  </dd>
                </div>
                <div>
                  <dt className="label-caps">Entreprises</dt>
                  <dd className="text-lg font-semibold tabular">{t.companies}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="label-caps">Zone</dt>
                  <dd>{t.regions.length ? t.regions.map((r) => REGIONS[r] ?? r).join(", ") : "France entière"}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="label-caps">Effectif</dt>
                  <dd>{t.effectifTranches.length ? t.effectifTranches.map((e) => EFFECTIF_TRANCHES[e]?.label ?? e).join(" · ") : "Tous"}</dd>
                </div>
              </dl>
            </Section>
          </Link>
        ))}
      </div>
    </>
  );
}
