import { afterEach, describe, expect, it } from "vitest";
import { authEnabled, checkPassword, createSession, readSession } from "@/lib/auth";

afterEach(() => {
  delete process.env.NAVIGATOR_PASSWORD;
  delete process.env.NAVIGATOR_PASSWORDS;
});

describe("connexion", () => {
  it("désactivée sans NAVIGATOR_PASSWORD (mode démo)", () => {
    expect(authEnabled()).toBe(false);
  });

  it("mot de passe commun, puis mot de passe individuel prioritaire", async () => {
    process.env.NAVIGATOR_PASSWORD = "commun";
    expect(await checkPassword("Claire Moreau", "commun")).toBe(true);
    expect(await checkPassword("Claire Moreau", "faux")).toBe(false);
    process.env.NAVIGATOR_PASSWORDS = JSON.stringify({ "Marc Delorme": "daf-tra" });
    expect(await checkPassword("Marc Delorme", "commun")).toBe(false);
    expect(await checkPassword("Marc Delorme", "daf-tra")).toBe(true);
  });

  it("session signée : valide, falsifiée, expirée", async () => {
    process.env.NAVIGATOR_PASSWORD = "commun";
    const token = await createSession("Marc Delorme");
    expect(await readSession(token)).toBe("Marc Delorme");
    const [payload, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ n: "Sophie Laurent", e: 9e9 })).toString("base64url");
    expect(await readSession(`${forged}.${sig}`)).toBeNull();
    expect(await readSession(`${payload}.x${sig.slice(1)}`)).toBeNull();
    expect(await readSession(token, Date.now() + 13 * 3600 * 1000)).toBeNull();
    process.env.NAVIGATOR_PASSWORD = "autre"; // changer le mot de passe invalide les sessions
    expect(await readSession(token)).toBeNull();
  });
});
