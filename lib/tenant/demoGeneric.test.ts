import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import ts from "typescript"
import { createHash } from "node:crypto"

import { demo } from "@/lib/tenant/demo"
import { doc } from "@/lib/tenant/doc"
import { es2 } from "@/lib/tenant/es2"
import { findAlreadyHave } from "@/lib/alreadyHave"
import { tenantCopy } from "@/lib/tenant/copy"
import { DEFAULT_INVENTORY_COLUMN_LABELS, inventoryColumns } from "@/lib/ombExport"
import type { TenantConfig } from "@/lib/tenant/types"
import { demoSeedSubmissions } from "@/lib/seedSubmissionsDemo"
import type { Submission } from "@/lib/submissions"

// U2-2 (#490): the lock on the universal demo site's words. No Army word, no
// office name, no sample data and no other buyer's words may show on the demo
// site, and the demo site may show no word that is empty. Reads the demo
// settings and the words as a person would see them (shared defaults merged
// with demo.ts, placeholders filled), plus the four word files that are not
// per site. It cannot see words typed into components; those are listed in the
// pull request.

// ---------------------------------------------------------------------------
// The banned list. Matched in any letter case, whole words unless noted.
// ---------------------------------------------------------------------------

const edge = (s: string) => `(?<![A-Za-z0-9])${s}(?![A-Za-z0-9])`
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const word = (s: string) => new RegExp(edge(esc(s)), "i")

/** Every bureau name and short name in doc.ts, read from the file's own data. */
export function bureauTerms(tenant: TenantConfig = doc): string[] {
  const terms = new Set<string>()
  for (const o of tenant.unit.options) {
    if (o.value === "other") continue
    for (const m of o.label.matchAll(/\(([^)]+)\)/g)) terms.add(m[1].trim())
    terms.add(o.label.replace(/\s*\([^)]*\)/g, "").trim())
    terms.add(o.value)
    for (const f of o.focusAreas ?? []) terms.add(f.category)
  }
  const seen = new Set<string>()
  return [...terms].filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()))
}

const BANNED: { name: string; re: RegExp }[] = [
  { name: "Army", re: word("Army") },
  { name: "ES2", re: word("ES2") },
  { name: "CPE", re: word("CPE") },
  { name: "AT&R", re: word("AT&R") },
  { name: "LOG-FIN", re: word("LOG-FIN") },
  { name: "C-ERP", re: word("C-ERP") },
  { name: "Commerce", re: /(?<![A-Za-z0-9])commerce/i },
  ...bureauTerms().map((t) => ({ name: `doc.ts bureau term "${t}"`, re: word(t) })),
  { name: "USPTO", re: word("USPTO") },
  { name: "Tradewinds", re: word("Tradewinds") },
  { name: "DoW", re: word("DoW") },
  { name: "Department of War", re: /Department of War/i },
  { name: "war.gov", re: /war\.gov/i },
  { name: "war", re: word("war") },
  { name: "soldier", re: /soldier/i },
  { name: "long dash", re: /[—–]/ },
  { name: "two minutes", re: /two minutes/i },
  { name: "2 minutes", re: /2 minutes/i },
]

// An email is fine only at a reserved example domain.
const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g
const RESERVED = /(^|\.)(example|test|invalid|localhost)$|^example\.(com|org|net)$/i

/** What is wrong with one string, as short messages. */
export function problems(text: string): string[] {
  const out: string[] = []
  for (const b of BANNED) if (b.re.test(text)) out.push(b.name)
  for (const m of text.matchAll(EMAIL)) if (!RESERVED.test(m[1])) out.push(`email at a real domain "${m[0]}"`)
  return out
}

// ---------------------------------------------------------------------------
// Words behind a switch that is off on the demo site. Each switch names its
// keys; the test also proves every such switch really is off in demo.ts.
// ---------------------------------------------------------------------------

const SWITCHED_OFF: Record<string, string[]> = {
  portfolioReport: [
    "portfolioRiskHigh",
    "portfolioRiskMedium",
    "portfolioRiskLow",
    "portfolioRiskUnassessed",
    "portfolioReasonHigh",
    "portfolioReasonMedium",
    "portfolioReasonLow",
    "portfolioReasonUnassessed",
    "portfolioWaitOverlap",
    "portfolioWaitHighRisk",
    "portfolioListAnd",
    "portfolioDaysOpen",
    "portfolioDaysToDecide",
    "portfolioNotYet",
    "portfolioStatusRejected",
    "portfolioNotRecorded",
    "portfolioNoPriority",
    "portfolioNoOffice",
    "reportEyebrow",
    "reportTitle",
    "reportOfficeLabel",
    "reportAllOffices",
    "reportDownloadPdf",
    "reportDownloadCsv",
    "reportDownloadFailed",
    "reportCopyLink",
    "reportLinkCopied",
    "reportScopeWhole",
    "reportContext",
    "reportRiskTitle",
    "reportRiskQuestion",
    "reportRiskMeaning",
    "reportRiskTopReason",
    "reportRiskNoTopReason",
    "reportRiskLink",
    "reportRiskTag",
    "reportDecisionsTitle",
    "reportDecisionsQuestion",
    "reportDecisionsMeaning",
    "reportDecisionsMedian",
    "reportDecisionsLink",
    "reportOverlapTitle",
    "reportOverlapQuestion",
    "reportOverlapMeaning",
    "reportOverlapNone",
    "reportOverlapLargest",
    "reportOverlapLink",
    "reportOverlapGroupDecide",
    "reportOverlapGroupDecided",
    "reportOverlapGroupLine",
    "reportOverlapLargestShort",
    "reportOverlapSeeGroups",
    "reportOverlapSeeGroupsOne",
    "reportOverlapGroupIdeas",
    "reportOverlapPopoverLabel",
    "reportOverlapReview",
    "reportOverlapReviewOne",
    "reportRiskNotAssessed",
    "reportOverlapKept",
    "reportOverlapCombined",
    "reportOverlapNoneWaiting",
    "reportGroupReview",
    "reportDecisionsGoalCaption",
    "reportPeriodLabel",
    "reportPeriodSince",
    "reportPeriodLast90",
    "reportGroupFocus",
    "reportGroupFocusLabel",
    "reportGroupMedian",
    "reportGroupNoDecisions",
    "reportRankLabel",
    "reportRankHeading",
    "reportIdeaSubmitted",
    "reportIdeaInOverlap",
    "reportIdeaOpen",
    "reportIdeaClose",
    "reportExpandAll",
    "reportCollapseAll",
    "reportDetailWhat",
    "reportDetailWho",
    "reportDetailRisk",
    "reportDetailRiskNone",
    "reportDetailMeasure",
    "reportDetailMeasureNone",
    "reportDetailNone",
    "reportDetailReviewer",
    "reportDetailNext",
    "reportDetailNextLink",
    "reportDataCheckMissing",
    "reportDataCheckLabel",
    "reportDataCheckComplete",
    "reportDataCheckNoMeasure",
    "reportDataCheckNoMeasureOne",
    "reportDataCheckEmptyOffices",
    "reportDataCheckEmptyOfficesOne",
    "reportDataCheckNoPriority",
    "reportDataCheckNoPriorityOne",
    "reportLeaderTitle",
    "reportLeaderContext",
    "reportLeaderEmpty",
    "reportColIdea",
    "reportColWhy",
    "reportColHolder",
    "reportColDays",
    "reportColOpen",
    "reportOpenLink",
    "reportHolderReviewer",
    "reportHolderOffice",
    "reportOfficesTitle",
    "reportOfficesContext",
    "reportOfficesColOffice",
    "reportOfficesColIdeas",
    "reportOfficesColHigh",
    "reportOfficesColReview",
    "reportOfficesColDecided",
    "reportOfficesColMedian",
    "reportOfficesColShare",
    "reportOfficesTotal",
    "reportOfficesNone",
    "reportIdeasTitle",
    "reportIdeasContext",
    "reportFilterRisk",
    "reportFilterOffice",
    "reportFilterAll",
    "reportFilterNoPriority",
    "reportFilterDecided",
    "reportFilterOverlap",
    "reportFilterClear",
    "reportIdeasNone",
    "reportIdeasColStatus",
    "reportIdeasColRisk",
    "reportIdeasColDays",
    "reportIdeasColDecidedBy",
    "reportIdeasColPriority",
    "reportShowAll",
    "reportShowFewer",
    "reportGroupSummary",
    "reportNoteTitle",
    "reportNoteContext",
    "reportNoteLabel",
    "reportNoteExplainer",
    "reportNoteAsk",
    "reportNoteReading",
    "reportNoteAskAgain",
    "reportNoteError",
    "reportNoteRetry",
    "reportBriefingAdd",
    "reportBriefingAdded",
    "reportBriefingTitle",
    "reportBriefingContext",
    "reportBriefingRemove",
    "reportBriefingFundFirst",
    "reportBriefingGap",
    "reportBriefingDiffer",
    "reportBriefingBiggestGap",
    "reportBriefingFundNow",
    "reportBriefingFundWithConditions",
    "reportBriefingHold",
    "reportFooter",
    "reportFooterDemo",
    "reportPdfKicker",
    "reportPdfTitle",
    "reportPdfInternal",
    "reportPdfPrepared",
    "reportPdfOfficeOnly",
    "reportPdfPage",
    "reportPdfLeaderLine",
    "reportPdfPlumbNote",
    "reportCsvFigures",
    "reportCsvColumnsSummary",
    "reportCsvColumnsOffices",
    "reportCsvColumnsIdeas",
    "reportLoading",
    "reportEmptyOfficeTitle",
    "reportEmptyOfficeBody",
    "reportBackToAll",
    "reportError",
    "reportRetry",
  ],
}

// U3-5 (#497): the board's words. The switch is on now, so the guard reads every one of them.
const BOARD_KEYS = [
    "nsPanelTitle",
    "nsOwner",
    "nsNoOwner",
    "nsNextMilestone",
    "nsNoMilestone",
    "nsDayInStep",
    "nsStepsDone",
    "nsChoose",
    "nsChange",
    "nsChangeClears",
    "nsUpdate",
    "nsSuggest",
    "nsHealthOnTrack",
    "nsHealthAtRisk",
    "nsHealthBlocked",
    "nsHealthNeedsCall",
    "nsHealthDone",
    "nsHealthParked",
    "nsTimelineSubmitted",
    "nsTimelineCleared",
    "nsBlockedPrefix",
    "nsSuggestedBy",
    "nsAdviceTitle",
    "nsAdviceTitleRule",
    "nsAdviceLoading",
    "nsAdviceRule",
    "nsAdviceNone",
    "nsAdviceEvidence",
    "nsPickTrack",
    "nsStepsHeading",
    "nsNoSteps",
    "nsOwnerLabel",
    "nsOwnerNone",
    "nsMilestoneLabel",
    "nsMilestoneDue",
    "nsReasonLabel",
    "nsReasonRequired",
    "nsRevisitLabel",
    "nsSet",
    "nsSendSuggestion",
    "nsCancel",
    "nsSaving",
    "nsSetDone",
    "nsSetDoneNoOwner",
    "nsSuggestDone",
    "nsUpdateDone",
    "nsSaveFailed",
    "nsUpdateTitle",
    "nsStepsDoneLabel",
    "nsBlockedLabel",
    "nsBlockedReasonLabel",
    "nsClearBlock",
    "nsNoteLabel",
    "nsSaveUpdate",
    "nsHistoryTitle",
    "nsHealthLabel",
    "nsSetBy",
    "nsWhenFrom",
    "nsWhenRange",
    "nsWhenLeader",
    "nsWhenNotStarted",
    "nsHistoryEmpty",
    "nsHistorySuggested",
    "nsHistoryUpdated",
    "nsHistoryStepDone",
    "nsHistoryMilestoneDated",
    "nsHistoryConfirmed",
    "nsMeasuresTitle",
    "nsMeasuresNone",
    "nsWhyTitle",
    "nsWhyNone",
    "nsCameFromTitle",
    "nsCameFromStep",
    "nsCameFromCleared",
    "nsCameFromNone",
    "nsHistoryMilestoneSet",
    "activityReasonWritten",
    "plumbInsideGates",
    "ibHeadline",
    "ibSubline",
    "ibTabsLabel",
    "ibTabBoard",
    "ibTabCompare",
    "ibTabStatus",
    "ibMeasureWaiting",
    "ibMeasureRisk",
    "ibMeasureMedian",
    "ibMeasureFielded",
    "ibFilterOffice",
    "ibFilterRisk",
    "ibFilterHealth",
    "ibFilterAll",
    "ibStrip",
    "ibDaysInStep",
    "ibSuggestedBy",
    "ibShowing",
    "ibShowAll",
    "ibSampleInventory",
    "ibNoMilestone",
    "ibBoardEmpty",
    "ibRowHave",
    "ibRowHaveNone",
    "ibRowCost",
    "ibSampleCost",
    "ibNoneYet",
    "ibEyebrow",
    "ibTitle",
    "ibNoteWaiting",
    "ibNoteWaitingOne",
    "ibNoteWaitingNone",
    "ibNoteRisk",
    "ibNoteRiskOne",
    "ibNoteMedian",
    "ibNoteFielded",
    "ibNoteFieldedOne",
    "ibNoteFieldedNone",
    "ibFilterAllOffices",
    "ibFilterAny",
    "ibCompareButton",
    "ibCardDayOne",
    "ibCardInUse",
    "ibPlumbNext",
    "ibMilestoneDue",
    "ibMilestoneOverdue",
    "ibStripHold",
    "ibStripHoldLine",
    "ibStripStop",
    "ibStripStopLine",
    "ibAdvicePrefix",
    "ibAdviceMatch",
    "ibAdviceMatchOne",
    "ibAdviceWaiting",
    "ibAdviceWaitingOne",
    "ibAdviceNoneWaiting",
    "ibStatusEyebrow",
    "ibStatusTitle",
    "ibStatusClearedOne",
    "ibStatusClearedMany",
    "ibStatusOwnerOne",
    "ibStatusOwnerMany",
    "ibStatusAttnOne",
    "ibStatusAttnMany",
    "ibStatusByTrackNote",
    "ibStatusAttentionNote",
    "ibCardDay",
    "ibShowMore",
    "ibShowFewer",
    "ibRowAdvice",
    "ibAdviceAssistant",
    "ibAdviceRule",
    "ibAdviceLoading",
    "ibAdviceNone",
    "ibChooseNext",
    "ibCmpEyebrow",
    "ibCmpTitle",
    "ibCmpTitleOne",
    "ibCmpTitleNone",
    "ibCmpCorner",
    "ibCmpCleared",
    "ibCmpRowRisk",
    "ibCmpRiskUnknown",
    "ibCmpRiskHighSource",
    "ibCmpRiskHighSourceUnknown",
    "ibCmpRiskHighNoReview",
    "ibCmpRiskMediumDecision",
    "ibCmpRiskMediumData",
    "ibCmpRiskLow",
    "ibCmpRowHighImpact",
    "ibCmpYes",
    "ibCmpNo",
    "ibCmpRowPriority",
    "ibCmpRowCall",
    "ibCmpAdviceTitle",
    "ibCmpAdviceTag",
    "nsClearedOn",
    "nsClearedBy",
    "nsAdviceLead",
    "nsStepsIn",
    "nsRulePrefix",
    "nsKept",
    "ibStatusByTrack",
    "ibStatusAttention",
    "ibStatusAttentionNone",
    "ibStatusByOffice",
    "ibStatusDownload",
    "ibStatusDownloadPdf",
    "ibStatusOpenBoard",
    "homeNextStepOne",
    "homeNextStepMany",
    "homeOldestOne",
    "homeOldestMany",
    "homeOpenBoard",
    "rvTitle",
    "rvSeeBoard",
    "rvBody",
    "rpTitle",
    "rpToDecide",
    "rpFind",
    "rpGet",
    "rpPilot",
    "rpFielded",
    "rpAtRisk",
    "rpDecisionsMeaning",
    "msWaiting",
    "msLine",
    "msLineNoMilestone",
    "msNoOwner",
    "ibWaitingTag",
    "ibBlockedTag",
    "ibAtRiskTag",
]

// U3-3: the keys the demo site now sets for the two switches it turns on. ES2 sets the same keys.
const SWITCHED_ON_KEYS = {
  investmentBoard: ["plumbInsideGates"],
  programProfiles: ["profileTitle", "profileContext", "profileRowRuns", "profileRowBuilt", "profileRowData", "profileRowOwner", "profileSame", "profileDifferent", "profileNone", "profileThisOne", "profileSample", "profileAdd"],
  alreadyHave: ["alreadyHaveTitle", "alreadyHaveSample", "alreadyHaveOwnedBy", "alreadyHaveWhatItDoes", "alreadyHaveQuestion", "alreadyHaveUseThat", "alreadyHaveDifferent", "alreadyHaveNotSure", "alreadyHaveHow", "alreadyHaveRow", "alreadyHaveNone", "alreadyHaveCouldNot", "alreadyHaveSectionTitle", "alreadyHaveChose", "alreadyHaveChoseUseThat", "alreadyHaveChoseDifferent", "alreadyHaveChoseNotSure", "alreadyHaveNotChecked"],
}

// Words that are empty on purpose with no switch: empty keeps the shared
// wording (see the comments on these keys in copy.ts).
const EMPTY_KEEPS_SHARED_WORDING = ["inventoryCheckLabel", "duplicatesLabel", "similarWordingHint", "rvReasonHint"]

// The four files whose words are not per site.
const SHARED_FILES = ["lib/combineCopy.ts", "lib/riskQuestions.ts", "lib/updates.ts", "lib/combineNotify.ts"]

function exempt(): Set<string> {
  return new Set(Object.values(SWITCHED_OFF).flat())
}

/** Every string in a settings object, with where it sits. Not the theme colours or the id. */
function settingsStrings(value: unknown, path: string, out: { path: string; text: string }[] = []) {
  if (typeof value === "string") out.push({ path, text: value })
  else if (Array.isArray(value)) value.forEach((v, i) => settingsStrings(v, `${path}[${i}]`, out))
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (path === "" && (k === "id" || k === "theme" || k === "features" || k === "copy")) continue
      settingsStrings(v, path ? `${path}.${k}` : k, out)
    }
  }
  return out
}

/** The words of a tenant's settings and copy, as a person sees them. */
export function shownWords(tenant: TenantConfig): { path: string; text: string; key?: string }[] {
  const copy = tenantCopy(tenant) as Record<string, string>
  return [
    ...settingsStrings(tenant, ""),
    ...Object.entries(copy).map(([key, text]) => ({ path: `copy.${key}`, text, key })),
  ]
}

/** The strings written in a source file, comments left out. */
export function stringsInSource(file: string): string[] {
  const src = readFileSync(join(process.cwd(), file), "utf8")
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true)
  const out: string[] = []
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) out.push(n.text)
    else if (ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) out.push(n.text)
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return out.filter((s) => s.trim() !== "")
}

/** Everything wrong in a tenant's shown words. */
export function findProblems(tenant: TenantConfig): string[] {
  const skip = exempt()
  const found: string[] = []
  for (const w of shownWords(tenant)) {
    if (w.key && skip.has(w.key)) continue
    if (w.key && EMPTY_KEEPS_SHARED_WORDING.includes(w.key)) continue
    if (w.text.trim() === "") found.push(`${w.path}: empty`)
    for (const p of problems(w.text)) found.push(`${w.path}: ${p} in "${w.text}"`)
  }
  return found
}

describe("demo site words (U2-2)", () => {
  it("every switch named in the exempt list is off on the demo site", () => {
    for (const sw of Object.keys(SWITCHED_OFF)) {
      expect(demo.features[sw], `${sw} is on in demo.ts, so its words must be checked`).not.toBe(true)
    }
  })

  it("every exempt key is a real copy key", () => {
    const real = new Set(Object.keys(tenantCopy(demo)))
    for (const [sw, keys] of Object.entries(SWITCHED_OFF)) {
      for (const k of keys) expect(real.has(k), `${sw}: ${k}`).toBe(true)
    }
    for (const k of EMPTY_KEEPS_SHARED_WORDING) expect(real.has(k), k).toBe(true)
    for (const k of BOARD_KEYS) expect(real.has(k), `board: ${k}`).toBe(true)
  })

  it("U3-5: the board is on and has its own tools list; the six other switches stay off", () => {
    expect(demo.features.programProfiles).toBe(true)
    expect(demo.features.alreadyHave).toBe(true)
    expect(demo.features.investmentBoard).toBe(true)
    for (const sw of ["portfolioReport", "formFirst", "oneSendChoice", "serverDraftResume", "aiHubExport", "departmentFinalApproval"]) {
      expect(demo.features[sw], sw).not.toBe(true)
    }
    expect((demo.itInventory ?? []).length).toBeGreaterThan(0)
  })

  it("the guard reads every board word: none is exempt now", () => {
    const skip = exempt()
    for (const k of BOARD_KEYS) expect(skip.has(k), k).toBe(false)
    const read = new Set(shownWords(demo).filter((w) => w.key).map((w) => w.key))
    for (const k of BOARD_KEYS) expect(read.has(k), k).toBe(true)
  })

  it("fails on Tradewinds or an Army word placed in a copy of the board's words, and passes without", () => {
    expect(findProblems(demo)).toEqual([])
    for (const bad of ["Tradewinds", "TRADEWINDS", "Army", "ES2", "soldier"]) {
      for (const key of ["nsPanelTitle", "ibHeadline", "plumbInsideGates", "rvBody"]) {
        const copy = { ...demo, copy: { ...demo.copy, [key]: `Board: ${bad}` } }
        expect(findProblems(copy), `${key} ${bad}`).not.toEqual([])
      }
      const help = { ...demo, nextStepHelp: { ...demo.nextStepHelp, buy: `Try the ${bad} marketplace.` } }
      expect(findProblems(help), `nextStepHelp ${bad}`).not.toEqual([])
      const inv = (demo.itInventory ?? []).map((x, i) => (i === 0 ? { ...x, whatItCovers: `Runs on ${bad}.` } : x))
      expect(findProblems({ ...demo, itInventory: inv }), `itInventory ${bad}`).not.toEqual([])
    }
    expect(findProblems({ ...demo, copy: { ...demo.copy, nsPanelTitle: "" } })).not.toEqual([])
  })

  it("the demo's Buy help names no marketplace and no contract vehicle", () => {
    const buy = demo.nextStepHelp?.buy ?? ""
    expect(buy).toMatch(/contract vehicle you already have/)
    expect(buy).toMatch(/acquisition office/)
    expect(buy).not.toMatch(/Tradewinds|marketplace|Commercial Solutions Opening/i)
  })

  it("the demo's inventory: owned by the six components, generic, no real name or AI maker", () => {
    const units = demo.unit.options.filter((o) => o.value !== "other").map((o) => o.value)
    const inv = demo.itInventory ?? []
    expect(new Set(inv.map((i) => i.id)).size).toBe(inv.length)
    expect(inv.length).toBeGreaterThanOrEqual(8)
    for (const i of inv) expect(units, `${i.id} owner`).toContain(i.office)
    for (const u of units) expect(inv.some((i) => i.office === u), `no item owned by ${u}`).toBe(true)
    for (const i of inv) {
      for (const text of [i.name, i.whatItCovers, i.detail, ...i.matchWords]) {
        const bad = [...problems(text), ...SEED_EXTRA_BANNED.filter((b) => b.re.test(text)).map((b) => b.name)]
        expect(bad, `${i.id}: ${text}`).toEqual([])
      }
    }
  })

  it("reads the bureau names from doc.ts", () => {
    const terms = bureauTerms()
    expect(terms).toEqual(expect.arrayContaining(["Bureau of Economic Analysis", "BEA", "NIST", "Office of the Secretary"]))
  })

  it("the demo settings and words carry no banned word and nothing empty", () => {
    expect(findProblems(demo)).toEqual([])
  })

  it.each(SHARED_FILES)("%s carries no banned word", (file) => {
    const strings = stringsInSource(file)
    expect(strings.length).toBeGreaterThan(0)
    const found = strings.flatMap((s) => problems(s).map((p) => `${p} in "${s}"`))
    expect(found).toEqual([])
  })

  it("fails on a banned word placed in a copy of the demo words", () => {
    expect(findProblems(demo)).toEqual([])
    for (const bad of [
      "Army", "ES2", "CPE", "AT&R", "LOG-FIN", "C-ERP", "Commerce", "NIST", "Bureau of Economic Analysis", "USPTO", "DoW",
      "Department of War", "war.gov", "soldier", "name@usa.gov", "a — b", "two minutes", "2 minutes",
    ]) {
      const copy = { ...demo, copy: { ...demo.copy, heroCta: `See it, ${bad.toUpperCase()}` } }
      expect(findProblems(copy), bad).not.toEqual([])
      const lower = { ...demo, copy: { ...demo.copy, heroCta: `See it, ${bad.toLowerCase()}` } }
      expect(findProblems(lower), bad).not.toEqual([])
    }
  })

  it("fails on an empty word while its switch is on, and not while it is off", () => {
    expect(findProblems({ ...demo, copy: { ...demo.copy, heroCta: "" } })).not.toEqual([])
    expect(findProblems({ ...demo, copy: { ...demo.copy, sampleDataTag: "" } })).not.toEqual([])
    expect(findProblems({ ...demo, copy: { ...demo.copy, reportTitle: "" } })).toEqual([])
  })

  it("allows an email at a reserved domain and fails one at a real domain", () => {
    expect(problems("write to ai-inventory@agency.example")).toEqual([])
    expect(problems("write to ai@commerce.example")).not.toEqual([])
    expect(problems("write to someone@acme.com")).not.toEqual([])
  })

  // U2-4 (#492): the file the demo site hands out names no customer.
  const exportWords = (t: TenantConfig) => [
    { what: "inventoryFileName", text: t.inventoryFileName },
    { what: "inventoryLabel", text: t.inventoryLabel },
    { what: "inventoryShortLabel", text: t.inventoryShortLabel },
    ...inventoryColumns({ columnLabels: t.inventoryColumnLabels ?? DEFAULT_INVENTORY_COLUMN_LABELS } as any).map((text, i) => ({
      what: `column ${i + 1}`,
      text,
    })),
  ]
  const exportProblems = (t: TenantConfig) => exportWords(t).flatMap((w) => problems(w.text).map((p) => `${w.what}: ${p} in "${w.text}"`))

  it("the demo inventory file name, labels and column labels carry no customer name", () => {
    expect(exportWords(demo).length).toBeGreaterThan(30)
    expect(exportProblems(demo)).toEqual([])
  })

  it("fails when the file name, a label or a column label names a customer", () => {
    expect(exportProblems({ ...demo, inventoryFileName: "es2-ai-use-case-inventory.csv" })).not.toEqual([])
    expect(exportProblems({ ...demo, inventoryLabel: "Army AI inventory" })).not.toEqual([])
    expect(exportProblems({ ...demo, inventoryShortLabel: "USPTO" })).not.toEqual([])
    expect(exportProblems({ ...demo, inventoryColumnLabels: { agency: "Commerce", agencyBureau: "NIST" } })).not.toEqual([])
  })

  // U3-1 (#493): the demo site's sample ideas pass the same banned list, plus
  // any real agency name and any real system, product or AI model name.
  const SEED_EXTRA_BANNED: { name: string; re: RegExp }[] = [
    ...[
      "IRS", "SSA", "VA", "HHS", "CMS", "CDC", "FDA", "NIH", "NASA", "EPA", "DOE", "DOJ", "FBI", "CIA", "NSA", "DHS", "TSA", "CBP",
      "ICE", "USCIS", "FEMA", "GSA", "OPM", "OMB", "SBA", "USDA", "DOT", "FAA", "NOAA", "DOD", "Navy", "Air Force", "Marine Corps",
      "Treasury", "Census", "Medicare", "Medicaid", "Social Security", "Veterans Affairs", "Peace Corps", "Smithsonian",
      "Department of Defense", "Department of Education", "Department of Energy", "Department of Labor", "Department of State",
      "Department of Justice", "Department of Transportation", "Department of Agriculture", "Department of the Interior",
      "Homeland Security", "Health and Human Services", "Internal Revenue Service", "FOIA",
    ].map((t) => ({ name: `real agency name "${t}"`, re: word(t) })),
    ...[
      "Microsoft", "Google", "Amazon", "AWS", "Azure", "Salesforce", "ServiceNow", "Workday", "SharePoint", "Oracle", "SAP", "Adobe",
      "Zoom", "Slack", "Jira", "Splunk", "Tableau", "Power BI", "Outlook", "Gmail", "Excel", "USAJOBS", "SAM.gov", "Grants.gov",
      "Login.gov", "OpenAI", "Anthropic", "Claude", "GPT", "ChatGPT", "Gemini", "Llama", "Mistral", "Copilot", "Bard",
    ].map((t) => ({ name: `real system or product name "${t}"`, re: word(t) })),
  ]

  /** Every string in the sample set (ids, words, emails), and what is wrong with each. */
  function seedProblems(set: Submission[]): string[] {
    const found: string[] = []
    const walk = (v: unknown, where: string) => {
      if (typeof v === "string") {
        const bad = [...problems(v), ...SEED_EXTRA_BANNED.filter((b) => b.re.test(v)).map((b) => b.name)]
        for (const p of bad) found.push(`${where}: ${p} in "${v}"`)
      } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`))
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`)
    }
    for (const s of set) walk({ id: s.id, formData: s.formData }, s.id)
    return found
  }

  it("the demo sample ideas carry no banned word, no real agency and no real system or product name", () => {
    expect(demoSeedSubmissions.length).toBe(40)
    expect(seedProblems(demoSeedSubmissions)).toEqual([])
  })

  it("the sample ideas guard fails on a banned word placed in a copy of one idea, and passes without it", () => {
    expect(seedProblems(demoSeedSubmissions)).toEqual([])
    for (const bad of ["Army", "ES2", "Commerce", "USPTO", "war", "Treasury", "Salesforce", "Claude", "SharePoint", "name@acme.com", "a — b"]) {
      const copy = demoSeedSubmissions.map((s, i) =>
        i === 0 ? ({ ...s, formData: { ...s.formData, proposedSolution: `Send it to ${bad} first.` } } as Submission) : s,
      )
      expect(seedProblems(copy), bad).not.toEqual([])
    }
  })

  // U3-3 (#495): the demo site's sample profiles and tools list.
  const toolWords = (t: TenantConfig) => [
    ...(t.programProfiles ?? []).flatMap((p, i) => Object.entries(p).map(([k, v]) => ({ where: `programProfiles[${i}].${k}`, text: String(v) }))),
    ...(t.toolsInUse ?? []).flatMap((x, i) => [
      { where: `toolsInUse[${i}].id`, text: x.id },
      { where: `toolsInUse[${i}].name`, text: x.name },
      { where: `toolsInUse[${i}].whatItDoes`, text: x.whatItDoes },
      ...x.matchWords.map((w, j) => ({ where: `toolsInUse[${i}].matchWords[${j}]`, text: w })),
    ]),
  ]
  const toolProblems = (t: TenantConfig) =>
    toolWords(t).flatMap((w) => {
      const bad = [...problems(w.text), ...SEED_EXTRA_BANNED.filter((b) => b.re.test(w.text)).map((b) => b.name)]
      return bad.map((p) => `${w.where}: ${p} in "${w.text}"`)
    })

  it("the demo profiles and tools list carry no banned word, no real agency and no real product or AI maker name", () => {
    expect(toolWords(demo).length).toBeGreaterThan(40)
    expect(toolProblems(demo)).toEqual([])
  })

  it("the profiles and tools guard fails on a banned word placed in a copy of a profile or a tool", () => {
    for (const bad of ["Army", "ES2", "Commerce", "USPTO", "war", "Treasury", "Salesforce", "Claude", "OpenAI", "SharePoint", "name@acme.com", "a — b"]) {
      const profiles = (demo.programProfiles ?? []).map((p, i) => (i === 0 ? { ...p, builtOn: `Built on ${bad}` } : p))
      expect(toolProblems({ ...demo, programProfiles: profiles }), `profile ${bad}`).not.toEqual([])
      const tools = (demo.toolsInUse ?? []).map((x, i) => (i === 0 ? { ...x, whatItDoes: `Runs on ${bad}.` } : x))
      expect(toolProblems({ ...demo, toolsInUse: tools }), `tool ${bad}`).not.toEqual([])
      const names = (demo.toolsInUse ?? []).map((x, i) => (i === 0 ? { ...x, name: bad } : x))
      expect(toolProblems({ ...demo, toolsInUse: names }), `tool name ${bad}`).not.toEqual([])
    }
  })

  it("the demo profiles: five of the six components, one left without, all real components", () => {
    const units = demo.unit.options.filter((o) => o.value !== "other").map((o) => o.value)
    expect(units.length).toBe(6)
    const profiles = demo.programProfiles ?? []
    const have = profiles.map((p) => p.office)
    expect(new Set(have).size).toBe(5)
    for (const o of have) expect(units, o).toContain(o)
    for (const p of profiles) for (const v of [p.runsOn, p.builtOn, p.mainData, p.owner]) expect(v.trim()).not.toBe("")
  })

  it("the demo tools list: eight to ten tools, each owned by a real component, ids unique", () => {
    const units = demo.unit.options.map((o) => o.value)
    const tools = demo.toolsInUse ?? []
    expect(tools.length).toBeGreaterThanOrEqual(8)
    expect(tools.length).toBeLessThanOrEqual(10)
    expect(new Set(tools.map((t) => t.id)).size).toBe(tools.length)
    for (const t of tools) {
      expect(units, t.id).toContain(t.office)
      expect(t.since, t.id).toMatch(/^\d{4}-\d{2}$/)
      expect(t.matchWords.length, t.id).toBeGreaterThanOrEqual(4)
    }
  })

  it("at least two demo sample ideas match a demo tool, by the app's own function", () => {
    const hit = demoSeedSubmissions.filter((s) =>
      findAlreadyHave({ id: s.id, formData: s.formData as Record<string, unknown> }, demo, []).some((m) => m.kind === "tool"),
    )
    expect(hit.length).toBeGreaterThanOrEqual(2)
  })

  it("the demo site sets every profile and alreadyHave key itself, in its own words", () => {
    const own = demo.copy as Record<string, string>
    for (const k of [...SWITCHED_ON_KEYS.programProfiles, ...SWITCHED_ON_KEYS.alreadyHave]) {
      expect(own[k]?.trim(), k).toBeTruthy()
    }
    expect(own.profileContext).toBe("from each component profile")
    expect(own.profileSample).toMatch(/sample/i)
    expect(own.alreadyHaveSample).toMatch(/sample/i)
    for (const k of SWITCHED_ON_KEYS.investmentBoard) expect(own[k]?.trim(), k).toBeTruthy()
  })

  // ES2's own words, profiles and tools list did not change. A hash of each, taken before U3-3.
  it("ES2's profile words, alreadyHave words, profiles and tools list are unchanged", () => {
    const es2Copy = es2.copy as Record<string, string>
    const keys = [...SWITCHED_ON_KEYS.programProfiles, ...SWITCHED_ON_KEYS.alreadyHave]
    const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex")
    expect(hash(keys.map((k) => [k, es2Copy[k]]))).toBe("d1c1bed6fedf1ddd001b9610b960c64056a26d8eb7fa0d39f046ae717649857b")
    expect(hash(es2.programProfiles)).toBe("bc227d9977cb6739af804933a6541923ee1699f93847e5b9193c943f6c463bd8")
    expect(hash(es2.toolsInUse)).toBe("5eb58353f9bed6a78815161ba4267e810c13b09223cdcb5e2a8f8882afbbfa86")
  })
})
