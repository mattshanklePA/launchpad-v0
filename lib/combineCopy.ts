// FIX-28 (ES2): the words of the overlap decision screens, from the approved
// mocks (Overlap-Decide, Combined-Record, Member-Record, Updates). Read only
// where the site has a combine (features.cockpitLook, ES2). No rule or law is
// named in these words. {n} and {name} are filled by the screens from real data.

export const combineCopy = {
  choiceTitle: "Your choice",
  choiceLead: "Either choice clears the hold on all {n} ideas.",
  choiceLeadTwo: "Either choice clears the hold on both ideas.",
  combineTitle: "Combine into one idea",
  combineBody: "One combined record with a lead office. The {n} ideas close and point to it.",
  separateTitle: "Keep separate and link",
  separateBody: "Each office keeps its own idea and review. Each record shows the other {others}.",
  separateBodyTwo: "Each office keeps its own idea and review. Each record shows the other idea.",
  whichLeads: "Which idea leads?",
  whichLeadsHelp: "Its office owns the combined idea.",
  suggestedLead: "Suggested: furthest along.",
  nameLabel: "Name of the combined idea",
  reasonLabel: "Why (one line, required; everyone told sees it)",
  happensTitle: "What happens when you confirm",
  toldTitle: "Who is told · {n} people",
  toldTitleOne: "Who is told · 1 person",
  toldChannel: "In Keystone, as an update on each person's My work.",
  confirmCombine: "Combine into one idea",
  confirmSeparate: "Keep separate and link",
  cancel: "Cancel",
  keptOnEveryRecord: "Who decided, when and why is kept on every record. The decision maker can undo it the same day.",
  undo: "Undo decision",
  undoCombine: "Undo the combine",
  toldAfter: "Told {n} people",
  decidedCombined: "Combined by {by} on {date}: \"{reason}\"",
  decidedSeparate: "Kept separate and linked by {by} on {date}: \"{reason}\"",
  decidedCombinedNoReason: "Combined by {by} on {date}.",
  decidedSeparateNoReason: "Kept separate and linked by {by} on {date}.",
  colLead: "Lead",
  colCombined: "Combined",
  colLinked: "Linked",
  // Combined record
  combinedEyebrow: "{office} · Combined idea · {status}",
  combinedFromTitle: "Combined from {n} ideas",
  colIdea: "Idea",
  colOffice: "Office",
  colSentBy: "Sent by",
  colStood: "Where it stood",
  colTold: "Told",
  leadMark: "· lead",
  toldYes: "Yes, {date}",
  toldNo: "No",
  theCombinedIdea: "The combined idea",
  fieldProblem: "The problem",
  fieldUsers: "Who uses it",
  fieldData: "Data",
  fieldBenefits: "Benefits",
  ownerCanEdit: "The owner can edit any line. Each line keeps the office it came from.",
  draftsTitle: "Drafts from the lead idea, to confirm",
  draftsHelp: "Copied from the {office} idea. Nothing here is answered until the reviewer confirms it.",
  draftTag: "draft",
  oneReview: "One review, by the lead office. The overlap step is done.",
  historyTitle: "History",
  // Member record
  combinedEyebrowMember: "{office} · Combined · Read only",
  memberCombinedTitle: "Combined into another idea",
  memberCombinedLine: "This idea is now part of {title}, led by {office}.",
  memberDecidedBy: "Decided by {by} on {date}: \"{reason}\"",
  memberFollow: "Follow the combined idea from now on. Its owner is {owner} ({office}). This record stays here, read only, and is counted once, inside the combined idea.",
  memberFollowNoAccess: "The combined idea now belongs to {office}. Its owner is {owner}. This record stays here, read only, and is counted once, inside the combined idea.",
  openCombined: "Open the combined idea",
  statusWord: "Status",
  statusCombined: "Combined",
  reviewWord: "Review",
  reviewClosed: "Closed. Reviewed once, in the combined idea.",
  onBoardWord: "On the board",
  onBoardOnly: "Only the combined idea",
  linkedTitle: "Linked ideas · kept separate",
  linkedLine: "{by} decided on {date} that this idea stays separate: \"{reason}\" Its review goes on as before.",
  linkedShown: "Shown on all {n} records and in each reviewer's review.",
  linkedShownTwo: "Shown on both records and in each reviewer's review.",
  linkedFlagged: "Flagged with {others} other {ideas}; kept separate on {date}",
  moreOffices: "+ {n} more {offices}",
  // Updates
  updatesTitle: "Updates",
  updatesNew: "{n} new",
} as const

export const fill = (text: string, vars: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`))

/** "both" for two, else "all three", "all four" (n is a count of two or more). */
export const allOf = (n: number, spelled: string): string => (n === 2 ? "both" : `all ${spelled}`)

export const moreOffices = (n: number): string => fill(combineCopy.moreOffices, { n, offices: n === 1 ? "office" : "offices" })
