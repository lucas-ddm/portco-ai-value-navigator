import type { Metadata } from "next";
import { Suspense } from "react";
import { ActorPanel } from "@/components/actor-panel";
import { ResetDemo } from "@/components/forms/reset-demo";
import { Nav } from "@/components/nav";
import { REFERENCE_DB_PATH, loadDataset } from "@/lib/db";
import { date } from "@/lib/format";
import "./globals.css";

export const metadata: Metadata = {
  title: "PortCo AI Value Navigator",
  description: "Cockpit de création de valeur : preuve de l'impact P&L des initiatives IA.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const { fund } = loadDataset(REFERENCE_DB_PATH);
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full">
        <div className="mx-auto flex min-h-screen max-w-[1400px] flex-col overflow-x-clip md:flex-row">
          <aside className="print:hidden border-b border-border px-4 py-4 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
            <div className="mb-4 px-3">
              <div className="text-sm font-semibold">PortCo AI Value Navigator</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {fund.name} · valorisation au {date(fund.as_of_date)}
              </div>
            </div>
            <Nav />
            <div className="mt-6 space-y-3">
              <Suspense fallback={null}>
                <ActorPanel />
              </Suspense>
              <ResetDemo />
            </div>
            <p className="mt-6 hidden px-3 text-[11px] leading-snug text-subtle md:block">
              Données fictives. Tous les chiffres sont calculés de façon déterministe (lib/metrics.ts). Seul le stade L5
              validé par le DAF compte comme EBITDA prouvé.
            </p>
          </aside>
          <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
            <Suspense fallback={<p className="text-sm text-muted-foreground">Chargement…</p>}>{children}</Suspense>
          </main>
        </div>
      </body>
    </html>
  );
}
