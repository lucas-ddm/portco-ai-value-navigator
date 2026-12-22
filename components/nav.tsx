"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Building2, Languages, Crosshair, FileText, FileUp, LayoutDashboard, ListChecks, ScrollText, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const GROUPS = [
  {
    title: "Portefeuille",
    links: [
      { href: "/", label: "Vue fonds", icon: LayoutDashboard },
      { href: "/participations", label: "Participations", icon: Building2 },
    ],
  },
  {
    title: "Origination",
    links: [{ href: "/sourcing", label: "Sourcing de cibles", icon: Crosshair }],
  },
  {
    title: "Création de valeur",
    links: [
      { href: "/ia", label: "Preuve de l'impact IA", icon: ShieldCheck },
      { href: "/registre", label: "Plan de création de valeur", icon: ListChecks },
    ],
  },
  {
    title: "Gouvernance",
    links: [
      { href: "/synthese", label: "Synthèse comité", icon: FileText },
      { href: "/journal", label: "Journal d'audit", icon: ScrollText },
      { href: "/import", label: "Import de reporting", icon: FileUp },
    ],
  },
  {
    title: "Outils",
    links: [
      { href: "/assistant", label: "Assistant", icon: Bot },
      { href: "/about", label: "About this demo (EN)", icon: Languages },
    ],
  },
];

export function Nav({ showSourcing = false }: { showSourcing?: boolean }) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-4 overflow-x-auto md:flex-col md:gap-5">
      {GROUPS.filter((g) => showSourcing || g.title !== "Origination").map((g) => (
        <div key={g.title} className="flex gap-1 md:flex-col">
          <div className="label-caps hidden px-3 pb-1 md:block">{g.title}</div>
          {g.links.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href) || (href === "/registre" && pathname.startsWith("/initiatives"));
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex items-center gap-2.5 whitespace-nowrap rounded-sm px-3 py-1.5 text-[13.5px] text-muted-foreground hover:bg-surface-2 hover:text-foreground",
                  active && "relative bg-surface-2 font-medium text-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-gold",
                )}
              >
                <Icon className="size-4 opacity-80" aria-hidden />
                {label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
