import type { TenantConfig } from "./types"

// Army CPE ES2 tenant — Enterprise Software and Services, the portfolio that
// delivers the Army's business systems (contract writing, training management,
// foreign military sales, logistics and finance, human resources, enterprise
// IT acquisition).
//
// A configured instance of the same product DoC runs, not a second product:
// `productName` stays "Keystone" and `assistantName` stays "Plumb".
//
// The org taxonomy here is the PROGRAM OFFICE; AT&R also declares `offices`
// (its programs), giving a third tier: Enterprise -> Program Office -> Program.
// Every `unit.option` declares its own `focusAreas`, which is what makes
// `tenantHasBureauTier()` true for this tenant — deliberately, since that gate
// turns on sign-off, cross-program rationalization, and the roll-up views the
// demo needs (see lib/rationalization.ts).
//
// NAMING RULE, throughout this file: the department is the Department of War /
// DoW, and no other abbreviation for it appears in any string here — a test in
// tenant.test.ts enforces that. Published document names and directive numbers
// keep what they were published as, which is why `humanReviewCitation` reads
// "DoDD 3000.09" and `srgCaveat` names the Cloud Computing SRG with no
// department prefix.
//
// Register in lib/tenant/index.ts:  const TENANTS = { uspto, dow, doc, es2 }.
// Deploy with NEXT_PUBLIC_TENANT=es2.
//
// The `unit.options` and `offices` VALUES below are load-bearing: the seed data
// and db/migrations/es2/0000_es2_base_schema.sql's column comments reference
// them. The five program-office labels and the five AT&R program labels are
// verbatim from the organization's own published org chart — including
// "Training and Readiness" rather than an ampersand, and the en dash in the
// FMS-ACES name. Do not restyle them.
export const es2: TenantConfig = {
  id: "es2",
  // MOCK-5: the goal the Decisions panel draws as a hollow dot (the number is the one in the approved mock).
  decisionGoalDays: 14,
  shortName: "CPE ES2",
  orgName: "Enterprise Software and Services",
  productName: "Keystone",
  assistantName: "Plumb",
  logoSubtitle: "AI Use Case Governance",
  sidebarTagline: "AI use case governance",
  heroHeadline: "Move fast on AI without losing the record.",
  heroSubtitle:
    "One front door for AI ideas across the enterprise. Capture an idea, let reviewers complete the governance record, and keep an inventory you can hand your chain of command on demand.",
  // `heroImage` deliberately unset — the hero falls back to `theme.primary` as
  // a clean solid background rather than inheriting another org's imagery.
  primaryAdminEmail: "avery.lang@es2.demo",
  loginEmailPlaceholder: "you@es2.demo",
  ideaTitlePlaceholder: "A short, specific name, like Contract File Completeness Check",
  publicInquiryEmail: "ai.inventory@es2.demo",

  strategicContext: `
Enterprise Software and Services delivers the business systems the Army runs on: contract writing, training management, foreign military sales, logistics and finance, human resources, and enterprise IT acquisition. Its stated mission is standardizing, streamlining, and sharing critical data across the Army, the Department of War, and industry partners.

Reason about every idea using the AI Hierarchy of Needs: quality, AI-ready data is the foundation, analytics sits on top of it, and Responsible AI governs the whole stack. An idea with no realistic data foundation is not yet a use case, no matter how good the concept.

Write in plain words. Never write "NLP-based", "scaffold", "off-plumb", "rationalization", or "reportability", and never present an OMB memo as binding on the Department of War: the OMB inventory field set is the standard this inventory is built to.

The Department of War's AI Strategy pushes for speed: name priority projects quickly, field capability fast, and let small accountable teams move rather than waiting on process. Speed is the goal. It does not remove the obligation to keep a defensible record of what was fielded, what data it used, and who stayed accountable for the decision.

Every AI use here must line up with the DoW AI Ethical Principles:
- Responsible: appropriate human judgment and care; people remain accountable
- Equitable: deliberate steps to minimize unintended bias
- Traceable: transparent, auditable methods, data sources, and design; for generative AI that means citations and hallucination controls
- Reliable: explicit, well-defined uses, tested for safety and security across the lifecycle
- Governable: detect and avoid unintended behavior, with the ability to disengage

Data is managed to the VAULTIS standard: visible, accessible, understandable, linked, trustworthy, interoperable, secure.

A serious idea here does six things: (1) names the program and the mission outcome it improves, and the mechanism; (2) states whether AI-ready, accessible data exists today or has to be built; (3) states its data classification and required Impact Level (unclassified to IL2, CUI to IL4 or IL5, Secret to IL6); (4) states the human-judgment posture: who decides, where a person reviews, how it can be turned off; (5) states its maturity (TRL 1-9) and a plan to mature or sustain it; (6) says plainly what it does not address.

Push back on these patterns. Vague modernization or efficiency with no named outcome. No data-readiness plan, which oversight bodies repeatedly identify as the most common reason government AI efforts fail. No human oversight. Automated decisions about people, awards, or careers with no review. No test-and-evaluation story. Value claims with no number behind them, or claims that ignore what the thing costs to sustain.

Use the submitter's own words. Never invent facts, figures, program names, or dollar amounts.
`,

  leadershipPriorities: "readiness, delivery speed, audit defensibility, and sustainment cost",

  // Enterprise-level fallback, used when no program office is selected (see
  // getFocusAreasForUnit in lib/strategicFocusAreas.ts). Each program office
  // declares its own list below and takes precedence when one is chosen.
  focusAreas: [
    { id: "dow_ai_first", label: "AI-first operations", category: "DoW AI Strategy" },
    { id: "dow_enterprise_agents", label: "Enterprise agents and GenAI access", category: "DoW AI Strategy" },
    { id: "dow_data_catalogs", label: "Federated, discoverable data", category: "DoW AI Strategy" },
    { id: "dow_deployment_velocity", label: "Deployment velocity", category: "DoW AI Strategy" },
    { id: "rai_responsible", label: "Responsible (judgment, care, accountability)", category: "DoW AI Ethical Principles" },
    { id: "rai_equitable", label: "Equitable (minimize unintended bias)", category: "DoW AI Ethical Principles" },
    { id: "rai_traceable", label: "Traceable (transparent, auditable)", category: "DoW AI Ethical Principles" },
    { id: "rai_reliable", label: "Reliable (tested for safety and security)", category: "DoW AI Ethical Principles" },
    { id: "rai_governable", label: "Governable (detect and avoid unintended behavior)", category: "DoW AI Ethical Principles" },
  ],

  // Public landing's "strategic priorities, for reference" columns — the same
  // two groups as `focusAreas` above, in the shape that section renders.
  // Internal inventory to the same field set, not a published federal one.
  inventoryLabel: "AI use case inventory",
  inventoryShortLabel: "Inventory",
  minimumPracticesLabel: "High-impact AI minimum practices",
  inventoryFileName: "es2-ai-use-case-inventory.csv",
  inventoryColumnLabels: { agency: "Organization", agencyBureau: "Program Office" },
  inventoryAuthority: "the widely-used commercial AI category rule in the Department's internal inventory guidance",

  landingObjectives: [
    {
      title: "Department of War AI Strategy",
      subtitle: "What the enterprise is being pushed toward",
      items: [
        { title: "AI-first operations", description: "Make AI the default way routine enterprise work gets done, not a side project." },
        { title: "Enterprise agents and GenAI access", description: "Put governed generative AI and agents in reach of the people doing the work." },
        { title: "Federated, discoverable data", description: "Catalog data where it lives so it can be found, trusted, and reused across programs." },
        { title: "Deployment velocity", description: "Field capability quickly with small accountable teams, without losing the record." },
      ],
    },
    {
      title: "DoW AI Ethical Principles",
      subtitle: "Responsible AI",
      items: [
        { title: "Responsible", description: "Exercise appropriate judgment and care; people remain accountable." },
        { title: "Equitable", description: "Take deliberate steps to minimize unintended bias." },
        { title: "Traceable", description: "Transparent, auditable methods, data sources, and design." },
        { title: "Reliable", description: "Explicit, well-defined uses, tested for safety and security across the lifecycle." },
        { title: "Governable", description: "Detect and avoid unintended behavior, with the ability to disengage." },
      ],
    },
  ],

  // Illustrative rows in the landing page's Command Center preview. Set here
  // because the shared default list is civilian-agency flavored ("Grant
  // application triage"); the three existing tenants leave it unset and render
  // that default unchanged.
  heroPreviewItems: [
    { label: "Contract clause recommendation", status: "needs_work" },
    { label: "Training content refresh from doctrine", status: "ready" },
    { label: "FMS case document summarization", status: "early" },
  ],

  // The KPI strip, pinned (ES2-15). The two cards the demo drills into
  // (pipeline, duplicates) plus the two that carry the governance story:
  // high-impact determination and NIST AI RMF posture. `signoff` and
  // `omb-reportable` still reach a reviewer as Action Center rows and roll-up
  // columns; `readiness` still reaches them as the decision-readiness gauge.
  dashboardKpiCardIds: ["pipeline", "duplicates", "high-impact", "rmf", "time-to-decision"],

  tierLabels: {
    department: "Enterprise",
    unit: "Program Office",
    unitPlural: "Program Offices",
    subUnit: "Program",
    subUnitPlural: "Programs",
  },

  unit: {
    label: "Program Office",
    options: [
      {
        value: "atr",
        label: "Acquisition, Training and Readiness (AT&R)",
        offices: [
          { value: "acws", label: "Army Contract Writing System (ACWS)" },
          { value: "atis", label: "Army Training Information System (ATIS)" },
          { value: "fmsaces", label: "Foreign Military Sales – Army Case Execution System (FMS-ACES)" },
          { value: "digitalmarket", label: "Digital Market" },
          // F4-1 (#224): the fifth AT&R program, added after the 19 Aug demo.
          { value: "adams", label: "Army Acquisition Talent Management System (ADAMS)" },
        ],
        focusAreas: [
          { id: "atr_contract_speed", label: "Faster, more accurate contract actions", category: "AT&R",
            description: "Reduce cycle time and rework across contract writing and administration." },
          { id: "atr_audit_readiness", label: "Audit readiness and data quality", category: "AT&R",
            description: "Keep contract, case, and training data complete and defensible under audit." },
          { id: "atr_training_currency", label: "Current, accessible training content", category: "AT&R",
            description: "Keep training products aligned to doctrine and reachable across the force." },
          { id: "atr_security_cooperation", label: "Security cooperation case execution", category: "AT&R",
            description: "Improve visibility and quality of foreign military sales case data end to end." },
          { id: "atr_acquisition_efficiency", label: "Efficient IT acquisition", category: "AT&R",
            description: "Shorten the path from a stated requirement to an awarded, sustainable capability." },
          { id: "atr_shared_data", label: "Standardized, shared enterprise data", category: "AT&R",
            description: "Standardize and share critical data across the Army, the Department of War, and industry partners." },
        ],
      },
      {
        value: "hrfm",
        label: "Human Resources & Force Management (HR-FM)",
        focusAreas: [
          { id: "hrfm_personnel_data", label: "Accurate personnel data", category: "HR-FM",
            description: "Keep soldier and civilian records complete, current, and consistent across systems." },
          { id: "hrfm_force_decisions", label: "Talent and force management decisions", category: "HR-FM",
            description: "Give assignment, retention, and readiness decisions a defensible data basis." },
          { id: "hrfm_self_service", label: "Self-service for soldiers and civilians", category: "HR-FM",
            description: "Let people resolve routine personnel actions without a service-desk round trip." },
        ],
      },
      {
        value: "logfin",
        label: "Logistics & Finance (LOG-FIN)",
        focusAreas: [
          { id: "logfin_supply_visibility", label: "Sustainment and supply visibility", category: "LOG-FIN",
            description: "See where materiel is and what it will take to sustain it, across the pipeline." },
          { id: "logfin_financial_integrity", label: "Financial data integrity", category: "LOG-FIN",
            description: "Keep financial records accurate and reconcilable across the systems that feed them." },
          { id: "logfin_audit_sustainment", label: "Audit sustainment", category: "LOG-FIN",
            description: "Hold audit findings closed and keep the supporting evidence trail intact." },
        ],
      },
      {
        value: "bts",
        label: "Business Technology Solutions (BTS)",
        focusAreas: [
          { id: "bts_modernization", label: "Enterprise application modernization", category: "BTS",
            description: "Move enterprise applications onto sustainable, supportable platforms." },
          { id: "bts_reduce_duplication", label: "Fewer duplicate systems", category: "BTS",
            description: "Consolidate overlapping applications instead of funding the same capability twice." },
          { id: "bts_experience", label: "Developer and user experience", category: "BTS",
            description: "Reduce the friction of building on, and working in, enterprise systems." },
        ],
      },
      {
        value: "cerp",
        label: "Consolidated ERP (C-ERP)",
        focusAreas: [
          { id: "cerp_consolidation", label: "ERP consolidation", category: "C-ERP",
            description: "Converge separate ERP instances onto one consolidated enterprise system." },
          { id: "cerp_auditability", label: "Financial auditability", category: "C-ERP",
            description: "Make transactions traceable end to end so financial statements stand up to audit." },
          { id: "cerp_retire_legacy", label: "Retire legacy systems", category: "C-ERP",
            description: "Decommission superseded systems once their capability has moved, and stop paying to sustain them." },
        ],
      },
    ],
  },

  // F9-1 (#370): sample tools already in use, for "Do we already have this?".
  // Generic wording only, and sample data, never a statement about a real
  // program or tool. Read only where `features.alreadyHave` is on (ES2).
  toolsInUse: [
    { id: "tool-closeout-checker", name: "Contract file closeout checker", office: "atr", program: "acws", since: "2026-06",
      whatItDoes: "Compares a contract file with the closeout checklist and lists what is missing or unsigned.",
      matchWords: ["closeout", "checklist", "missing", "unsigned", "incomplete"] },
    { id: "tool-course-catalog", name: "Course catalog and lesson finder", office: "atr", program: "atis", since: "2026-03",
      whatItDoes: "Lets staff search courses and lessons by topic and see which ones are current.",
      matchWords: ["course", "lesson", "curriculum", "catalog", "instructor"] },
    { id: "tool-roster-validator", name: "Personnel roster validator", office: "hrfm", since: "2025-11",
      whatItDoes: "Flags roster entries with a missing position, a duplicate person or a conflicting assignment.",
      matchWords: ["roster", "personnel", "position", "assignment", "billet"] },
    { id: "tool-payment-reconciler", name: "Invoice and payment reconciler", office: "logfin", since: "2026-01",
      whatItDoes: "Matches invoices to payments and obligations and lists the ones that do not agree.",
      matchWords: ["invoice", "payment", "reconcile", "ledger", "obligation"] },
    { id: "tool-requisition-tracker", name: "Requisition and shipment tracker", office: "logfin", since: "2025-09",
      whatItDoes: "Shows where each requisition stands from request to delivery.",
      matchWords: ["requisition", "shipment", "delivery", "backlog", "stock"] },
    { id: "tool-ticket-router", name: "Service ticket router", office: "bts", since: "2026-02",
      whatItDoes: "Sorts incoming support tickets by topic and sends each to the right queue.",
      matchWords: ["ticket", "incident", "queue", "helpdesk", "routing"] },
    { id: "tool-meeting-notes", name: "Meeting notes capture", office: "bts", since: "2026-04",
      whatItDoes: "Records a meeting and writes down the actions people agreed to.",
      matchWords: ["meeting", "transcript", "minutes", "recording", "attendee"] },
    { id: "tool-migration-checker", name: "Data migration reconciliation check", office: "cerp", since: "2026-05",
      whatItDoes: "Compares records before and after a move to the new system and lists the ones that changed.",
      matchWords: ["migration", "legacy", "conversion", "mapping", "cutover"] },
  ],

  // IB-2: SAMPLE DATA. What the enterprise already owns or can buy through, for
  // checking an idea ("you already own this"). Generic wording only, never a real
  // product, vendor or program. Read only where `features.investmentBoard` is on (ES2).
  itInventory: [
    { id: "inv-drafting-assistant", kind: "license", name: "Document drafting assistant",
      whatItCovers: "Helps staff draft, rewrite and check the tone of documents, memos and routine letters.",
      detail: "120 seats free through Sep 2027",
      matchWords: ["draft", "drafting", "memo", "letter", "document", "recommend", "recommendation", "clause", "requirement", "rewrite"] },
    { id: "inv-search-summarize", kind: "license", name: "Search and summarize assistant",
      whatItCovers: "Searches shared files and policies and writes a short summary with links to the source.",
      detail: "200 seats free through Mar 2028",
      matchWords: ["search", "summarize", "summary", "policy", "transcript", "meeting", "minutes", "notes", "actions"] },
    { id: "inv-workflow-platform", kind: "license", name: "Low-code workflow platform",
      whatItCovers: "Builds forms, approvals and simple routing without writing code.",
      detail: "60 builder seats free through Dec 2027",
      matchWords: ["workflow", "form", "approval", "routing", "checklist", "package", "intake"] },
    { id: "inv-dashboard-tool", kind: "license", name: "Data dashboard tool",
      whatItCovers: "Turns tables of records into charts and lists that update on their own.",
      detail: "80 viewer seats free through Jun 2027",
      matchWords: ["dashboard", "report", "chart", "forecast", "variance", "backlog", "trend", "obligation", "review"] },
    { id: "inv-chat-assistant", kind: "ai_service", name: "Enterprise chat assistant, approved for CUI",
      whatItCovers: "A chat assistant staff may use with controlled unclassified information.",
      detail: "Approved enterprise-wide; no extra cost per office",
      matchWords: ["chat", "assistant", "question", "answer", "draft", "explain", "explanation", "mismatch", "invoice", "notes"] },
    { id: "inv-document-summarizer", kind: "ai_service", name: "Document summarizer service",
      whatItCovers: "Reads long files and returns a short summary and a list of actions or open items.",
      detail: "Approved for internal use; connects to shared drives",
      matchWords: ["summarize", "summary", "transcription", "meeting", "minutes", "action", "items", "refresh", "course", "doctrine"] },
    { id: "inv-marketplace-order", kind: "contract", name: "Commercial software marketplace order",
      whatItCovers: "Can buy ready-made commercial software and subscriptions in weeks, not months.",
      detail: "Open to all offices; software and subscriptions up to the order ceiling",
      matchWords: ["license", "licenses", "seat", "seats", "software", "subscription", "right-sizing", "renewal", "commercial"] },
    { id: "inv-services-task-order", kind: "contract", name: "Existing enterprise IT services task order",
      whatItCovers: "Can add data cleanup, migration and integration work to a contractor already on the task order.",
      detail: "Room to add work through Sep 2027",
      matchWords: ["data", "cleanup", "migration", "merge", "master", "records", "duplicate", "consolidation", "conversion"] },
    { id: "inv-cso", kind: "contract", name: "Commercial Solutions Opening at the program office",
      whatItCovers: "Can buy a new commercial solution for a pilot when no existing tool fits.",
      detail: "Open call twice a year; pilots up to one year",
      matchWords: ["pilot", "prototype", "commercial", "solution", "new", "capability", "novel"] },
    { id: "inv-bts-automation-team", kind: "team", name: "Workflow automation team", office: "bts",
      whatItCovers: "Builds workflow automation and data pipelines for other offices.",
      detail: "Workflow and data skills; 2 developers free from January",
      matchWords: ["workflow", "automation", "automate", "packet", "completeness", "routing", "form", "pipeline", "data"] },
    { id: "inv-cerp-data-team", kind: "team", name: "Data quality team", office: "cerp",
      whatItCovers: "Cleans, matches and merges records before they move into a new system.",
      detail: "Data cleanup skills; 1 analyst free from February",
      matchWords: ["data", "cleanup", "quality", "records", "duplicate", "merge", "migration", "master", "triage"] },
    { id: "inv-enterprise-analytics-team", kind: "team", name: "Enterprise analytics team",
      whatItCovers: "Builds reports, forecasts and dashboards from enterprise data.",
      detail: "Reporting and forecasting skills; waiting list of about 6 weeks",
      matchWords: ["analytics", "forecast", "report", "dashboard", "variance", "obligation", "trend", "statistics"] },
    { id: "inv-shared-form-builder", kind: "tool", name: "Shared online form builder",
      whatItCovers: "Collects answers from staff in a form and sends them to a shared list.",
      detail: "Open to every office; no extra seats needed",
      matchWords: ["form", "collect", "survey", "intake", "request", "feedback"] },
    { id: "inv-shared-file-index", kind: "tool", name: "Shared file search index",
      whatItCovers: "Lets staff search across approved shared drives from one box.",
      detail: "Covers all offices; new drives added on request",
      matchWords: ["search", "find", "locate", "files", "drive", "index", "lookup"] },
  ],

  // F8-1 (#353): sample profiles for the "could they share?" comparison. Generic
  // wording only, and sample data, never a statement about a real program. None
  // for cerp on purpose: the comparison shows it as having no profile.
  programProfiles: [
    { office: "hrfm", runsOn: "A commercial cloud environment", builtOn: "A low-code workflow platform",
      mainData: "Personnel and position records", owner: "The HR-FM program office" },
    { office: "logfin", runsOn: "An on-premises data center", builtOn: "A packaged ERP suite",
      mainData: "Financial and supply transactions", owner: "The LOG-FIN program office" },
    { office: "bts", runsOn: "A commercial cloud environment", builtOn: "A shared enterprise platform",
      mainData: "Supplier and contract records", owner: "The BTS program office" },
    { office: "atr", program: "digitalmarket", runsOn: "A commercial cloud environment", builtOn: "A shared enterprise platform",
      mainData: "Vendor catalog and offer records", owner: "The Digital Market team" },
    { office: "atr", program: "acws", runsOn: "A government-managed cloud environment", builtOn: "A packaged contract writing suite",
      mainData: "Contract actions and award records", owner: "The ACWS program team" },
  ],

  submitterRoles: [
    { value: "contracting_officer", label: "Contracting Officer" },
    { value: "contract_specialist", label: "Contract Specialist" },
    { value: "training_developer", label: "Training Developer" },
    { value: "analyst", label: "Analyst" },
    { value: "program_manager", label: "Program / Product Manager" },
    { value: "product_owner", label: "Product Owner" },
    { value: "it_staff", label: "IT Staff" },
    { value: "developer", label: "Developer" },
    { value: "other", label: "Other" },
  ],

  affectedSystems: [
    { value: "contract_writing", label: "Contract writing & administration" },
    { value: "training_management", label: "Training management & delivery" },
    { value: "security_cooperation", label: "Security cooperation / FMS" },
    { value: "acquisition_marketplace", label: "IT acquisition & marketplace" },
    { value: "logistics_finance", label: "Logistics & finance" },
    { value: "human_resources", label: "Human resources" },
    { value: "it_systems", label: "Enterprise IT systems" },
    { value: "cross_functional", label: "Cross-program" },
    { value: "other", label: "Other" },
  ],

  targetAudiences: [
    { value: "contracting_officer", label: "Contracting Officer" },
    { value: "contract_specialist", label: "Contract Specialist" },
    { value: "training_developer", label: "Training Developer" },
    { value: "instructor", label: "Instructor" },
    { value: "soldier", label: "Soldier / Trainee" },
    { value: "analyst", label: "Analyst" },
    { value: "program_manager", label: "Program / Product Manager" },
    { value: "supervisor", label: "Supervisor" },
    { value: "test_evaluation", label: "Test & Evaluation" },
    { value: "industry_partner", label: "Industry Partner" },
    { value: "other", label: "Other" },
  ],

  dataClassifications: [
    { value: "unclassified", label: "Unclassified / public (IL2)" },
    { value: "cui", label: "CUI (IL4)" },
    { value: "il5", label: "CUI, higher sensitivity / NSS (IL5)" },
    { value: "il6", label: "Classified up to Secret (IL6 / SIPRNet)" },
  ],

  okrsLabel: "Strategic Priorities",

  riskFramework: {
    label: "DoW AI Ethical Principles + NIST AI RMF",
    description:
      "Responsible-AI posture: data classification and Impact Level, data readiness, model sourcing inside the accredited boundary, mandatory human judgment where decisions affect people, bias mitigation, and a test-and-evaluation plan.",
  },

  dataMaturityFraming:
    "AI-ready data is the foundation. Maturity is what turns a promising idea into something that can be funded and sustained.",
  modelSourcingGuidance:
    "American-built or U.S.-hosted models running inside an accredited boundary are preferred, with documented sourcing. Foreign or unknown sourcing needs additional review.",
  // `trlSystemName` deliberately unset — its only render site prints "A
  // required {trlSystemName} field," and there is no downstream marketplace an
  // internal submitter here files into. TRL still renders without it.
  srgCaveat: "FedRAMP authorization alone does not satisfy the Cloud Computing SRG.",
  humanReviewCitation: "Governable / DoDD 3000.09",

  // Plain words for the people who read every screen (F3-2, #269). Nothing here
  // states what a memo demands, quotes an unmeasured time, or leaves a term of
  // art unexplained. Wording for the other tenants is untouched; their strings
  // are the defaults in lib/tenant/copy.ts.
  copy: {
    reportOverlapLargestShort: "Largest: {title}, {offices} offices.",
    reportOverlapSeeGroups: "See the {n} groups",
    reportOverlapSeeGroupsOne: "See the group",
    reportOverlapGroupIdeas: "{n} ideas",
    reportOverlapPopoverLabel: "Look-alike groups",
    reportOverlapReview: "Review the {n} groups",
    reportOverlapReviewOne: "Review the group",
    reportRiskNotAssessed: "Not assessed yet",
    reportOverlapKept: "{n} kept separate",
    reportOverlapCombined: "{n} combined",
    reportOverlapNoneWaiting: "waiting",
    reportGroupReview: "Review this group",
    // MOCK-5: the report matches docs/design/cockpit/Portfolio-Report.dc.html.
    reportDecisionsLink: "Open the breakdown",
    reportDecisionsGoalCaption: "Median {days} to decide (solid) · goal {goal} (hollow)",
    reportPeriodLabel: "Period",
    reportPeriodSince: "Since 1 Sep",
    reportPeriodLast90: "Last 90 days",
    reportGroupFocus: "Focus",
    reportGroupFocusLabel: "Focus on {office}",
    reportGroupMedian: "median {days}",
    reportGroupNoDecisions: "no decisions yet",
    reportRankLabel: "Rank {n}",
    reportRankHeading: "Rank",
    reportIdeaSubmitted: "submitted {date}",
    reportIdeaInOverlap: "in an overlap group",
    reportIdeaOpen: "Show details for {title}",
    reportIdeaClose: "Hide details for {title}",
    reportExpandAll: "Expand all",
    reportCollapseAll: "Collapse all",
    reportDetailWhat: "What it does",
    reportDetailWho: "Who uses it",
    reportDetailRisk: "Why {risk} risk",
    reportDetailRiskNone: "Risk",
    reportDetailMeasure: "How success is measured",
    reportDetailMeasureNone: "Not set yet.",
    reportDetailNone: "Not written yet.",
    // The mock calls the middle level "Moderate".
    portfolioRiskMedium: "Moderate",
    reportDetailReviewer: "Reviewer",
    reportDetailNext: "Next step",
    reportDetailNextLink: "Open the full record",
    reportDataCheckMissing: "Ideas missing a measure: {titles}.",
    clusterColIdea: "Idea",
    clusterIntroFlagged: "were flagged as the same effort when they were sent",
    clusterAdviceLabel: "Plumb's advice",
    heroCta: "See how it works",
    intakeStepDescription: "{assistant} walks a submitter through a short intake, asking the follow-up questions a reviewer would.",
    featuresSubtitle: "Built for one job: the AI use case pipeline, from first idea to inventory.",
    featureInventoryDescription:
      "Every field in the {inventory} has a home in the data model, so the record is filled in as a use case is vetted rather than backfilled at year end.",
    featureExportDescription: "Generates the {inventory} export in the field set the inventory uses, no manual reformatting.",
    proofFieldSetDescription:
      "Every field in the {inventory} is mapped field-for-field, and completed by reviewers during vetting rather than demanded of submitters up front.",
    isWithheldDefaultRationale: "Defaults to No: nothing found that needs to stay out of public reporting.",
    rmfAtRiskLabel: "Risk review not done",
    pendingDecisionLabel: "Waiting on a decision: combine or keep separate",
    pendingClusterField: "Waiting on a decision: combine or keep separate",
    pendingDecisionPhrase: "waiting on a decision: combine or keep separate",
    keepSeparate: "keep separate",
    nothingNeedsAttention: "Nothing needs attention",
    inventoryCheckLabel: "Check whether it counts toward the AI inventory",
    crossRationalizationTerm: "Cross-{unit} duplicate check",
    haveEnoughOption: "I have enough, write the draft",
    reviseDraftPlaceholder: "Ask a follow-up or request a revised draft...",
    affectedUnitsPrompt: "Which program offices, systems, or groups does this affect? Tap all that apply, then Continue.",
    // NL-2 (#283): the strip under the header band.
    sampleDataTag: "SAMPLE DATA",
    sampleDataNotice: "Every idea, office and number on this page is sample data for the demo.",
    // FIX-3 (#339): Plumb's note on /report is written only when a person presses the button.
    reportNoteExplainer: "{assistant} can read this report and point out what stands out. Advice only.",
    reportNoteAsk: "Ask {assistant} for a read",
    reportNoteReading: "Reading the report",
    reportNoteAskAgain: "Ask again",
    // NL-3 (#284): My work home.
    homeLeadLabel: "Do this first",
    homeColCount: "Count",
    homeColWhat: "What",
    homeColWhy: "Why it matters",
    homeExpandAll: "Expand all",
    homeCollapseAll: "Collapse all",
    // NL-4 (#285): one-program list and drilldown dialog headings.
    listColNo: "No.",
    listColIdea: "Idea",
    listColStatus: "Status",
    listColStage: "Stage",
    listColLink: "Open",
    decisionDetailRmf: "RMF",
    decisionDetailRecord: "Record",
    // NL-7 (#288): decided record and overlap group.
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
    // F8-2 (#354): could they share one solution?
    profileTitle: "Could they share one solution?",
    profileContext: "from each program profile",
    profileRowRuns: "Where it runs",
    profileRowBuilt: "Built on",
    profileRowData: "Data it would use",
    profileRowOwner: "Who owns it",
    profileSame: "Same as {office}",
    profileDifferent: "Different",
    profileNone: "No profile yet.",
    profileThisOne: "this one",
    decisionClearsHold: "Clears the hold on all {count} ideas.",
    // NL-8 (#289): submit an idea.
    submitEyebrow: "Submit an idea · Step {step} of {count}",
    submitSentEyebrow: "Submit an idea · Sent",
    // NL-13 (#314): plain words, from the approved mocks.
    duplicatesLabel: "Same idea in more than one office",
    // FIX-19: plain home words for an executive.
    pendingGroupsOne: "{n} overlap group needs a decision: combine or keep separate",
    pendingGroupsMany: "{n} overlap groups need a decision: combine or keep separate",
    inventoryRowTitle: "{n} ideas to check for the AI inventory",
    inventoryRowWhy: "Decides whether each one is reported",
    duplicatesFooterHint: "Choosing either one on the group page clears it.",
    homeDecisionCenterBoard: "{cleared} cleared ideas, {toDecide} need a next step.",
    homeDecisionCenterBoardOne: "{cleared} cleared idea, {toDecide} needing a next step.",
    homeDecisionCenterOpen: "Open the board",
    highImpactCardLabel: "Flagged for a high-impact check",
    kpiPipelineMany: "ideas in the pipeline",
    kpiPipelineOne: "idea in the pipeline",
    kpiDuplicatesNoun: "look-alike ideas",
    kpiHighImpactMany: "ideas to check for high impact",
    kpiHighImpactOne: "idea to check for high impact",
    kpiRmfMany: "ideas still need a reviewer's risk answers",
    kpiRmfOne: "idea still needs a reviewer's risk answers",
    approveNeedsHighImpact: "Answer the high impact step first.",
    approveNeedsRmf: "Answer the risk framework step first.",
    approveNeedsFields: "Answer the inventory fields step first.",
    // FIX-22: the reviewer's risk questions, new ideas on My work, Plumb's footer.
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
    useCaseNoun: "idea",
    useCaseNounPlural: "ideas",
    pipelineCardSubtitle: "Every idea in this view",
    rmfCardSubtitle: "Risk answers still missing",
    overlapReasonBoth: "{text}, in both",
    plumbInsideGates: "Every idea is inside its gates.",
    portfolioStatusRejected: "Not approved",
    duplicatesActionLabel: "Decide",
    consolidatedColumnLabel: "Counted as one inventory entry",
    inventoryEntriesPhrase: "entries in the AI inventory",
    inventoryEntryPhrase: "entry in the AI inventory",
    inventoryCheckEyebrow: "AI inventory check",
    rmfAtRiskRationale: "Some risk steps have a gap. See what is missing.",
    rmfPartialRationale: "Some risk steps are not covered yet. See what is missing.",
    rmfOnTrackRationale: "Every risk step that applies is covered.",
    similarWordingLabel: "{count} with similar wording",
    similarWordingHint: "Other use cases whose descriptions use many of the same words. A reviewer decides if they are the same idea.",
    noOtherMessages: "No other messages",
    rvReasonHint: "If you approve or reject, this is kept as the reason.",
    submitStepLabels: "Who you are|The problem|Your solution|Constraints|Name it|Review and send",
    // F6-2 (#342): guided intake ready check.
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
    // F9-2b (#372): the similar-work panel in guided intake.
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
    // F6-3 (#343): the page after an idea is sent.
    sentThanks: "Thank you. Your idea is in.",
    sentTag: "Sent for review",
    sentOfficeLabel: "Office",
    sentNextLabel: "Who reviews it next",
    sentTimeLabel: "Typical time to a decision in your office",
    sentNowLabel: "What happens now",
    sentNowBody: "Plumb reads it first and flags what a reviewer would ask. Check My work for anything a reviewer needs from you.",
    sentSee: "See your idea",
    sentAnother: "Submit another idea",
    sentNotEnough: "Not enough decisions yet",
    sentMissing: "Your idea could not be found.",
    sentLoadFailed: "Could not load. Try again later.",
    sentToastTitle: "Sent for review",
    profileSample: "Sample profile data",
    // MOCK-4: the overlap group matches its approved mock.
    overlapIntro: "{offices} offices filed {name}. None of the {n} ideas can be approved until you make one the lead or record that they are different.",
    overlapBandTitle: "Is this one effort, or {n}?",
    overlapReadLabel: "Plumb's read \u00b7 advice, not a decision",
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
    profileAdd: "Add one",
    // F7-2 (#345): inventory fields where the reviewer decides.
    fieldsSuggests: "{assistant} suggests:",
    fieldsUse: "Use",
    fieldsLeftEmpty: "{count} fields left empty",
    // F7-3 (#346): the review step screen. ES2 only.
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
    // FIX-39: Plumb's one line on the Decide step, built from the three saved steps.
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
    // FIX-39: submitters see "idea" words only; the reviewer's inventory names stay.
    stageClearedLabel: "Cleared idea",
    isWithheldQuestion: "Should this AI idea be withheld from public reporting?",
    stepYourAnswer: "Your answer",
    stepNothingSelected: "Nothing is selected until you choose.",
    stepReasonLabel: "Your reason (required if you disagree with {assistant})",
    stepSaveGo: "Save and go to step {n}",
    stepBack: "Back to step {n}",
    stepYourReview: "Your review",
    // F7-4 (#347): the waiting state. No countdown: the app cannot keep one.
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
  },

  glossaryOverrides: {
    ombReportability: {
      term: "AI inventory check",
      definition: "Whether this AI use case belongs in the AI use case inventory the organization reports each year.",
    },
    highImpactDetermination: {
      definition:
        "High-impact: an AI use whose output is a main basis for a decision with a legal, material or significant effect on people's rights or safety. Keystone uses the federal civilian definition as its standard. It is not a Department of War rule.",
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

  theme: { primary: "#2A333C", primaryForeground: "#ffffff" }, // Keystone basalt

  // `aiHubExport` is a Commerce-specific integration. `departmentFinalApproval`
  // adds a second sign-off tier that would slow the demo. `rmf` stays on — it
  // is the strongest governance surface in the product.
  features: {
    decisionCenter: true,
    rallyExport: false,
    scout: true,
    aiHubExport: false,
    departmentFinalApproval: false,
    rmf: true,
    // F3-3 (#270): median time to decision tile + "Decided in N days" on the record. ES2 only.
    timeToDecision: true,
    // NL-1 (#282) / NL-2 (#283): new cockpit look, header band and tabs. ES2 only.
    cockpitLook: true,
    // NL-2 (#283): "SAMPLE DATA" strip under the band. ES2 only.
    sampleDataStrip: true,
    // F5-1 (#318): executive portfolio report numbers. ES2 only.
    portfolioReport: true,
    // F6-2 (#342): "Before you send" panel and "Fill this in" card in guided intake. ES2 only.
    readyCheck: true,
    // F6-3 (#343): the sent page after an idea is submitted. ES2 only.
    sentPage: true,
    // F7-1 (#344) / F7-3 (#346): the reviewer decides; the review step screen. ES2 only.
    reviewerDecides: true,
    // F8-1 (#353): program profiles for the "could they share?" comparison. ES2 only.
    programProfiles: true,
    // F9-2b (#372): "Something similar may already exist" in guided intake. ES2 only.
    alreadyHave: true,
    // FIX-12 (Matt, 1 Dec): Submit an idea opens "As a form" on every visit. Guided is one click away,
    // and "Talk to Plumb" still opens guided. A missing setting means guided first, as before.
    formFirst: true,
    // IB-1 (#398): the next step on a cleared idea (data, rules and server route; no screen yet). ES2 only.
    investmentBoard: true,
    // FIX-21: the send area has no "Route to" choice; Save as draft and Submit for Vetting are the choice. ES2 only.
    oneSendChoice: true,
    // FIX-54: My work shows Continue on the owner's own draft record; it loads the saved draft
    // into this browser and opens the form at the last step. ES2 only; a missing setting means off.
    serverDraftResume: true,
  },
  nextStepHelp: {
    buy: "Common paths for software: the Tradewinds marketplace, a Commercial Solutions Opening, or a vehicle you already have.",
    build_in_house: "Commercial first: if a product could meet this need, attach the market research summary.",
  },
}
