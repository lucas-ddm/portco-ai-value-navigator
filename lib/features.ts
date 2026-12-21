// Modules optionnels. Le Sourcing est masqué par défaut (démo publique) :
// NAVIGATOR_SOURCING=on pour l'afficher.
export function sourcingEnabled(): boolean {
  return process.env.NAVIGATOR_SOURCING === "on";
}
