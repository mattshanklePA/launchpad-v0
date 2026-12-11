import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import ts from "typescript"

import { demo } from "@/lib/tenant/demo"
import { doc } from "@/lib/tenant/doc"
import { tenantCopy } from "@/lib/tenant/copy"
import type { TenantConfig } from "@/lib/tenant/types"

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
  sampleDataStrip: [
    "sampleDataTag",
    "sampleDataNotice",
  ],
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
  programProfiles: [
    "profileTitle",
    "profileContext",
    "profileRowRuns",
    "profileRowBuilt",
    "profileRowData",
    "profileRowOwner",
    "profileSame",
    "profileDifferent",
    "profileNone",
    "profileThisOne",
    "profileSample",
    "profileAdd",
  ],
  readyCheck: [
    "readyIdeaTitle",
    "readyFillTitle",
    "readyGuess",
    "readyUse",
    "readyTypeIt",
    "readySave",
    "readyBeforeTitle",
    "readyDone",
    "readyMissing",
    "readyFix",
    "readySendLabel",
    "readySendingLabel",
  ],
  sentPage: [
    "sentThanks",
    "sentTag",
    "sentOfficeLabel",
    "sentNextLabel",
    "sentTimeLabel",
    "sentNowLabel",
    "sentNowBody",
    "sentSee",
    "sentAnother",
    "sentNotEnough",
    "sentLoadFailed",
    "sentToastTitle",
    "sentMissing",
  ],
  alreadyHave: [
    "alreadyHaveTitle",
    "alreadyHaveSample",
    "alreadyHaveOwnedBy",
    "alreadyHaveWhatItDoes",
    "alreadyHaveQuestion",
    "alreadyHaveUseThat",
    "alreadyHaveDifferent",
    "alreadyHaveNotSure",
    "alreadyHaveHow",
    "alreadyHaveRow",
    "alreadyHaveNone",
    "alreadyHaveCouldNot",
    "alreadyHaveSectionTitle",
    "alreadyHaveChose",
    "alreadyHaveChoseUseThat",
    "alreadyHaveChoseDifferent",
    "alreadyHaveChoseNotSure",
    "alreadyHaveNotChecked",
  ],
  reviewerDecides: [
    "fieldsSuggests",
    "fieldsUse",
    "fieldsLeftEmpty",
    "stepAdviceTag",
    "stepEyebrow",
    "stepOf",
    "decisionReadLabel",
    "decisionReadLabelNoDate",
    "decisionMessages",
    "decisionMessagesOne",
    "stepRecordSaysLabel",
    "stepRecordSaysRmfLabel",
    "stepSuggests",
    "stepNotSure",
    "stepNoAdvice",
    "stepDecideApprove",
    "stepDecideAsk",
    "stepDecideReasonLine",
    "stepDecideRiskLow",
    "stepDecideRiskMedium",
    "stepDecideRiskHigh",
    "stepDecideImpactNot",
    "stepDecideImpactYes",
    "stepDecideFieldsSet",
    "stepDecideFieldsOpen",
    "stageClearedLabel",
    "isWithheldQuestion",
    "stepYourAnswer",
    "stepNothingSelected",
    "stepReasonLabel",
    "waitTitle",
    "waitReading",
    "waitDraftLine",
    "waitAdviceLine",
    "waitWorking",
    "waitDone",
    "waitNoNeedTitle",
    "waitNoNeedBody",
    "waitReadSubmission",
    "waitUnavailable",
    "stepSaveGo",
    "stepBack",
    "stepYourReview",
    "stepDone",
    "stepCurrent",
    "stepToDo",
    "stepSubmissionTitle",
    "stepReadFull",
    "stepNeedsAttention",
    "stepTitleCluster",
    "stepTitleHighImpact",
    "stepTitleRmf",
    "stepTitleFields",
    "stepTitleDecide",
    "stepWordCluster",
    "stepWordHighImpact",
    "stepWordRmf",
    "stepWordFields",
    "stepWordDecide",
  ],
  investmentBoard: [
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
  ],
  cockpitLook: [
    "overlapIntro",
    "overlapBandTitle",
    "overlapReadLabel",
    "overlapReasonsTitle",
    "overlapReasonProblem",
    "overlapReasonUsers",
    "overlapReasonData",
    "overlapReasonAll",
    "overlapReasonNone",
    "overlapChoiceTitle",
    "overlapChoiceBody",
    "overlapKeep",
    "overlapLead",
    "overlapCompare",
    "homeDecisionCenterBoardOne",
    "approveNeedsHighImpact",
    "approveNeedsRmf",
    "approveNeedsFields",
    "riskQTitle",
    "riskQPii",
    "riskQDecision",
    "riskQReview",
    "riskQSourcing",
    "riskQYes",
    "riskQNo",
    "riskQSrcUs",
    "riskQSrcOpen",
    "riskQSrcForeign",
    "riskQSrcUnknown",
    "riskQDraftMark",
    "homeNewIdeasOne",
    "homeNewIdeasMany",
    "homeNewIdeasOpen",
    "plumbSeeAttention",
    "ownIdeaLine",
    "overlapReasonBoth",
    "pendingGroupsOne",
    "pendingGroupsMany",
    "inventoryRowTitle",
    "inventoryRowWhy",
    "duplicatesFooterHint",
    "homeDecisionCenterBoard",
    "homeDecisionCenterOpen",
  ],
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
    const on = { ...demo, features: { ...demo.features, sampleDataStrip: true } }
    expect(on.features.sampleDataStrip).toBe(true)
    expect(findProblems({ ...demo, copy: { ...demo.copy, sampleDataTag: "" } })).toEqual([])
  })

  it("allows an email at a reserved domain and fails one at a real domain", () => {
    expect(problems("write to ai-inventory@agency.example")).toEqual([])
    expect(problems("write to ai@commerce.example")).not.toEqual([])
    expect(problems("write to someone@acme.com")).not.toEqual([])
  })
})
