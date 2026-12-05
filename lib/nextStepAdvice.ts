// IB-3: Plumb's suggested next step for a cleared idea, checked against the IT
// inventory. Pure, no I/O. Read only where `features.investmentBoard` is on (ES2).
//
// Words come from the same tokenizer and text fields as lib/alreadyHave.ts.
// Rules, first match wins:
//   1. a tool in use, a license or an approved AI service matches (2+ words) -> use_what_we_have
//   2. systemSource is vendor or contract, or a vendor name is filled        -> vendor_demos
//   3. a contract vehicle matches                                            -> buy
//   4. implementationComplexity is low and an internal team matches          -> build_in_house
//   5. otherwise                                                             -> market_research
// pilotFirst: the idea is high-impact or its risk level is high (as the portfolio report reads it).

import { tokenize } from "@/lib/similarity"
import { gatherText, MIN_TOOL_WORDS } from "@/lib/alreadyHave"
import { determineHighImpact } from "@/lib/highImpactDetermination"
import { computeRiskProfile } from "@/lib/riskProfile"
import type { Submission } from "@/lib/submissions"
import type { TenantConfig, ItInventoryKind } from "@/lib/tenant/types"
import type { TrackId } from "@/lib/nextSteps"

export type AdviceTrack = Exclude<TrackId, "to_decide">
export type AdviceEvidence = { kind: ItInventoryKind; name: string; detail: string }
export type NextStepAdvice = { track: AdviceTrack; why: string; evidence: AdviceEvidence[]; pilotFirst: boolean }

export const PILOT_FIRST_SENTENCE = "Pilot it before it goes into use."
/** The tracks the assistant may pick: every track except "to decide". */
export const ADVICE_TRACKS: readonly AdviceTrack[] = [
  "use_what_we_have", "market_research", "vendor_demos", "build_in_house", "buy", "pilot", "fielded", "on_hold", "stopped",
]
const MAX_EVIDENCE = 3

type Scored = AdviceEvidence & { shared: number }

function score(words: string[], ideaWords: Set<string>): number {
  let shared = 0
  for (const w of new Set(words.flatMap((x) => tokenize(x)))) if (ideaWords.has(w)) shared++
  return shared
}

/** Inventory and tool matches for an idea, best first (most shared words; ties keep tools in use, then inventory order). */
export function inventoryMatches(idea: Submission, tenant: TenantConfig): Scored[] {
  const ideaWords = new Set(tokenize(gatherText(idea.formData as unknown as Record<string, unknown>)))
  const out: Scored[] = []
  for (const t of tenant.toolsInUse ?? []) {
    const shared = score(t.matchWords, ideaWords)
    if (shared >= MIN_TOOL_WORDS) out.push({ kind: "tool", name: t.name, detail: t.whatItDoes, shared })
  }
  for (const i of tenant.itInventory ?? []) {
    const shared = score(i.matchWords, ideaWords)
    if (shared >= MIN_TOOL_WORDS) out.push({ kind: i.kind, name: i.name, detail: i.detail, shared })
  }
  return out.map((m, order) => ({ m, order })).sort((a, b) => b.m.shared - a.m.shared || a.order - b.order).map((x) => x.m)
}

const strip = ({ kind, name, detail }: Scored): AdviceEvidence => ({ kind, name, detail })
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "")

export function isPilotFirst(idea: Submission, tenant: TenantConfig): boolean {
  return determineHighImpact(idea.formData, tenant).recommendation === "yes" || computeRiskProfile(idea.formData).level === "high"
}

export function adviseNextStep(idea: Submission, tenant: TenantConfig, _approvedIdeas: Submission[]): NextStepAdvice {
  const fd = idea.formData as unknown as Record<string, unknown>
  const matches = inventoryMatches(idea, tenant)
  const pilotFirst = isPilotFirst(idea, tenant)
  const done = (track: AdviceTrack, why: string, evidence: AdviceEvidence[]): NextStepAdvice => ({
    track, evidence, pilotFirst, why: pilotFirst ? `${why} ${PILOT_FIRST_SENTENCE}` : why,
  })

  const have = matches.filter((m) => m.kind === "tool" || m.kind === "license" || m.kind === "ai_service")
  if (have.length > 0) {
    const top = have[0]
    return done("use_what_we_have", `We already have ${top.name} (${top.detail}). Check that it meets this need before buying or building anything.`, have.slice(0, MAX_EVIDENCE).map(strip))
  }

  if (fd.systemSource === "vendor" || fd.systemSource === "contract" || text(fd.systemSourceVendorName)) {
    return done("vendor_demos", "The idea points to a vendor product. See a few real products side by side before choosing one.", [])
  }

  const contract = matches.find((m) => m.kind === "contract")
  if (contract) {
    return done("buy", `We can buy this through ${contract.name} (${contract.detail}). Start the purchase there.`, [strip(contract)])
  }

  const team = matches.find((m) => m.kind === "team")
  if (text(fd.implementationComplexity).toLowerCase() === "low" && team) {
    return done("build_in_house", `This is a small build and ${team.name} has the skills (${team.detail}). Ask that team to build a first version.`, [strip(team)])
  }

  return done("market_research", "Nothing we own or can buy through matches yet. Find out what the market offers before spending money.", [])
}
