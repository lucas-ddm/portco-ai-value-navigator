import { notFound } from "next/navigation";
import { connection } from "next/server";
import { sourcingEnabled } from "@/lib/features";

export default async function SourcingLayout({ children }: LayoutProps<"/sourcing">) {
  await connection();
  if (!sourcingEnabled()) notFound();
  return children;
}
