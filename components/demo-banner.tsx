import Link from "next/link";
import { Info } from "lucide-react";

/** Bandeau permanent : données fictives, lien vers la présentation en anglais. */
export function DemoBanner() {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 border border-warning/60 bg-warning/10 px-4 py-2 text-[13px] print:hidden">
      <Info className="size-4 shrink-0 text-serious" aria-hidden />
      <span>
        <strong>Données fictives · Fictitious data.</strong> Démonstration : fonds, sociétés, personnes et chiffres sont inventés.
        <span className="text-muted-foreground"> Demo only: every fund, company, person and figure is made up.</span>
      </span>
      <Link href="/about" className="ml-auto whitespace-nowrap font-medium text-accent hover:underline">
        About this demo (English) →
      </Link>
    </div>
  );
}
