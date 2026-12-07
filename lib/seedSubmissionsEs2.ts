// Army CPE ES2 demo seed — the deterministic "golden state" the admin Demo
// Data reset restores. Used when NEXT_PUBLIC_TENANT=es2. Mirrors the shape of
// lib/seedSubmissionsDoc.ts, spanning the five ES2 program offices (AT&R,
// HR-FM, LOG-FIN, BTS, C-ERP) and, under AT&R, its five programs (ACWS, ATIS,
// FMS-ACES, Digital Market, ADAMS).
//
// This is a demo script, not sample data. Two mechanisms have to fire, and
// they are mutually exclusive by design, so they need separate groups:
//
//   - CROSS-PROGRAM DUPLICATES (items 10-12). `isCrossBureauDuplicatePair`
//     (lib/crossBureauDuplicates.ts) needs a different business_unit, a
//     `similarity()` at or above 0.25, AND no shared lib/ombConsolidation.ts
//     category. `similarity()` is Jaccard token overlap over the four
//     "what is this" fields only (title, coreProblem, proposedSolution,
//     useCaseDescription) — lexical, not semantic — so these three are written
//     to share heavy vocabulary (vendor/supplier, past performance, award,
//     risk, score, delivery, history, protest, source selection) while reading
//     as three teams who each independently had the same idea. Vendor
//     past-performance scoring was chosen precisely because no consolidation
//     regex covers it; lib/seedSubmissionsEs2.test.ts asserts that, since it
//     is the assertion that catches the design error.
//   - CONSOLIDATION (items 13-14). Both match the "meeting_transcription"
//     category and collapse into one inventory row. Because they share a
//     category they are excluded from duplicate detection — which is the
//     point of keeping the two groups apart.
//
// LIFECYCLE COMPLETENESS (issue #164's two-stage model): governance fields are
// completed during vetting, not at intake, and the seed shows that.
//   draft / submitted     -> intake fields only; stageOfDevelopment,
//                            highImpact, hasATO, systemSource and the RMF
//                            inputs are deliberately empty. These are ideas.
//   in_review / needs_info -> intake plus partial governance, so the
//                            reviewer's checklist has visible work left.
//   approved / rejected    -> intake plus governance complete, sign-off
//                            recorded.
//
// Every id, email and `hoursAgo(n)` offset is deterministic on purpose: the
// admin "Reset Demo Data" button wipes and re-inserts this exact array. The
// submitter emails must stay in step with db/migrations/es2/0001_es2_users_seed.sql
// or the reviewer views come up empty — asserted in the test.
//
// submitterOffice values are program-office codes from lib/tenant/es2.ts;
// submitterSubOffice values are AT&R program codes. Both render through
// getTenant().unit.options, so a raw code never reaches a screen.

import type { FormData } from "@/lib/steps"
import { initialFormData } from "@/lib/steps"
import { type Submission } from "@/lib/submissions"
import { getStatus, getBusinessUnit } from "@/lib/reviewWorkflow"
import { es2CpeSeedSubmissions } from "@/lib/seedSubmissionsEs2Cpe"
import { es2 } from "@/lib/tenant/es2"
import type { GovernanceCaptureReview, GovernanceFieldReviewEntry } from "@/lib/governanceCapture"
import { resolveRmfProfile } from "@/lib/rmfProfileReview"
import { applyNextStepChange, type NextStep, type NextStepChange, type Person, type TrackId } from "@/lib/nextSteps"

function mk(partial: Partial<FormData>): FormData {
  return { ...initialFormData, ...partial }
}

const hoursAgo = (h: number) => new Date(Date.now() - 1000 * 60 * 60 * h).toISOString()

const BASE_SEED: Submission[] = [
  // 1) AT&R / ACWS — the clean win, and the seed's high-impact example in
  // pilot. It is not "deployed": an approved idea is a Decision Center funding
  // candidate (lib/decisionCenter.ts), and a deployed one waiting on a funding
  // decision contradicts itself on screen (F4-2, #303). Pilot still makes RMF
  // Measure/Manage applicable.
  {
    id: "es2-acws-clause-recommendation",
    submittedAt: hoursAgo(96),
    formData: mk({
      submitterName: "Dana Whitfield",
      submitterEmail: "dana.whitfield@es2.demo",
      submitterRole: "contract_specialist",
      submitterOffice: "atr",
      submitterSubOffice: "acws",
      reviewStatus: "approved",
      bureauSignoff: {
        bureau: "atr",
        decision: "approved",
        signedOffByName: "Alan Brooks",
        signedOffByEmail: "alan.brooks@es2.demo",
        signedOffAt: hoursAgo(70),
      },
      comments: [
        {
          id: "c-acws-clause-1",
          authorName: "Alan Brooks",
          authorRole: "reviewer",
          body: "Approved. Recommendations are advisory, the specialist accepts or rejects each one, and every suggestion cites the regulation text it came from. Testing, monitoring and the appeal path are on file.",
          createdAt: hoursAgo(70),
        },
      ],
      useCaseTitle: "Clause Recommendation From Requirement Text",
      useCaseDescription:
        "Reads a requirement package and suggests the clauses a contract specialist should consider, each one citing the regulation text behind it. Advisory: the specialist accepts, edits, or rejects every suggestion before the file moves.",
      isWithheld: "no",
      targetAudience: "contract_specialist",
      impactedUsersCount: "50_500",
      painPoints:
        "Specialists hand-check clause applicability against long regulation text under deadline pressure, and a missed clause surfaces late, during review or after award.",
      targetUserContext: "Contract specialists and contracting officers building requirement packages in the contract writing system.",
      targetUserSummary: "Contract specialists assembling clause sets under deadline pressure.",
      coreProblem:
        "Clause selection is manual and depends on individual recall, so applicable clauses get missed and inconsistency shows up between offices.",
      problemImpact: "Missed or inconsistent clauses drive rework late in the cycle and weaken the file under audit.",
      affectedBusinessUnits: ["contract_writing"],
      problemType: ["quality", "productivity"],
      severity: "high",
      problemDefinition:
        "Specialists have no consistent, regulation-grounded way to see which clauses a requirement calls for before the package moves.",
      proposedSolution:
        "A retrieval-grounded recommender over current regulation text that proposes candidate clauses for a requirement package, shows the citation for each, and records what the specialist accepted or rejected. It never writes a clause into the file on its own.",
      keyFunctionality: ["question_answering", "search", "classification"],
      solutionSummary: "Regulation-grounded, cited clause recommendations that a specialist accepts or rejects.",
      deliveryAudience: "internal",
      userValue: "Specialists see the candidate clause set in seconds with the citation attached, instead of hand-checking regulation text.",
      userTimeSavings: "1_5",
      otherUserImprovements: ["more_consistent_work", "better_decisions"],
      userValueSummary: "Faster, better-cited clause selection with the decision left to the specialist.",
      businessValue: "Fewer missed clauses, less late rework, and a defensible record of why each clause was chosen.",
      costSavings: "250k_1m",
      strategicBenefit: ["operational_efficiency", "improve_quality"],
      businessValueSummary: "Cuts late rework and strengthens the contract file under audit.",
      usptoFocusArea: ["atr_contract_speed", "atr_audit_readiness"],
      relevantOkrs: "Contract action cycle time; audit readiness of the contract file; consistency across offices.",
      alignmentSummary: "Directly advances faster, more accurate contract actions and audit readiness.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "content_owner", "infrastructure"],
      dependencies: "Current regulation corpus with change tracking; accredited hosting boundary; acceptance logging in the contract writing system.",
      involvesSensitiveData: "no",
      securityClassification: "controlled",
      impactLevel: "cui",
      dataReadiness: "ai_ready",
      trl: "8",
      accessControlRequirements: ["employee_authentication", "audit_logging"],
      aiDecisionalImpact: "no",
      aiModelSourcing: "american_built",
      aiHumanReview: "yes",
      stageOfDevelopment: "pilot",
      highImpact: "high_impact",
      highImpactFactors: ["resource_allocation"],
      highImpactJustification:
        "Clause selection shapes the terms of an award, so the output can affect how public resources are committed even though a person makes the decision.",
      topicArea: "procurement_financial_management",
      aiClassification: "nlp",
      disseminatesToPublic: "no",
      scalable: "yes",
      hasATO: "yes",
      atoSystemName: "Contract Writing System",
      systemSource: "contract",
      systemSourceVendorName: "Contract writing system vendor",
      operationalDate: "2026-02-01",
      trainingDataDescription: "Current regulation text plus historical clause selections, with acceptance decisions retained for evaluation.",
      hasPii: "no",
      demographicFeatures: ["none"],
      customCode: "yes",
      nationalSecuritySystem: "no",
      researchOnly: "no",
      preDeploymentTesting: "yes",
      preDeploymentTestingNote: "Evaluated against historical packages with specialist adjudication before the first office went live.",
      aiImpactAssessmentCompleted: "yes",
      aiImpactAssessment:
        "Reviewed for over-reliance on suggestions, drift as regulation text changes, and the risk of a stale corpus proposing a superseded clause. Mitigated by citation display, change tracking, and acceptance logging.",
      independentReviewConducted: "yes_other_office",
      ongoingMonitoringPlan: "yes",
      ongoingMonitoringNote: "Acceptance rate and missed-clause findings reviewed each release; corpus drift triggers a re-review.",
      operatorTrainingEstablished: "yes",
      failSafeMechanism: "yes",
      humanOversightAppeal: "yes",
      humanOversightAppealNote: "A specialist can reject any recommendation without justification, and the rejection is recorded.",
      publicConsultationSteps: ["direct_usability_testing"],
      feasibilitySummary:
        "In pilot inside an accredited system. The bar is citation groundedness and keeping the regulation corpus current; both are monitored.",
      successMetrics: "Recommendation acceptance rate, missed-clause findings at review, cycle time per package, specialist-rated citation accuracy.",
      keyMetrics: ["quality_improvement", "time_saved", "adoption_rate"],
      timelineForResults: "6_12",
      metricsSummary: "Tracks acceptance, missed-clause findings, and cycle time against the pre-deployment baseline.",
      routeTo: ["governance"],
      reviewerNotes: "Advisory by design with citations and an accept/reject record. Minimum practices are on file.",
      readinessScore: "ready",
      readinessSummary: "Complete, in pilot, and monitored. The strongest example of the pattern the enterprise wants.",
      executiveSummary:
        "Specialists hand-check clause applicability against long regulation text, and misses surface late. This pilot recommender proposes candidate clauses with the regulation citation attached and logs what the specialist accepted or rejected. Advisory only, American-built, inside the accredited boundary, with testing, monitoring and an appeal path on file.",
    } as Partial<FormData>),
  },

  // 2) AT&R / ACWS — REJECTED. Decisional AI on award outcomes with no human
  // review. Reads as a reasonable efficiency idea until the governance fields.
  {
    id: "es2-acws-source-selection-scoring",
    submittedAt: hoursAgo(120),
    formData: mk({
      submitterName: "Marcus Bell",
      submitterEmail: "marcus.bell@es2.demo",
      submitterRole: "program_manager",
      submitterOffice: "atr",
      submitterSubOffice: "acws",
      reviewStatus: "rejected",
      bureauSignoff: {
        bureau: "atr",
        decision: "rejected",
        signedOffByName: "Alan Brooks",
        signedOffByEmail: "alan.brooks@es2.demo",
        signedOffAt: hoursAgo(84),
      },
      comments: [
        {
          id: "c-acws-selection-1",
          authorName: "Alan Brooks",
          authorRole: "reviewer",
          body: "Rejected as scoped. This produces a ranked technical evaluation that the board is expected to adopt, with no mandatory human evaluation of its own and no way for an offeror to contest how the ranking was produced. Automating an award outcome without a person accountable for the evaluation is exactly what the ethical principles require us to stop. Resubmit as a decision-support aid: the board scores independently first, the tool is advisory, and the reasoning is disclosable.",
          createdAt: hoursAgo(84),
        },
      ],
      useCaseTitle: "Automated Source Selection Scoring",
      useCaseDescription:
        "Reads technical proposals, applies the stated evaluation criteria, and issues a ranked technical rating that the selection board adopts directly as the technical evaluation of record.",
      isWithheld: "no",
      targetAudience: "contracting_officer",
      impactedUsersCount: "10_50",
      painPoints:
        "Technical evaluation boards spend weeks reading proposals, ratings vary between evaluators, and a contested rating is expensive to defend.",
      targetUserContext: "Technical evaluation board members and the contracting officers who convene them.",
      targetUserSummary: "Evaluation board members working through proposal volumes under schedule pressure.",
      coreProblem:
        "Technical evaluation is slow and varies by evaluator, so the board becomes the bottleneck on an acquisition timeline.",
      problemImpact: "Evaluation timelines slip and inconsistent ratings are hard to defend when challenged.",
      affectedBusinessUnits: ["contract_writing"],
      problemType: ["productivity", "quality"],
      severity: "high",
      problemDefinition:
        "Technical evaluation of proposals is slow and inconsistent, and the board has no faster path that keeps the rating defensible.",
      proposedSolution:
        "A model that ingests each proposal, applies the stated evaluation criteria, and emits a numeric technical rating per criterion. The board adopts the rating as its technical evaluation; no separate board evaluation is performed.",
      keyFunctionality: ["classification", "ranking"],
      solutionSummary: "Model-issued technical ratings adopted as the board's evaluation of record.",
      deliveryAudience: "internal",
      userValue: "Board members would get through proposal volumes far faster.",
      userTimeSavings: "5_10",
      otherUserImprovements: ["more_consistent_work"],
      userValueSummary: "Much faster evaluation, at the cost of the board's own judgment.",
      businessValue: "Would shorten acquisition timelines, but not in a form that survives a challenge.",
      costSavings: "250k_1m",
      strategicBenefit: ["operational_efficiency"],
      businessValueSummary: "Timeline gain does not justify an unaccountable evaluation of record.",
      usptoFocusArea: ["atr_acquisition_efficiency"],
      relevantOkrs: "Acquisition timeline; evaluation consistency; defensibility of the evaluation record.",
      alignmentSummary: "The efficiency goal is real; the design conflicts with the human-judgment and traceability principles.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "infrastructure"],
      dependencies: "Historical proposal and rating data; an evaluation workflow that currently has no place for a person to override.",
      involvesSensitiveData: "yes",
      securityClassification: "controlled",
      impactLevel: "cui",
      dataReadiness: "partial",
      trl: "4",
      accessControlRequirements: ["employee_authentication", "audit_logging"],
      aiDecisionalImpact: "yes",
      aiModelSourcing: "american_built",
      aiHumanReview: "no",
      stageOfDevelopment: "pre_deployment",
      highImpact: "high_impact",
      highImpactFactors: ["resource_allocation", "rights"],
      highImpactJustification:
        "The output determines which offeror wins an award, so it affects both the allocation of public resources and an offeror's ability to contest the outcome.",
      topicArea: "procurement_financial_management",
      aiClassification: "classical_predictive_ml",
      disseminatesToPublic: "no",
      scalable: "yes",
      hasATO: "no",
      systemSource: "in_house",
      trainingDataDescription: "Historical proposals and awarded ratings; no bias evaluation has been performed on the rating distribution.",
      hasPii: "no",
      demographicFeatures: ["none"],
      customCode: "yes",
      nationalSecuritySystem: "no",
      researchOnly: "no",
      independentReviewConducted: "in_progress",
      failSafeMechanism: "in_progress",
      feasibilitySummary:
        "Technically feasible, governance-blocked: no mandatory human evaluation, no appeal path, no bias evaluation on the rating distribution.",
      successMetrics: "Evaluation days per acquisition; rating variance between evaluators.",
      keyMetrics: ["time_saved", "quality_improvement"],
      timelineForResults: "6_12",
      metricsSummary: "Measured on evaluation days and rating variance. Neither addresses the governance objection.",
      routeTo: ["governance"],
      reviewerNotes: "Decisional AI on award outcomes with human review answered 'no'. Blocked until the board evaluates independently and the tool is advisory.",
      readinessScore: "needs_work",
      readinessSummary: "Rejected as scoped. Resubmit as decision support with the board's own evaluation first and a disclosable rationale.",
      executiveSummary:
        "Technical evaluation is slow and varies by evaluator, so this would have a model issue the technical rating the board adopts as its evaluation of record. Rejected: it automates an award outcome with no mandatory human evaluation and no way for an offeror to contest how the ranking was produced. The efficiency goal is sound; the design is not.",
    } as Partial<FormData>),
  },

  // 3) AT&R / ACWS — in_review, partial governance so the reviewer checklist
  // has visible remaining work.
  {
    id: "es2-acws-closeout-completeness",
    submittedAt: hoursAgo(52),
    formData: mk({
      submitterName: "Dana Whitfield",
      submitterEmail: "dana.whitfield@es2.demo",
      submitterRole: "contract_specialist",
      submitterOffice: "atr",
      submitterSubOffice: "acws",
      reviewStatus: "in_review",
      useCaseTitle: "Contract File Completeness Check Before Closeout",
      useCaseDescription:
        "Checks a contract file against the closeout checklist and lists what is missing or unsigned, so the gap is found before the file reaches closeout rather than during an audit.",
      isWithheld: "no",
      targetAudience: "contract_specialist",
      impactedUsersCount: "50_500",
      painPoints:
        "Missing documentation is usually discovered at closeout or during an audit, long after the people who could explain it have moved on.",
      targetUserContext: "Contract specialists and closeout teams working files that may be several years old.",
      targetUserSummary: "Closeout teams reconstructing files after the fact.",
      coreProblem:
        "There is no early signal that a contract file is incomplete, so gaps surface at closeout when they are most expensive to fix.",
      problemImpact: "Late findings extend closeout, and unexplained gaps weaken the file under audit.",
      affectedBusinessUnits: ["contract_writing"],
      problemType: ["quality"],
      severity: "medium",
      problemDefinition: "Completeness is checked too late in the life of a contract file to be fixed cheaply.",
      proposedSolution:
        "A checker that compares each file against the closeout checklist, flags missing or unsigned items with a link to the requirement, and routes the list to the responsible specialist. It never marks a file complete on its own.",
      keyFunctionality: ["classification", "routing"],
      solutionSummary: "Checklist-based completeness flags routed to the responsible specialist.",
      deliveryAudience: "internal",
      userValue: "Specialists find the gap while the people who can close it are still on the file.",
      userTimeSavings: "1_5",
      otherUserImprovements: ["less_frustration", "more_consistent_work"],
      userValueSummary: "Earlier, cheaper fixes instead of closeout-time archaeology.",
      businessValue: "Shortens closeout and reduces audit findings tied to missing documentation.",
      costSavings: "50k_250k",
      strategicBenefit: ["operational_efficiency", "improve_quality"],
      businessValueSummary: "Fewer audit findings and a shorter closeout queue.",
      usptoFocusArea: ["atr_audit_readiness"],
      relevantOkrs: "Audit findings tied to file completeness; closeout cycle time.",
      alignmentSummary: "Direct fit with audit readiness and data quality.",
      implementationComplexity: "low",
      resourcesNeeded: ["content_owner", "infrastructure"],
      dependencies: "Machine-readable closeout checklist; access to file metadata across the contract writing system.",
      involvesSensitiveData: "no",
      securityClassification: "controlled",
      impactLevel: "cui",
      dataReadiness: "partial",
      accessControlRequirements: ["employee_authentication"],
      aiDecisionalImpact: "no",
      aiModelSourcing: "american_built",
      aiHumanReview: "yes",
      // Partial governance: stage and classification are in, but the
      // dissemination/scalability answers and ATO are still open.
      stageOfDevelopment: "pre_deployment",
      highImpact: "not_high_impact",
      topicArea: "procurement_financial_management",
      aiClassification: "classical_predictive_ml",
      feasibilitySummary: "Low complexity once the checklist is machine-readable. Governance record is still being completed.",
      successMetrics: "Audit findings tied to missing documentation; days in closeout.",
      keyMetrics: ["error_rate", "resolution_time"],
      timelineForResults: "3_6",
      routeTo: ["governance"],
      reviewerNotes: "Sensible and low-risk. Needs the dissemination and scalability answers plus an ATO position before sign-off.",
      readinessScore: "needs_work",
    } as Partial<FormData>),
  },

  // 4) AT&R / ACWS — approved. Speaks to the data-quality problem the program
  // just lived through during its migration.
  {
    id: "es2-acws-migration-data-quality",
    submittedAt: hoursAgo(110),
    formData: mk({
      submitterName: "Marcus Bell",
      submitterEmail: "marcus.bell@es2.demo",
      submitterRole: "analyst",
      submitterOffice: "atr",
      submitterSubOffice: "acws",
      reviewStatus: "approved",
      bureauSignoff: {
        bureau: "atr",
        decision: "approved",
        signedOffByName: "Alan Brooks",
        signedOffByEmail: "alan.brooks@es2.demo",
        signedOffAt: hoursAgo(78),
      },
      comments: [
        {
          id: "c-acws-migration-1",
          authorName: "Alan Brooks",
          authorRole: "reviewer",
          body: "Approved for continued pilot. The ranking only orders the review queue, an analyst confirms every correction, and no decision about a person depends on it.",
          createdAt: hoursAgo(78),
        },
      ],
      useCaseTitle: "Migration Data-Quality Triage Across Transferred Contract Files",
      useCaseDescription:
        "Ranks transferred contract files by how likely their data is wrong, so the cleanup team works the worst records first instead of sampling at random. Advisory: a person confirms every correction.",
      isWithheld: "no",
      targetAudience: "analyst",
      impactedUsersCount: "50_500",
      painPoints:
        "After a migration nobody knows which transferred records are trustworthy, and random sampling finds problems slowly while bad records keep being used.",
      targetUserContext: "Data-quality analysts working through records transferred from a retired system.",
      targetUserSummary: "Analysts triaging a large transferred record set with no priority order.",
      coreProblem:
        "Transferred records have uneven quality and no ranking, so cleanup effort is spread evenly instead of aimed at the records most likely to be wrong.",
      problemImpact: "Bad records stay in use longer and cleanup capacity is spent on records that were already fine.",
      affectedBusinessUnits: ["contract_writing", "it_systems"],
      problemType: ["quality", "productivity"],
      severity: "high",
      problemDefinition: "Cleanup after migration has no risk-based priority order.",
      proposedSolution:
        "A model that scores each transferred record for likely error using field-completeness, cross-field consistency, and mismatch against the system of record, then queues the highest-risk records for analyst confirmation.",
      keyFunctionality: ["classification", "ranking", "routing"],
      solutionSummary: "Risk-ranked cleanup queue with analyst confirmation on every correction.",
      deliveryAudience: "internal",
      userValue: "Analysts spend their time on the records most likely to be wrong.",
      userTimeSavings: "5_10",
      otherUserImprovements: ["better_decisions"],
      userValueSummary: "Cleanup effort aimed where the errors actually are.",
      businessValue: "Restores confidence in migrated data faster and shortens the period bad records stay in use.",
      costSavings: "250k_1m",
      strategicBenefit: ["operational_efficiency", "improve_quality"],
      businessValueSummary: "Faster return to trustworthy data after a migration.",
      usptoFocusArea: ["atr_audit_readiness", "atr_shared_data"],
      relevantOkrs: "Migrated-record error rate; time to a trustworthy baseline after cutover.",
      alignmentSummary: "Advances audit readiness and the standardized, shared data goal.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "infrastructure"],
      dependencies: "Access to both the transferred set and the system of record; an analyst confirmation queue.",
      involvesSensitiveData: "no",
      securityClassification: "controlled",
      impactLevel: "cui",
      dataReadiness: "ai_ready",
      trl: "7",
      accessControlRequirements: ["employee_authentication", "audit_logging"],
      aiDecisionalImpact: "no",
      aiModelSourcing: "american_built",
      aiHumanReview: "yes",
      stageOfDevelopment: "pilot",
      highImpact: "not_high_impact",
      topicArea: "information_technology",
      aiClassification: "classical_predictive_ml",
      disseminatesToPublic: "no",
      scalable: "yes",
      hasATO: "yes",
      atoSystemName: "Contract Writing System",
      systemSource: "in_house",
      operationalDate: "2026-05-15",
      trainingDataDescription: "Confirmed corrections from the first cleanup wave, used to rank the remainder.",
      hasPii: "no",
      demographicFeatures: ["none"],
      customCode: "yes",
      nationalSecuritySystem: "no",
      researchOnly: "no",
      feasibilitySummary: "Pilot running against the first cleanup wave. Advisory throughout, with confirmation on every correction.",
      successMetrics: "Error rate in the confirmed sample; records corrected per analyst week.",
      keyMetrics: ["error_rate", "productivity"],
      timelineForResults: "3_6",
      metricsSummary: "Compares error yield of the ranked queue against the random-sampling baseline.",
      routeTo: ["governance"],
      reviewerNotes: "Advisory, internal, no decisions about people. Approved for continued pilot.",
      readinessScore: "ready",
      readinessSummary: "Well-scoped and directly aimed at a problem the program has just lived through.",
    } as Partial<FormData>),
  },

  // 5) AT&R / ATIS — approved, not high-impact, everything else complete. This
  // is the seed's RMF `on_track` example (Measure/Manage are correctly
  // not_yet_applicable; Govern and Map are fully covered).
  {
    id: "es2-atis-course-content-refresh",
    submittedAt: hoursAgo(88),
    formData: mk({
      submitterName: "Priya Nair",
      submitterEmail: "priya.nair@es2.demo",
      submitterRole: "training_developer",
      submitterOffice: "atr",
      submitterSubOffice: "atis",
      reviewStatus: "approved",
      bureauSignoff: {
        bureau: "atr",
        decision: "approved",
        signedOffByName: "Alan Brooks",
        signedOffByEmail: "alan.brooks@es2.demo",
        signedOffAt: hoursAgo(64),
      },
      comments: [
        {
          id: "c-atis-course-refresh-1",
          authorName: "Alan Brooks",
          authorRole: "reviewer",
          body: "Approved for continued pilot. The tool only flags course content that may be out of date, an instructor decides every change, and no decision about a student depends on it.",
          createdAt: hoursAgo(64),
        },
      ],
      useCaseTitle: "Course Content Refresh When Doctrine Changes",
      useCaseDescription:
        "Watches published doctrine for changes and flags the course lessons that cite the changed passage, so a training developer knows what to revise instead of re-reading the catalog.",
      isWithheld: "no",
      targetAudience: "training_developer",
      impactedUsersCount: "gt_500",
      painPoints:
        "When doctrine changes, nobody knows which lessons went stale, so content stays out of date until someone happens to notice it in delivery.",
      targetUserContext: "Training developers maintaining a large course catalog across consolidated training systems.",
      targetUserSummary: "Developers responsible for keeping course content aligned to current doctrine.",
      coreProblem:
        "There is no link between a doctrine change and the lessons that depend on it, so stale content persists and is found by accident.",
      problemImpact: "Soldiers train against superseded content, and rework is discovered late and unevenly.",
      affectedBusinessUnits: ["training_management"],
      problemType: ["quality"],
      severity: "high",
      problemDefinition: "Course content has no traceable dependency on the doctrine it teaches.",
      proposedSolution:
        "A matcher that links lesson passages to the doctrine they cite, detects when the cited passage changes, and opens a revision task for the responsible developer with both versions shown side by side.",
      keyFunctionality: ["search", "classification", "routing"],
      solutionSummary: "Doctrine-change detection that opens targeted lesson revision tasks.",
      deliveryAudience: "internal",
      userValue: "Developers get a specific list of affected lessons instead of a catalog-wide review.",
      userTimeSavings: "5_10",
      otherUserImprovements: ["more_consistent_work", "better_decisions"],
      userValueSummary: "Targeted revision work instead of catalog-wide sweeps.",
      businessValue: "Keeps published training current and shortens the lag between a doctrine change and updated content.",
      costSavings: "250k_1m",
      strategicBenefit: ["improve_quality", "operational_efficiency"],
      businessValueSummary: "Shorter lag from doctrine change to current training content.",
      usptoFocusArea: ["atr_training_currency"],
      relevantOkrs: "Content currency against published doctrine; revision turnaround time.",
      alignmentSummary: "Squarely on the current, accessible training content priority.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "content_owner"],
      dependencies: "Versioned doctrine source with change events; lesson-to-citation mapping in the training catalog.",
      involvesSensitiveData: "no",
      securityClassification: "internal",
      impactLevel: "unclassified",
      dataReadiness: "ai_ready",
      trl: "7",
      accessControlRequirements: ["employee_authentication"],
      aiDecisionalImpact: "no",
      aiModelSourcing: "american_built",
      aiHumanReview: "yes",
      stageOfDevelopment: "pilot",
      highImpact: "not_high_impact",
      topicArea: "human_resources",
      aiClassification: "nlp",
      disseminatesToPublic: "no",
      scalable: "yes",
      hasATO: "no",
      systemSource: "in_house",
      operationalDate: "2026-04-01",
      trainingDataDescription: "Lesson text with existing doctrine citations; no personal data involved.",
      hasPii: "no",
      demographicFeatures: ["none"],
      customCode: "yes",
      nationalSecuritySystem: "no",
      researchOnly: "no",
      feasibilitySummary: "Pilot on one catalog area. Content-only, no personal data, and a developer confirms every revision task.",
      successMetrics: "Lag from doctrine change to revised lesson; share of affected lessons correctly identified.",
      keyMetrics: ["quality_improvement", "time_saved"],
      timelineForResults: "6_12",
      metricsSummary: "Measures detection coverage and revision lag against the current manual process.",
      routeTo: ["governance"],
      reviewerNotes: "Clean scope, no personal data, human confirms every task. Approved.",
      readinessScore: "ready",
      readinessSummary: "Complete governance record for a low-risk, high-value content-currency use case.",
    } as Partial<FormData>),
  },

  // 6) AT&R / ATIS — in_review with deliberately partial Map coverage, so the
  // RMF profile resolves to `partial` (attention), not `gap`.
  {
    id: "es2-atis-readiness-gap-prediction",
    submittedAt: hoursAgo(44),
    formData: mk({
      submitterName: "Priya Nair",
      submitterEmail: "priya.nair@es2.demo",
      submitterRole: "analyst",
      submitterOffice: "atr",
      submitterSubOffice: "atis",
      reviewStatus: "in_review",
      useCaseTitle: "Training Readiness Gap Prediction By Unit",
      useCaseDescription:
        "Projects which units are trending toward a training readiness shortfall in the next reporting period, so scheduling attention goes where the shortfall is forming rather than after it is reported.",
      isWithheld: "no",
      targetAudience: "supervisor",
      impactedUsersCount: "gt_500",
      painPoints:
        "Readiness shortfalls are visible only after the reporting period closes, which is too late to schedule the training that would have prevented them.",
      targetUserContext: "Training managers and supervisors planning seat allocation across units.",
      targetUserSummary: "Planners deciding where limited training seats should go next period.",
      coreProblem:
        "Readiness reporting is backward-looking, so planners react to a shortfall instead of preventing it.",
      problemImpact: "Seats are allocated late and units carry avoidable gaps into the next period.",
      affectedBusinessUnits: ["training_management"],
      problemType: ["productivity", "quality"],
      severity: "medium",
      problemDefinition: "Planners have no forward signal on where a training gap is forming.",
      proposedSolution:
        "A model over completion and expiry records that projects unit-level shortfall risk for the next period and surfaces it to planners alongside the underlying records. Unit-level only; it produces no output about an individual soldier.",
      keyFunctionality: ["classification", "ranking"],
      solutionSummary: "Forward-looking unit-level shortfall projection for seat planning.",
      deliveryAudience: "internal",
      userValue: "Planners see the forming gap while there is still time to schedule against it.",
      userTimeSavings: "1_5",
      otherUserImprovements: ["better_decisions"],
      userValueSummary: "Preventive seat planning instead of reactive catch-up.",
      businessValue: "Fewer carried-forward training gaps and better use of limited seats.",
      costSavings: "50k_250k",
      strategicBenefit: ["operational_efficiency"],
      businessValueSummary: "Better seat allocation and fewer carried gaps.",
      usptoFocusArea: ["atr_training_currency"],
      relevantOkrs: "Carried-forward training gaps; seat utilization.",
      alignmentSummary: "Supports training currency by making the gap visible before it is reported.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "infrastructure"],
      dependencies: "Completion and expiry history at unit level; agreement that output stays unit-level, never individual.",
      involvesSensitiveData: "yes",
      securityClassification: "controlled",
      impactLevel: "cui",
      dataReadiness: "partial",
      accessControlRequirements: ["employee_authentication", "pii_protection", "audit_logging"],
      aiDecisionalImpact: "no",
      aiModelSourcing: "american_built",
      aiHumanReview: "yes",
      // Partial Map coverage on purpose: stage, topic, classification and the
      // high-impact call are in; dissemination and scalability are not.
      stageOfDevelopment: "pre_deployment",
      highImpact: "not_high_impact",
      topicArea: "human_resources",
      aiClassification: "classical_predictive_ml",
      feasibilitySummary:
        "Depends on completion history quality and on holding the line that output stays unit-level. Governance record is still partial.",
      successMetrics: "Projection accuracy against realized shortfalls; seats reallocated on the projection.",
      keyMetrics: ["quality_improvement", "productivity"],
      timelineForResults: "6_12",
      routeTo: ["governance"],
      reviewerNotes:
        "Reasonable and unit-level by design. Needs the dissemination and scalability answers, and an explicit control that blocks individual-level output, before sign-off.",
      readinessScore: "needs_work",
    } as Partial<FormData>),
  },

  // 7) AT&R / ATIS — REJECTED. The second governance moment: decisional AI
  // about people's careers, drawn from training records, with no human review.
  {
    id: "es2-atis-promotion-screening",
    submittedAt: hoursAgo(130),
    formData: mk({
      submitterName: "Priya Nair",
      submitterEmail: "priya.nair@es2.demo",
      submitterRole: "program_manager",
      submitterOffice: "atr",
      submitterSubOffice: "atis",
      reviewStatus: "rejected",
      bureauSignoff: {
        bureau: "atr",
        decision: "rejected",
        signedOffByName: "Alan Brooks",
        signedOffByEmail: "alan.brooks@es2.demo",
        signedOffAt: hoursAgo(92),
      },
      comments: [
        {
          id: "c-atis-promotion-1",
          authorName: "Alan Brooks",
          authorRole: "reviewer",
          body: "Rejected as scoped. This screens individual soldiers for a career outcome from training records alone, with no mandatory human review and no route for the soldier to see or contest the basis. Training completion is a poor proxy for promotion potential, and the record set carries known coverage differences between units. Bring this back only as a data-quality aid for the board, never as a screen.",
          createdAt: hoursAgo(92),
        },
      ],
      useCaseTitle: "Automated Promotion Screening From Training Records",
      useCaseDescription:
        "Screens individual soldiers for promotion consideration by scoring their training record, producing a screened list the board works from directly.",
      isWithheld: "no",
      targetAudience: "supervisor",
      impactedUsersCount: "gt_500",
      painPoints:
        "Boards work through large candidate populations under time pressure, and preparing the record for each candidate is slow and uneven.",
      targetUserContext: "Promotion board members and the staff who assemble candidate records.",
      targetUserSummary: "Board members and staff preparing large candidate populations.",
      coreProblem:
        "Assembling and comparing candidate training records is slow, so board preparation consumes time that could go to deliberation.",
      problemImpact: "Preparation crowds out deliberation and record quality varies by the staff assembling it.",
      affectedBusinessUnits: ["training_management", "human_resources"],
      problemType: ["productivity"],
      severity: "high",
      problemDefinition: "Board preparation is manual and uneven across a large candidate population.",
      proposedSolution:
        "A model that scores each soldier's training record against historical promotion outcomes and returns a screened, ordered candidate list that the board works from as its starting population.",
      keyFunctionality: ["classification", "ranking"],
      solutionSummary: "Model-screened candidate list used as the board's starting population.",
      deliveryAudience: "internal",
      userValue: "Boards would spend less time assembling records.",
      userTimeSavings: "5_10",
      otherUserImprovements: ["more_consistent_work"],
      userValueSummary: "Faster preparation, at the cost of an unreviewed screen on a career outcome.",
      businessValue: "Would free board time, but the screen itself is the problem.",
      costSavings: "50k_250k",
      strategicBenefit: ["operational_efficiency"],
      businessValueSummary: "Preparation savings do not justify an unreviewed career screen.",
      usptoFocusArea: ["hrfm_force_decisions"],
      relevantOkrs: "Board preparation time; consistency of candidate records.",
      alignmentSummary: "Efficiency motive is legitimate; screening people for a career outcome without review is not.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "infrastructure"],
      dependencies: "Individual training histories and historical promotion outcomes; no review or contest path exists in the current design.",
      involvesSensitiveData: "yes",
      securityClassification: "controlled",
      impactLevel: "cui",
      dataReadiness: "partial",
      trl: "3",
      accessControlRequirements: ["employee_authentication", "pii_protection", "audit_logging"],
      aiDecisionalImpact: "yes",
      aiModelSourcing: "american_built",
      aiHumanReview: "no",
      stageOfDevelopment: "pre_deployment",
      highImpact: "high_impact",
      highImpactFactors: ["rights", "benefits_access"],
      highImpactJustification:
        "The output screens individual soldiers for a career outcome, affecting both their rights to a fair process and their access to advancement.",
      topicArea: "human_resources",
      aiClassification: "classical_predictive_ml",
      disseminatesToPublic: "no",
      scalable: "no",
      hasATO: "no",
      systemSource: "in_house",
      trainingDataDescription:
        "Individual training histories and historical promotion outcomes. Known coverage differences between units have not been evaluated for bias.",
      hasPii: "yes",
      demographicFeatures: ["none"],
      customCode: "yes",
      nationalSecuritySystem: "no",
      researchOnly: "no",
      independentReviewConducted: "in_progress",
      feasibilitySummary:
        "Governance-blocked: decisional about individuals, no mandatory human review, no contest path, and no bias evaluation against known record-coverage differences.",
      successMetrics: "Board preparation hours; agreement between screened list and board outcome.",
      keyMetrics: ["time_saved"],
      timelineForResults: "6_12",
      metricsSummary: "Neither proposed metric addresses fairness or contestability.",
      routeTo: ["governance"],
      reviewerNotes: "Decisional about people with human review answered 'no'. Not reconsiderable as a screen.",
      readinessScore: "early_stage",
      readinessSummary: "Rejected as scoped. A data-quality aid for the board is a different, acceptable idea.",
      executiveSummary:
        "Board preparation is slow, so this would score each soldier's training record and hand the board a screened candidate list. Rejected: it screens individuals for a career outcome with no mandatory human review, no route to contest the basis, and no bias evaluation against known coverage differences between units.",
    } as Partial<FormData>),
  },

  // 8) AT&R / FMS-ACES — needs_info. Drives the data-classification question:
  // partner-nation case material is where impact level actually bites.
  {
    id: "es2-fmsaces-case-translation",
    submittedAt: hoursAgo(36),
    formData: mk({
      submitterName: "Lena Okafor",
      submitterEmail: "lena.okafor@es2.demo",
      submitterRole: "analyst",
      submitterOffice: "atr",
      submitterSubOffice: "fmsaces",
      reviewStatus: "needs_info",
      comments: [
        {
          id: "c-fmsaces-translation-1",
          authorName: "Alan Brooks",
          authorRole: "reviewer",
          body: "Holding for information. Before this can move, we need the classification of the case material it would process and the required impact level of the hosting boundary, plus confirmation that nothing releasable to one partner can surface in another partner's session.",
          createdAt: hoursAgo(20),
        },
      ],
      useCaseTitle: "Case Document Translation For Partner Nations",
      useCaseDescription:
        "Produces working translations of security cooperation case material so case managers and partner-nation counterparts can work from the same text without waiting on a translation queue.",
      isWithheld: "no",
      targetAudience: "industry_partner",
      impactedUsersCount: "10_50",
      painPoints:
        "Case correspondence waits days in a translation queue, and case managers work from informal translations of uncertain quality in the meantime.",
      targetUserContext: "Case managers coordinating with partner-nation counterparts across languages.",
      targetUserSummary: "Case managers blocked on translation turnaround.",
      coreProblem:
        "Translation turnaround delays case execution, and the informal workaround has no quality or handling controls.",
      problemImpact: "Case milestones slip and unofficial translations circulate without review.",
      affectedBusinessUnits: ["security_cooperation"],
      problemType: ["productivity", "quality"],
      severity: "medium",
      problemDefinition: "Case execution is gated on a translation queue with no controlled interim option.",
      proposedSolution:
        "A translation service inside the accredited boundary that produces clearly-labelled working translations, keeps each case partitioned, and routes anything binding to official translation before release.",
      keyFunctionality: ["translation", "summarization"],
      solutionSummary: "Labelled working translations inside the boundary, with official translation for anything binding.",
      deliveryAudience: "external",
      userValue: "Case managers stop waiting days to understand incoming correspondence.",
      userTimeSavings: "1_5",
      otherUserImprovements: ["less_frustration"],
      userValueSummary: "Same-day working understanding of case correspondence.",
      businessValue: "Removes a recurring delay from case execution without loosening release controls.",
      costSavings: "50k_250k",
      strategicBenefit: ["operational_efficiency"],
      businessValueSummary: "Faster case execution with release control intact.",
      usptoFocusArea: ["atr_security_cooperation"],
      relevantOkrs: "Case milestone timeliness; quality and handling of case correspondence.",
      alignmentSummary: "Directly supports security cooperation case execution.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "infrastructure"],
      dependencies:
        "Classification determination for case material; an accredited hosting boundary at the required impact level; per-case partitioning so partner material cannot cross sessions.",
      involvesSensitiveData: "yes",
      securityClassification: "controlled",
      // Left blank on purpose — this is the open question the reviewer is
      // holding the submission for.
      impactLevel: "",
      dataReadiness: "needs_build",
      accessControlRequirements: ["employee_authentication", "audit_logging"],
      aiDecisionalImpact: "no",
      aiModelSourcing: "american_built",
      aiHumanReview: "yes",
      stageOfDevelopment: "pre_deployment",
      topicArea: "international_affairs",
      aiClassification: "generative_ai",
      feasibilitySummary:
        "Feasible only once classification and the required impact level are settled. Partitioning between partner cases is the hard requirement.",
      successMetrics: "Days from receipt to working understanding; official-translation volume avoided.",
      keyMetrics: ["time_saved", "resolution_time"],
      timelineForResults: "6_12",
      routeTo: ["governance"],
      reviewerNotes: "Held for classification and impact level. Partitioning between partner cases must be demonstrated, not asserted.",
      readinessScore: "needs_work",
    } as Partial<FormData>),
  },

  // 9) AT&R / FMS-ACES — submitted. Intake only: an idea, not yet vetted.
  {
    id: "es2-fmsaces-requisition-backlog",
    submittedAt: hoursAgo(14),
    formData: mk({
      submitterName: "Lena Okafor",
      submitterEmail: "lena.okafor@es2.demo",
      submitterRole: "analyst",
      submitterOffice: "atr",
      submitterSubOffice: "fmsaces",
      reviewStatus: "submitted",
      useCaseTitle: "Requisition Backlog Prioritization",
      useCaseDescription:
        "Orders the open requisition backlog by which items are most likely to hold up a case milestone, so case managers work the blocking items first.",
      isWithheld: "no",
      targetAudience: "analyst",
      impactedUsersCount: "50_500",
      painPoints:
        "The open backlog is worked roughly in date order, so an item blocking a milestone sits behind items that are not blocking anything.",
      targetUserContext: "Case managers and analysts working a large open requisition backlog.",
      targetUserSummary: "Case managers with no priority signal on a large backlog.",
      coreProblem:
        "The backlog has no priority order tied to case impact, so blocking items are not worked first.",
      problemImpact: "Case milestones slip on items that could have been cleared earlier.",
      affectedBusinessUnits: ["security_cooperation", "logistics_finance"],
      problemType: ["productivity"],
      severity: "medium",
      problemDefinition: "Backlog work order is not aligned to case impact.",
      proposedSolution:
        "A ranking over open requisitions using case milestone dependency, age, and historical clearance time, surfaced as a worklist a case manager can reorder.",
      keyFunctionality: ["ranking", "routing"],
      solutionSummary: "Impact-ordered requisition worklist that a case manager can override.",
      deliveryAudience: "internal",
      userValue: "Case managers see the blocking items first instead of inferring them.",
      userTimeSavings: "1_5",
      otherUserImprovements: ["better_decisions"],
      userValueSummary: "Blocking work surfaced first.",
      businessValue: "Fewer milestone slips attributable to backlog order.",
      costSavings: "50k_250k",
      strategicBenefit: ["operational_efficiency"],
      businessValueSummary: "Fewer avoidable milestone slips.",
      usptoFocusArea: ["atr_security_cooperation"],
      relevantOkrs: "Case milestone timeliness; backlog age.",
      alignmentSummary: "Supports case execution visibility.",
      implementationComplexity: "low",
      resourcesNeeded: ["infrastructure"],
      dependencies: "Milestone dependency data on requisitions; clearance history.",
      routeTo: ["governance"],
      readinessScore: "needs_work",
    } as Partial<FormData>),
  },

  // F4-1 (#224) AT&R / ADAMS: submitted, intake only. A workforce idea with no
  // contracting vocabulary, so it stays out of the duplicate group.
  {
    id: "es2-adams-career-path-gap-analysis",
    submittedAt: hoursAgo(30),
    formData: mk({
      submitterName: "Marcus Bell",
      submitterEmail: "marcus.bell@es2.demo",
      submitterRole: "analyst",
      submitterOffice: "atr",
      submitterSubOffice: "adams",
      reviewStatus: "submitted",
      useCaseTitle: "Career Path Gap Finder For The Acquisition Workforce",
      useCaseDescription:
        "Compares each acquisition workforce member's training and assignment history with the path to the next certification level, and lists the gaps a supervisor can plan around.",
      isWithheld: "no",
      targetAudience: "analyst",
      impactedUsersCount: "50_500",
      painPoints:
        "Supervisors piece together certification progress from several records by hand, so gaps show up late, often just before a deadline.",
      targetUserContext: "Supervisors and talent managers planning development for the acquisition workforce.",
      targetUserSummary: "Supervisors with no single view of certification progress.",
      coreProblem: "There is no single view of how far each person is from the next certification level.",
      problemImpact: "People miss certification windows that earlier planning would have caught.",
      affectedBusinessUnits: ["cross_functional"],
      problemType: ["productivity"],
      severity: "medium",
      problemDefinition: "Certification progress is assembled by hand and too late.",
      proposedSolution:
        "A gap list per person built from training and assignment history against the published certification path, which a supervisor reviews and turns into a development plan.",
      keyFunctionality: ["ranking"],
      solutionSummary: "Per-person certification gap list a supervisor reviews.",
      deliveryAudience: "internal",
      userValue: "Supervisors see gaps months ahead instead of days.",
      userTimeSavings: "1_5",
      otherUserImprovements: ["better_decisions"],
      userValueSummary: "Gaps found early enough to plan.",
      businessValue: "Fewer missed certification windows across the workforce.",
      costSavings: "50k_250k",
      strategicBenefit: ["operational_efficiency"],
      businessValueSummary: "Fewer missed certification windows.",
      usptoFocusArea: ["atr_training_currency"],
      relevantOkrs: "Certification currency; time to next level.",
      alignmentSummary: "Supports a current, qualified acquisition workforce.",
      implementationComplexity: "low",
      resourcesNeeded: ["infrastructure"],
      dependencies: "Training records and assignment history for the workforce.",
      routeTo: ["governance"],
      readinessScore: "needs_work",
    } as Partial<FormData>),
  },

  // 10-12) THE CROSS-PROGRAM DUPLICATE GROUP — three program offices, one
  // idea. Written to share the vendor / past performance / award / risk /
  // score / delivery / history / protest / source selection vocabulary that
  // `similarity()` actually measures, while reading as three teams who each
  // arrived at it independently. Deliberately matches no consolidation
  // category — asserted in the test.
  //
  // 10) AT&R / Digital Market — submitted.
  {
    id: "es2-digitalmarket-vendor-past-performance",
    submittedAt: hoursAgo(30),
    formData: mk({
      submitterName: "Victor Hale",
      submitterEmail: "victor.hale@es2.demo",
      submitterRole: "product_owner",
      submitterOffice: "atr",
      submitterSubOffice: "digitalmarket",
      reviewStatus: "submitted",
      useCaseTitle: "Vendor Past-Performance Risk Scoring",
      useCaseDescription:
        "Gives a marketplace buyer an advisory past performance risk score on a vendor before an order is placed, with the delivery and quality history that produced the risk score shown alongside it.",
      isWithheld: "no",
      targetAudience: "contracting_officer",
      impactedUsersCount: "10_50",
      painPoints:
        "Past performance history for a vendor is scattered across records, so delivery risk is judged from whoever on the source selection team happens to remember a supplier.",
      targetUserContext: "Marketplace teams shaping an award and the source selection team that reviews vendor risk.",
      targetUserSummary: "Teams assessing vendor delivery risk before an award.",
      coreProblem:
        "Vendor past performance history is scattered across order records and never assembled, so a buyer judges delivery risk from whatever the source selection team happens to remember.",
      problemImpact: "Delivery risk surfaces after award, when the remedy is a protest or a termination rather than a different vendor.",
      affectedBusinessUnits: ["acquisition_marketplace", "contract_writing"],
      problemType: ["quality", "productivity"],
      severity: "high",
      problemDefinition: "There is no consolidated past performance risk signal on a vendor at the point of award.",
      proposedSolution:
        "A scoring service over the marketplace's own order history. It reads a vendor's delivery, quality, protest and termination history and returns an advisory past performance risk score, linked to the source records it used. The award decision stays with the contracting officer.",
      keyFunctionality: ["classification", "ranking", "search"],
      solutionSummary: "Advisory vendor past performance risk score, linked to the order records behind it.",
      deliveryAudience: "internal",
      userValue: "Teams see a vendor's delivery risk in one place instead of reconstructing it per award.",
      userTimeSavings: "1_5",
      otherUserImprovements: ["better_decisions"],
      userValueSummary: "One consolidated past performance risk view per vendor.",
      businessValue: "Fewer awards to suppliers with a known delivery history problem, and a recorded basis for the risk view.",
      costSavings: "50k_250k",
      strategicBenefit: ["operational_efficiency", "improve_quality"],
      businessValueSummary: "Better-informed awards and a defensible risk record.",
      usptoFocusArea: ["atr_acquisition_efficiency", "atr_shared_data"],
      relevantOkrs: "Award quality; time spent assembling a vendor risk view.",
      alignmentSummary: "Supports efficient acquisition and standardized, shared data.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "infrastructure"],
      dependencies: "Access to past performance records across systems; agreement on how protest and termination history is weighted.",
      routeTo: ["governance"],
      readinessScore: "needs_work",
    } as Partial<FormData>),
  },

  // 11) LOG-FIN — submitted. Same idea, arrived at from the supply side.
  {
    id: "es2-logfin-supplier-past-performance",
    submittedAt: hoursAgo(26),
    formData: mk({
      submitterName: "Sofia Marquez",
      submitterEmail: "sofia.marquez@es2.demo",
      submitterRole: "contracting_officer",
      submitterOffice: "logfin",
      reviewStatus: "submitted",
      useCaseTitle: "Vendor Past-Performance Risk Scoring For Supply Awards",
      useCaseDescription:
        "Assembles a supplier's delivery and quality history into one advisory past performance risk score ahead of a supply award, so the source selection team sees the risk while the award can still change.",
      isWithheld: "no",
      targetAudience: "contracting_officer",
      impactedUsersCount: "10_50",
      painPoints:
        "A supplier's delivery history lives in records nobody assembles before an award, so past performance risk is carried in the heads of a few people on the source selection team.",
      targetUserContext: "Contracting officers and analysts making supply awards against recurring requirements.",
      targetUserSummary: "Officers judging supplier delivery risk before a supply award.",
      coreProblem:
        "Nobody assembles a supplier's past performance ahead of a recurring supply award, so delivery risk lives in the memory of a few analysts and a weak performer wins again.",
      problemImpact: "A supplier with a poor delivery history wins again, and the shortfall shows up as a sustainment problem months later.",
      affectedBusinessUnits: ["logistics_finance", "contract_writing"],
      problemType: ["quality"],
      severity: "high",
      problemDefinition: "Supply awards are made without a consolidated past performance risk signal on the supplier.",
      proposedSolution:
        "A model over requisition and receipt records. It reads a supplier's delivery, quality, protest and termination history and publishes an advisory past performance risk score, linked to the source records, to the source selection team. A contracting officer still makes the award.",
      keyFunctionality: ["classification", "ranking"],
      solutionSummary: "Advisory supplier past performance risk rating for supply awards, drawn from requisition and receipt records.",
      deliveryAudience: "internal",
      userValue: "Officers see a supplier's delivery history assembled rather than remembered.",
      userTimeSavings: "1_5",
      otherUserImprovements: ["better_decisions"],
      userValueSummary: "Assembled past performance history instead of institutional memory.",
      businessValue: "Fewer repeat awards to suppliers with a known delivery risk, and fewer sustainment surprises.",
      costSavings: "50k_250k",
      strategicBenefit: ["operational_efficiency", "improve_quality"],
      businessValueSummary: "Better supply awards and fewer downstream sustainment problems.",
      usptoFocusArea: ["logfin_supply_visibility", "logfin_audit_sustainment"],
      relevantOkrs: "Supply award quality; sustainment shortfalls traced to supplier delivery.",
      alignmentSummary: "Supports sustainment and supply visibility.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "infrastructure"],
      dependencies: "Past performance and delivery records for recurring suppliers; agreement on scoring weights.",
      routeTo: ["governance"],
      readinessScore: "needs_work",
    } as Partial<FormData>),
  },

  // 12) BTS — submitted. Same idea again, framed as a shared enterprise
  // service rather than a program feature.
  {
    id: "es2-bts-supplier-risk-scoring",
    submittedAt: hoursAgo(22),
    formData: mk({
      submitterName: "Andre Duval",
      submitterEmail: "andre.duval@es2.demo",
      submitterRole: "developer",
      submitterOffice: "bts",
      reviewStatus: "submitted",
      useCaseTitle: "Supplier Past-Performance Risk Scoring Before Award",
      useCaseDescription:
        "One shared service any program can call for an advisory past performance risk score on a supplier or vendor before an award, instead of each source selection team building its own delivery risk view.",
      isWithheld: "no",
      targetAudience: "program_manager",
      impactedUsersCount: "50_500",
      painPoints:
        "Several programs are each assembling their own view of vendor past performance history, so the same delivery risk question is answered differently depending on which source selection team asks it.",
      targetUserContext: "Program teams that need a vendor risk view but have no system of record for past performance.",
      targetUserSummary: "Programs each rebuilding the same supplier risk view.",
      coreProblem:
        "Several programs each assemble their own vendor past performance history, so the same supplier gets a different delivery risk answer depending on which source selection team asks.",
      problemImpact: "Duplicate effort across programs, and the same vendor gets a different risk answer depending on who asks.",
      affectedBusinessUnits: ["it_systems", "cross_functional"],
      problemType: ["quality", "productivity"],
      severity: "medium",
      problemDefinition: "There is no shared past performance risk service, so each program builds its own.",
      proposedSolution:
        "A single scoring service exposed to every program. It reads a supplier's delivery, quality, protest and termination history from the records each program already holds and returns an advisory past performance risk score, linked to the source records. Each program keeps its award decision with its own contracting officer.",
      keyFunctionality: ["classification", "ranking", "search"],
      solutionSummary: "Shared advisory past performance risk score for any program making an award.",
      deliveryAudience: "internal",
      userValue: "Programs get a consistent vendor delivery risk view without building one each.",
      userTimeSavings: "1_5",
      otherUserImprovements: ["more_consistent_work", "better_decisions"],
      userValueSummary: "One consistent risk answer instead of several.",
      businessValue: "Removes duplicate builds and makes the past performance risk view consistent across awards.",
      costSavings: "250k_1m",
      strategicBenefit: ["operational_efficiency", "improve_quality"],
      businessValueSummary: "One shared service instead of several partial ones.",
      usptoFocusArea: ["bts_reduce_duplication", "bts_modernization"],
      relevantOkrs: "Duplicate application count; consistency of supplier risk answers across programs.",
      alignmentSummary: "Squarely on reducing duplicate systems.",
      implementationComplexity: "medium",
      resourcesNeeded: ["ml_engineers", "infrastructure"],
      dependencies: "A shared past performance record source; per-program access rules; agreement on common scoring weights.",
      routeTo: ["governance"],
      readinessScore: "needs_work",
    } as Partial<FormData>),
  },

  // 13-14) THE CONSOLIDATION GROUP — both match lib/ombConsolidation.ts's
  // "meeting_transcription" category, so they collapse into one inventory row
  // AND are correctly excluded from duplicate detection.
  //
  // 13) HR-FM — submitted.
  {
    id: "es2-hrfm-meeting-transcription",
    submittedAt: hoursAgo(18),
    formData: mk({
      submitterName: "Renee Calder",
      submitterEmail: "renee.calder@es2.demo",
      submitterRole: "it_staff",
      submitterOffice: "hrfm",
      reviewStatus: "approved",
      bureauSignoff: {
        bureau: "hrfm",
        decision: "approved",
        signedOffByName: "Jordan Pierce",
        signedOffByEmail: "jordan.pierce@es2.demo",
        signedOffAt: hoursAgo(10),
      },
      comments: [
        {
          id: "c-hrfm-transcription-1",
          authorName: "Jordan Pierce",
          authorRole: "reviewer",
          body: "Approved. This turns on a commercial capability already in the collaboration suite, the chair edits every action-item list before it circulates, and sessions that touch personnel matters follow the existing handling rule.",
          createdAt: hoursAgo(10),
        },
      ],
      useCaseTitle: "Meeting Transcription And Action Items",
      useCaseDescription:
        "Commercial meeting transcription that produces a transcript and a draft action-item list for staff sessions, which the chair edits before it is circulated.",
      isWithheld: "no",
      targetAudience: "analyst",
      impactedUsersCount: "50_500",
      painPoints: "Notes are taken by hand and by whoever is least busy, so action items are missed or land without an owner.",
      targetUserContext: "Staff running recurring personnel and force-management working sessions.",
      targetUserSummary: "Staff who currently take notes by hand in recurring sessions.",
      coreProblem: "Action items from working sessions are captured inconsistently and sometimes not at all.",
      problemImpact: "Follow-through depends on who took notes, and commitments get lost between sessions.",
      affectedBusinessUnits: ["human_resources"],
      problemType: ["productivity"],
      severity: "low",
      problemDefinition: "Working-session notes and action items are inconsistently captured.",
      proposedSolution:
        "Enable the commercial meeting transcription capability already in the collaboration suite, with the chair reviewing and editing the action-item list before circulation.",
      keyFunctionality: ["summarization"],
      solutionSummary: "Commercial meeting transcription with a chair-reviewed action-item list.",
      deliveryAudience: "internal",
      userValue: "Staff stop hand-taking notes and get a consistent action-item list.",
      userTimeSavings: "lt_1",
      otherUserImprovements: ["less_frustration"],
      userValueSummary: "Consistent notes without a designated note-taker.",
      businessValue: "Better follow-through on commitments made in working sessions.",
      costSavings: "lt_50k",
      strategicBenefit: ["employee_experience"],
      businessValueSummary: "Modest, broad productivity gain.",
      usptoFocusArea: ["hrfm_self_service"],
      relevantOkrs: "Follow-through on working-session commitments.",
      alignmentSummary: "Low-risk enablement of an existing commercial capability.",
      implementationComplexity: "low",
      resourcesNeeded: ["infrastructure"],
      dependencies: "Collaboration suite licensing; a handling rule for sessions that touch personnel matters.",
      involvesSensitiveData: "yes",
      securityClassification: "controlled",
      impactLevel: "cui",
      aiDecisionalImpact: "no",
      aiModelSourcing: "american_built",
      aiHumanReview: "yes",
      disseminatesToPublic: "no",
      scalable: "yes",
      topicArea: "administrative_functions",
      aiClassification: "nlp",
      stageOfDevelopment: "pre_deployment",
      highImpact: "not_high_impact",
      hasATO: "yes",
      atoSystemName: "Collaboration Suite",
      systemSource: "vendor",
      routeTo: ["governance"],
      reviewerNotes: "Advisory, chair-reviewed, no decisions about people. Approved to proceed.",
      readinessScore: "ready",
    } as Partial<FormData>),
  },

  // 14) LOG-FIN — submitted. Same commercial capability, different office —
  // which is exactly what the consolidated reporting lane exists for.
  {
    id: "es2-logfin-meeting-transcription",
    submittedAt: hoursAgo(16),
    formData: mk({
      submitterName: "Sofia Marquez",
      submitterEmail: "sofia.marquez@es2.demo",
      submitterRole: "program_manager",
      submitterOffice: "logfin",
      reviewStatus: "submitted",
      useCaseTitle: "Meeting Transcription For Program Reviews",
      useCaseDescription:
        "Commercial meeting transcription for program review sessions, producing a transcript and a decision log the program manager confirms before it is filed.",
      isWithheld: "no",
      targetAudience: "program_manager",
      impactedUsersCount: "10_50",
      painPoints: "Decisions made in program reviews are reconstructed afterwards from partial notes, and the record varies by reviewer.",
      targetUserContext: "Program managers and staff running recurring program review sessions.",
      targetUserSummary: "Program staff reconstructing decisions from partial notes.",
      coreProblem: "There is no reliable record of what was decided in a program review.",
      problemImpact: "Decisions get relitigated and the audit trail for a program decision is thin.",
      affectedBusinessUnits: ["logistics_finance"],
      problemType: ["productivity", "quality"],
      severity: "low",
      problemDefinition: "Program review decisions lack a consistent contemporaneous record.",
      proposedSolution:
        "Enable the commercial meeting transcription capability for program reviews, with the program manager confirming the decision log before it is filed to the program record.",
      keyFunctionality: ["summarization"],
      solutionSummary: "Commercial meeting transcription with a confirmed decision log filed to the program record.",
      deliveryAudience: "internal",
      userValue: "Program staff stop reconstructing decisions from partial notes.",
      userTimeSavings: "lt_1",
      otherUserImprovements: ["more_consistent_work"],
      userValueSummary: "A contemporaneous, confirmed decision record.",
      businessValue: "A defensible record of program decisions with almost no new build.",
      costSavings: "lt_50k",
      strategicBenefit: ["operational_efficiency"],
      businessValueSummary: "Cheap, defensible program decision record.",
      usptoFocusArea: ["logfin_audit_sustainment"],
      relevantOkrs: "Completeness of the program decision record.",
      alignmentSummary: "Supports audit sustainment at very low cost.",
      implementationComplexity: "low",
      resourcesNeeded: ["infrastructure"],
      dependencies: "Collaboration suite licensing; a filing rule for the confirmed decision log.",
      routeTo: ["governance"],
      readinessScore: "needs_work",
    } as Partial<FormData>),
  },

  // 15) AT&R / ACWS: Dana's finished DRAFT (FIX-54). Every intake field the form
  // asks for is filled, so the presenter can open it from My work (Continue),
  // press Assess, and send it. Governance and review fields stay empty, as for
  // any draft. Replaces the earlier unfinished sample draft (Victor Hale's).
  {
    id: "es2-atr-guidance-briefs-draft",
    submittedAt: hoursAgo(20),
    formData: mk({
      submitterName: "Dana Whitfield",
      submitterEmail: "dana.whitfield@es2.demo",
      submitterRole: "contract_specialist",
      submitterOffice: "atr",
      submitterSubOffice: "acws",
      reviewStatus: "draft",
      useCaseTitle: "AI-Drafted Briefs for New Guidance",
      useCaseDescription:
        "One-page briefs on new contracting guidance, drafted by the assistant and read by a contract specialist before they are shared. Specialists can tell in minutes whether guidance applies to their action, instead of waiting weeks.",
      isWithheld: "no",
      coreProblem:
        "New guidance runs 30 to 60 pages. Staff read each one on their own, and the same questions come back for weeks.",
      targetAudience: "contract_specialist",
      impactedUsersCount: "50_500",
      affectedBusinessUnits: ["contract_writing"],
      painPoints:
        "Staff read each new guidance document on their own, and the same questions come back for weeks.",
      targetUserContext:
        "Contract specialists who write and manage contract actions. When new guidance lands, they need to know quickly whether it applies to the action in front of them.",
      problemImpact:
        "Getting a settled answer on whether new guidance applies to a contract action takes about three weeks. Actions wait, and the same questions go to the same few experts.",
      problemType: ["process_inefficiency"],
      problemDefinition:
        "New guidance is long, each person reads it alone, and a settled answer on whether it applies takes about three weeks.",
      targetUserSummary: "Contract specialists who need to know quickly whether new guidance applies to their contract action.",
      proposedSolution:
        "When new guidance is published, the assistant drafts a one-page brief: what changed, who it applies to, and the questions it answers. A contract specialist reads every brief before it is shared. It uses published guidance only.",
      keyFunctionality: ["summarization", "question_answering"],
      solutionSummary:
        "The assistant drafts a one-page brief on each new guidance document, and a contract specialist reads it before it is shared.",
      deliveryAudience: "internal",
      userValue:
        "Specialists read one page instead of 60, and can tell in minutes whether new guidance applies to their action.",
      otherUserImprovements: ["faster_processing"],
      userValueSummary: "Specialists read one page instead of 60 and know in minutes whether guidance applies.",
      businessValue:
        "Time to a settled answer on new guidance drops from about three weeks to under one week, with fewer repeat questions to the same experts.",
      strategicBenefit: ["reduce_backlog"],
      businessValueSummary:
        "A settled answer in under one week instead of about three, with fewer repeat questions to the same experts.",
      dependencies:
        "Published guidance only. No personal data and no contract data. A contract specialist reads every brief before anyone uses it.",
      routeTo: ["draft"],
    } as Partial<FormData>),
  },
]

// ─── F4-3 (#304): spread the original records over the weeks before the reset ─
// The originals were all filed within a few days. These offsets (days before
// "now") spread them across about nine weeks and give the decided ones a real
// time to decision (median about 11 days across the whole set). Only dates
// change; no text does.
const DAY_HOURS = 24
const SCHEDULE: Record<string, { submitted: number; decided?: number }> = {
  "es2-acws-clause-recommendation": { submitted: 60, decided: 47 },
  "es2-acws-source-selection-scoring": { submitted: 63, decided: 49 },
  "es2-acws-closeout-completeness": { submitted: 16 },
  "es2-acws-migration-data-quality": { submitted: 55, decided: 45 },
  "es2-atis-course-content-refresh": { submitted: 50, decided: 39 },
  "es2-atis-readiness-gap-prediction": { submitted: 21 },
  "es2-atis-promotion-screening": { submitted: 46, decided: 31 },
  "es2-fmsaces-case-translation": { submitted: 12 },
  "es2-fmsaces-requisition-backlog": { submitted: 6 },
  "es2-adams-career-path-gap-analysis": { submitted: 4 },
  "es2-digitalmarket-vendor-past-performance": { submitted: 9 },
  "es2-logfin-supplier-past-performance": { submitted: 8 },
  "es2-bts-supplier-risk-scoring": { submitted: 7 },
  "es2-hrfm-meeting-transcription": { submitted: 40, decided: 32 },
  "es2-logfin-meeting-transcription": { submitted: 5 },
}

function reschedule(s: Submission): Submission {
  const plan = SCHEDULE[s.id]
  if (!plan) return s
  const fd = { ...(s.formData as unknown as Record<string, unknown>) }
  if (plan.decided !== undefined) {
    const at = hoursAgo(plan.decided * DAY_HOURS)
    const signoff = fd.bureauSignoff as Record<string, unknown> | undefined
    if (signoff) fd.bureauSignoff = { ...signoff, signedOffAt: at }
    const comments = fd.comments as Record<string, unknown>[] | undefined
    if (comments) fd.comments = comments.map((c) => ({ ...c, createdAt: at }))
  }
  return { ...s, submittedAt: hoursAgo(plan.submitted * DAY_HOURS), formData: fd as unknown as FormData }
}

// ─── F4-3 (#304): one plain line per record on why it sits at its risk level ─
// Stored on each record as `riskPlainReason` (not part of the shared FormData
// type, like `comments` and `bureauSignoff`). The portfolio report prints it.
const NOT_ASSESSED = "Not assessed yet; a reviewer has not answered the risk questions."
const PLAIN_REASON: Record<string, string> = {
  "es2-acws-clause-recommendation": "Suggests clauses only; the specialist accepts or rejects each one.",
  "es2-acws-source-selection-scoring": "Would decide award ratings with no person checking them.",
  "es2-acws-closeout-completeness": "Checks files only; a contracting officer makes every call.",
  "es2-acws-migration-data-quality": "Flags bad records for a person to fix; no decisions about people.",
  "es2-atis-course-content-refresh": "Drafts course updates; training developers approve every change.",
  "es2-atis-readiness-gap-prediction": "Uses personnel data, so access must be controlled; a person decides.",
  "es2-atis-promotion-screening": "Scores people for promotion; a person must decide.",
  "es2-fmsaces-case-translation": "Uses partner case data; a case manager reviews every translation.",
  "es2-hrfm-meeting-transcription": "Meeting notes with names in them; a person reviews before sharing.",
  "es2-logfin-unliquidated-obligations": "Orders a review list; analysts still decide every action.",
  "es2-logfin-invoice-mismatch-notes": "Explains a mismatch; the technician still resolves it.",
  "es2-logfin-automatic-vendor-holds": "Would hold a business's payments with no person confirming.",
  "es2-logfin-depot-parts-forecast": "Forecasts parts demand; item managers place the orders.",
  "es2-hrfm-personnel-action-completeness": "Reads personnel records; the specialist still decides what to send.",
  "es2-hrfm-reenlistment-eligibility": "Would decide a Soldier's eligibility with no person reviewing it.",
  "es2-hrfm-assignment-matching": "Would issue assignment orders with no officer approving each one.",
  "es2-hrfm-bonus-eligibility": "Would start incentive payments with no pay specialist checking.",
  "es2-hrfm-hiring-package-status": "Reads hiring records to explain status; it decides nothing.",
  "es2-bts-license-right-sizing": "Lists unused seats; license owners decide what to release.",
  "es2-bts-policy-chat-front-end": "Low risk, but repeats a tool the enterprise already has.",
  "es2-bts-access-review-evidence": "Collects evidence; the system owner signs the review.",
  "es2-bts-legacy-interface-inventory": "Builds a list for owners to confirm; no decisions about people.",
  "es2-cerp-material-master-cleanup": "Data stewards confirm every merge before anything changes.",
  "es2-cerp-interface-failure-warning": "Sends alerts to operations; people decide whether to rerun.",
  "es2-atis-instructor-feedback-themes": "Groups comments for course owners; no decisions about people.",
}

// ─── F9-3 (#373): two sample ideas carry the "Do we already have this?" answer ─
// Keyed by record; no idea is added or removed. Titles are the ES2 `toolsInUse`
// names, ids are real ones. Needs Reset Demo Data once on a live site to show.
const REUSE_CHECKS: Record<string, { choice: "use_that" | "mine_different"; matches: { id: string; title: string }[]; differenceText?: string; hoursAgo: number }> = {
  "es2-acws-closeout-completeness": {
    choice: "use_that",
    matches: [{ id: "tool-closeout-checker", title: "Contract file closeout checker" }],
    hoursAgo: 200,
  },
  "es2-hrfm-meeting-transcription": {
    choice: "mine_different",
    matches: [{ id: "tool-meeting-notes", title: "Meeting notes capture" }],
    differenceText: "The existing tool keeps the whole recording. Ours removes names before anything is shared outside the room.",
    hoursAgo: 150,
  },
}

function withReuseCheck(s: Submission): Submission {
  const r = REUSE_CHECKS[s.id]
  if (!r) return s
  const { hoursAgo: h, ...rest } = r
  return { ...s, formData: { ...s.formData, reuseCheck: { ...rest, at: hoursAgo(h) } } as unknown as FormData }
}

// ─── NL-15 (#335): a plain way to measure success on every idea ─────────────
// Added in one place, keyed by record, so the two seed files stay as written.
// A record that already names its own measure keeps it. Three are left blank on
// purpose (early, unassessed ideas) so the report's data check has something to show.
const SUCCESS_MEASURE: Record<string, string> = {
  "es2-fmsaces-requisition-backlog": "Days a requisition waits for first action; open requisitions older than 30 days.",
  "es2-adams-career-path-gap-analysis": "Share of reviewed career paths where the gap list matches the counselor's own view.",
  "es2-digitalmarket-vendor-past-performance": "Hours to pull past-performance history per vendor; number of vendors reviewed per week.",
  "es2-logfin-supplier-past-performance": "Hours to pull past-performance history per supplier; late-delivery findings caught before award.",
  "es2-bts-supplier-risk-scoring": "Supplier risk reviews finished per month; reviews that change a buying decision.",
  "es2-hrfm-meeting-transcription": "Minutes of staff time per meeting write-up; share of notes accepted with few edits.",
  "es2-logfin-meeting-transcription": "Minutes of staff time per meeting write-up; share of notes accepted with few edits.",
  "es2-atr-guidance-briefs-draft": "Days to a settled answer on new guidance; repeat questions sent to the same experts.",
  "es2-atis-instructor-feedback-themes": "Days from end of course to a revised lesson; share of recurring comments addressed each quarter.",
  "es2-hrfm-personnel-action-completeness": "Share of packets returned for a missing form or signature; days from filing to action.",
  "es2-hrfm-reenlistment-eligibility": "Counselor hours spent on routine eligibility checks; end-of-year backlog size.",
  "es2-hrfm-assignment-matching": "Days to finish an assignment cycle; share of matches the assignment officer accepts.",
  "es2-hrfm-bonus-eligibility": "Days from eligibility to payment; incentive payment errors found after the fact.",
  "es2-hrfm-duplicate-payment-check": "Duplicate payments caught before they are paid; dollars recovered after payment.",
  "es2-hrfm-record-correction-routing": "Days from a correction request to the right specialist; requests re-routed by hand.",
  "es2-hrfm-hiring-package-status": "Status calls to the hiring office per week; days a package waits unnoticed.",
  "es2-hrfm-civilian-training-due-dates": "Share of civilian staff with training current; overdue notices sent after the due date.",
  "es2-logfin-unliquidated-obligations": "Dollars of unneeded funds freed each quarter; days to finish an obligation review.",
  "es2-logfin-invoice-mismatch-notes": "Time to resolve a mismatched invoice; mismatches that reopen after resolution.",
  "es2-logfin-automatic-vendor-holds": "Days a questionable payment stays unflagged; vendors held in error.",
  "es2-logfin-duplicate-payment-check": "Duplicate payments caught before they are paid; dollars recovered after payment.",
  "es2-logfin-depot-parts-forecast": "Forecast error against actual parts demand; parts shortages at the depot each quarter.",
  "es2-logfin-fund-balance-variance": "Days to explain a fund balance variance; variances found only at quarter close.",
  "es2-bts-license-right-sizing": "Software seats released each renewal cycle; dollars saved against last year's licenses.",
  "es2-bts-policy-chat-front-end": "Policy questions answered without a help desk ticket; hosting cost per answered question.",
  "es2-bts-support-request-routing": "Minutes from a support request to the right team; requests moved between teams.",
  "es2-bts-access-review-evidence": "Hours to gather access review evidence; findings from missing evidence.",
  "es2-bts-legacy-interface-inventory": "Share of legacy interfaces with a named owner; interfaces found after an outage.",
  "es2-cerp-material-master-cleanup": "Duplicate material records merged; ordering errors caused by bad part descriptions.",
  "es2-cerp-support-request-routing": "Minutes from a support request to the right team; requests moved between teams.",
  "es2-cerp-interface-failure-warning": "Minutes from an interface failure to the alert; failed jobs rerun before users notice.",
}

function withSuccessMeasure(s: Submission): Submission {
  const fd = s.formData as unknown as Record<string, unknown>
  const own = String(fd.successMetrics ?? "").trim()
  const measure = SUCCESS_MEASURE[s.id]
  if (own || !measure) return s
  return { ...s, formData: { ...s.formData, successMetrics: measure } as unknown as FormData }
}

function withPlainReason(s: Submission): Submission {
  // FIX-55: a draft has no reviewed level yet, and Continue carries its form data into the
  // record. A stored "Not assessed yet" line would outlive the reviewer's answers.
  if (s.formData.reviewStatus === "draft") return s
  const reason = PLAIN_REASON[s.id] ?? NOT_ASSESSED
  return { ...s, formData: { ...s.formData, riskPlainReason: reason } as unknown as FormData }
}

// ─── F4-5 (#310): an approved record carries its decider's confirmations ─────
// The decision checklist (components/submissions/locked-governance.tsx) reads
// `rmfProfileReview` and `governanceCaptureReview`. Without them an approved
// record shows "Not confirmed before approval" and "0 confirmed by the
// reviewer". So each approved record gets both, written by the person who
// decided it and timed shortly before the decision. Rejected records stay as
// they are: the reviewer may have stopped early.
// The governance fields the checklist counts (GOVERNANCE_FIELD_KEYS in
// lib/submissionReadiness.ts). Copied, not imported: that module pulls in
// lib/formConfig.ts, which uses React hooks, and this seed also loads in the
// server route app/api/seed/route.ts. Only fields with an answer get an entry;
// the seed test pins that every applicable field is covered.
const GOVERNANCE_KEYS = [
  "stageOfDevelopment", "highImpact", "highImpactJustification", "topicArea", "aiClassification",
  "disseminatesToPublic", "scalable", "hasATO", "atoSystemName", "systemSource", "systemSourceVendorName",
  "operationalDate", "trainingDataDescription", "hasPii", "demographicFeatures", "customCode",
  "preDeploymentTesting", "aiImpactAssessmentCompleted", "aiImpactAssessment", "independentReviewConducted",
  "ongoingMonitoringPlan", "operatorTrainingEstablished", "failSafeMechanism", "humanOversightAppeal",
  "publicConsultationSteps",
]

const CONFIRMATION_RATIONALE: Record<string, string> = {
  highImpact: "Confirmed against the high-impact factors on the record.",
  stageOfDevelopment: "Confirmed against the stage the program office reported.",
}

function withDeciderConfirmations(s: Submission): Submission {
  const fd = s.formData as unknown as Record<string, unknown>
  if (fd.reviewStatus !== "approved") return s
  const signoff = fd.bureauSignoff as { signedOffByName: string; signedOffByEmail: string; signedOffAt: string } | undefined
  if (!signoff) return s
  const decidedMs = new Date(signoff.signedOffAt).getTime()
  const at = (minutesBefore: number) => new Date(decidedMs - minutesBefore * 60_000).toISOString()

  const entries: GovernanceFieldReviewEntry[] = GOVERNANCE_KEYS.flatMap((field) => {
    const value = fd[field] as string | string[] | undefined
    const present = Array.isArray(value) ? value.length > 0 : !!value
    if (!present) return []
    return [
      {
        field,
        decision: "confirmed" as const,
        proposedValue: value!,
        finalValue: value!,
        rationale: CONFIRMATION_RATIONALE[field] ?? "",
      },
    ]
  })
  const governanceCaptureReview: GovernanceCaptureReview = {
    entries,
    byName: signoff.signedOffByName,
    byEmail: signoff.signedOffByEmail,
    at: at(45),
  }
  const rmfProfileReview = {
    decision: "confirmed" as const,
    proposedOverall: resolveRmfProfile(s, es2).profile.overall,
    byName: signoff.signedOffByName,
    byEmail: signoff.signedOffByEmail,
    at: at(30),
  }
  return { ...s, formData: { ...fd, governanceCaptureReview, rmfProfileReview } as unknown as FormData }
}

// ─── FIX-11: every open sample idea names the person holding it ──────────────
// The office's reviewer (db/migrations/es2/0001_es2_users_seed.sql), so the
// portfolio report's "who holds it" names a person, not an office. Decided and
// draft ideas are left as they are.
const OFFICE_REVIEWER: Record<string, { name: string; email: string }> = {
  atr: { name: "Alan Brooks", email: "alan.brooks@es2.demo" },
  hrfm: { name: "Jordan Pierce", email: "jordan.pierce@es2.demo" },
  logfin: { name: "Karen Udall", email: "karen.udall@es2.demo" },
  bts: { name: "Derek Hsu", email: "derek.hsu@es2.demo" },
  cerp: { name: "Maria Santos", email: "maria.santos@es2.demo" },
}
const OPEN = new Set(["submitted", "in_review", "needs_info"])

function withAssignedReviewer(s: Submission): Submission {
  const fd = s.formData as unknown as Record<string, unknown>
  if (!OPEN.has(getStatus(s)) || fd.assignedReviewerEmail) return s
  const r = OFFICE_REVIEWER[getBusinessUnit(s)]
  if (!r) return s
  return { ...s, formData: { ...fd, assignedReviewerName: r.name, assignedReviewerEmail: r.email } as unknown as FormData }
}

// ─── IB-2: a believable spread of next steps on the cleared sample ideas ─────
// Sample data. Built by replaying each idea's moves through applyNextStepChange
// (lib/nextSteps.ts), the same rules the server route uses, so a seeded record
// can never be one the route would refuse. Every time and date is worked out
// from now. Avery Lang (the enterprise admin) decides; owners are people already
// in db/migrations/es2/0001_es2_users_seed.sql, and nobody owns their own idea
// unless they lead its office. Cleared ideas not listed here stay "to decide".
// Vendor demos is empty on purpose: there are only nine cleared ideas.
const AVERY: Person = { name: "Avery Lang", email: "avery.lang@es2.demo" }
const P = {
  alan: { name: "Alan Brooks", email: "alan.brooks@es2.demo" },
  nora: { name: "Nora Quist", email: "nora.quist@es2.demo" },
  victor: { name: "Victor Hale", email: "victor.hale@es2.demo" },
  jordan: { name: "Jordan Pierce", email: "jordan.pierce@es2.demo" },
  karen: { name: "Karen Udall", email: "karen.udall@es2.demo" },
  derek: { name: "Derek Hsu", email: "derek.hsu@es2.demo" },
} satisfies Record<string, Person>

type SeedMove =
  | { daysAgo: number; track: TrackId; owner: Person; reason: string; milestone?: { text: string; dueInDays: number } }
  | { daysAgo: number; note: string; stepsDone?: string[]; blockedReason?: string }

const NEXT_STEP_PLAN: Record<string, SeedMove[]> = {
  "es2-acws-clause-recommendation": [
    { daysAgo: 40, track: "pilot", owner: P.alan, reason: "A small pilot is the safest way to start.", milestone: { text: "Pilot group finishes the first month", dueInDays: -20 } },
    { daysAgo: 12, track: "fielded", owner: P.alan, reason: "Pilot measures were met." },
    { daysAgo: 6, note: "Authorized, listed in the inventory, first report sent.", stepsDone: ["authorized", "inventory", "measures_reported"] },
  ],
  "es2-acws-migration-data-quality": [
    { daysAgo: 36, track: "pilot", owner: P.nora, reason: "The need is clear and a pilot can start with one office.", milestone: { text: "Pilot group starts using it", dueInDays: 10 } },
    { daysAgo: 3, note: "Measures set. Waiting on file access.", stepsDone: ["measures"], blockedReason: "Waiting on access to the transferred contract files." },
  ],
  "es2-atis-course-content-refresh": [
    { daysAgo: 30, track: "build_in_house", owner: P.victor, reason: "Our own team can build this.", milestone: { text: "First version to the course owners", dueInDays: -6 } },
    { daysAgo: 12, note: "Team named and funding confirmed.", stepsDone: ["team"] },
  ],
  "es2-hrfm-meeting-transcription": [
    { daysAgo: 28, track: "market_research", owner: P.jordan, reason: "Check what the market offers first." },
    { daysAgo: 14, track: "buy", owner: P.jordan, reason: "Market research found a product that fits.", milestone: { text: "Contract package to the contracting office", dueInDays: 21 } },
    { daysAgo: 5, note: "Buying path picked.", stepsDone: ["path"] },
  ],
  "es2-logfin-unliquidated-obligations": [
    { daysAgo: 15, track: "market_research", owner: P.karen, reason: "See what is on the market before spending money.", milestone: { text: "Market research summary written", dueInDays: 12 } },
    { daysAgo: 4, note: "Need written in plain words.", stepsDone: ["need"] },
  ],
  "es2-bts-license-right-sizing": [
    { daysAgo: 12, track: "use_what_we_have", owner: P.derek, reason: "An enterprise license already covers most of this.", milestone: { text: "Seats set up for the first office", dueInDays: 7 } },
    { daysAgo: 2, note: "Tool confirmed to fit.", stepsDone: ["fits"] },
  ],
}

const SUGGESTIONS: Record<string, { track: TrackId; by: Person; daysAgo: number }> = {
  "es2-logfin-invoice-mismatch-notes": { track: "use_what_we_have", by: P.karen, daysAgo: 6 },
}

function withNextStep(s: Submission): Submission {
  const moves = NEXT_STEP_PLAN[s.id]
  const suggestion = SUGGESTIONS[s.id]
  if (!moves && !suggestion) return s
  const at = (days: number) => hoursAgo(days * DAY_HOURS)
  const dueOn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  let cur: NextStep | null = null
  const apply = (change: NextStepChange, actor: Person, daysAgo: number) => {
    const r = applyNextStepChange(cur, change, actor, at(daysAgo))
    if (!r.ok) throw new Error(`Seed next step for ${s.id}: ${r.error}`)
    cur = r.nextStep
  }
  if (suggestion) apply({ type: "suggest", track: suggestion.track }, suggestion.by, suggestion.daysAgo)
  for (const m of moves ?? []) {
    if ("track" in m) {
      apply({ type: "set_track", track: m.track, owner: m.owner, reason: m.reason, milestone: m.milestone ? { text: m.milestone.text, due: dueOn(m.milestone.dueInDays) } : null }, AVERY, m.daysAgo)
    } else {
      apply({ type: "update", note: m.note, ...(m.stepsDone ? { stepsDone: m.stepsDone } : {}), ...(m.blockedReason ? { blocked: { reason: m.blockedReason } } : {}) }, cur!.owner ?? AVERY, m.daysAgo)
    }
  }
  return { ...s, formData: { ...s.formData, nextStep: cur } as unknown as FormData }
}

// ─── FIX-19: sample numbers an executive compares on ─────────────────────────
// Compare and decide reads "Strategic alignment", "Feasibility" and "Estimated
// cost to deliver". Every cleared and in-review sample idea carries all three,
// in the field's own format (a sentence, a sentence, a dollar figure). A line a
// sample idea already has is kept; only a blank is filled. All of it is sample.
const COMPARE_NUMBERS: Record<string, { alignment: string; feasibility: string; cost: string }> = {
  "es2-acws-clause-recommendation": { alignment: "Directly advances faster, more accurate contract actions and audit readiness.", feasibility: "In pilot inside an accredited system.", cost: "$140,000" },
  "es2-acws-closeout-completeness": { alignment: "Direct fit with audit readiness and data quality.", feasibility: "Low complexity once the checklist is machine-readable.", cost: "$65,000" },
  "es2-acws-migration-data-quality": { alignment: "Advances audit readiness and the standardized, shared data goal.", feasibility: "Pilot running against the first cleanup wave.", cost: "$95,000" },
  "es2-atis-course-content-refresh": { alignment: "Squarely on the current, accessible training content priority.", feasibility: "Pilot on one catalog area.", cost: "$110,000" },
  "es2-atis-readiness-gap-prediction": { alignment: "Supports training currency by making the gap visible before it is reported.", feasibility: "Depends on completion history quality.", cost: "$180,000" },
  "es2-atis-instructor-feedback-themes": { alignment: "Helps course updates follow what instructors report, on the training currency priority.", feasibility: "Feasible with existing feedback forms; themes are advisory and a person reviews each one.", cost: "$45,000" },
  "es2-hrfm-meeting-transcription": { alignment: "Low-risk enablement of an existing commercial capability.", feasibility: "Ready to use: an existing commercial tool, no new build.", cost: "$25,000" },
  "es2-hrfm-personnel-action-completeness": { alignment: "Supports accurate personnel actions and fewer returned packets.", feasibility: "Straightforward: a checklist comparison on packets already in the system.", cost: "$55,000" },
  "es2-hrfm-assignment-matching": { alignment: "Speeds assignment decisions, but a person must decide who is assigned.", feasibility: "Feasible only as advice; issuing orders directly needs a human decision.", cost: "$210,000" },
  "es2-hrfm-bonus-eligibility": { alignment: "Targets faster incentive pay decisions; fairness checks are needed first.", feasibility: "Feasible only with a person reviewing each case.", cost: "$90,000" },
  "es2-logfin-unliquidated-obligations": { alignment: "Directly supports audit readiness by ordering the reviews that matter most.", feasibility: "Feasible on existing financial data with no new system.", cost: "$75,000" },
  "es2-logfin-invoice-mismatch-notes": { alignment: "Cuts time spent explaining payment mismatches and supports audit readiness.", feasibility: "Straightforward: reads the invoice and the receipt already on file.", cost: "$60,000" },
  "es2-logfin-depot-parts-forecast": { alignment: "Supports sustainment by seeing spare parts demand before a repair stalls.", feasibility: "Depends on the quality of depot repair history.", cost: "$160,000" },
  "es2-bts-license-right-sizing": { alignment: "Squarely on reducing duplicate systems and spend.", feasibility: "Straightforward: compares license counts with actual use.", cost: "$35,000" },
  "es2-bts-access-review-evidence": { alignment: "Supports audit readiness by assembling account access evidence.", feasibility: "Feasible on existing access logs.", cost: "$70,000" },
  "es2-cerp-material-master-cleanup": { alignment: "Advances the standardized, shared data goal ahead of consolidation.", feasibility: "Feasible in waves; each correction is confirmed by a person.", cost: "$130,000" },
  "es2-cerp-interface-failure-warning": { alignment: "Protects consolidated ERP operations by warning before a nightly job fails.", feasibility: "Feasible on existing job logs.", cost: "$50,000" },
}

function withCompareNumbers(s: Submission): Submission {
  const n = COMPARE_NUMBERS[s.id]
  if (!n) return s
  const fd = s.formData as unknown as Record<string, unknown>
  const keep = (key: string, value: string) => (String(fd[key] ?? "").trim() ? fd[key] : value)
  return {
    ...s,
    formData: {
      ...s.formData,
      alignmentSummary: keep("alignmentSummary", n.alignment),
      feasibilitySummary: keep("feasibilitySummary", n.feasibility),
      estimatedCost: n.cost,
    } as unknown as FormData,
  }
}

export const es2SeedSubmissions: Submission[] = [...BASE_SEED.map(reschedule), ...es2CpeSeedSubmissions]
  .map(withDeciderConfirmations)
  .map(withPlainReason)
  .map(withSuccessMeasure)
  .map(withReuseCheck)
  .map(withNextStep)
  .map(withCompareNumbers)
  .map(withAssignedReviewer)
