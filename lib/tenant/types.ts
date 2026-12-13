// Tenant configuration. One LaunchPad codebase serves multiple organizations
// (USPTO, Department of War, ...). Everything org-specific lives here and is
// read via getTenant(); nothing org-specific should be hardcoded in components.

export type FocusArea = { id: string; label: string; category: string; description?: string }
export type Objective = { title: string; description: string }
export type ObjectiveGroup = { title: string; subtitle: string; items: Objective[] }
export type OfficeOption = { value: string; label: string }
// Generic value/label pair for the submit wizard's tenant-driven dropdowns
// (submitterRoles, affectedSystems, targetAudiences, dataClassifications
// below) — same shape as OfficeOption, named separately since these options
// aren't offices.
export type SelectOption = { value: string; label: string }
// `offices` is the optional third tier (Department -> Bureau -> Office). Only
// populated for tenants/bureaus that have one (DoC); absent elsewhere so
// USPTO/DoW render exactly as before.
// `focusAreas` is the bureau's own strategic priorities (DoC only). When
// present, bureau-scoped views and the Strategic Alignment Scout use these
// instead of the tenant-level `TenantConfig.focusAreas`; absent elsewhere so
// USPTO/DoW are unaffected.
// F8-1 (#353): a few sample facts about where an office, or one of its programs,
// runs and what it is built on. `office` is a `unit.options` value; `program` is
// an `offices` value under it and is left off for an office with no programs.
// Sample data in generic words, never a statement about a real program.
export type ProgramProfile = {
  office: string
  program?: string
  runsOn: string     // where it runs
  builtOn: string    // what it is built on
  mainData: string   // its main data
  owner: string      // who owns it
}
// F9-1 (#370): a tool the portfolio already runs, checked against a new idea.
// `office` is a `unit.options` value; `program` is an `offices` value under it.
// `since` is a month, "YYYY-MM". `matchWords` are plain words an idea about the
// same job would use. Sample data in generic words, never a real program or product.
export type ToolInUse = {
  id: string
  name: string
  office: string
  program?: string
  since: string
  whatItDoes: string  // one plain sentence
  matchWords: string[]
}
// IB-2: one thing the enterprise already owns or can use, checked against a new
// idea ("you already own this"). `office` is a `unit.options` value; omitted
// means enterprise-wide. `matchWords` are plain words an idea about the same
// need would use. Sample data in generic words, never a real product or vendor.
export type ItInventoryKind = "tool" | "license" | "ai_service" | "contract" | "team"
export type ItInventoryItem = {
  id: string
  kind: ItInventoryKind
  name: string
  office?: string
  whatItCovers: string  // one plain sentence
  detail: string        // one short line, e.g. "120 seats free through Sep 2027"
  matchWords: string[]
}
export type UnitOption = { value: string; label: string; offices?: OfficeOption[]; focusAreas?: FocusArea[] }

// One illustrative row in the public landing page's Command Center preview.
// `status` is a display state, not a `reviewStatus` — see PREVIEW_STATUS in
// components/landing/public-landing.tsx for the label/tone it renders as.
// Display strings a tenant may word its own way (F3-2, #269). Every key has a
// default in lib/tenant/copy.ts that is the wording the product shipped with;
// a tenant overrides only the keys it needs, in its own file. `{assistant}` and
// `{inventory}` in a value are filled with the tenant's assistantName and
// inventoryLabel.
export type TenantCopy = {
  heroCta: string                       // landing hero's secondary button
  intakeStepDescription: string         // "How it works" step 1
  featuresSubtitle: string              // under "What {product} does"
  featureInventoryDescription: string   // "Built-in {inventory}" card
  featureExportDescription: string      // "One-click {inventory} export" card
  proofFieldSetDescription: string      // "Built to the {inventory} field set" card
  isWithheldDefaultRationale: string    // intake step 5, default answer
  rmfAtRiskLabel: string                // KPI label and glossary term
  pendingDecisionLabel: string          // status of a duplicate cluster nobody has decided
  pendingClusterField: string           // drilldown cardField that marks an undecided cluster
  pendingDecisionPhrase: string         // same state, inside a sentence
  keepSeparate: string                  // the "keep apart" outcome, inside a sentence
  nothingNeedsAttention: string         // empty-state heading and Plumb's all-clear
  inventoryCheckLabel: string           // reviewer action title; empty keeps the original count-first title
  crossRationalizationTerm: string      // glossary term for the cross-unit duplicate check
  haveEnoughOption: string              // Plumb's "stop asking, draft it" chip
  reviseDraftPlaceholder: string        // chat box placeholder after a draft
  affectedUnitsPrompt: string           // guided intake question on affected units
  // Time to decision (F3-3, #270). Rendered only where `features.timeToDecision` is on (ES2).
  timeToDecisionLabel: string           // dashboard tile label
  timeToDecisionAcross: string          // tile subtitle, "{count}" = number of decisions
  timeToDecisionAcrossOne: string       // same, for exactly one decision
  timeToDecisionEmpty: string           // tile value when nothing is decided yet
  decidedInLabel: string                // decided record header, "{days}" = "N days"
  rmfNotConfirmedApproved: string       // locked checklist: risk framework never confirmed, record approved
  rmfNotConfirmedRejected: string       // same, record rejected
  // Sample-data strip (NL-2, #283). Rendered only where `features.sampleDataStrip` is on (ES2).
  sampleDataTag: string                 // square tag at the left of the strip
  sampleDataNotice: string              // the one sentence beside it
  // My work home (NL-3, #284). Rendered only where `features.cockpitLook` is on (ES2).
  homeLeadLabel: string                 // eyebrow over the lead action item
  homeColCount: string                  // ranked table column heading
  homeColWhat: string
  homeColWhy: string
  homeExpandAll: string                 // ranked table open/close-all links
  homeCollapseAll: string
  // Use-case lists (NL-4, #285): the one-program table and the drilldown dialog. ES2 only.
  listColNo: string                     // row number heading
  listColIdea: string                   // use case name heading
  listColStatus: string
  listColStage: string
  listColLink: string                   // heading over the "Open" links
  // Decision Center rows (NL-5, #286). ES2 only.
  decisionDetailRmf: string             // opened-row label over the RMF status line
  decisionDetailRecord: string          // opened-row label over the "Open submission" link
  // Decided record and overlap group (NL-7, #288). ES2 only.
  decisionBlockTitle: string            // heading over the decided record's label and value grid
  decisionEyebrow: string               // last word of the band eyebrow once the record is decided
  decisionFactDecision: string          // grid labels
  decisionFactBy: string
  decisionFactRisk: string
  decisionFactDate: string
  decisionFactDays: string
  decisionFactLock: string
  decisionRejectedWord: string
  tabRecordDecided: string
  decisionLockedTag: string             // square tag beside the locked line
  recordColStep: string                 // read-only review record table headings
  recordColAnswer: string
  recordColWho: string
  recordColWhen: string
  // Submit an idea (NL-8, #289). ES2 only.
  submitEyebrow: string                 // band eyebrow over the step question; {step} and {count} are filled in by the page
  // NL-13 (#314): plain words, read by the ES2 (cockpitLook) screens and the shared builders.
  duplicatesLabel: string               // duplicates KPI and drilldown title; empty keeps "Cross-{unit} duplicate clusters"
  duplicatesActionLabel: string         // Action Center button on the duplicates row
  consolidatedColumnLabel: string       // roll-up column; "{inventoryShort}" = short inventory label
  inventoryEntriesPhrase: string        // roll-up context, after a count: plural
  inventoryEntryPhrase: string          // same, after a count of one
  inventoryCheckEyebrow: string         // record compliance label, "{inventoryShort}" = short inventory label
  rmfAtRiskRationale: string            // RMF profile line when a step has a gap
  rmfPartialRationale: string           // RMF profile line when a step is partly covered
  rmfOnTrackRationale: string           // RMF profile line when every step is covered
  similarWordingLabel: string           // record compliance value, "{count}" = matches
  similarWordingHint: string            // hover text for it
  rvReasonHint: string                  // FIX-17: line under the reviewer feedback box; empty shows nothing
  noOtherMessages: string               // decided record, conversation with no other messages
  // F5-1 (#318): executive portfolio report. Read only where `features.portfolioReport` is on (ES2).
  portfolioRiskHigh: string
  portfolioRiskMedium: string
  portfolioRiskLow: string
  portfolioRiskUnassessed: string
  portfolioReasonHigh: string
  portfolioReasonMedium: string
  portfolioReasonLow: string
  portfolioReasonUnassessed: string
  portfolioWaitOverlap: string
  portfolioWaitHighRisk: string
  portfolioListAnd: string
  portfolioDaysOpen: string
  portfolioDaysToDecide: string
  portfolioNotYet: string
  portfolioStatusRejected: string
  portfolioNotRecorded: string
  portfolioNoPriority: string
  portfolioNoOffice: string
  reportEyebrow: string
  reportTitle: string
  reportOfficeLabel: string
  reportAllOffices: string
  reportDownloadPdf: string
  reportDownloadCsv: string
  reportDownloadFailed: string
  reportCopyLink: string
  reportLinkCopied: string
  reportScopeWhole: string
  reportContext: string
  reportRiskTitle: string
  reportRiskQuestion: string
  reportRiskMeaning: string
  reportRiskTopReason: string
  reportRiskNoTopReason: string
  reportRiskLink: string
  reportRiskTag: string
  reportDecisionsTitle: string
  reportDecisionsQuestion: string
  reportDecisionsMeaning: string
  reportDecisionsMedian: string
  reportDecisionsLink: string
  reportOverlapTitle: string
  reportOverlapQuestion: string
  reportOverlapMeaning: string
  reportOverlapNone: string
  reportOverlapLargest: string
  reportOverlapLink: string
  reportOverlapGroupDecide: string      // FIX-14: link on a group still waiting on a decision
  reportOverlapGroupDecided: string     // FIX-14: link on a group already decided
  reportOverlapGroupLine: string        // FIX-14: "{ideas} in {offices}"
  // FIX-25 (ES2): empty everywhere else, and empty means the panel renders as before.
  reportOverlapLargestShort: string     // "Largest: {title}, {offices}."
  reportOverlapSeeGroups: string        // "See the {n} groups"
  reportOverlapSeeGroupsOne: string     // "See the group"
  reportOverlapGroupIdeas: string       // "{n} ideas"
  reportOverlapPopoverLabel: string     // "Look-alike groups"
  // FIX-27 (ES2): empty elsewhere, and empty keeps "See the overlapping ideas" and the office-grouped table.
  reportOverlapReview: string           // "Review the {n} groups"
  reportOverlapReviewOne: string        // "Review the group"
  reportRiskNotAssessed: string         // FIX-38 (ES2): "Not assessed yet"; empty elsewhere, empty means no fourth bar
  reportOverlapKept: string             // FIX-38 (ES2): "{n} kept separate"
  reportOverlapCombined: string         // FIX-38 (ES2): "{n} combined"
  reportOverlapNoneWaiting: string      // FIX-39 (ES2): "waiting", after the 0 when every group touching the scope was decided; empty elsewhere
  reportGroupReview: string             // "Review this group"
  // MOCK-5 (ES2): the report matches its mock. Read only where `features.cockpitLook` is on; empty elsewhere.
  reportDecisionsGoalCaption: string    // "Median {days} to decide (solid) · goal {goal} (hollow)"
  reportPeriodLabel: string             // "Period"
  reportPeriodSince: string             // "Since 1 Sep"
  reportPeriodLast90: string            // "Last 90 days"
  reportGroupFocus: string              // "Focus"
  reportGroupFocusLabel: string         // "Focus on {office}"
  reportGroupMedian: string             // "median {days}"
  reportGroupNoDecisions: string        // "no decisions yet"
  reportRankLabel: string               // "Rank {n}"
  reportRankHeading: string             // "Rank"
  reportIdeaSubmitted: string           // "submitted {date}"
  reportIdeaInOverlap: string           // "in an overlap group"
  reportIdeaOpen: string                // "Show details for {title}"
  reportIdeaClose: string               // "Hide details for {title}"
  reportExpandAll: string               // "Expand all"
  reportCollapseAll: string             // "Collapse all"
  reportDetailWhat: string              // "What it does"
  reportDetailWho: string               // "Who uses it"
  reportDetailRisk: string              // "Why {risk} risk"
  reportDetailRiskNone: string          // "Risk"
  reportDetailMeasure: string           // "How success is measured"
  reportDetailMeasureNone: string       // "Not set yet."
  reportDetailNone: string              // "Not written yet."
  reportDetailReviewer: string          // "Reviewer"
  reportDetailNext: string              // "Next step"
  reportDetailNextLink: string          // "Open the full record"
  reportDataCheckMissing: string        // "Ideas missing a measure: {titles}."
  // FIX-27: the group screen's ideas-table heading and the end of its intro line.
  clusterColIdea: string                // "Use case" by default
  clusterIntroFlagged: string           // "were flagged as the same effort by the duplicate detector" by default
  reportDataCheckLabel: string
  reportDataCheckComplete: string
  reportDataCheckNoMeasure: string
  reportDataCheckNoMeasureOne: string
  reportDataCheckEmptyOffices: string
  reportDataCheckEmptyOfficesOne: string
  reportDataCheckNoPriority: string
  reportDataCheckNoPriorityOne: string
  reportLeaderTitle: string
  reportLeaderContext: string
  reportLeaderEmpty: string
  reportColIdea: string
  reportColWhy: string
  reportColHolder: string
  reportColDays: string
  reportColOpen: string
  reportOpenLink: string
  reportHolderReviewer: string
  reportHolderOffice: string
  reportOfficesTitle: string
  reportOfficesContext: string
  reportOfficesColOffice: string
  reportOfficesColIdeas: string
  reportOfficesColHigh: string
  reportOfficesColReview: string
  reportOfficesColDecided: string
  reportOfficesColMedian: string
  reportOfficesColShare: string
  reportOfficesTotal: string
  reportOfficesNone: string
  reportIdeasTitle: string
  reportIdeasContext: string
  reportFilterRisk: string
  reportFilterOffice: string
  reportFilterAll: string
  reportFilterNoPriority: string
  reportFilterDecided: string
  reportFilterOverlap: string
  reportFilterClear: string
  reportIdeasNone: string
  reportIdeasColStatus: string
  reportIdeasColRisk: string
  reportIdeasColDays: string
  reportIdeasColDecidedBy: string
  reportIdeasColPriority: string
  reportShowAll: string
  reportShowFewer: string
  reportGroupSummary: string
  reportNoteTitle: string
  reportNoteContext: string
  reportNoteLabel: string
  reportNoteExplainer: string
  reportNoteAsk: string
  reportNoteReading: string
  reportNoteAskAgain: string
  reportNoteError: string
  reportNoteRetry: string
  reportBriefingAdd: string
  reportBriefingAdded: string
  reportBriefingTitle: string
  reportBriefingContext: string
  reportBriefingRemove: string
  reportBriefingFundFirst: string
  reportBriefingGap: string
  reportBriefingDiffer: string
  reportBriefingBiggestGap: string
  reportBriefingFundNow: string
  reportBriefingFundWithConditions: string
  reportBriefingHold: string
  reportFooter: string
  reportFooterDemo: string
  reportPdfKicker: string
  reportPdfTitle: string
  reportPdfInternal: string
  reportPdfPrepared: string
  reportPdfOfficeOnly: string
  reportPdfPage: string
  reportPdfLeaderLine: string
  reportPdfPlumbNote: string
  reportCsvFigures: string
  reportCsvColumnsSummary: string
  reportCsvColumnsOffices: string
  reportCsvColumnsIdeas: string
  reportLoading: string
  reportEmptyOfficeTitle: string
  reportEmptyOfficeBody: string
  reportBackToAll: string
  reportError: string
  reportRetry: string
  submitStepLabels: string              // the six step names on the one step line, "|" between them
  submitSentEyebrow: string             // band eyebrow on the page shown after sending
  clusterAdviceLabel: string            // overlap group card: heading over Plumb's advice
  overlapOfficeLabel: string            // overlap group screens: the office word, capitalised ("Program office"; demo: "Component")
  overlapOfficeNoun: string             // the same word inside a sentence
  overlapColLead: string                // overlap group table: heading over the lead / "Make lead" cell
  // F8-2 (#354): "Could they share one solution?" on the overlap group. Read only where `features.programProfiles` is on (ES2); empty elsewhere.
  profileTitle: string
  profileContext: string
  profileRowRuns: string
  profileRowBuilt: string
  profileRowData: string
  profileRowOwner: string
  profileSame: string                   // "{office}" = the first column's short office name
  profileDifferent: string
  profileNone: string
  profileThisOne: string
  decisionClearsHold: string            // decision toast, "{count}" = ideas in the group
  // F6-2 (#342): guided intake ready check. Read only where `features.readyCheck` is on (ES2); empty elsewhere.
  readyIdeaTitle: string                // top panel heading
  readyFillTitle: string                // heading of the one card for the first blank
  readyGuess: string                    // "{guess}" = the assistant's suggested fill
  readyUse: string                      // button, "{guess}" = the suggested fill
  readyTypeIt: string
  readySave: string                     // button that applies what was typed
  readyBeforeTitle: string              // second panel heading
  readyDone: string                     // row state word
  readyMissing: string                  // row state word
  readyFix: string                      // link on a missing row
  readySendLabel: string                // send button
  readySendingLabel: string             // send button while sending
  // F6-3 (#343): the page after an idea is sent. Read only where `features.sentPage` is on (ES2); empty elsewhere.
  sentThanks: string  // band title
  sentTag: string  // tag
  sentOfficeLabel: string  // label
  sentNextLabel: string  // label
  sentTimeLabel: string  // label
  sentNowLabel: string  // label
  sentNowBody: string  // sentence
  sentSee: string  // button
  sentAnother: string  // button
  sentNotEnough: string  // shown when the office has under three decisions in 90 days
  sentLoadFailed: string  // ES2 only: shown when the office decision time could not be read
  sentToastTitle: string  // ES2 only: toast title after a guided idea is sent; empty keeps the default
  profileSample: string  // ES2 only: note under the profile table heading
  overlapIntro: string  // MOCK-4, ES2 only: sentence under the band on the overlap group; {offices} and {n} are spelled counts
  overlapBandTitle: string  // MOCK-4, ES2 only: band title on the overlap group; {n} is a spelled count
  overlapReadLabel: string  // MOCK-4, ES2 only: label of Plumb's panel on the overlap group
  overlapReasonsTitle: string  // MOCK-4, ES2 only: section title for the three plain reasons
  overlapReasonProblem: string  // MOCK-4, ES2 only: reason line label
  overlapReasonUsers: string  // MOCK-4, ES2 only: reason line label
  overlapReasonData: string  // MOCK-4, ES2 only: reason line label
  overlapReasonAll: string  // MOCK-4, ES2 only: a reason every idea words the same way; {count} is a spelled count
  overlapReasonNone: string  // MOCK-4, ES2 only: a reason no idea has text for
  overlapChoiceTitle: string  // MOCK-4, ES2 only: title of the choice panel
  overlapChoiceBody: string  // MOCK-4, ES2 only: line in the choice panel; {n} is a spelled count
  overlapKeep: string  // MOCK-4, ES2 only: primary choice button
  overlapLead: string  // MOCK-4, ES2 only: consolidate choice button
  overlapCompare: string  // MOCK-4, ES2 only: opens the side-by-side text
  profileAdd: string  // MOCK-4, ES2 only: after profileNone, where a program has no profile
  sentMissing: string  // shown if the saved record is not in the signed-in list
  // F9-2b (#372): "Something similar may already exist" in guided intake. Read only where `features.alreadyHave` is on (ES2); empty elsewhere.
  alreadyHaveTitle: string  // panel title
  alreadyHaveSample: string  // small line under the panel title
  alreadyHaveOwnedBy: string  // "{office}" = program office
  alreadyHaveWhatItDoes: string  // tool matches only
  alreadyHaveQuestion: string  // question over the three choices
  alreadyHaveUseThat: string  // choice
  alreadyHaveDifferent: string  // choice
  alreadyHaveNotSure: string  // choice
  alreadyHaveHow: string  // required box label
  alreadyHaveRow: string  // extra row in Before you send
  alreadyHaveNone: string  // no matches
  alreadyHaveCouldNot: string  // read failed
  // F9-3 (#373): the read-only section on the review step screen and the record page. Empty outside ES2.
  alreadyHaveSectionTitle: string  // "Similar work found at intake"
  alreadyHaveChose: string  // "The submitter chose:"
  alreadyHaveChoseUseThat: string  // what the submitter chose, short
  alreadyHaveChoseDifferent: string
  alreadyHaveChoseNotSure: string
  alreadyHaveNotChecked: string  // no reuseCheck on the record
  // F7-2 (#345): inventory fields where the reviewer decides. Read only where `features.reviewerDecides` is on; empty elsewhere.
  fieldsSuggests: string  // "{assistant}" suggests: (label before the suggestion)
  fieldsUse: string  // button that puts the suggestion in the field
  fieldsLeftEmpty: string  // "{count}" = number of fields still empty
  // F7-3 (#346): the review step screen. Read only where `features.reviewerDecides` is on (ES2); empty elsewhere.
  stepAdviceTag: string
  stepEyebrow: string
  stepOf: string
  decisionReadLabel: string
  decisionReadLabelNoDate: string
  decisionAgreementLead: string
  decisionMessages: string
  decisionMessagesOne: string
  stepRecordSaysLabel: string
  stepRecordSaysRmfLabel: string  // tag over the advice box
  stepSuggests: string  // label before the suggestion
  stepNotSure: string  // label before the doubt
  stepNoAdvice: string  // shown when there is no advice
  // FIX-39 (ES2): Plumb's one line on the Decide step. Empty elsewhere, which keeps "no advice".
  stepDecideApprove: string
  stepDecideAsk: string
  stepDecideReasonLine: string  // "{risk}, {impact}, {fields}."
  stepDecideRiskLow: string
  stepDecideRiskMedium: string
  stepDecideRiskHigh: string
  stepDecideImpactNot: string
  stepDecideImpactYes: string
  stepDecideFieldsSet: string
  stepDecideFieldsOpen: string
  // FIX-39 (ES2): the lifecycle stage word for an approved idea, and the withheld question. Defaults are the old words.
  stageClearedLabel: string
  isWithheldQuestion: string
  stepYourAnswer: string  // box title
  stepNothingSelected: string  // line under the box title
  stepReasonLabel: string  // label of the one-line reason
  // F7-4 (#347): the waiting state in the advice box. Read only where `features.reviewerDecides` is on (ES2); empty elsewhere.
  waitTitle: string  // accessible name of the advice box while Plumb reads
  waitReading: string  // first line of the waiting box
  waitDraftLine: string  // the inventory-fields call
  waitAdviceLine: string  // the advice call
  waitWorking: string
  waitDone: string
  waitNoNeedTitle: string  // panel title
  waitNoNeedBody: string  // panel body, {assistant}
  waitReadSubmission: string  // panel button
  waitUnavailable: string  // shown in the box when a call failed or took too long, {assistant}
  stepSaveGo: string  // button, {n} = next step number
  stepBack: string  // button, {n} = previous step number
  stepYourReview: string  // title of the one step list
  stepDone: string  // step state word
  stepCurrent: string  // step state word
  stepToDo: string  // step state word
  stepSubmissionTitle: string  // title of the record summary
  stepReadFull: string  // link under the record summary
  stepNeedsAttention: string  // label before what needs attention
  stepTitleCluster: string  // step question
  stepTitleHighImpact: string  // step question
  stepTitleRmf: string  // step question
  stepTitleFields: string  // step question
  stepTitleDecide: string  // step question
  stepWordCluster: string  // short name in the step list
  stepWordHighImpact: string  // short name in the step list
  stepWordRmf: string  // short name in the step list
  stepWordFields: string  // short name in the step list
  stepWordDecide: string  // short name in the step list
  // IB-4: the Next step panel on the idea record. Read only where `features.investmentBoard` is on (ES2).
  nsPanelTitle: string
  nsOwner: string
  nsNoOwner: string
  nsNextMilestone: string
  nsNoMilestone: string
  nsDayInStep: string
  nsStepsDone: string
  nsChoose: string
  nsChange: string
  nsChangeClears: string
  nsUpdate: string
  nsSuggest: string
  nsHealthOnTrack: string
  nsHealthAtRisk: string
  nsHealthBlocked: string
  nsHealthNeedsCall: string
  nsHealthDone: string
  nsHealthParked: string
  nsTimelineSubmitted: string
  nsTimelineCleared: string
  nsBlockedPrefix: string
  nsSuggestedBy: string
  nsAdviceTitle: string
  nsAdviceTitleRule: string
  nsAdviceLoading: string
  nsAdviceRule: string
  nsAdviceNone: string
  nsAdviceEvidence: string
  nsPickTrack: string
  nsStepsHeading: string
  nsNoSteps: string
  nsOwnerLabel: string
  nsOwnerNone: string
  nsMilestoneLabel: string
  nsMilestoneDue: string
  nsReasonLabel: string
  nsReasonRequired: string
  nsRevisitLabel: string
  nsSet: string
  nsSendSuggestion: string
  nsCancel: string
  nsSaving: string
  nsSetDone: string
  nsSetDoneNoOwner: string
  nsSuggestDone: string
  nsUpdateDone: string
  nsSaveFailed: string
  nsUpdateTitle: string
  nsStepsDoneLabel: string
  nsBlockedLabel: string
  nsBlockedReasonLabel: string
  nsClearBlock: string
  nsNoteLabel: string
  nsSaveUpdate: string
  nsHistoryTitle: string
  nsHealthLabel: string
  nsSetBy: string
  nsWhenFrom: string
  nsWhenRange: string
  nsWhenLeader: string
  nsWhenNotStarted: string
  nsHistoryEmpty: string
  nsHistorySuggested: string
  nsHistoryUpdated: string              // FIX-20: history line for "Update a step" with no move; {track} {done} {total}
  nsHistoryStepDone: string             // FIX-31: "Step done: {step}"
  nsHistoryMilestoneDated: string       // FIX-31: "Milestone set: {milestone}, {date}"
  nsHistoryConfirmed: string            // FIX-31: a same-step save with nothing recorded; {track}
  nsMeasuresTitle: string               // FIX-31: the three boxes under the Next step panel
  nsMeasuresNone: string
  nsWhyTitle: string                    // {step}
  nsWhyNone: string
  nsCameFromTitle: string
  nsCameFromStep: string                // {step} {date}
  nsCameFromCleared: string             // {date}
  nsCameFromNone: string
  nsHistoryMilestoneSet: string         // FIX-20: added to that line when the milestone changed; {milestone}
  activityReasonWritten: string         // FIX-20: activity line for the comment that is the decision's reason; {name}
  homeDecisionCenterBoardOne: string    // FIX-20: the Decision Center card line for exactly one cleared idea; {cleared} {toDecide}
  highImpactCardLabel: string           // FIX-20: home card label for the high-impact count
  kpiPipelineMany: string               // FIX-20: the line beside the big number on each home card
  kpiPipelineOne: string
  kpiDuplicatesNoun: string             // "groups of {noun}"
  kpiHighImpactMany: string
  kpiHighImpactOne: string
  kpiRmfMany: string
  kpiRmfOne: string
  recordFactRiskLevel: string           // FIX-20: header fact: the idea's level (ES2 only, with the cockpit look)
  recordFactRiskReview: string          // FIX-20: header fact: the risk framework's status
  riskLevelNotAssessed: string          // FIX-20: header fact value when the idea has no level
  approveNeedsHighImpact: string        // FIX-20: line under the buttons when Approve waits on this step (ES2 only)
  approveNeedsRmf: string
  approveNeedsFields: string
  // FIX-22: the reviewer's risk questions, new ideas on My work, and Plumb's footer. ES2 only; empty everywhere else.
  riskQTitle: string                    // block title above "Your answer" on the risk step
  riskQPii: string
  riskQDecision: string
  riskQReview: string
  riskQSourcing: string
  riskQYes: string
  riskQNo: string
  riskQSrcUs: string                    // aiModelSourcing "american_built"
  riskQSrcOpen: string                  // "open_source_us"
  riskQSrcForeign: string               // "foreign"
  riskQSrcUnknown: string               // "unknown"
  riskQDraftMark: string                // marks an answer already on the record that the reviewer has not touched
  homeNewIdeasOne: string               // "Do this first" headline; {n}
  homeNewIdeasMany: string              // {n}
  homeNewIdeasOpen: string              // link to the newest one's review screen (FIX-45)
  plumbSeeAttention: string             // Plumb's footer when a card on the page is at attention or worse
  ownIdeaLine: string                   // FIX-23: under Approve/Reject when the reviewer sent the idea; empty = no such rule
  useCaseNoun: string                   // FIX-37: "use case" by default; ES2 says "idea" on My work, Portfolio and Decision Center
  useCaseNounPlural: string             // FIX-37: "use cases" by default; ES2 "ideas"
  pipelineCardSubtitle: string          // FIX-37: line under the In pipeline tile
  rmfCardSubtitle: string               // FIX-37: line under the risk tile
  overlapReasonBoth: string             // FIX-37, ES2 only: a reason both ideas of a pair word the same way; {text}
  plumbInsideGates: string              // Plumb's all-clear tail, after "{nothingNeedsAttention}. "
  // IB-5: the investment board on /decisions. Read only where `features.investmentBoard` is on (ES2).
  ibHeadline: string
  ibSubline: string
  ibTabsLabel: string
  ibTabBoard: string
  ibTabCompare: string
  ibTabStatus: string
  ibMeasureWaiting: string
  ibMeasureRisk: string
  ibMeasureMedian: string
  ibMeasureFielded: string
  ibFilterOffice: string
  ibFilterRisk: string
  ibFilterHealth: string
  ibFilterAll: string
  ibStrip: string
  ibDaysInStep: string
  ibSuggestedBy: string
  ibShowing: string
  ibShowAll: string
  ibSampleInventory: string
  ibNoMilestone: string
  ibBoardEmpty: string
  ibRowHave: string
  ibRowHaveNone: string
  ibRowCost: string
  ibSampleCost: string
  ibNoneYet: string
  ibEyebrow: string
  ibTitle: string
  ibNoteWaiting: string
  ibNoteWaitingOne: string
  ibNoteWaitingNone: string
  ibNoteRisk: string
  ibNoteRiskOne: string
  ibNoteMedian: string
  ibNoteFielded: string
  ibNoteFieldedOne: string
  ibNoteFieldedNone: string
  ibFilterAllOffices: string
  ibFilterAny: string
  ibCompareButton: string
  ibCardDayOne: string
  ibCardInUse: string
  ibPlumbNext: string
  ibMilestoneDue: string
  ibMilestoneOverdue: string
  ibStripHold: string
  ibStripHoldLine: string
  ibStripStop: string
  ibStripStopLine: string
  ibAdvicePrefix: string
  ibAdviceMatch: string
  ibAdviceMatchOne: string
  ibAdviceWaiting: string
  ibAdviceWaitingOne: string
  ibAdviceNoneWaiting: string
  ibStatusEyebrow: string
  ibStatusTitle: string
  ibStatusClearedOne: string
  ibStatusClearedMany: string
  ibStatusOwnerOne: string
  ibStatusOwnerMany: string
  ibStatusAttnOne: string
  ibStatusAttnMany: string
  ibStatusByTrackNote: string
  ibStatusAttentionNote: string
  ibCardDay: string
  ibShowMore: string
  ibShowFewer: string
  ibRowAdvice: string
  ibAdviceAssistant: string
  ibAdviceRule: string
  ibAdviceLoading: string
  ibAdviceNone: string
  ibChooseNext: string
  ibCmpEyebrow: string
  ibCmpTitle: string
  ibCmpTitleOne: string
  ibCmpTitleNone: string
  ibCmpCorner: string
  ibCmpCleared: string
  ibCmpRowRisk: string
  ibCmpRiskUnknown: string
  ibCmpRiskHighSource: string
  ibCmpRiskHighSourceUnknown: string
  ibCmpRiskHighNoReview: string
  ibCmpRiskMediumDecision: string
  ibCmpRiskMediumData: string
  ibCmpRiskLow: string
  ibCmpRowHighImpact: string
  ibCmpYes: string
  ibCmpNo: string
  ibCmpRowPriority: string
  ibCmpRowCall: string
  ibCmpAdviceTitle: string
  ibCmpAdviceTag: string
  nsClearedOn: string
  nsClearedBy: string
  nsAdviceLead: string
  nsStepsIn: string
  nsRulePrefix: string
  nsKept: string
  ibStatusByTrack: string
  ibStatusAttention: string
  ibStatusAttentionNone: string
  ibStatusByOffice: string
  ibStatusDownload: string
  ibStatusDownloadPdf: string
  ibStatusOpenBoard: string
  // IB-6: ways in to the board. Read only where `features.investmentBoard` is on (ES2).
  homeNextStepOne: string
  homeNextStepMany: string
  homeOldestOne: string
  homeOldestMany: string
  homeOpenBoard: string
  // FIX-19: ES2 home words. Empty keeps the shared wording on every other site.
  pendingGroupsOne: string              // "Do this first" headline for one waiting overlap group; {n}
  pendingGroupsMany: string             // same for several; {n}
  inventoryRowTitle: string             // reviewer row title; {n}
  inventoryRowWhy: string               // that row's "why" column
  duplicatesFooterHint: string          // overlap-group dialog footer
  homeDecisionCenterBoard: string       // Decision Center card line with the board on; {cleared} {toDecide}
  homeDecisionCenterOpen: string        // that card's link
  rvTitle: string
  rvSeeBoard: string
  rvBody: string
  rpTitle: string
  rpToDecide: string
  rpFind: string
  rpGet: string
  rpPilot: string
  rpFielded: string
  rpAtRisk: string
  rpDecisionsMeaning: string
  msWaiting: string
  msLine: string
  msLineNoMilestone: string
  msNoOwner: string
  ibWaitingTag: string
  ibBlockedTag: string
  ibAtRiskTag: string
}

export type HeroPreviewItem = { label: string; status: "needs_work" | "ready" | "early" }

export type TenantConfig = {
  id: string
  /** MOCK-5: days to decide the portfolio report draws as the goal. Read only where `features.cockpitLook` is on. Missing means no goal dot. */
  decisionGoalDays?: number
  shortName: string          // "USPTO" | "DoW"
  // Full organization name used in wizard prose (e.g. "Align with {orgName}
  // Goals"). Bare — no leading article. Callers add "the" inline where the
  // sentence needs one (e.g. "the business case for the {orgName}").
  orgName: string
  productName: string        // wordmark, e.g. "LaunchPad"
  assistantName: string      // in-app AI assistant's name, e.g. "Scout"
  logoSubtitle: string       // under the wordmark
  // Mono micro-label under the product name in the Keystone shell sidebar
  // (RD-0, issue #201) — e.g. "AI use case governance". Optional: a tenant
  // that omits it keeps the pre-redesign LaunchPadLogo header instead.
  sidebarTagline?: string
  heroHeadline: string
  heroSubtitle: string
  // Optional hero background image (a path under public/, e.g. "/hero-dow.jpg").
  // If unset, the hero uses the tenant's theme color as a clean solid background
  // so a tenant never inherits another org's imagery.
  heroImage?: string

  // The tenant's seeded admin account, protected from demotion and deletion
  // (app/api/users/[id]/route.ts, components/admin/user-management.tsx). An
  // identity constant, never display text. Must match the admin the tenant's
  // user seed creates; compared case-insensitively (see isPrimaryAdminEmail).
  primaryAdminEmail: string

  // Example address shown as the login email input's placeholder (e.g.
  // "you@uspto.gov"), so no tenant ever shows another tenant's domain.
  loginEmailPlaceholder: string

  // FIX-21: the example in the idea title field (step 5 of the form). Missing
  // means the shared default, which names a USPTO example; ES2 sets its own.
  ideaTitlePlaceholder?: string

  // Public-inquiry address substituted for individual submitters' emails in
  // the public OMB AI use case inventory CSV (docs/omb-2025-inventory-fields.md's
  // contact_email redaction rule; see lib/ombExport.ts). Never a real person's
  // address — a monitored inbox for public inquiries about the inventory.
  publicInquiryEmail: string

  // AI / prompts
  strategicContext: string   // injected into every Scout prompt
  leadershipPriorities: string // exec-briefing framing (e.g. pendency/quality/cost)

  // Strategic alignment options
  focusAreas: FocusArea[]

  // Public landing objective columns
  landingObjectives: ObjectiveGroup[]

  // What this tenant calls its AI use case inventory. Some organizations report
  // to a published federal inventory; others maintain an internal one to the
  // same schema. The field set is identical either way — only the name differs.
  // (The OMB export's own column names are OMB's published schema and never
  // follow this — see lib/ombExport.ts.)
  inventoryLabel: string

  // Short form of `inventoryLabel`, used adjectivally where the long form
  // doesn't fit inline — "OMB reportable", "Required (OMB)", "Consolidated
  // (OMB)". Kept separate rather than derived, since the useful abbreviation
  // isn't recoverable from the long form.
  inventoryShortLabel: string

  // Heading for the reviewer governance panel's second section — the
  // high-impact minimum practices. Named for the authority that mandates them,
  // which is an OMB memo number for tenants that report to OMB's inventory and
  // a plain description for those that don't.
  minimumPracticesLabel: string

  // Filename the inventory CSV downloads as (app/api/export/omb/route.ts).
  // Explicit per tenant rather than hardcoded in the route, so an org that
  // maintains an internal inventory does not hand its people a file named for
  // another department's reporting mandate.
  inventoryFileName: string

  // Header labels for the export's two LaunchPad-added context columns.
  // Optional: omit and the export emits OMB's published names ("Agency",
  // "Bureau/Component"), which every tenant filing into OMB's public inventory
  // must keep. Deliberately NOT routed through `tierLabels` — #3 is OMB's
  // `agency_bureau` field and its name is OMB's, not the tenant's.
  inventoryColumnLabels?: { agency: string; agencyBureau: string }

  // The authority the consolidated department-level export row cites, and the
  // opt-in signal that this tenant's inventory prose is its own. Omit and that
  // row keeps OMB's wording word-for-word (bureau / bureaus / department, and
  // OMB's widely-used commercial AI category guidance). Set it and the row's
  // unit and department nouns resolve from `tierLabels` instead. See
  // lib/ombExport.ts's ombExportContext().
  inventoryAuthority?: string

  // Three illustrative rows in the landing page's Command Center preview.
  // Optional: when unset, the existing default list renders unchanged.
  heroPreviewItems?: HeroPreviewItem[]

  // Which KPI cards the dashboard strip renders, by `KpiCardData.id`. When set,
  // `buildKpiCards` returns only the cards whose id is in this list, in the
  // list's order; when unset, every card the tenant qualifies for renders, as
  // today. A card left out is not computed differently and is not removed from
  // the Action Center or the roll-up — it is only not drawn in the strip.
  dashboardKpiCardIds?: string[]

  // Org taxonomy (USPTO "business unit" -> DoW "command")
  unit: { label: string; options: UnitOption[] }

  // On-screen names for the org hierarchy tiers. The tiers themselves are
  // structural (see tenantHasBureauTier, submissions.business_unit,
  // submissions.office); these are only what a user reads. Every tenant
  // supplies its own, so no org's vocabulary leaks into another's UI.
  tierLabels: {
    department: string    // top tier, e.g. "Department"
    unit: string          // middle tier, singular, e.g. "Bureau"
    unitPlural: string    // e.g. "Bureaus"
    subUnit: string       // optional third tier, singular, e.g. "Office"
    subUnitPlural: string // e.g. "Offices"
  }

  // Submit-wizard dropdown options (issue #147). Each tenant supplies its own
  // value/label list rather than the wizard hardcoding USPTO's patent/
  // trademark taxonomy or DoW's DoD Impact Levels for every deployment — the
  // same "options live in TenantConfig, components just map over them"
  // pattern `unit.options` already established. Values are free strings
  // (not a shared union) so a tenant's list can differ from another's
  // entirely, same as `unit.options` today; existing stored submissions
  // whose value isn't in the active tenant's list still render (the raw
  // value is shown as a fallback — see step-10-review-submit.tsx's `prettify`).
  submitterRoles: SelectOption[]      // Step 1 "Role"
  affectedSystems: SelectOption[]     // Step 3 "Which process, system, or group does this affect?"
  targetAudiences: SelectOption[]     // Step 3 "Primary audience"
  dataClassifications: SelectOption[] // Step 8 "Data classification / required Impact Level"

  // Label for the admin dashboard's "OKRs / strategic priorities" tab, heading,
  // and subtitle copy (e.g. "Department of War OKRs", "OMB / Strategic Priorities").
  // Self-contained — already includes any org qualifier the tenant needs.
  okrsLabel: string

  // Governance framing shown around the AI-risk questions
  riskFramework: { label: string; description: string }

  // Feasibility & Security step copy — kept as discrete fields (rather than
  // baked into the component) so each tenant's real framework shows instead
  // of one tenant's leaking into another's.
  // Subtitle under "Data readiness & maturity".
  dataMaturityFraming: string
  // Paragraph under "Underlying AI model sourcing" explaining sourcing preference.
  modelSourcingGuidance: string
  // Name of the tenant's downstream program-tracking system that requires a
  // TRL value, if any (e.g. DoW's "Tradewinds"). Omit when no such system exists.
  trlSystemName?: string
  // Extra accreditation caveat appended after the Impact Level explanation
  // (e.g. DoW's FedRAMP-vs-SRG note). Omit when not applicable.
  srgCaveat?: string
  // Citation shown alongside the human-review question (e.g. DoW's "DoDD
  // 3000.09"). Omit when the tenant has no such citation.
  humanReviewCitation?: string

  // Theme accents (wired into UI in a later step)
  theme: { primary: string; primaryForeground: string }

  // Glossary entries this tenant words its own way, keyed by GlossaryTermKey
  // (lib/glossary.ts). Unset entries keep the shared wording.
  glossaryOverrides?: Record<string, { term?: string; definition?: string }>

  // Per-tenant wording overrides; see TenantCopy. Unset keys use the defaults.
  copy?: Partial<TenantCopy>

  // F8-1 (#353): sample program profiles for the "could they share?" comparison.
  // Read only where `features.programProfiles` is on (ES2). Missing means none.
  programProfiles?: ProgramProfile[]

  // F9-1 (#370): tools already in use, for the "Do we already have this?" check.
  // Read only where `features.alreadyHave` is on. Missing means none.
  toolsInUse?: ToolInUse[]

  // IB-2: sample IT inventory for the investment board. Read only where `features.investmentBoard` is on (ES2). Missing means none.
  itInventory?: ItInventoryItem[]

  // IB-1: replacement one-line help per next-step track. Read only where `features.investmentBoard` is on (ES2). Missing means the defaults in lib/nextSteps.ts.
  nextStepHelp?: Partial<Record<import("@/lib/nextSteps").TrackId, string>>

  // Per-tenant feature toggles
  features: Record<string, boolean>
}
