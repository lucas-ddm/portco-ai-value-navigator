import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { ActorPanel } from "@/components/actor-panel";
import { DemoBanner } from "@/components/demo-banner";
import { Nav } from "@/components/nav";
import { sourcingEnabled } from "@/lib/features";
import { REFERENCE_DB_PATH, loadDataset } from "@/lib/db";
import { date } from "@/lib/format";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "PortCo AI Value Navigator",
  description: "Cockpit de création de valeur : preuve de l'impact P&L des initiatives IA.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const { fund } = loadDataset(REFERENCE_DB_PATH);
  return (
    <html lang="fr" data-theme="light" className={`h-full ${inter.variable}`}>
      <body className="min-h-full">
        <div className="flex min-h-screen flex-col overflow-x-clip md:flex-row">
          <aside className="sidebar print:hidden bg-primary px-4 py-5 text-foreground md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:overflow-y-auto">
            <div className="mb-6 px-3">
              <div className="text-[15px] font-semibold tracking-tight">PortCo AI Value Navigator</div>
              <div className="mt-1 text-xs text-muted-foreground">{fund.name}</div>
              <div className="text-xs text-muted-foreground">Valorisation au {date(fund.as_of_date)}</div>
            </div>
            <Nav showSourcing={sourcingEnabled()} />
            <div className="mt-8 space-y-3 border-t border-border pt-4">
              <Suspense fallback={null}>
                <ActorPanel />
              </Suspense>
            </div>
            <p className="mt-6 hidden px-3 text-[11px] leading-snug text-subtle md:block">
              Données fictives. Chiffres calculés de façon déterministe ; seul un impact validé par le DAF compte comme
              EBITDA prouvé.
            </p>
          </aside>
          <main className="min-w-0 flex-1 px-4 py-8 md:px-10">
            <div className="mx-auto max-w-[1280px]">
              <DemoBanner />
              <Suspense fallback={<p className="text-sm text-muted-foreground">Chargement…</p>}>{children}</Suspense>
            </div>
          </main>
        </div>
      </body>
    </html>
  );
}
