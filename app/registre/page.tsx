import { connection } from "next/server";
import { NewInitiative } from "@/components/forms/new-initiative";
import { PageHeader } from "@/components/page-header";
import { Stat } from "@/components/stat";
import { Card, CardContent } from "@/components/ui/card";
import { STAGE_LABEL, meur } from "@/lib/format";
import { getAiOverview, getFundOverview, listInitiatives } from "@/lib/portfolio";
import { RegistryFilter } from "./registry-filter";

export default async function RegistryPage() {
  await connection();
  const rows = listInitiatives();
  const { portcos } = getFundOverview();
  const { funnelAll } = getAiOverview();
  return (
    <>
      <PageHeader
        title="Registre des initiatives"
        subtitle="Plan de création de valeur de toutes les participations, IA et non-IA. Échelle de preuve L0 → L5."
      />
      <div className="mb-6">
        <NewInitiative portcos={portcos.filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.name }))} />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {funnelAll.map((b) => (
          <Stat
            key={b.stage}
            tone={b.stage === "L5" ? "proven" : undefined}
            label={STAGE_LABEL[b.stage]}
            value={`${b.count}`}
            hint={b.stage === "L5" ? `Prouvé ${meur(b.proven)}` : `Cible ${meur(b.target)}`}
          />
        ))}
      </div>
      <Card>
        <CardContent className="px-2">
          <RegistryFilter rows={rows} portcos={portcos.map((p) => ({ id: p.id, name: p.name }))} />
        </CardContent>
      </Card>
    </>
  );
}
