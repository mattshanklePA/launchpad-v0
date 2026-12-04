// FIX-36 (ES2): the one line under the office name on My work. ES2 says "idea", never "use case".
// Read only where the cockpit look is on (ES2); the other tenants keep their own line in command-center.tsx.

export function es2ScopeLine(parentLabel: string, here: number, enterpriseTotal: number, enterpriseKnown: boolean): string {
  if (enterpriseKnown) return `${parentLabel} · ${here} of the enterprise's ${enterpriseTotal} ideas live here`
  return `${parentLabel} · ${here} ${here === 1 ? "idea lives" : "ideas live"} here`
}
