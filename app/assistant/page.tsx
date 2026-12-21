import { PageHeader } from "@/components/page-header";
import { Chat } from "./chat";

export default function AssistantPage() {
  return (
    <>
      <PageHeader en="Assistant: answers using only figures returned by the calculation functions; the language model computes nothing."
        kicker="Outils"
        title="Assistant"
        subtitle="Le modèle ne calcule aucun chiffre : il appelle les fonctions de lib/metrics.ts et cite leurs résultats."
      />
      <Chat />
    </>
  );
}
