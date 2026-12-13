// U3-1 (#493): the universal demo site's sample ideas, loaded by Reset Demo
// Data when the site id is `demo` (app/api/seed/route.ts). 40 ideas across the
// six components in lib/tenant/demo.ts, each with at least four. The work is
// what every agency has: finance, hiring and HR, buying, IT help, contact
// centers, grants and benefits.
//
// Three overlap groups, each across two or three components. `similarity()` is
// word overlap, so the members of a group share real phrases in title, problem
// and solution. Every other idea is written to stay clear of all three:
//   - summaries of documents and letters: finance, human capital, mission
//   - contact center or help desk assistant: customer experience, IT
//   - redaction for records requests: acquisition, customer experience
//
// Every date is worked out from "now" (days before the reset), never typed in.
// Every email is at agency.example, with the first names the ES2 demo script
// uses for its roles, so that script carries over. Nobody decides an idea they
// sent. The emails used are exported (demoSeedEmails) for the demo script check.

import type { FormData } from "@/lib/steps"
import { initialFormData } from "@/lib/steps"
import { type Submission } from "@/lib/submissions"
import { applyNextStepChange, type NextStep, type NextStepChange, type Person as NextStepPerson, type TrackId } from "@/lib/nextSteps"
import { demo } from "@/lib/tenant/demo"
import { tenantCopy } from "@/lib/tenant/copy"

const daysAgo = (d: number) => new Date(Date.now() - 1000 * 60 * 60 * 24 * d).toISOString()

type Person = { name: string; email: string; role: "submitter" | "reviewer" | "admin" }
const P = {
  dana: { name: "Dana Whitfield", email: "dana.whitfield@agency.example", role: "submitter" },
  alan: { name: "Alan Brooks", email: "alan.brooks@agency.example", role: "reviewer" },
  jordan: { name: "Jordan Pierce", email: "jordan.pierce@agency.example", role: "reviewer" },
  avery: { name: "Avery Lang", email: "avery.lang@agency.example", role: "admin" },
} satisfies Record<string, Person>

/** Every submitter and reviewer email the set uses, for U3-2 to check its demo script against. */
export const demoSeedEmails: string[] = Object.values(P).map((p) => p.email)

type Risk = "low" | "medium" | "high"
type Status = "submitted" | "in_review" | "needs_info" | "approved" | "rejected"

type Idea = {
  id: string
  unit: string
  office: string
  by: Person
  status: Status
  submittedDaysAgo: number
  title: string
  description: string
  coreProblem: string
  proposedSolution: string
  audience: string
  systems: string[]
  focus: string
  /** Risk level; left out on "submitted" ideas (not assessed yet). */
  risk?: Risk
  /** One plain line on why it sits at that level. */
  riskReason?: string
  /** Answers "yes" to high impact, with the answers the demo settings define. */
  highImpact?: boolean
  /** Decided ideas only. */
  decision?: { by: Person; daysAgo: number; reason: string }
}

const copy = tenantCopy(demo)
// The words come from the demo site's own settings (its risk questions), not a new sentence.
const HIGH_IMPACT_REASON = `${copy.riskQDecision} ${copy.riskQYes}.`

function riskAnswers(risk: Risk): Partial<FormData> {
  if (risk === "high") {
    return { involvesSensitiveData: "yes", aiDecisionalImpact: "yes", aiModelSourcing: "american_built", aiHumanReview: "no" }
  }
  if (risk === "medium") {
    return { involvesSensitiveData: "yes", aiDecisionalImpact: "no", aiModelSourcing: "american_built", aiHumanReview: "yes" }
  }
  return { involvesSensitiveData: "no", aiDecisionalImpact: "no", aiModelSourcing: "american_built", aiHumanReview: "yes" }
}

function build(i: Idea): Submission {
  const reviewed = i.status !== "submitted"
  const base: Record<string, unknown> = {
    ...initialFormData,
    submitterName: i.by.name,
    submitterEmail: i.by.email,
    submitterRole: i.by.role === "submitter" ? "analyst" : "manager",
    submitterOffice: i.unit,
    submitterSubOffice: i.office,
    reviewStatus: i.status,
    useCaseTitle: i.title,
    useCaseDescription: i.description,
    isWithheld: "no",
    targetAudience: i.audience,
    impactedUsersCount: "50_500",
    painPoints: i.coreProblem,
    coreProblem: i.coreProblem,
    problemDefinition: i.coreProblem,
    affectedBusinessUnits: i.systems,
    problemType: ["productivity"],
    severity: "medium",
    proposedSolution: i.proposedSolution,
    solutionSummary: i.proposedSolution,
    deliveryAudience: "internal",
    userTimeSavings: "1_5",
    costSavings: "50k_250k",
    strategicBenefit: ["operational_efficiency"],
    usptoFocusArea: [i.focus],
    implementationComplexity: "medium",
    timelineForResults: "3_6",
    routeTo: ["governance"],
    readinessScore: reviewed ? "ready" : "needs_work",
    // Stored the way the ES2 sample set stores it (not part of the shared FormData type).
    riskPlainReason: reviewed ? i.riskReason : copy.portfolioReasonUnassessed,
  }

  if (reviewed && i.risk) Object.assign(base, riskAnswers(i.risk))

  if (reviewed) {
    Object.assign(base, {
      stageOfDevelopment: i.status === "approved" ? "pilot" : "pre_deployment",
      highImpact: i.highImpact ? "high_impact" : "not_high_impact",
      securityClassification: "controlled",
      impactLevel: "cui",
      scalable: "yes",
      hasATO: i.status === "approved" ? "yes" : "",
    })
  }

  if (i.status === "approved" || i.status === "rejected") {
    const d = i.decision!
    Object.assign(base, {
      systemSource: "in_house",
      preDeploymentTesting: i.status === "approved" ? "yes" : "no",
      ongoingMonitoringPlan: i.status === "approved" ? "yes" : "no",
      bureauSignoff: {
        bureau: i.unit,
        decision: i.status,
        signedOffByName: d.by.name,
        signedOffByEmail: d.by.email,
        signedOffAt: daysAgo(d.daysAgo),
      },
      comments: [
        {
          id: `c-${i.id.replace(/^demo-/, "")}-1`,
          authorName: d.by.name,
          authorRole: d.by.role === "admin" ? "admin" : "reviewer",
          body: d.reason,
          createdAt: daysAgo(d.daysAgo),
        },
      ],
    })
  }

  return { id: i.id, submittedAt: daysAgo(i.submittedDaysAgo), formData: base as unknown as FormData }
}

// Shared sentences of the three overlap groups. Members use these nearly word
// for word and differ only in the short tail that names their own work.
const LETTERS = {
  description: "Reads long documents and incoming letters and writes a short plain summary of each one, so staff can see what a letter asks for before opening the full text.",
  coreProblem: "Staff spend hours reading long documents and incoming letters to find what each one asks for, and urgent letters wait in the pile",
  proposedSolution: "Write a short plain summary of each long document and letter, list the dates and requests it contains, and show the summary beside the full text for a person to check.",
}
const ASSISTANT = {
  description: "An assistant that suggests an answer to each caller question while the agent is on the call, using the approved answers kept for the line.",
  coreProblem: "Agents on the contact center and support lines search several pages of approved answers while a caller waits, and callers hear long pauses",
  proposedSolution: "Listen to the caller question, suggest the best approved answer with its source, and let the agent read, edit or ignore it before replying.",
}
const REDACTION = {
  description: "Finds names, addresses and account numbers in files pulled for records requests and marks them for redaction before release.",
  coreProblem: "Staff black out names, addresses and account numbers by hand in files pulled for records requests, and the backlog of records requests keeps growing",
  proposedSolution: "Find names, addresses and account numbers in each file, mark them for redaction, and let a records officer confirm every mark before release.",
}

const LOW_CHECK = "Checks and suggests only; a person makes every call."

const IDEAS: Idea[] = [
  // ─── Office of the Chief Financial Officer: seven ────────────────────────
  {
    id: "demo-ocfo-letter-summaries", unit: "ocfo", office: "financial_operations", by: P.dana, status: "in_review", submittedDaysAgo: 19,
    title: "Plain Summaries Of Long Documents And Letters For Finance Staff",
    description: LETTERS.description,
    coreProblem: `${LETTERS.coreProblem}, mostly vendor letters.`,
    proposedSolution: LETTERS.proposedSolution,
    audience: "component_staff", systems: ["program_operations"], focus: "ocfo_reporting",
    risk: "low", riskReason: "Writes a summary beside the full text; a person checks it.",
  },
  {
    id: "demo-ocfo-invoice-coding", unit: "ocfo", office: "financial_operations", by: P.dana, status: "approved", submittedDaysAgo: 52,
    title: "Accounting Code Suggestions For Invoice Lines",
    description: "Suggests the accounting code for each invoice line from the line text and how similar lines were coded before.",
    coreProblem: "Clerks look up the right accounting code for every invoice line, and wrong codes are found weeks later at month end.",
    proposedSolution: "Suggest a code for each invoice line with the earlier lines it matched, and let the clerk accept or change it before posting.",
    audience: "component_staff", systems: ["program_operations"], focus: "ocfo_controls",
    risk: "low", riskReason: LOW_CHECK,
    decision: { by: P.alan, daysAgo: 30, reason: "Approved. The clerk accepts or changes every suggestion, and the earlier lines it matched are shown beside it." },
  },
  {
    id: "demo-ocfo-budget-variance-notes", unit: "ocfo", office: "budget_formulation", by: P.dana, status: "in_review", submittedDaysAgo: 12,
    title: "Plain Notes On Monthly Budget Changes",
    description: "Lists the largest month over month changes in each office's spending and the likely cause of each, for the budget analyst to review.",
    coreProblem: "Analysts compare spending tables by eye each month to explain a change, and the explanation reaches managers after the next month starts.",
    proposedSolution: "Find the biggest changes in spending for each office, suggest a cause from the posted entries, and hand the list to the analyst to confirm.",
    audience: "component_staff", systems: ["program_operations"], focus: "ocfo_budget",
    risk: "low", riskReason: "Lists changes for an analyst to explain; no decisions about people.",
  },
  {
    id: "demo-ocfo-improper-payment-screen", unit: "ocfo", office: "financial_operations", by: P.dana, status: "rejected", submittedDaysAgo: 44,
    title: "Automatic Hold On Payments That Look Improper",
    description: "Scores every outgoing payment and holds the ones that look improper, with no one confirming the hold.",
    coreProblem: "Improper payments are found after they go out, and recovering the money takes months.",
    proposedSolution: "Score each payment as it is released and place a hold on the highest scores straight away, with the payee told only that a hold exists.",
    audience: "component_staff", systems: ["program_operations"], focus: "ocfo_controls",
    risk: "high", riskReason: HIGH_IMPACT_REASON, highImpact: true, // U2.3: CEO wording pass
    decision: { by: P.jordan, daysAgo: 28, reason: "Not approved as written. A payee could be held up with no person looking at the case. Resubmit as a ranked list that an analyst confirms before any hold." },
  },
  {
    id: "demo-ocfo-audit-sample-selection", unit: "ocfo", office: "audit_readiness", by: P.dana, status: "submitted", submittedDaysAgo: 6,
    title: "Smarter Sample Selection For Internal Audit Tests",
    description: "Picks the transactions most worth testing during an audit, instead of a plain random sample.",
    coreProblem: "Audit teams test random samples, so unusual transactions are missed unless they happen to be drawn.",
    proposedSolution: "Rank transactions by how unusual they are against their own history and offer the top of the list to the audit team as the sample.",
    audience: "supervisor", systems: ["program_operations"], focus: "ocfo_controls",
  },
  {
    id: "demo-ocfo-travel-voucher-check", unit: "ocfo", office: "financial_operations", by: P.dana, status: "submitted", submittedDaysAgo: 2,
    title: "Travel Voucher Error Check Before Payment",
    description: "Looks for missing receipts, wrong rates and date gaps on a travel voucher before it is sent for payment.",
    coreProblem: "Travel vouchers bounce back several times for missing receipts or wrong per diem rates, and travelers wait weeks to be repaid.",
    proposedSolution: "Check each voucher against the rate table and the receipts attached, and tell the traveler what to fix before they submit it.",
    audience: "component_staff", systems: ["program_operations"], focus: "ocfo_reporting",
  },
  {
    id: "demo-ocfo-accrual-forecast", unit: "ocfo", office: "budget_formulation", by: P.dana, status: "needs_info", submittedDaysAgo: 23,
    title: "Year End Accrual Estimates From Past Closings",
    description: "Estimates what each office should accrue at year end from the last three closings and open orders.",
    coreProblem: "Accrual estimates are rebuilt by hand every September, and the numbers change several times before the books close.",
    proposedSolution: "Estimate each office's accrual from past closings and open orders, show the range, and have the budget analyst set the final figure.",
    audience: "supervisor", systems: ["program_operations"], focus: "ocfo_reporting",
    risk: "medium", riskReason: "Uses financial detail for each office; the analyst sets every figure.",
  },

  // ─── Human Capital: seven ────────────────────────────────────────────────
  {
    id: "demo-hc-letter-summaries", unit: "hc", office: "employee_services", by: P.dana, status: "submitted", submittedDaysAgo: 5,
    title: "Plain Summaries Of Long Documents And Letters For Employee Services",
    description: LETTERS.description,
    coreProblem: `${LETTERS.coreProblem}, mostly employee letters.`,
    proposedSolution: LETTERS.proposedSolution,
    audience: "component_staff", systems: ["program_operations"], focus: "hc_hr_service",
  },
  {
    id: "demo-hc-applicant-ranking", unit: "hc", office: "talent_acquisition", by: P.dana, status: "rejected", submittedDaysAgo: 41,
    title: "Automatic Ranking Of Job Applicants",
    description: "Scores each applicant's resume and removes the lowest scores from the list that hiring managers see.",
    coreProblem: "Popular vacancies draw hundreds of resumes, and hiring managers cannot read them all before good candidates take other jobs.",
    proposedSolution: "Score every resume against the posted duties and show managers only the top group, with no recruiter reading the ones that were left out.",
    audience: "supervisor", systems: ["program_operations"], focus: "hc_hiring",
    risk: "high", riskReason: HIGH_IMPACT_REASON, highImpact: true, // U2.3: CEO wording pass
    decision: { by: P.jordan, daysAgo: 22, reason: "Not approved. Applicants could be left out with no person reading their resume and no way to ask for a second look. Resubmit as a checklist the recruiter confirms." },
  },
  {
    id: "demo-hc-job-posting-clarity", unit: "hc", office: "talent_acquisition", by: P.dana, status: "approved", submittedDaysAgo: 47,
    title: "Clarity Check For Job Announcements",
    description: "Flags jargon, long sentences and missing pay details in a job announcement before it is posted.",
    coreProblem: "Job announcements are full of jargon, and qualified people skip them because they cannot tell what the job is.",
    proposedSolution: "Highlight confusing terms and missing details in each announcement and suggest plainer wording for the recruiter to accept or ignore.",
    audience: "component_staff", systems: ["program_operations"], focus: "hc_hiring",
    risk: "low", riskReason: LOW_CHECK,
    decision: { by: P.alan, daysAgo: 33, reason: "Approved. It only suggests wording and the recruiter decides what is posted. No applicant data is used." },
  },
  {
    id: "demo-hc-onboarding-reminders", unit: "hc", office: "talent_acquisition", by: P.dana, status: "approved", submittedDaysAgo: 38,
    title: "Onboarding Task Reminders For New Employees",
    description: "Reminds new employees and their supervisors of the forms and accounts still open in the first thirty days.",
    coreProblem: "New employees wait days for accounts and badges because nobody notices which onboarding steps are still open.",
    proposedSolution: "Track the open onboarding steps for each new employee and send a short reminder to the person who owns the next step.",
    audience: "supervisor", systems: ["program_operations"], focus: "hc_hiring",
    risk: "low", riskReason: "Sends reminders only; it decides nothing about a person.",
    decision: { by: P.avery, daysAgo: 20, reason: "Approved. Reminders go to staff who already own each step, and no new personal data is collected." },
  },
  {
    id: "demo-hc-course-matching", unit: "hc", office: "learning_development", by: P.dana, status: "in_review", submittedDaysAgo: 15,
    title: "Course Suggestions Matched To Career Goals",
    description: "Suggests training courses that fit the skills an employee says they want to build.",
    coreProblem: "Employees scroll through the course catalog without knowing which classes fit their goals, so many sign up for a class that does not help them.",
    proposedSolution: "Match the goals an employee enters to the catalog and suggest a short list of courses, for the employee and supervisor to talk over.",
    audience: "component_staff", systems: ["program_operations"], focus: "hc_workforce",
    risk: "low", riskReason: "Suggests courses; the employee and supervisor choose.",
  },
  {
    id: "demo-hc-retirement-worksheet-check", unit: "hc", office: "employee_services", by: P.dana, status: "in_review", submittedDaysAgo: 9,
    title: "Retirement Worksheet Error Check",
    description: "Compares a retirement worksheet to the service history on file and lists mismatched dates for the specialist.",
    coreProblem: "Retirement worksheets have date mismatches that are found only at final review, which delays the first payment for the retiree.",
    proposedSolution: "Compare each worksheet to the service history and list mismatched dates and missing periods for the specialist to correct.",
    audience: "component_staff", systems: ["program_operations"], focus: "hc_hr_service",
    risk: "medium", riskReason: "Reads personnel records; the specialist corrects every item.",
  },
  {
    id: "demo-hc-leave-balance-errors", unit: "hc", office: "employee_services", by: P.dana, status: "submitted", submittedDaysAgo: 3,
    title: "Early Warning On Leave Balance Mistakes",
    description: "Finds leave balances that jump or drop in a way that suggests a keying error.",
    coreProblem: "Leave balance mistakes are caught only when an employee complains, sometimes a year after the entry was made.",
    proposedSolution: "Watch each pay period for balances that change more than normal and send the timekeeper a short list to check.",
    audience: "component_staff", systems: ["program_operations"], focus: "hc_hr_service",
  },

  // ─── Acquisition: six ────────────────────────────────────────────────────
  {
    id: "demo-acq-records-redaction", unit: "acq", office: "contracting_operations", by: P.alan, status: "in_review", submittedDaysAgo: 17,
    title: "Redaction Of Personal Details In Records Requests For Contract Files",
    description: REDACTION.description,
    coreProblem: `${REDACTION.coreProblem}, mostly contract files.`,
    proposedSolution: REDACTION.proposedSolution,
    audience: "component_staff", systems: ["program_operations"], focus: "acq_contract_oversight",
    risk: "medium", riskReason: "Reads files with personal details; a records officer confirms every mark.",
  },
  {
    id: "demo-acq-market-research-scan", unit: "acq", office: "strategic_sourcing", by: P.alan, status: "approved", submittedDaysAgo: 55,
    title: "Market Research Scan For New Purchases",
    description: "Pulls public product pages and past awards into a one page picture of who sells what a buyer needs.",
    coreProblem: "Buyers spend a week gathering sellers and prices before they can write a purchase plan, and the picture is out of date by award.",
    proposedSolution: "Gather public product pages and past award prices for the item described, group the sellers found, and give the buyer one page with links to check.",
    audience: "component_staff", systems: ["program_operations"], focus: "acq_market_research",
    risk: "low", riskReason: "Uses public pages only; the buyer checks every link.",
    decision: { by: P.jordan, daysAgo: 35, reason: "Approved. Only public sources are used, each statement links to its source, and the buyer decides what goes into the plan." },
  },
  {
    id: "demo-acq-clause-completeness", unit: "acq", office: "acquisition_policy", by: P.alan, status: "approved", submittedDaysAgo: 49,
    title: "Missing Clause Check Before Contract Signing",
    description: "Compares a contract to the clause list for its type and lists the clauses that are missing.",
    coreProblem: "Contracts reach signing with a required clause missing, which means a change order and a delay of days.",
    proposedSolution: "Compare each contract to the clause list for its type and show the contracting officer what is missing before signing.",
    audience: "component_staff", systems: ["program_operations"], focus: "acq_cycle_time",
    risk: "low", riskReason: LOW_CHECK,
    decision: { by: P.avery, daysAgo: 29, reason: "Approved. The check lists what is missing and the contracting officer decides every clause." },
  },
  {
    id: "demo-acq-vendor-delivery-flags", unit: "acq", office: "contracting_operations", by: P.alan, status: "needs_info", submittedDaysAgo: 26,
    title: "Late Delivery Flags For Open Orders",
    description: "Flags open orders whose shipping updates suggest they will arrive late.",
    coreProblem: "Program offices learn that an order is late only when the date has passed, so they cannot plan around it.",
    proposedSolution: "Read the shipping updates on each open order, flag the ones likely to slip, and notify the contract administrator.",
    audience: "component_staff", systems: ["program_operations"], focus: "acq_contract_oversight",
    risk: "medium", riskReason: "Reads seller messages; the administrator decides what to do.",
  },
  {
    id: "demo-acq-sole-source-review", unit: "acq", office: "acquisition_policy", by: P.alan, status: "submitted", submittedDaysAgo: 8,
    title: "Reading Aid For Sole Source Justifications",
    description: "Highlights which required points a sole source justification covers and which it leaves out.",
    coreProblem: "Reviewers read each sole source justification from the top to find out whether every required point is covered.",
    proposedSolution: "Mark each required point as covered or missing, with the passage that covers it, so the reviewer starts with the gaps.",
    audience: "supervisor", systems: ["program_operations"], focus: "acq_cycle_time",
  },
  {
    id: "demo-acq-proposal-scoring", unit: "acq", office: "contracting_operations", by: P.alan, status: "rejected", submittedDaysAgo: 46,
    title: "Automatic Scoring Of Bids To Pick The Winner",
    description: "Scores every bid and names the winner without an evaluation panel reading the bids.",
    coreProblem: "Evaluation panels need weeks to read every bid, and awards slip past the date the program needs them.",
    proposedSolution: "Score each bid against the stated factors and name the highest score as the winner, with the panel only told the result.",
    audience: "supervisor", systems: ["program_operations"], focus: "acq_cycle_time",
    risk: "high", riskReason: HIGH_IMPACT_REASON, highImpact: true, // U2.3: CEO wording pass
    decision: { by: P.jordan, daysAgo: 31, reason: "Not approved. A seller could lose an award with no person reading the bid. Resubmit as a reading aid for the panel, which still scores every bid." },
  },

  // ─── Office of the Chief Information Officer: seven ──────────────────────
  {
    id: "demo-ocio-help-desk-assistant", unit: "ocio", office: "enterprise_architecture", by: P.alan, status: "in_review", submittedDaysAgo: 14,
    title: "Help Desk Assistant For Caller Questions",
    description: ASSISTANT.description,
    coreProblem: `${ASSISTANT.coreProblem}, mostly password and access calls.`,
    proposedSolution: ASSISTANT.proposedSolution,
    audience: "component_staff", systems: ["it_systems"], focus: "ocio_modernize",
    risk: "medium", riskReason: "Hears caller details; the agent reads and sends every answer.",
  },
  {
    id: "demo-ocio-legacy-code-inventory", unit: "ocio", office: "enterprise_architecture", by: P.alan, status: "approved", submittedDaysAgo: 58,
    title: "Map Of Old Programs And What Depends On Them",
    description: "Reads old programs and lists what each one calls, so owners can plan which to retire first.",
    coreProblem: "Nobody knows which old programs still feed other systems, so retiring one risks breaking something unseen.",
    proposedSolution: "Read the old program sources, list the systems each one calls and is called by, and give owners a map to confirm.",
    audience: "developer", systems: ["it_systems"], focus: "ocio_modernize",
    risk: "low", riskReason: "Reads program sources only; no personal data, owners confirm the map.",
    decision: { by: P.jordan, daysAgo: 36, reason: "Approved. The map is read only and owners confirm each link before anything is retired." },
  },
  {
    id: "demo-ocio-alert-grouping", unit: "ocio", office: "cybersecurity", by: P.alan, status: "approved", submittedDaysAgo: 43,
    title: "Grouping Of Repeated Security Alerts",
    description: "Groups alerts that come from one cause into a single item for the analyst.",
    coreProblem: "Analysts see hundreds of repeated security alerts a day from a few causes, and real problems hide in the noise.",
    proposedSolution: "Group alerts with the same source and pattern into one item with a count, and keep every original alert one click away.",
    audience: "developer", systems: ["it_systems"], focus: "ocio_cyber",
    risk: "low", riskReason: "Groups alerts for an analyst; every original stays available.",
    decision: { by: P.avery, daysAgo: 24, reason: "Approved. Nothing is dropped, only grouped, and the analyst can open any original alert." },
  },
  {
    id: "demo-ocio-data-tagging", unit: "ocio", office: "data_management", by: P.alan, status: "in_review", submittedDaysAgo: 21,
    title: "Suggested Tags For Data Sets In The Catalog",
    description: "Suggests subject tags and a plain description for each data set listed in the catalog.",
    coreProblem: "Most data sets in the catalog have no tags, so staff cannot find data that already exists and ask for it again.",
    proposedSolution: "Read each data set's column names and sample values, suggest tags and a plain description, and ask the data steward to confirm.",
    audience: "component_staff", systems: ["it_systems"], focus: "ocio_data",
    risk: "low", riskReason: "Suggests tags; the data steward confirms each one.",
  },
  {
    id: "demo-ocio-access-request-denial", unit: "ocio", office: "cybersecurity", by: P.alan, status: "rejected", submittedDaysAgo: 40,
    title: "Automatic Denial Of Risky Access Requests",
    description: "Scores each employee's request for system access and denies the ones that look risky without a person reading them.",
    coreProblem: "Access requests wait in a queue for days, and managers approve most of them without reading the details.",
    proposedSolution: "Score each request from the employee's job and past requests and deny the high scores right away, with a short notice to the employee.",
    audience: "component_staff", systems: ["it_systems"], focus: "ocio_cyber",
    risk: "high", riskReason: HIGH_IMPACT_REASON, highImpact: true, // U2.3: CEO wording pass
    decision: { by: P.avery, daysAgo: 19, reason: "Not approved. An employee could be denied access to do their job with no person looking and no way to appeal. Resubmit as a score the access owner reads." },
  },
  {
    id: "demo-ocio-license-reclaim", unit: "ocio", office: "enterprise_architecture", by: P.alan, status: "submitted", submittedDaysAgo: 7,
    title: "Unused Software Seats To Reclaim At Renewal",
    description: "Lists software seats nobody has used in ninety days so owners can release them before renewal.",
    coreProblem: "Seats stay assigned to people who left or never used them, and the agency pays for them again each renewal.",
    proposedSolution: "Match seat assignments to sign in dates, list the idle seats by owner, and send each owner the list before renewal.",
    audience: "component_staff", systems: ["it_systems"], focus: "ocio_modernize",
  },
  {
    id: "demo-ocio-outage-patterns", unit: "ocio", office: "enterprise_architecture", by: P.alan, status: "submitted", submittedDaysAgo: 1,
    title: "Patterns In Past System Outages",
    description: "Reads past outage write ups and groups them by shared cause for the engineering leads.",
    coreProblem: "Outage write ups sit in separate folders, so the same weak point causes trouble again and again without being noticed.",
    proposedSolution: "Read the write ups, group them by shared cause, and give the leads a short list of the weak points seen most often.",
    audience: "developer", systems: ["it_systems"], focus: "ocio_modernize",
  },

  // ─── Customer Experience and Contact Centers: seven ──────────────────────
  {
    id: "demo-cx-contact-center-assistant", unit: "cx", office: "contact_center_operations", by: P.jordan, status: "in_review", submittedDaysAgo: 16,
    title: "Contact Center Assistant For Caller Questions",
    description: ASSISTANT.description,
    coreProblem: `${ASSISTANT.coreProblem}, mostly benefit and status calls.`,
    proposedSolution: ASSISTANT.proposedSolution,
    audience: "applicant", systems: ["program_operations"], focus: "cx_contact_quality",
    risk: "medium", riskReason: "Hears caller details; the agent reads and sends every answer.",
  },
  {
    id: "demo-cx-records-redaction", unit: "cx", office: "digital_services", by: P.jordan, status: "submitted", submittedDaysAgo: 4,
    title: "Redaction Of Personal Details In Records Requests For Call Notes",
    description: REDACTION.description,
    coreProblem: `${REDACTION.coreProblem}, mostly call notes.`,
    proposedSolution: REDACTION.proposedSolution,
    audience: "component_staff", systems: ["program_operations"], focus: "cx_contact_quality",
  },
  {
    id: "demo-cx-call-reason-trends", unit: "cx", office: "contact_center_operations", by: P.jordan, status: "approved", submittedDaysAgo: 50,
    title: "Weekly Trends In Why People Call",
    description: "Groups the reasons agents record for each call and shows which reasons are growing week to week.",
    coreProblem: "Agents pick from a long list of call reasons, so the weekly report is too vague to show what is driving new calls.",
    proposedSolution: "Read the notes agents type, group them into plain reasons, and show supervisors which reasons grew since last week.",
    audience: "supervisor", systems: ["program_operations"], focus: "cx_contact_quality",
    risk: "low", riskReason: "Counts reasons for supervisors; no decisions about callers.",
    decision: { by: P.alan, daysAgo: 27, reason: "Approved. The trends are counts only, caller names are removed first, and supervisors use them to plan staffing." },
  },
  {
    id: "demo-cx-web-form-failures", unit: "cx", office: "digital_services", by: P.jordan, status: "submitted", submittedDaysAgo: 9,
    title: "Finding Public Web Forms That Fail People",
    description: "Finds the questions on public web forms where many visitors give up or get an error.",
    coreProblem: "Visitors abandon online forms and then call the agency, and nobody knows which question caused it.",
    proposedSolution: "Study where visitors stop or see an error on each form, rank the trouble spots, and give the web team a fix list.",
    audience: "applicant", systems: ["it_systems"], focus: "cx_self_service",
  },
  {
    id: "demo-cx-plain-language-notices", unit: "cx", office: "digital_services", by: P.jordan, status: "in_review", submittedDaysAgo: 11,
    title: "Reading Level Check For Public Notices",
    description: "Scores public notices for reading level and suggests simpler wording for the content owner.",
    coreProblem: "Public notices are written at a level many readers find hard, and people phone to ask what a notice means.",
    proposedSolution: "Score each notice for reading level, point to the hardest sentences, and suggest simpler wording for the content owner to use or skip.",
    audience: "applicant", systems: ["program_operations"], focus: "cx_accessibility",
    risk: "low", riskReason: "Suggests wording for a content owner; nothing is sent on its own.",
  },
  {
    id: "demo-cx-alt-text", unit: "cx", office: "digital_services", by: P.jordan, status: "approved", submittedDaysAgo: 45,
    title: "Picture Descriptions For Screen Reader Users",
    description: "Suggests a short description for each picture on a public page so screen reader users know what it shows.",
    coreProblem: "Many pictures on public pages have no description, so people using screen readers miss what the page shows.",
    proposedSolution: "Suggest a short description for each picture without one, and have the page owner approve it before the page goes live.",
    audience: "applicant", systems: ["it_systems"], focus: "cx_accessibility",
    risk: "low", riskReason: "Suggests descriptions; the page owner approves each one.",
    decision: { by: P.avery, daysAgo: 25, reason: "Approved. The page owner approves each description, and pictures of people are left for a person to describe." },
  },
  {
    id: "demo-cx-notice-translation", unit: "cx", office: "digital_services", by: P.jordan, status: "rejected", submittedDaysAgo: 37,
    title: "Instant Translation Of Public Notices Into Other Languages",
    description: "Translates each public notice into several languages and posts the translations straight away.",
    coreProblem: "Translating notices takes weeks, so readers who speak other languages get information late.",
    proposedSolution: "Translate every notice as soon as it is published and post each translation without a fluent speaker reading it first.",
    audience: "applicant", systems: ["program_operations"], focus: "cx_accessibility",
    risk: "medium", riskReason: "Public text goes out with no person checking the translation.",
    decision: { by: P.alan, daysAgo: 18, reason: "Not approved as written. A wrong translation would reach the public unchecked. Resubmit with a fluent reviewer reading each language before posting." },
  },

  // ─── Mission Programs: six ───────────────────────────────────────────────
  {
    id: "demo-mission-letter-summaries", unit: "mission", office: "program_delivery", by: P.jordan, status: "approved", submittedDaysAgo: 48,
    title: "Plain Summaries Of Long Documents And Letters For Program Delivery",
    description: LETTERS.description,
    coreProblem: `${LETTERS.coreProblem}, mostly program letters.`,
    proposedSolution: LETTERS.proposedSolution,
    audience: "program_manager", systems: ["program_operations"], focus: "mission_delivery",
    risk: "low", riskReason: "Writes a summary beside the full text; a person checks it.",
    decision: { by: P.alan, daysAgo: 26, reason: "Approved. The full text always sits beside the summary and staff check it before acting on a letter." },
  },
  {
    id: "demo-mission-grant-application-checks", unit: "mission", office: "program_delivery", by: P.jordan, status: "approved", submittedDaysAgo: 54,
    title: "Completeness Check For Grant Applications",
    description: "Lists missing attachments and blank sections in a grant application before a program officer opens it.",
    coreProblem: "Program officers open grant applications only to find missing attachments, and then spend weeks writing back to applicants.",
    proposedSolution: "Check each application for blank sections and missing attachments, and tell the applicant before they send it in.",
    audience: "applicant", systems: ["program_operations"], focus: "mission_delivery",
    risk: "low", riskReason: "Checks for missing items only; it does not score the application.",
    decision: { by: P.avery, daysAgo: 32, reason: "Approved. It checks for missing items and never scores or ranks an application. A program officer reviews every one." },
  },
  {
    id: "demo-mission-eligibility-decisions", unit: "mission", office: "program_delivery", by: P.jordan, status: "rejected", submittedDaysAgo: 42,
    title: "Automatic Eligibility Decisions For Benefit Claims",
    description: "Decides whether each benefit claim is eligible and sends the answer to the claimant with no caseworker reading it.",
    coreProblem: "Caseworkers spend most of their time on routine claims, and claimants wait months for an answer.",
    proposedSolution: "Apply the eligibility rules to each claim and send the decision directly, with a caseworker looking only at claims that are appealed.",
    audience: "applicant", systems: ["program_operations"], focus: "mission_delivery",
    risk: "high", riskReason: HIGH_IMPACT_REASON, highImpact: true, // U2.3: CEO wording pass
    decision: { by: P.alan, daysAgo: 23, reason: "Not approved as written. A claimant could be turned down with no person reading the claim. Resubmit as a checklist the caseworker confirms for every claim." },
  },
  {
    id: "demo-mission-field-visit-scheduling", unit: "mission", office: "field_operations", by: P.jordan, status: "in_review", submittedDaysAgo: 13,
    title: "Route Planning For Field Visits",
    description: "Plans the order and route of site visits for field staff so each person drives less.",
    coreProblem: "Field staff plan site visits by hand and drive back and forth across the same area in a week.",
    proposedSolution: "Group the week's site visits by area, suggest an order and route for each person, and let the supervisor change it.",
    audience: "supervisor", systems: ["program_operations"], focus: "mission_coordination",
    risk: "medium", riskReason: "Uses site addresses and staff locations; the supervisor sets the plan.",
  },
  {
    id: "demo-mission-survey-coding", unit: "mission", office: "program_evaluation", by: P.jordan, status: "submitted", submittedDaysAgo: 5,
    title: "Sorting Open Ended Survey Answers Into Themes",
    description: "Sorts the written answers on program surveys into themes and counts how often each one appears.",
    coreProblem: "Evaluators read thousands of written survey answers by hand, so findings arrive after the next budget cycle starts.",
    proposedSolution: "Sort the written answers into themes with example quotes and counts, and let the evaluator rename or merge the themes.",
    audience: "program_manager", systems: ["program_operations"], focus: "mission_evidence",
  },
  {
    id: "demo-mission-grantee-audit-ranking", unit: "mission", office: "program_evaluation", by: P.jordan, status: "in_review", submittedDaysAgo: 20,
    title: "Ranking Grantees For Site Audits",
    description: "Ranks grantees by risk so the audit team knows which sites to visit first, and drops the lowest from the audit list.",
    coreProblem: "The audit team can visit only a few grantees each year, and the ones picked are chosen by habit.",
    proposedSolution: "Rank every grantee from past reports and payment history, visit the top of the list first, and leave out the lowest from the year's audit plan.",
    audience: "program_manager", systems: ["program_operations"], focus: "mission_evidence",
    risk: "high", riskReason: HIGH_IMPACT_REASON, highImpact: true, // U2.3: CEO wording pass
  },
]

// U3-5 (#497): sample next steps for the investment board. Built the way the ES2
// set builds them: each idea's moves are replayed through applyNextStepChange
// (lib/nextSteps.ts), the same rules the server route uses, so a seeded record is
// one the route would accept. Every date is worked out from "now". Avery Lang (the
// admin) chooses each next step; owners are the demo site's own users at
// agency.example, and nobody owns an idea they sent. Eleven ideas are cleared:
// eight have a next step, an owner and a date; three still wait for one, so the
// "still waiting" state shows. Those three are left out of the plan on purpose.
const AVERY: NextStepPerson = { name: P.avery.name, email: P.avery.email }
const OWNER = {
  alan: { name: P.alan.name, email: P.alan.email },
  jordan: { name: P.jordan.name, email: P.jordan.email },
} satisfies Record<string, NextStepPerson>

type SeedMove =
  | { daysAgo: number; track: TrackId; owner: NextStepPerson; reason: string; milestone: { text: string; dueInDays: number } }
  | { daysAgo: number; note: string; stepsDone?: string[]; blockedReason?: string }

const NEXT_STEP_PLAN: Record<string, SeedMove[]> = {
  "demo-ocfo-invoice-coding": [
    { daysAgo: 18, track: "use_what_we_have", owner: OWNER.alan, reason: "An approved assistant already covers most of this.", milestone: { text: "Seats set up for the finance office", dueInDays: 10 } },
    { daysAgo: 4, note: "Tool confirmed to fit.", stepsDone: ["fits"] },
  ],
  "demo-hc-job-posting-clarity": [
    { daysAgo: 16, track: "market_research", owner: OWNER.jordan, reason: "Check what the market offers first.", milestone: { text: "Market research summary written", dueInDays: 14 } },
    { daysAgo: 3, note: "Need written in plain words.", stepsDone: ["need"] },
  ],
  "demo-acq-market-research-scan": [
    { daysAgo: 20, track: "build_in_house", owner: OWNER.jordan, reason: "Our own team can build this.", milestone: { text: "First version to the sourcing office", dueInDays: -5 } },
    { daysAgo: 9, note: "Team named and funding confirmed.", stepsDone: ["team"] },
  ],
  "demo-ocio-legacy-code-inventory": [
    { daysAgo: 19, track: "pilot", owner: OWNER.jordan, reason: "A small pilot on one system is the safest start.", milestone: { text: "Pilot group finishes the first month", dueInDays: 21 } },
    { daysAgo: 2, note: "Measures set. Waiting on repository access.", stepsDone: ["measures"], blockedReason: "Waiting on access to the code repositories." },
  ],
  "demo-ocio-alert-grouping": [
    { daysAgo: 17, track: "buy", owner: OWNER.jordan, reason: "A ready-made product fits the need.", milestone: { text: "Purchase package to the acquisition office", dueInDays: 30 } },
    { daysAgo: 5, note: "Buying path picked.", stepsDone: ["path"] },
  ],
  "demo-cx-call-reason-trends": [
    { daysAgo: 24, track: "fielded", owner: OWNER.alan, reason: "The pilot measures were met.", milestone: { text: "First quarterly report sent", dueInDays: 45 } },
    { daysAgo: 6, note: "Authorized, listed in the inventory, first report sent.", stepsDone: ["authorized", "inventory", "measures_reported"] },
  ],
  "demo-mission-letter-summaries": [
    { daysAgo: 15, track: "pilot", owner: OWNER.alan, reason: "Start with one program office.", milestone: { text: "Pilot office starts using it", dueInDays: 12 } },
    { daysAgo: 4, note: "Measures set.", stepsDone: ["measures"] },
  ],
  "demo-mission-grant-application-checks": [
    { daysAgo: 14, track: "vendor_demos", owner: OWNER.alan, reason: "Two products could fit; see them side by side.", milestone: { text: "Demos scored on the same questions", dueInDays: 9 } },
  ],
}

function withNextStep(s: Submission): Submission {
  const moves = NEXT_STEP_PLAN[s.id]
  if (!moves) return s
  const at = (days: number) => daysAgo(days)
  const dueOn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  let cur: NextStep | null = null
  const apply = (change: NextStepChange, actor: NextStepPerson, days: number) => {
    const r = applyNextStepChange(cur, change, actor, at(days))
    if (!r.ok) throw new Error(`Seed next step for ${s.id}: ${r.error}`)
    cur = r.nextStep
  }
  for (const m of moves) {
    if ("track" in m) {
      apply({ type: "set_track", track: m.track, owner: m.owner, reason: m.reason, milestone: { text: m.milestone.text, due: dueOn(m.milestone.dueInDays) } }, AVERY, m.daysAgo)
    } else {
      apply({ type: "update", note: m.note, ...(m.stepsDone ? { stepsDone: m.stepsDone } : {}), ...(m.blockedReason ? { blocked: { reason: m.blockedReason } } : {}) }, cur!.owner ?? AVERY, m.daysAgo)
    }
  }
  return { ...s, formData: { ...s.formData, nextStep: cur } as unknown as FormData }
}

export const demoSeedSubmissions: Submission[] = IDEAS.map(build).map(withNextStep)
