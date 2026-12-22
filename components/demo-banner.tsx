import Link from "next/link";
import { Info } from "lucide-react";

/** Bandeau permanent : données fictives, lien vers la présentation en anglais. */
export function DemoBanner() {
  return (
    <div className="mb-6 flex flex-wrap items-start gap-x-3 gap-y-1 rounded-lg border border-warning/60 bg-warning/10 px-4 py-2.5 text-[13px] leading-snug print:hidden sm:flex-nowrap">
      <Info className="mt-px size-4 shrink-0 text-serious" aria-hidden />
      <p className="min-w-0 flex-1 basis-[calc(100%-1.75rem)] sm:basis-auto">
        <strong>Données fictives · Fictitious data.</strong> Fonds, sociétés, personnes et chiffres sont inventés{" "}
        <span className="text-muted-foreground">(every fund, company, person and figure is made up)</span>.
      </p>
      <Link href="/about" className="ml-7 shrink-0 whitespace-nowrap font-medium text-accent hover:underline sm:ml-0">
        About this demo (EN) →
      </Link>
    </div>
  );
}
