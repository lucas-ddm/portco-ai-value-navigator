import { connection } from "next/server";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { meurEn } from "@/lib/format";
import { getAiOverview, getFundOverview } from "@/lib/portfolio";

const TOUR = [
  { href: "/", page: "Vue fonds", what: "Fund returns (gross MOIC, IRR, DPI) by portfolio company, and one bar showing how much of the AI EBITDA target is proven." },
  {
    href: "/ia",
    page: "Preuve de l'impact IA",
    what: "The core page: proven EBITDA versus forecast, the initiatives still to convert with the next step each one needs, and the hours reported with no P&L effect.",
  },
  {
    href: "/initiatives/I05",
    page: "Fiche initiative (contrôle qualité)",
    what: "One initiative end to end: pilot versus control group, the audit trail, and the validation button that only the company's CFO can use. Switch user in the sidebar to try it.",
  },
  { href: "/participations/BAT", page: "Participation", what: "Value bridge from entry to today (organic growth, add-ons, multiple, deleveraging), with its consistency check." },
  { href: "/journal", page: "Journal d'audit", what: "Every change, with who and when. A validation dated after the company was sold is flagged and excluded from proven EBITDA." },
  { href: "/synthese", page: "Synthèse comité", what: "A printable Investment Committee summary with CSV exports." },
];

const RULES = [
  "No figure is computed by the language model. Every number comes from pure, tested functions; the assistant only quotes what they return.",
  "Only an impact measured and then validated by the portfolio company's CFO counts as proven EBITDA, and only if the audit trail is complete.",
  "Hours saved are an activity metric, never a P&L gain. They become EBITDA only when a decision converts them (a role not replaced, outsourcing stopped, hiring frozen).",
  "AI initiatives must be measured against a control group before they can be validated.",
  "Amounts are stored in k€ and shown in M€ with one decimal.",
];

const GLOSSARY = [
  ["Impact validé (DAF)", "Impact validated by the CFO: the only stage counted as proven EBITDA"],
  ["Prévision", "Forecast, estimated by the company's team, not audited"],
  ["Point de départ mesuré", "Baseline measured"],
  ["En test / groupe témoin", "Pilot / control group"],
  ["Déployée", "Rolled out, impact being tracked"],
  ["Plan de création de valeur", "Value creation plan"],
  ["Pont de valeur", "Value bridge"],
  ["Journal d'audit", "Audit log"],
  ["Heures déclarées", "Reported hours saved (activity only)"],
  ["DAF", "CFO"],
];

export default async function AboutPage() {
  await connection();
  const { split, totals } = getAiOverview();
  const { totals: fund, portcos } = getFundOverview();

  return (
    <div lang="en">
      <PageHeader
        kicker="About this demo"
        title="Portco AI Value Navigator"
        subtitle="A value creation cockpit for a private equity fund · fictitious data · interface in French"
        message={
          <>
            Portfolio companies report AI benefits as hours saved; a fund needs EBITDA. This tool separates what is claimed from
            what is proven. In the demo portfolio, <strong>{meurEn(split.proven)}</strong> of a{" "}
            <strong>{meurEn(split.target)}</strong> AI EBITDA target is validated by the companies&apos; CFOs, while{" "}
            {totals.hoursWithoutPnl.toLocaleString("en-GB")} reported hours a year have no P&amp;L effect yet.
          </>
        }
      />

      <div className="space-y-6">
        <Section number="1" title="The problem it addresses">
          <div className="max-w-3xl space-y-2 text-[14px] leading-relaxed">
            <p>
              AI initiatives in portfolio companies are usually reported through activity metrics: users, hours saved, time freed.
              None of these is EBITDA. A copilot can save thousands of hours a year and change nothing in the P&amp;L if no decision
              uses that time.
            </p>
            <p>
              The tool tracks each initiative on a six-step proof ladder, from idea to an impact measured against a control group and
              signed off by the CFO, and only counts the last step. It also keeps the usual portfolio view (returns, value bridge,
              monthly EBITDA) so that the AI question sits next to the numbers a fund already follows.
            </p>
          </div>
        </Section>

        <Section number="2" title="Two-minute tour" flush>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Page (French label)</TableHead>
                <TableHead className="pr-5">What to look at</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {TOUR.map((t) => (
                <TableRow key={t.href}>
                  <TableCell className="pl-5 align-top">
                    <Link href={t.href} className="font-medium text-accent hover:underline">
                      {t.page}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-normal pr-5">{t.what}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>

        <Section number="3" title="Rules built into the tool">
          <ul className="max-w-3xl list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed">
            {RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Section>

        <Section number="4" title="How it is built">
          <ul className="max-w-3xl list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed">
            <li>Next.js (App Router), TypeScript, Tailwind, Recharts; SQLite database with a fictitious fund generated by a seeded Python script.</li>
            <li>
              All calculations (IRR, MOIC, value bridge, proof funnel, pilot versus control) are pure functions with unit tests. The
              tests reproduce, character for character, the output of an independent Python reference script.
            </li>
            <li>
              Assistant built on the Claude API with tool use: the model calls calculation functions and quotes their results. Without
              an API key it falls back to template answers built on the same functions.
            </li>
            <li>Server-side permission checks (only the right CFO can validate), an audit log for every write, CSV import with data-quality checks, and browser tests (Playwright) for the main user journeys.</li>
            <li>Built with Claude Code.</li>
          </ul>
        </Section>

        <Section number="5" title="Limits of this prototype">
          <ul className="max-w-3xl list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed">
            <li>Demo data only: {portcos.length} fictitious companies, a fund of {meurEn(fund.invested)} invested. Edits made online reset when the server restarts.</li>
            <li>No real sign-in in the public demo: the user is chosen in the sidebar. A password mode exists for a private deployment.</li>
            <li>Not yet covered: connectors to real reporting packs, impact and ESG indicators per initiative, and a hosted database.</li>
          </ul>
        </Section>

        <Section number="6" title="Glossary of French terms used in the interface" flush>
          <Table>
            <TableBody>
              {GLOSSARY.map(([fr, en]) => (
                <TableRow key={fr}>
                  <TableCell className="pl-5 font-medium" lang="fr">
                    {fr}
                  </TableCell>
                  <TableCell className="whitespace-normal pr-5">{en}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      </div>
    </div>
  );
}
