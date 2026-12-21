import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { loadDataset } from "@/lib/db";
import { getCurrentActor } from "@/lib/session";
import { ImportForm } from "./import-form";

export default async function ImportPage() {
  await connection();
  const { portcos } = loadDataset();
  const actor = await getCurrentActor();
  const active = portcos.filter((p) => p.status === "active").sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <PageHeader en="Monthly reporting import: data-quality checks and a preview of every change before anything is written."
        kicker="Gouvernance"
        title="Import de reporting"
        subtitle="Charger le reporting mensuel d'une participation : contrôle qualité, aperçu des changements, puis intégration."
      />
      <ImportForm
        portcos={active.map((p) => ({ id: p.id, name: p.name, cfo: p.cfo }))}
        defaultPortco={actor.portcoId ?? active[0].id}
      />
    </>
  );
}
