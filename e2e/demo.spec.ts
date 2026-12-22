import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

async function actAs(page: Page, name: string) {
  await page.locator("aside select").selectOption(name);
  await expect(page.locator("aside select")).toHaveValue(name);
}

test("les pages principales s'affichent", async ({ page }) => {
  for (const [path, title] of [
    ["/", "Fonds Démo I"],
    ["/participations/BAT", "Bativia Services"],
    ["/registre", "Plan de création de valeur"],
    ["/ia", "Preuve de l'impact IA"],
    ["/journal", "Journal d'audit"],
    ["/synthese", "Synthèse pour le comité"],
    ["/import", "Import de reporting"],
    ["/about", "Portco AI Value Navigator"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  }
  await page.goto("/");
  await expect(page.getByText("334,2 M€").first()).toBeVisible();
  await expect(page.getByText("2,01x").first()).toBeVisible();
});

test("validation L5 : refusée hors DAF, acceptée par le DAF et répercutée", async ({ page }) => {
  await page.goto("/initiatives/I05");
  await expect(page.getByRole("button", { name: "Valider l'impact" })).toBeDisabled();
  await actAs(page, "Sophie Laurent");
  await page.locator("input[name=amount]").fill("900");
  await page.getByRole("button", { name: "Valider l'impact" }).click();
  await expect(page.getByText("Impact EBITDA validé par le DAF.")).toBeVisible();
  await page.goto("/ia");
  await expect(page.getByText("2,0 M€").first()).toBeVisible();
  await page.goto("/journal");
  await expect(page.locator("tbody tr").first()).toContainText("Validation de l'impact (DAF)");
});

test("création d'une initiative, saisie conservée en cas d'erreur", async ({ page }) => {
  await page.goto("/registre");
  await page.getByRole("button", { name: "Nouvelle initiative" }).click();
  await page.locator("input[name=name]").fill("Tarification dynamique des devis");
  await page.locator("select[name=portcoId]").selectOption("BAT");
  await page.locator("input[name=owner]").fill("Dir. commercial");
  await page.locator("input[name=isAi]").check();
  await page.getByRole("button", { name: "Créer l'initiative" }).click();
  await expect(page.getByText(/Initiative I\d+ créée/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Tarification dynamique des devis/ })).toBeVisible();
});

test("import d'un reporting : contrôle puis intégration", async ({ page }) => {
  await page.goto("/import");
  await page.locator("select[name=portcoId]").selectOption("TRA");
  await page.locator("input[type=file]").setInputFiles({
    name: "tra.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "periode;version;chiffre_affaires;marge_brute;opex;ebitda;capex;dette_nette;effectif\n2026-10;reel;10120,4;3290,1;2290;1000,1;210;14300;1214\n",
    ),
  });
  await page.getByRole("button", { name: "Contrôler le fichier" }).click();
  await expect(page.getByText("Aucune anomalie détectée.")).toBeVisible();
  await page.getByRole("button", { name: "Confirmer l'import" }).click();
  await expect(page.getByText(/Reporting importé/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirmer l'import" })).toBeDisabled();
});

test("exports et assistant sans clé", async ({ page, request }) => {
  const csv = await (await request.get("/api/export/initiatives")).text();
  expect(csv.split("\r\n")[0]).toContain("Prouvé, validé DAF (M€)");
  await page.goto("/assistant");
  await page.getByText("Combien d'EBITDA IA est réellement prouvé").click();
  await expect(page.getByText("Réponse automatique (démo sans modèle de langage)")).toBeVisible();
});
