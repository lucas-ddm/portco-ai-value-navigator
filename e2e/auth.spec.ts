import { expect, test } from "@playwright/test";

test("accès refusé sans session", async ({ page, request }) => {
  await page.goto("/ia");
  await expect(page).toHaveURL(/\/login\?next=%2Fia/);
  expect((await request.get("/api/export/initiatives")).status()).toBe(401);
});

test("connexion, droits du DAF, déconnexion", async ({ page }) => {
  await page.goto("/initiatives/I05");
  await page.locator("select[name=name]").selectOption("Sophie Laurent");
  await page.locator("input[name=password]").fill("commun-e2e");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Utilisateur ou mot de passe incorrect.")).toBeVisible();
  await expect(page.locator("select[name=name]")).toHaveValue("Sophie Laurent");

  await page.locator("input[name=password]").fill("daf-lum-e2e");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Faire avancer l'initiative")).toBeVisible();
  await expect(page.locator("aside select")).toHaveCount(0);
  await page.locator("input[name=amount]").fill("880");
  await page.getByRole("button", { name: "Valider l'impact" }).click();
  await expect(page.getByText("Impact EBITDA validé par le DAF.")).toBeVisible();

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/login/);
});
