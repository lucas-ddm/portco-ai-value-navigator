import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listActors } from "@/lib/actors";
import { authEnabled } from "@/lib/auth";
import { loadDataset } from "@/lib/db";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  await connection();
  if (!authEnabled()) redirect("/");
  const next = (await searchParams).next;
  return (
    <div className="mx-auto mt-10 max-w-sm">
      <Card>
        <CardHeader>
          <CardTitle>Connexion</CardTitle>
          <CardDescription>Accès réservé. Vos droits dépendent de votre rôle (associé, opérations, DAF).</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm actors={listActors(loadDataset().portcos)} next={typeof next === "string" ? next : "/"} />
        </CardContent>
      </Card>
    </div>
  );
}
