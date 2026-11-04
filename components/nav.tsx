"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Building2, FileText, FileUp, LayoutDashboard, ListChecks, ScrollText, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Vue fonds", icon: LayoutDashboard },
  { href: "/participations", label: "Participations", icon: Building2 },
  { href: "/registre", label: "Registre des initiatives", icon: ListChecks },
  { href: "/ia", label: "Preuve IA", icon: Sparkles },
  { href: "/journal", label: "Journal d'audit", icon: ScrollText },
  { href: "/synthese", label: "Synthèse comité", icon: FileText },
  { href: "/import", label: "Import de reporting", icon: FileUp },
  { href: "/assistant", label: "Assistant", icon: Bot },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active =
          href === "/" ? pathname === "/" : pathname.startsWith(href) || (href === "/registre" && pathname.startsWith("/initiatives"));
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-surface-2 hover:text-foreground",
              active && "bg-surface-2 font-medium text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
