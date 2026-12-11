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

  strategicContext: `
The Agency governs AI across its components under the federal AI framework. Every AI idea should clearly advance the Agency's mission while meeting federal governance and reporting requirements.

**Federal AI governance (the rules every component must meet):**
- Responsible AI use, with minimum risk-management practices for high-impact AI.
- An annual AI use case inventory: every component reports its AI use cases in the prescribed fields and formats; high-impact use cases carry additional risk-management reporting.

**Agency priorities:**
- A consistent, accountable AI governance posture across all components ("one Agency").
- Better customer and employee experience and digital service delivery.
- Rationalize duplicate efforts across components and fund the highest-impact, lowest-risk use cases.

A serious AI idea names the priority and the Agency mission it advances, states its risk posture (PII, decisional impact, model sourcing, human review), and is honest about what it does not address. Buzzwords like "modernization" or "efficiency" are not alignment.
`,
  leadershipPriorities:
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
  },

  theme: { primary: "#2A333C", primaryForeground: "#ffffff" },
  // Commerce-only switches off. Everything else is unset, which means off.
  features: { decisionCenter: true, rallyExport: false, scout: true, aiHubExport: false, departmentFinalApproval: false, rmf: true, cockpitLook: false },
}
