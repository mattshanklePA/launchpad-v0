import type { TenantConfig } from "./types"

// Universal demo site. A neutral, department-style instance that any agency can
// see itself in: Agency -> Component -> Office. It shares Commerce's structure
// (a component tier with its own focus areas, so sign-off and overlap views are
// on) but carries no real organization, person, or address. Every email uses
// the reserved domain agency.example.
//
// Deploy with NEXT_PUBLIC_TENANT=demo. Not deployed anywhere in round 1.
export const demo: TenantConfig = {
  id: "demo",
  shortName: "Agency",
  orgName: "Agency",
  productName: "Keystone",
  assistantName: "Plumb",
  logoSubtitle: "Agency AI Use Case Platform",
  sidebarTagline: "AI use case governance",
  heroHeadline: "Turn scattered AI ideas into a reportable inventory, without the annual scramble.",
  heroSubtitle:
    "Keystone is where every component submits AI use cases, catches duplicates before they're funded, and produces the inventory report in the format reviewers require. Governance built in, not bolted on.",
  primaryAdminEmail: "admin@agency.example",
  loginEmailPlaceholder: "you@agency.example",
  publicInquiryEmail: "ai-inventory@agency.example",

  // U2.3: CEO wording pass. The three rule bullets below are Commerce's lines, carried over unchanged.
  strategicContext: [
    `
The Agency governs AI across its components under the federal AI framework. Every AI idea should clearly advance the Agency's mission while meeting federal governance and reporting requirements.

**Federal AI governance (the rules every component must meet):**`,
    // U2.3: CEO wording pass (M-25-21)
    `- OMB Memorandum M-25-21, "Accelerating Federal Use of AI through Innovation, Governance, and Public Trust" (Apr 3, 2025): responsible AI use, minimum risk-management practices for high-impact AI, and the annual AI use case inventory.`,
    // U2.3: CEO wording pass (M-25-22)
    `- OMB Memorandum M-25-22 ("Driving Efficient Acquisition of AI in Government") and Executive Order 14179 ("Removing Barriers to American Leadership in AI"): prefer American-built / U.S.-hosted models and document sourcing.`,
    // U2.3: CEO wording pass (the inventory)
    `- The annual OMB AI use case inventory (companion guidance to M-25-21): every component reports its AI use cases in the prescribed fields and formats; high-impact use cases carry additional risk-management reporting.`,
    `
**Agency priorities:**
- A consistent, accountable AI governance posture across all components ("one Agency").
- Better customer and employee experience and digital service delivery.
- Rationalize duplicate efforts across components and fund the highest-impact, lowest-risk use cases.

A serious AI idea names the priority and the Agency mission it advances, states its risk posture (PII, decisional impact, model sourcing, human review), and is honest about what it does not address. Buzzwords like "modernization" or "efficiency" are not alignment.
`,
  ].join("\n"), leadershipPriorities:
    "responsible adoption, enterprise governance and reporting, and cost-effective, rationalized investment across the components",

  focusAreas: [
    { id: "innovation", label: "Accelerate responsible AI innovation", category: "Federal AI Governance" },
    { id: "governance", label: "Strengthen AI governance & risk management", category: "Federal AI Governance" },
    { id: "public_trust", label: "Build public trust (transparency, oversight)", category: "Federal AI Governance" },
    { id: "high_impact_mgmt", label: "Meet high-impact AI risk-management practices", category: "Federal AI Governance" },
    { id: "one_agency", label: "Enterprise (“one Agency”) governance & reporting", category: "Agency Priorities" },
    { id: "customer_experience", label: "Customer & employee experience / digital delivery", category: "Agency Priorities" },
    { id: "rationalization", label: "Rationalize duplicate efforts across components", category: "Agency Priorities" },
  ],

  inventoryLabel: "AI use case inventory",
  inventoryShortLabel: "Inventory",
  minimumPracticesLabel: "Minimum practices",
  inventoryFileName: "ai-use-case-inventory.csv",

  landingObjectives: [
    {
      title: "Federal AI governance",
      subtitle: "Responsible, accountable AI",
      items: [
        { title: "Accelerate responsible AI innovation", description: "Adopt AI quickly where it helps the mission, with governance built in." },
        { title: "Strengthen governance and risk management", description: "Apply minimum risk-management practices to high-impact AI use cases." },
        { title: "Build public trust", description: "Transparency, human oversight, and a reportable AI use case inventory." },
      ],
    },
    {
      title: "Agency priorities",
      subtitle: "One Agency",
      items: [
        { title: "Enterprise governance and reporting", description: "Consistent intake and roll-up across every component, ready for reporting." },
        { title: "Customer and employee experience", description: "Improve digital service delivery and accessibility." },
        { title: "Rationalize and fund the best", description: "Surface duplicate efforts across components and fund the highest-impact, lowest-risk use cases." },
      ],
    },
  ],

  tierLabels: {
    department: "Agency",
    unit: "Component",
    unitPlural: "Components",
    subUnit: "Office",
    subUnitPlural: "Offices",
  },

  unit: {
    label: "Component",
    options: [
      {
        value: "ocfo",
        label: "Office of the Chief Financial Officer",
        offices: [
          { value: "budget_formulation", label: "Budget Formulation" },
          { value: "financial_operations", label: "Financial Operations" },
          { value: "audit_readiness", label: "Audit Readiness" },
        ],
        focusAreas: [
          { id: "ocfo_budget", label: "Strengthen budget execution", category: "OCFO", description: "Improves how the budget is planned, tracked, and executed." },
          { id: "ocfo_reporting", label: "Faster, cleaner financial reporting", category: "OCFO", description: "Shortens the time to close the books and report results." },
          { id: "ocfo_controls", label: "Stronger internal controls", category: "OCFO", description: "Reduces errors and improper payments through better controls." },
        ],
      },
      {
        value: "hc",
        label: "Human Capital",
        offices: [
          { value: "talent_acquisition", label: "Talent Acquisition" },
          { value: "learning_development", label: "Learning and Development" },
          { value: "employee_services", label: "Employee Services" },
        ],
        focusAreas: [
          { id: "hc_hiring", label: "Hire and onboard faster", category: "HC", description: "Shortens the time from vacancy to a productive new employee." },
          { id: "hc_workforce", label: "Develop the workforce", category: "HC", description: "Gives employees clearer paths to build skills and grow." },
          { id: "hc_hr_service", label: "Simpler HR services", category: "HC", description: "Makes everyday HR requests quicker for employees and managers." },
        ],
      },
      {
        value: "acq",
        label: "Acquisition",
        offices: [
          { value: "contracting_operations", label: "Contracting Operations" },
          { value: "strategic_sourcing", label: "Strategic Sourcing" },
          { value: "acquisition_policy", label: "Acquisition Policy" },
        ],
        focusAreas: [
          { id: "acq_cycle_time", label: "Shorten acquisition cycle time", category: "ACQ", description: "Reduces the time from need to award." },
          { id: "acq_market_research", label: "Better market research", category: "ACQ", description: "Helps teams understand the market before they buy." },
          { id: "acq_contract_oversight", label: "Sharper contract oversight", category: "ACQ", description: "Improves tracking of contract performance and spend." },
        ],
      },
      {
        value: "ocio",
        label: "Office of the Chief Information Officer",
        offices: [
          { value: "enterprise_architecture", label: "Enterprise Architecture" },
          { value: "cybersecurity", label: "Cybersecurity" },
          { value: "data_management", label: "Data Management" },
        ],
        focusAreas: [
          { id: "ocio_modernize", label: "Modernize legacy systems", category: "OCIO", description: "Retires or replaces aging systems with sustainable ones." },
          { id: "ocio_cyber", label: "Protect systems and data", category: "OCIO", description: "Strengthens cybersecurity across the agency." },
          { id: "ocio_data", label: "Make data easier to use", category: "OCIO", description: "Improves data quality, access, and sharing." },
        ],
      },
      {
        value: "cx",
        label: "Customer Experience and Contact Centers",
        offices: [
          { value: "contact_center_operations", label: "Contact Center Operations" },
          { value: "digital_services", label: "Digital Services" },
        ],
        focusAreas: [
          { id: "cx_self_service", label: "More self-service for the public", category: "CX", description: "Lets people get answers and complete tasks without waiting." },
          { id: "cx_contact_quality", label: "Better contact center quality", category: "CX", description: "Improves how quickly and accurately inquiries are resolved." },
          { id: "cx_accessibility", label: "Accessible services for everyone", category: "CX", description: "Makes digital services usable by all, including people with disabilities." },
        ],
      },
      {
        value: "mission",
        label: "Mission Programs",
        offices: [
          { value: "program_delivery", label: "Program Delivery" },
          { value: "program_evaluation", label: "Program Evaluation" },
          { value: "field_operations", label: "Field Operations" },
        ],
        focusAreas: [
          { id: "mission_delivery", label: "Deliver programs more effectively", category: "MP", description: "Improves how mission programs reach the people they serve." },
          { id: "mission_evidence", label: "Use evidence to guide decisions", category: "MP", description: "Applies data and evaluation to program decisions." },
          { id: "mission_coordination", label: "Coordinate across programs", category: "MP", description: "Reduces overlap and gaps between mission programs." },
        ],
      },
      { value: "other", label: "Other" },
    ],
  },

  // U3-3: sample tools already in use, for "Do we already have this?". Generic words,
  // sample data only: no real product, vendor, system or AI maker. Read only where
  // `features.alreadyHave` is on. The board's own list is `itInventory`, below (U3-5).
  toolsInUse: [
    { id: "tool-invoice-coder", name: "Invoice line coding helper", office: "ocfo", since: "2026-02",
      whatItDoes: "Suggests an accounting code for each invoice line from how similar lines were coded before.",
      matchWords: ["invoice", "accounting", "code", "posting", "clerk"] },
    { id: "tool-spending-report", name: "Monthly spending report builder", office: "ocfo", since: "2025-10",
      whatItDoes: "Builds a monthly report of spending by office and lists the largest changes.",
      matchWords: ["spending", "monthly", "report", "budget", "variance"] },
    { id: "tool-course-finder", name: "Course catalog finder", office: "hc", since: "2026-03",
      whatItDoes: "Lets employees search the training catalog by topic and skill.",
      matchWords: ["course", "catalog", "training", "skills", "goals"] },
    { id: "tool-onboarding-tracker", name: "Onboarding checklist tracker", office: "hc", since: "2025-08",
      whatItDoes: "Shows which onboarding steps are still open for each new employee.",
      matchWords: ["onboarding", "checklist", "accounts", "badges", "reminders"] },
    { id: "tool-clause-library", name: "Contract clause library", office: "acq", since: "2025-12",
      whatItDoes: "Keeps approved contract clauses in one place and lists the ones a solicitation is missing.",
      matchWords: ["clause", "clauses", "solicitation", "contract", "completeness"] },
    { id: "tool-ticket-queue", name: "Help desk ticket queue", office: "ocio", since: "2025-05",
      whatItDoes: "Collects support requests and sends each one to the right team.",
      matchWords: ["ticket", "tickets", "help", "desk", "queue", "requests"] },
    { id: "tool-alert-board", name: "System alert board", office: "ocio", since: "2026-01",
      whatItDoes: "Shows system alerts in one list and marks the ones that look related.",
      matchWords: ["alert", "alerts", "outage", "system", "monitoring"] },
    { id: "tool-call-log", name: "Contact center call log", office: "cx", since: "2025-07",
      whatItDoes: "Records the reason for each call so supervisors can see what people ask about.",
      matchWords: ["call", "calls", "contact", "center", "reasons", "trends"] },
    { id: "tool-form-builder", name: "Shared web form builder", office: "cx", since: "2026-04",
      whatItDoes: "Lets any office publish a web form and see where people give up.",
      matchWords: ["web", "form", "forms", "applicants", "failures"] },
    { id: "tool-grant-intake", name: "Grant application intake portal", office: "mission", since: "2025-11",
      whatItDoes: "Takes grant applications online and lists the ones with missing pages.",
      matchWords: ["grant", "application", "applications", "missing", "eligibility"] },
  ],

  // U3-5: SAMPLE DATA. What the agency already runs that a cleared idea could build on, each
  // owned by one of the six components. Generic words only: no real product, vendor or
  // system, and no AI maker or model. Read only where `features.investmentBoard` is on.
  itInventory: [
    { id: "inv-drafting-assistant", kind: "license", name: "Document drafting assistant", office: "hc",
      whatItCovers: "Helps staff draft, rewrite and check the tone of documents, memos and routine letters.",
      detail: "100 seats free through Sep 2027",
      matchWords: ["draft", "drafting", "memo", "letter", "document", "summary", "summaries", "rewrite", "posting", "clarity"] },
    { id: "inv-search-summarize", kind: "license", name: "Search and summarize assistant", office: "ocio",
      whatItCovers: "Searches shared files and policies and writes a short summary with links to the source.",
      detail: "150 seats free through Mar 2028",
      matchWords: ["search", "summarize", "summary", "policy", "files", "notes", "inventory", "code", "scan"] },
    { id: "inv-workflow-platform", kind: "license", name: "Low-code workflow platform", office: "ocio",
      whatItCovers: "Builds forms, approvals and simple routing without writing code.",
      detail: "50 builder seats free through Dec 2027",
      matchWords: ["workflow", "form", "approval", "routing", "checklist", "reminders", "intake", "onboarding"] },
    { id: "inv-dashboard-tool", kind: "license", name: "Data dashboard tool", office: "ocfo",
      whatItCovers: "Turns tables of records into charts and lists that update on their own.",
      detail: "70 viewer seats free through Jun 2027",
      matchWords: ["dashboard", "report", "chart", "spending", "variance", "trend", "trends", "monthly", "reasons"] },
    { id: "inv-chat-assistant", kind: "ai_service", name: "Enterprise chat assistant, approved for sensitive data", office: "ocio",
      whatItCovers: "A chat assistant staff may use with sensitive internal information.",
      detail: "Approved agency-wide; no extra cost per office",
      matchWords: ["chat", "assistant", "question", "answer", "draft", "explain", "explanation", "notes", "alerts"] },
    { id: "inv-document-reader", kind: "ai_service", name: "Document reading service", office: "mission",
      whatItCovers: "Reads long files and returns a short summary and a list of open items.",
      detail: "Approved for internal use; connects to shared drives",
      matchWords: ["summarize", "summary", "letters", "applications", "attachments", "missing", "items", "grant", "documents"] },
    { id: "inv-software-vehicle", kind: "contract", name: "Existing software purchase vehicle", office: "acq",
      whatItCovers: "Can buy ready-made commercial software and subscriptions in weeks, not months.",
      detail: "Open to all components; software and subscriptions up to the vehicle ceiling",
      matchWords: ["license", "licenses", "seat", "seats", "software", "subscription", "renewal", "commercial"] },
    { id: "inv-services-task-order", kind: "contract", name: "Existing IT services task order", office: "acq",
      whatItCovers: "Can add data cleanup, migration and integration work to a contractor already on the task order.",
      detail: "Room to add work through Sep 2027",
      matchWords: ["data", "cleanup", "migration", "merge", "records", "duplicate", "consolidation", "conversion", "inventory"] },
    { id: "inv-ocio-automation-team", kind: "team", name: "Workflow automation team", office: "ocio",
      whatItCovers: "Builds workflow automation and data pipelines for other components.",
      detail: "Workflow and data skills; 2 developers free from January",
      matchWords: ["workflow", "automation", "automate", "completeness", "routing", "form", "pipeline", "data", "grouping", "alerts"] },
    { id: "inv-ocfo-analytics-team", kind: "team", name: "Finance analytics team", office: "ocfo",
      whatItCovers: "Builds reports, forecasts and dashboards from finance data.",
      detail: "Reporting and forecasting skills; waiting list of about 6 weeks",
      matchWords: ["analytics", "forecast", "report", "dashboard", "variance", "invoice", "coding", "trend", "statistics"] },
    { id: "inv-cx-form-builder", kind: "tool", name: "Shared online form builder", office: "cx",
      whatItCovers: "Collects answers from the public in a form and sends them to a shared list.",
      detail: "Open to every component; no extra seats needed",
      matchWords: ["form", "collect", "survey", "intake", "request", "feedback", "calls", "reasons", "pictures"] },
    { id: "inv-mission-grant-index", kind: "tool", name: "Shared file search index", office: "mission",
      whatItCovers: "Lets staff search across approved shared drives from one box.",
      detail: "Covers all components; new drives added on request",
      matchWords: ["search", "find", "locate", "files", "drive", "index", "lookup", "market", "research", "clause", "clauses"] },
  ],

  // U3-3: sample profiles for "Could they share one solution?". Generic words, sample
  // data. None for Customer Experience and Contact Centers on purpose: the comparison
  // shows it as "No profile yet".
  programProfiles: [
    { office: "ocfo", runsOn: "A commercial cloud environment", builtOn: "A packaged finance suite",
      mainData: "Budget and payment records", owner: "The Financial Systems team" },
    { office: "hc", runsOn: "A commercial cloud environment", builtOn: "A low-code workflow platform",
      mainData: "Employee and position records", owner: "The Human Capital Systems team" },
    { office: "acq", runsOn: "A government-managed cloud environment", builtOn: "A packaged contract writing suite",
      mainData: "Contract actions and award records", owner: "The Contracting Systems team" },
    { office: "ocio", runsOn: "An on-premises data center", builtOn: "A shared enterprise platform",
      mainData: "System, ticket and alert records", owner: "The Enterprise Platforms team" },
    { office: "mission", runsOn: "A commercial cloud environment", builtOn: "A shared enterprise platform",
      mainData: "Grant and program records", owner: "The Program Systems team" },
  ],

  submitterRoles: [
    { value: "staff_officer", label: "Operations / Staff Officer" },
    { value: "analyst", label: "Analyst" },
    { value: "manager", label: "Manager" },
    { value: "it_staff", label: "IT Staff" },
    { value: "product_owner", label: "Product Owner" },
    { value: "lead_product_owner", label: "Lead Product Owner" },
    { value: "developer", label: "Developer" },
    { value: "other", label: "Other" },
  ],

  affectedSystems: [
    { value: "program_operations", label: "Program operations" },
    { value: "it_systems", label: "IT systems" },
    { value: "cross_functional", label: "Cross-component" },
    { value: "other", label: "Other" },
  ],

  targetAudiences: [
    { value: "component_staff", label: "Component Staff / Analyst" },
    { value: "program_manager", label: "Program Manager" },
    { value: "supervisor", label: "Supervisor" },
    { value: "product_owner", label: "Product Owner" },
    { value: "lead_product_owner", label: "Lead Product Owner" },
    { value: "developer", label: "Developer" },
    { value: "applicant", label: "Public / External User" },
    { value: "other", label: "Other" },
  ],

  dataClassifications: [
    { value: "fisma_low", label: "FISMA Low" },
    { value: "fisma_moderate", label: "FISMA Moderate" },
    { value: "fisma_high", label: "FISMA High" },
  ],

  riskFramework: {
    label: "Federal AI risk management",
    description:
      "Under the federal AI framework: PII/sensitive data, decisional impact on individuals, model sourcing, mandatory human review, and high-impact AI determinations.",
  },

  okrsLabel: "Strategic Priorities",

  dataMaturityFraming:
    "Federal AI use case inventory reporting expects AI-ready data and a clear maturity story before funding follows.",
  modelSourcingGuidance:
    "Document where each model comes from and where it runs. Unknown sourcing requires additional review.",

  // Words the shared defaults would show that name a time, use a long dash or
  // name another framework body. The demo site sets its own; copy.ts is untouched (U2-2).
  copy: {
    heroCta: "See how it works",
    intakeStepDescription: "{assistant} walks a submitter through a short intake, asking the follow-up questions a reviewer would.",
    isWithheldDefaultRationale: "No FOIA-protected interest, legal restriction, or security classification identified yet. Defaults to OMB's \"No.\"",
    rmfPartialRationale: "One or more RMF functions are only partially covered. Review the flags for what's missing.",
    rmfCardSubtitle: "Federal AI risk framework gap needs attention",
    // U2.3: the new look's words, generic. Same keys ES2 sets for these switches.
    // features.sampleDataStrip
    sampleDataTag: "SAMPLE DATA",
    sampleDataNotice: "Every idea, office and number on this page is sample data for the demo.",
    // features.cockpitLook
    homeLeadLabel: "Do this first",
    homeColCount: "Count",
    homeColWhat: "What",
    homeColWhy: "Why it matters",
    homeExpandAll: "Expand all",
    homeCollapseAll: "Collapse all",
    listColNo: "No.",
    listColIdea: "Idea",
    listColStatus: "Status",
    listColStage: "Stage",
    listColLink: "Open",
    decisionDetailRmf: "RMF",
    decisionDetailRecord: "Record",
    decisionBlockTitle: "The decision",
    decisionEyebrow: "Decided",
    decisionFactDecision: "Decision",
    decisionFactBy: "Decided by",
    decisionFactDate: "Date",
    decisionFactDays: "Decided in",
    decisionFactLock: "Record",
    decisionRejectedWord: "Not approved",
    tabRecordDecided: "Review record",
    decisionLockedTag: "Locked",
    recordColStep: "Step",
    recordColAnswer: "Answer",
    recordColWho: "Who",
    recordColWhen: "When",
    overlapColLead: "Lead",
    overlapOfficeLabel: "Component", // U4-1 (#523)
    overlapOfficeNoun: "component",
    submitEyebrow: "Submit an idea · Step {step} of {count}",
    submitSentEyebrow: "Submit an idea · Sent",
    clusterColIdea: "Idea",
    clusterIntroFlagged: "were flagged as the same effort when they were sent",
    clusterAdviceLabel: "{assistant}'s advice",
    decisionClearsHold: "Clears the hold on all {count} ideas.",
    overlapIntro: "{offices} offices filed {name}. None of the {n} ideas can be approved until you make one the lead or record that they are different.",
    overlapBandTitle: "Is this one effort, or {n}?",
    overlapReadLabel: "{assistant}'s read \u00b7 advice, not a decision",
    overlapReasonsTitle: "Why these look like the same effort",
    overlapReasonProblem: "Same problem",
    overlapReasonUsers: "Same users",
    overlapReasonData: "Same data",
    overlapReasonAll: "{text}, in all {count}",
    overlapReasonNone: "Nothing written yet.",
    overlapChoiceTitle: "Your choice",
    overlapChoiceBody: "Either choice clears the hold on all {n} ideas.",
    overlapKeep: "Keep separate and link",
    overlapLead: "Make one the lead",
    overlapCompare: "Compare the full text",
    homeDecisionCenterBoardOne: "{cleared} cleared idea, {toDecide} needing a next step.",
    approveNeedsHighImpact: "Answer the high impact step first.",
    approveNeedsRmf: "Answer the risk framework step first.",
    approveNeedsFields: "Answer the inventory fields step first.",
    riskQTitle: "Risk questions",
    riskQPii: "Does it use personal or sensitive data?",
    riskQDecision: "Does the AI's output drive a decision about a person?",
    riskQReview: "Is a person required to review every output before anyone acts on it?",
    riskQSourcing: "Where was the AI model built?",
    riskQYes: "Yes",
    riskQNo: "No",
    riskQSrcUs: "Built in the U.S.",
    riskQSrcOpen: "Open source, run in the U.S.",
    riskQSrcForeign: "Built outside the U.S.",
    riskQSrcUnknown: "Not known",
    riskQDraftMark: "Not confirmed yet",
    homeNewIdeasOne: "{n} new idea to review",
    homeNewIdeasMany: "{n} new ideas to review",
    homeNewIdeasOpen: "Open the newest",
    plumbSeeAttention: "See the items marked Attention above.",
    ownIdeaLine: "You sent this idea, so another reviewer in your office decides it.",
    overlapReasonBoth: "{text}, in both",
    pendingGroupsOne: "{n} overlap group needs a decision: combine or keep separate",
    pendingGroupsMany: "{n} overlap groups need a decision: combine or keep separate",
    inventoryRowTitle: "{n} ideas to check for the AI inventory",
    inventoryRowWhy: "Decides whether each one is reported",
    duplicatesFooterHint: "Choosing either one on the group page clears it.",
    homeDecisionCenterBoard: "{cleared} cleared ideas, {toDecide} need a next step.",
    homeDecisionCenterOpen: "Open the board",
    // features.readyCheck
    readyIdeaTitle: "Your idea so far",
    readyFillTitle: "Fill this in",
    readyGuess: "{assistant}'s guess: {guess}.",
    readyUse: "Use {guess}",
    readyTypeIt: "Type it",
    readySave: "Save",
    readyBeforeTitle: "Before you send",
    readyDone: "Done",
    readyMissing: "Missing",
    readyFix: "Fix",
    readySendLabel: "Send for review",
    readySendingLabel: "Sending...",
    // features.sentPage
    sentThanks: "Thank you. Your idea is in.",
    sentTag: "Sent for review",
    sentOfficeLabel: "Office",
    sentNextLabel: "Who reviews it next",
    sentTimeLabel: "Typical time to a decision in your office",
    sentNowLabel: "What happens now",
    sentNowBody: "{assistant} reads it first and flags what a reviewer would ask. Check My work for anything a reviewer needs from you.",
    sentSee: "See your idea",
    sentAnother: "Submit another idea",
    sentNotEnough: "Not enough decisions yet",
    sentLoadFailed: "Could not load. Try again later.",
    sentToastTitle: "Sent for review",
    sentMissing: "Your idea could not be found.",
    // features.reviewerDecides
    fieldsSuggests: "{assistant} suggests:",
    fieldsUse: "Use",
    fieldsLeftEmpty: "{count} fields left empty",
    stepAdviceTag: "PLUMB ADVICE",
    stepEyebrow: "Review",
    stepOf: "Step {n} of {m}",
    decisionReadLabel: "{assistant}'s read · advice, given {date}",
    decisionReadLabelNoDate: "{assistant}'s read · advice",
    decisionMessages: "{n} messages",
    decisionMessagesOne: "1 message",
    stepRecordSaysLabel: "What the record says",
    stepRecordSaysRmfLabel: "What the risk profile says",
    stepSuggests: "Suggests:",
    stepNotSure: "Not sure about:",
    stepNoAdvice: "{assistant} has no advice on this step yet. You can still answer.",
    stepDecideApprove: "Approve",
    stepDecideAsk: "Ask for more information",
    stepDecideReasonLine: "{risk}, {impact}, {fields}.",
    stepDecideRiskLow: "Low risk",
    stepDecideRiskMedium: "Medium risk",
    stepDecideRiskHigh: "High risk",
    stepDecideImpactNot: "not high impact",
    stepDecideImpactYes: "high impact",
    stepDecideFieldsSet: "inventory fields set",
    stepDecideFieldsOpen: "inventory fields not all set",
    stageClearedLabel: "Cleared idea",
    isWithheldQuestion: "Should this AI idea be withheld from public reporting?",
    stepYourAnswer: "Your answer",
    stepNothingSelected: "Nothing is selected until you choose.",
    stepReasonLabel: "Your reason (required if you disagree with {assistant})",
    waitTitle: "{assistant} reads it before you do",
    waitReading: "{assistant} is reading this idea. Advice, not a gate.",
    waitDraftLine: "Draft the inventory fields",
    waitAdviceLine: "Write the advice",
    waitWorking: "Working",
    waitDone: "Done",
    waitNoNeedTitle: "You don't have to wait",
    waitNoNeedBody: "The submission is ready to read now, and your answer stays open. {assistant}'s read arrives as advice.",
    waitReadSubmission: "Read the submission",
    waitUnavailable: "{assistant}'s read is not available right now. You can still review and decide.",
    stepSaveGo: "Save and go to step {n}",
    stepBack: "Back to step {n}",
    stepYourReview: "Your review",
    stepDone: "Done",
    stepCurrent: "Current",
    stepToDo: "To do",
    stepSubmissionTitle: "The submission",
    stepReadFull: "Read the full submission",
    stepNeedsAttention: "Needs attention:",
    stepTitleCluster: "Are these one effort?",
    stepTitleHighImpact: "Is this high impact?",
    stepTitleRmf: "Does the risk profile hold?",
    stepTitleFields: "Are the inventory fields right?",
    stepTitleDecide: "Decide",
    stepWordCluster: "Overlap",
    stepWordHighImpact: "High impact",
    stepWordRmf: "Risk framework",
    stepWordFields: "Inventory fields",
    stepWordDecide: "Decision",
    // U3-3: "Could they share one solution?" (features.programProfiles). Same keys ES2 sets, generic words.
    profileTitle: "Could they share one solution?",
    profileContext: "from each component profile",
    profileRowRuns: "Where it runs",
    profileRowBuilt: "Built on",
    profileRowData: "Data it would use",
    profileRowOwner: "Who owns it",
    profileSame: "Same as {office}",
    profileDifferent: "Different",
    profileNone: "No profile yet.",
    profileThisOne: "this one",
    profileSample: "Sample profile data",
    profileAdd: "Add one",
    // U3-3: "Do we already have this?" (features.alreadyHave). Same keys ES2 sets, generic words.
    alreadyHaveTitle: "Something similar may already exist",
    alreadyHaveSample: "Tools shown are sample data.",
    alreadyHaveOwnedBy: "Owned by {office}",
    alreadyHaveWhatItDoes: "What it does: {sentence}",
    alreadyHaveQuestion: "What do you want to do?",
    alreadyHaveUseThat: "Use that instead. Your idea goes to the reviewer as a request to reuse it.",
    alreadyHaveDifferent: "Mine is different.",
    alreadyHaveNotSure: "Not sure. Let the reviewer decide.",
    alreadyHaveHow: "How is it different?",
    alreadyHaveRow: "You said what to do about similar work",
    alreadyHaveNone: "Nothing similar found.",
    alreadyHaveCouldNot: "Could not check for similar work. You can still send your idea.",
    alreadyHaveSectionTitle: "Similar work found at intake",
    alreadyHaveChose: "The submitter chose:",
    alreadyHaveChoseUseThat: "Use that instead",
    alreadyHaveChoseDifferent: "Mine is different",
    alreadyHaveChoseNotSure: "Not sure, let the reviewer decide",
    alreadyHaveNotChecked: "No similar work was flagged at intake",
    // U3-5: the investment board (features.investmentBoard). The board's other words are the shared ones, which are generic. Same key ES2 sets, generic words.
    plumbInsideGates: "Every idea has a next step or is waiting for one.",
  },

  // U2.3: glossary entries in generic words. The high-impact entry is a rule line and keeps the shared wording.
  glossaryOverrides: {
    ombReportability: {
      term: "AI inventory check",
      definition: "Whether this AI use case belongs in the AI use case inventory the Agency reports each year.",
    },
    coveredPartialGap: {
      definition:
        "The status of one risk step for a use case: \"Covered\" means the expected information is fully in place, \"Partial\" means some is missing, and \"Gap\" means none of it is.",
    },
    rmfAtRisk: {
      definition:
        "At least one risk step (Govern, Map, Measure, or Manage) has a gap serious enough to need attention before this use case can move forward.",
    },
    advisory: {
      definition: "This is a recommendation for a human reviewer to confirm or override. It never sets the final answer by itself.",
    },
  },

  // U3-5: one-line help per next-step track, in generic words. No marketplace and no contract vehicle is named.
  nextStepHelp: {
    buy: "Common paths for software: a contract vehicle you already have, or a new purchase through your acquisition office.",
    build_in_house: "Commercial first: if a product could meet this need, attach the market research summary.",
  },

  theme: { primary: "#2A333C", primaryForeground: "#ffffff" },
  // U2.3: the new look is on. The Commerce-only switches and the ES2-only extras stay off; an unset switch is off.
  features: {
    decisionCenter: true,
    rallyExport: false,
    scout: true,
    rmf: true,
    cockpitLook: true,
    sampleDataStrip: true,
    timeToDecision: true,
    readyCheck: true,
    sentPage: true,
    reviewerDecides: true,
    investmentBoard: true,
    alreadyHave: true,
    formFirst: false,
    portfolioReport: false,
    programProfiles: true,
    oneSendChoice: false,
    serverDraftResume: false,
    aiHubExport: false,
    departmentFinalApproval: false,
  },
}
