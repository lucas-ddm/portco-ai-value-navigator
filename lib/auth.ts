// Connexion par mot de passe (activée si NAVIGATOR_PASSWORD est défini).
// Session = cookie signé HMAC-SHA256 (Web Crypto : utilisable dans proxy.ts
// comme dans les composants serveur). Sans NAVIGATOR_PASSWORD : mode démo,
// l'utilisateur choisit librement qui il est.
//
// Mots de passe : NAVIGATOR_PASSWORD pour tout le monde, ou un mot de passe par
// personne via NAVIGATOR_PASSWORDS (JSON : {"Marc Delorme": "…"}), prioritaire.

export const SESSION_COOKIE = "navigator_session";
const MAX_AGE_S = 60 * 60 * 12;

export function authEnabled(): boolean {
  return Boolean(process.env.NAVIGATOR_PASSWORD);
}

function secret(): string {
  return process.env.NAVIGATOR_SECRET ?? `navigator:${process.env.NAVIGATOR_PASSWORD ?? ""}`;
}

const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function hmac(data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

/** Comparaison à temps constant de deux chaînes (via leurs HMAC). */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([hmac(`cmp:${a}`), hmac(`cmp:${b}`)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function checkPassword(name: string, password: string): Promise<boolean> {
  let expected = process.env.NAVIGATOR_PASSWORD ?? "";
  try {
    const perUser = JSON.parse(process.env.NAVIGATOR_PASSWORDS ?? "{}") as Record<string, string>;
    if (typeof perUser[name] === "string") expected = perUser[name];
  } catch {
    // JSON invalide : on garde le mot de passe commun
  }
  return expected !== "" && (await safeEqual(password, expected));
}

export async function createSession(name: string, now = Date.now()): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify({ n: name, e: Math.floor(now / 1000) + MAX_AGE_S })));
  return `${payload}.${b64url(await hmac(payload))}`;
}

/** Nom de l'utilisateur si le jeton est authentique et non expiré, sinon null. */
export async function readSession(token: string | undefined, now = Date.now()): Promise<string | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  try {
    if (!(await safeEqual(sig, b64url(await hmac(payload))))) return null;
    const { n, e } = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as { n: string; e: number };
    return typeof n === "string" && e > now / 1000 ? n : null;
  } catch {
    return null;
  }
}

export const SESSION_MAX_AGE_S = MAX_AGE_S;
