"use server"

// IB-3: Plumb's suggested next step for a cleared idea, checked against the IT
// inventory. Reviewer or admin only. The idea is loaded here by its id and must
// be visible to the caller and approved, and `features.investmentBoard` must be
// on; otherwise nothing about the idea is returned. The rule advice
// (lib/nextStepAdvice.ts) is always worked out first. The assistant then picks
// the track and writes the why; if it fails or answers outside the allowed
// list, the rule advice is returned and labeled "rule".

import { z } from "zod"
import { generateObjectResilient } from "@/lib/aiResilience"
import { getModel } from "@/lib/modelProvider"
import { REVIEWER_UP, requireActionSession } from "@/lib/session/guard"
import { getSupabaseAdmin, type DbSubmissionRow } from "@/lib/supabaseClient"
import { submissionFromRow } from "@/lib/submissionFromRow"
import { visibleToSession, investmentBoardEnabled } from "@/lib/serverAccess"
import { getTenant } from "@/lib/tenant"
import { getStatus } from "@/lib/reviewWorkflow"
import { gatherText } from "@/lib/alreadyHave"
import {
  adviseNextStep, inventoryMatches, ADVICE_TRACKS, PILOT_FIRST_SENTENCE,
  type AdviceTrack, type NextStepAdvice,
} from "@/lib/nextStepAdvice"

// "plumb": the assistant chose. "rule": the rule's pick (assistant down or its answer not usable). "none": refused.
export type NextStepAdviceResult =
  | { advice: NextStepAdvice; source: "plumb" | "rule" }
  | { advice: null; source: "none" }

// Nothing about the idea: the same answer for an unknown id, an out-of-scope id, an idea not cleared, or the setting off.
const REFUSED: NextStepAdviceResult = { advice: null, source: "none" }

const SYSTEM = `You help a leader decide what to do next with an idea that has been cleared. Pick one next step and say why in plain words.
The next steps are: use_what_we_have (a tool, license or approved service we already have), market_research (find out what the market offers), vendor_demos (see a few real products), build_in_house (our own team builds it), buy (buy through a contract we already have), pilot (try it with a small group), fielded, on_hold, stopped.
Rules for the why: two or three short sentences, plain words, no jargon. Name by its exact name any inventory item you rely on. Use only the facts given; never invent a seat count, price or date. No em dashes.
The suggested step from our rule is a starting point. Change it only when the idea clearly calls for something else.`

export async function getNextStepAdvice(submissionId: string): Promise<NextStepAdviceResult> {
  const session = await requireActionSession({ role: REVIEWER_UP })
  if (!investmentBoardEnabled()) return REFUSED
  if (typeof submissionId !== "string" || !submissionId) return REFUSED

  let stored: ReturnType<typeof submissionFromRow> | null = null
  try {
    const { data, error } = await getSupabaseAdmin().from("submissions").select("*").eq("id", submissionId).limit(1)
    if (error) throw error
    const row = (data || [])[0] as DbSubmissionRow | undefined
    stored = row ? submissionFromRow(row) : null
  } catch (error) {
    console.error("getNextStepAdvice: could not load the idea:", error)
    return REFUSED
  }
  if (!stored || visibleToSession([stored], session).length === 0) return REFUSED
  if (getStatus(stored) !== "approved") return REFUSED

  const tenant = getTenant()
  const rule = adviseNextStep(stored, tenant, [])
  const matched = inventoryMatches(stored, tenant)
  const fd = stored.formData as unknown as Record<string, unknown>
  const summary = [
    `Idea: ${String(fd.useCaseTitle ?? "").trim()}`,
    `What it says: ${gatherText(fd).slice(0, 1500)}`,
    `Complexity: ${String(fd.implementationComplexity ?? "not given")}`,
    `Source of the system: ${String(fd.systemSource ?? "not given")}`,
    `Needs a pilot first: ${rule.pilotFirst ? "yes" : "no"}`,
    `Inventory items that matched:`,
    ...(matched.length ? matched.map((m) => `- ${m.name} (${m.kind}): ${m.detail}`) : ["- none"]),
    `Our rule suggests: ${rule.track}. Reason: ${rule.why}`,
  ].join("\n")

  try {
    const { object } = await generateObjectResilient("getNextStepAdvice", {
      model: getModel(),
      schema: z.object({
        track: z.enum(ADVICE_TRACKS as [AdviceTrack, ...AdviceTrack[]]).describe("The next step to suggest"),
        why: z.string().describe("2 to 3 plain sentences. Must name any inventory item it relies on."),
        pilotFirst: z.boolean().describe("True when the idea should be piloted before it goes into use"),
      }),
      system: SYSTEM,
      prompt: `${summary}\n\nChoose the next step and write the why.`,
    })

    // Check the answer again here: never trust it to have followed the schema.
    const track = object?.track as unknown
    const why = typeof object?.why === "string" ? object.why.trim() : ""
    if (!ADVICE_TRACKS.includes(track as AdviceTrack) || !why) return { advice: rule, source: "rule" }
    // It must name an inventory item it relies on, when something matched and it kept the rule's track.
    const named = matched.filter((m) => why.toLowerCase().includes(m.name.toLowerCase()))
    if (track === rule.track && rule.evidence.length > 0 && named.length === 0) return { advice: rule, source: "rule" }

    const pilotFirst = rule.pilotFirst || object.pilotFirst === true
    return {
      source: "plumb",
      advice: {
        track: track as AdviceTrack,
        why: pilotFirst && !why.endsWith(PILOT_FIRST_SENTENCE) ? `${why} ${PILOT_FIRST_SENTENCE}` : why,
        evidence: named.slice(0, 3).map(({ kind, name, detail }) => ({ kind, name, detail })),
        pilotFirst,
      },
    }
  } catch (error) {
    console.error("getNextStepAdvice: assistant failed, using the rule:", error)
    return { advice: rule, source: "rule" }
  }
}
