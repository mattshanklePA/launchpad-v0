"use client"

import { Fragment, useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { accessRedirect } from "@/lib/accessRedirect"
import { getSession, hasAdminAccess, isAdmin, logout, ensureSeeded, type Session } from "@/lib/auth"
import { formatKeystoneDate } from "@/lib/dateFormat"
import { UserManagement } from "@/components/admin/user-management"
import { useToast } from "@/components/ui/use-toast"
import { errToDetail } from "@/lib/errToDetail"
import { LogOut, Loader2 } from "lucide-react"
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { TenantCard as Card } from "@/components/cockpit/tenant-card"
import { Button } from "@/components/ui/button"
import { TenantBadge as Badge } from "@/components/cockpit/tenant-badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SectionTitle } from "@/components/cockpit/section-title"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { getSubmissions, type Submission } from "@/lib/submissions"
import { clearSubmissions } from "@/lib/submissions"
import { clearAllDrafts, syncDraftsWithDemoReset } from "@/lib/demoReset"
import { FormConfigPanel } from "@/components/admin/form-config-panel"
import { formConfigLockedNote } from "@/lib/formConfig"
import { DataProvider, useDataProvider } from "@/components/data-provider"
import { ComparisonView } from "@/components/admin/comparison-view"
import { DecisionCenter } from "@/components/admin/decision-center"
import { CheckCircle2, Circle, Scale, Sparkles } from "lucide-react"
import {
  FileText,
  TrendingUp,
  Plus,
  Edit,
  Trash2,
  Download,
  Eye,
  Clock,
  CheckCircle,
  AlertCircle,
  LayoutGrid,
  TableIcon,
  ChevronDown,
  ChevronRight,
  ArrowRight,
} from "lucide-react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Header } from "@/components/layout/header"
import { CockpitShell } from "@/components/cockpit/cockpit-shell"
import { getDashboardScope } from "@/lib/dashboard/scope"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getTenant, type TenantConfig } from "@/lib/tenant"
import { getFocusAreasForUnit } from "@/lib/strategicFocusAreas"
import { getStatus, STATUS_ORDER, STATUS_LABEL, visibleSubmissions, businessUnitLabel } from "@/lib/reviewWorkflow"
import { decisionCenterCandidates } from "@/lib/decisionCenter"

// Real USPTO strategic objectives:
//   - 2022-2026 Strategic Plan — 5 agency-wide goals
//   - January 2025 AI Strategy — 5 AI-specific priorities
// Sources: uspto.gov/about-us/performance-and-planning/strategy-and-reporting
//          uspto.gov/initiatives/artificial-intelligence/ai-strategy
const mockOKRs = [
  // ===== Department of War AI Adoption Strategy =====
  {
    id: 1,
    title: "Invest in interoperable, federated infrastructure",
    description:
      "Build the connective infrastructure that lets data and AI move securely across commands and the enterprise.",
    category: "AI Adoption Goal",
    status: "active",
    progress: 45,
  },
  {
    id: 2,
    title: "Advance the data, analytics, and AI ecosystem",
    description:
      "Field the tools, models, and partnerships that turn data into decision advantage for the warfighter.",
    category: "AI Adoption Goal",
    status: "active",
    progress: 50,
  },
  {
    id: 3,
    title: "Expand digital talent management",
    description:
      "Grow and retain the workforce able to build, evaluate, and oversee AI across the Department.",
    category: "AI Adoption Goal",
    status: "active",
    progress: 35,
  },
  {
    id: 4,
    title: "Improve foundational data management",
    description:
      "Make data visible, accessible, understandable, linked, and trustworthy across the Department of War.",
    category: "AI Adoption Goal",
    status: "active",
    progress: 40,
  },
  {
    id: 5,
    title: "Deliver capabilities for enduring decision advantage",
    description:
      "Get responsible AI into the hands of decision-makers and the warfighter to sustain enduring advantage.",
    category: "AI Adoption Goal",
    status: "active",
    progress: 30,
  },
  // ===== Responsible AI (Department of War AI Ethical Principles) =====
  {
    id: 6,
    title: "Responsible",
    description:
      "Personnel exercise appropriate judgment and care, and remain accountable for AI development and use.",
    category: "Responsible AI Principle",
    status: "active",
    progress: 40,
  },
  {
    id: 7,
    title: "Equitable",
    description: "Take deliberate steps to minimize unintended bias in AI capabilities.",
    category: "Responsible AI Principle",
    status: "active",
    progress: 35,
  },
  {
    id: 8,
    title: "Traceable",
    description: "Ensure transparent, auditable methodologies, data sources, and design procedures.",
    category: "Responsible AI Principle",
    status: "active",
    progress: 30,
  },
  {
    id: 9,
    title: "Reliable",
    description: "AI has explicit, well-defined uses, tested for safety and security across its lifecycle.",
    category: "Responsible AI Principle",
    status: "active",
    progress: 25,
  },
  {
    id: 10,
    title: "Governable",
    description:
      "Design AI to detect and avoid unintended behavior, with the ability to disengage or deactivate.",
    category: "Responsible AI Principle",
    status: "active",
    progress: 30,
  },
]

// DoW's OKR seed list mirrors its own AI Adoption Strategy/Ethical Principles
// (see mockOKRs above) and stays as-is for the dow tenant. Every other tenant
// derives its seed list from its own tenant.focusAreas so this tab never shows
// another org's strategic priorities. When a bureau is selected (DoC) and that
// bureau declares its own `focusAreas`, its priorities are shown instead of the
// department-wide list; USPTO/DoW bureaus never declare `focusAreas`, so this
// falls through to the department list for them unchanged.
function getDefaultOKRs(tenant: TenantConfig, bureau?: string) {
  if (tenant.id === "dow") return mockOKRs
  return getFocusAreasForUnit(bureau).map((fa, i) => ({
    id: i + 1,
    title: fa.label,
    description: fa.description || fa.category,
    category: fa.category,
    status: "active",
    progress: 50,
  }))
}

const mockDrafts = [
  {
    id: "draft-001",
    title: "NLP-Powered Prior Art Search Enhancement",
    submitter: "Jane Smith",
    department: "Patents",
    lastUpdated: "2025-03-15",
    status: "in_progress",
    completionRate: 85,
    step: 8,
    isWithheld: "other",
    readinessScore: "ready" as const,
  },
  {
    id: "draft-002",
    title: "Automated Trademark Classification System",
    submitter: "Mike Johnson",
    department: "Trademarks",
    lastUpdated: "2025-02-28",
    status: "needs_review",
    completionRate: 100,
    step: 10,
    isWithheld: "no",
    readinessScore: "ready" as const,
  },
  {
    id: "draft-003",
    title: "Predictive Analytics for Application Routing",
    submitter: "Sarah Davis",
    department: "OCIO",
    lastUpdated: "2025-01-22",
    status: "stalled",
    completionRate: 45,
    step: 5,
    isWithheld: "no",
    readinessScore: "early_stage" as const,
  },
]

const mockSubmitted = [
  {
    id: "sub-001",
    title: "AI-Enhanced Patent Prior Art Search System",
    submitter: "Dr. Emily Chen",
    department: "Patents",
    submissionDate: "2024-01-10",
    status: "under_review",
    priority: "high",
    assignedReviewer: "John Martinez",
    estimatedReviewDate: "2024-01-25",
    routedTo: ["AI Governance Council", "Rally"],
    executiveSummary: "Proposes an NLP-powered enhancement to prior art search that would reduce examiner search time by 30-40% across 8,000+ patent examiners. Directly supports OKR 2.1 (examination efficiency) with a realistic 12-month implementation timeline. Feasibility is strong given existing Patent Center API infrastructure.",
  },
  {
    id: "sub-002",
    title: "Trademark Similarity Detection ML Model",
    submitter: "Alex Rodriguez",
    department: "Trademarks",
    submissionDate: "2024-01-08",
    status: "approved",
    priority: "medium",
    assignedReviewer: "Sarah Kim",
    estimatedReviewDate: "2024-01-20",
    routedTo: ["Rally"],
    executiveSummary: "ML-based trademark similarity detection to replace manual visual comparison. Targets 32 trademark examiners with estimated 2-hour daily time savings. Moderate implementation complexity with dependency on image processing infrastructure.",
  },
  {
    id: "sub-003",
    title: "Automated Application Routing Intelligence",
    submitter: "Michael Thompson",
    department: "OCIO",
    submissionDate: "2024-01-05",
    status: "in_development",
    priority: "high",
    assignedReviewer: "Lisa Wang",
    estimatedReviewDate: "2024-01-18",
    routedTo: ["AI Governance Council"],
    executiveSummary: "Predictive routing system to auto-assign incoming applications based on examiner expertise and workload. High strategic value for pendency reduction, but significant integration complexity with legacy assignment systems.",
  },
  {
    id: "sub-004",
    title: "Natural Language Processing for Legal Documents",
    submitter: "Jennifer Davis",
    department: "OGC",
    submissionDate: "2024-01-03",
    status: "deployed",
    priority: "low",
    assignedReviewer: "Robert Brown",
    estimatedReviewDate: "2024-01-15",
    routedTo: ["Rally", "AI Governance Council"],
    executiveSummary: "NLP tool for OGC attorneys to accelerate legal document review and extract key provisions. Narrow user base but high per-user impact. Successfully deployed with positive adoption metrics.",
  },
  {
    id: "sub-005",
    title: "Predictive Analytics Dashboard for Examination Workflow",
    submitter: "David Wilson",
    department: "Patents",
    submissionDate: "2023-12-28",
    status: "rejected",
    priority: "medium",
    assignedReviewer: "Amanda Taylor",
    estimatedReviewDate: "2024-01-12",
    routedTo: ["AI Governance Council"],
    executiveSummary: "Dashboard concept for examination workflow analytics. Rejected due to overlap with existing BI tools and insufficient differentiation from current reporting capabilities.",
  },
]

// Visual treatment per pipeline status, used by the Idea Pipeline Funnel below.
const FUNNEL_STYLES: Record<string, { bg: string; border: string; text: string; subtext: string }> = {
  submitted: { bg: "bg-blue-100", border: "border-blue-300", text: "text-blue-700", subtext: "text-blue-600" },
  in_review: { bg: "bg-blue-200", border: "border-blue-400", text: "text-blue-800", subtext: "text-blue-700" },
  needs_info: { bg: "bg-amber-100", border: "border-amber-400", text: "text-amber-800", subtext: "text-amber-700" },
  approved: { bg: "bg-green-100", border: "border-green-400", text: "text-green-700", subtext: "text-green-600" },
  rejected: { bg: "bg-red-100", border: "border-red-300", text: "text-red-700", subtext: "text-red-600" },
}

// Wrapper that provides shared app data to the admin page. The actual page
// logic lives in AdminPageInner so it can call useDataProvider().
// Reset Demo Data runs three sequential awaits and takes tens of seconds; the
// button reports which one is in flight rather than one undifferentiated
// spinner, so a slow reset never reads as a hung page.
type ResetStage = "clearing" | "seeding" | "refreshing"

const RESET_STAGE_LABEL: Record<ResetStage, string> = {
  clearing: "Clearing submissions…",
  seeding: "Re-seeding demo data…",
  refreshing: "Refreshing…",
}


// NL-9 (#290): ES2-only (features.cockpitLook) restyle of the admin tab strip,
// section headings and table heads. Other tenants keep today's markup.
const COCKPIT_TABS_LIST =
  "flex h-auto w-full flex-wrap justify-start gap-1 rounded-none border-b-2 border-[var(--ks-amber)] bg-transparent p-0"
const COCKPIT_TAB =
  "rounded-none border-b-[3px] border-transparent px-4 py-2 text-[var(--ks-ink-900)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ks-active-blue)] focus-visible:ring-0 data-[state=active]:border-[var(--ks-basalt)] data-[state=active]:bg-transparent data-[state=active]:font-bold data-[state=active]:shadow-none"
const COCKPIT_TH =
  "bg-white font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]"

function AdminHeading({ cockpit, title }: { cockpit: boolean; title: string }) {
  if (cockpit) return <SectionTitle title={title} />
  return <h2 className="text-2xl font-bold">{title}</h2>
}

export default function AdminPage() {
  return (
    <DataProvider>
      <AdminPageInner />
    </DataProvider>
  )
}

function AdminPageInner() {
  const tenant = getTenant()
  // Bureaus that declare their own strategic priorities (DoC only) — when one
  // is selected, the OKR tab shows that bureau's focusAreas instead of the
  // department-wide list. Empty selection = unscoped/department-level.
  const bureausWithFocusAreas = tenant.unit.options.filter((o) => (o.focusAreas?.length ?? 0) > 0)
  const [okrBureau, setOkrBureau] = useState<string>("")
  const [okrs, setOKRs] = useState(() => getDefaultOKRs(tenant))

  useEffect(() => {
    setOKRs(getDefaultOKRs(tenant, okrBureau))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [okrBureau])
  const [editingOKR, setEditingOKR] = useState<number | null>(null)
  const [newOKR, setNewOKR] = useState({ title: "", description: "", category: "" })
  const [draftsViewMode, setDraftsViewMode] = useState<"cards" | "table">("cards")
  const [expandedSummaries, setExpandedSummaries] = useState<Set<string>>(new Set())
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [selectedForCompare, setSelectedForCompare] = useState<Set<string>>(new Set())
  const [showComparison, setShowComparison] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [tab, setTab] = useState("overview")
  const router = useRouter()
  const { loaded: dataLoaded, refetchSubmissions } = useDataProvider()
  const { toast } = useToast()
  const [resettingDemoData, setResettingDemoData] = useState(false)
  const [resetStage, setResetStage] = useState<ResetStage | null>(null)
  const [clearingSubmissions, setClearingSubmissions] = useState(false)

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab")
    if (t) setTab(t)
  }, [])

  // ─── Auth gate: redirect to /login if not an admin or reviewer ───
  useEffect(() => {
    ensureSeeded()
    const s = getSession()
    if (!hasAdminAccess(s)) {
      // Signed in without access goes home, never to /login (which would send
      // them straight back here, forever). See lib/accessRedirect.ts.
      router.replace(accessRedirect(s, ["admin", "reviewer"], "/admin") ?? "/home")
      return
    }
    setSession(s)
    setAuthChecked(true)
  }, [router])

  // Re-hydrate the local submissions array whenever the cache changes, scoped
  // to the viewer (bureau-scoped admins/reviewers only see their own bureau —
  // see lib/reviewWorkflow's visibleSubmissions).
  useEffect(() => {
    if (dataLoaded && session) {
      const viewer = { role: session.role, email: session.email, businessUnit: session.businessUnit, office: session.office }
      setSubmissions(visibleSubmissions(getSubmissions(), viewer))
      setHydrated(true)
    }
  }, [dataLoaded, session])

  const handleLogout = () => {
    logout()
    router.replace("/login")
  }

  // Reset Demo Data — wipes Supabase and re-inserts this tenant's deterministic
  // seed set. Runs async with a spinner + disabled buttons so a slow request
  // never reads as a frozen page, then refreshes the shared submissions cache
  // (no full page reload, so a slow network can't interrupt anything mid-flight).
  const handleResetDemoData = async () => {
    if (
      !confirm(
        tenant.features.cockpitLook
          ? "Delete every idea on this demo site and load the sample ideas again? Every visitor sees the change. This cannot be undone."
          : `Reset all ${tenant.orgName} demo submissions to the golden demo state? This wipes and re-seeds every visitor's view and cannot be undone.`,
      )
    )
      return
    setResettingDemoData(true)
    setResetStage("clearing")
    try {
      await clearSubmissions()
      setResetStage("seeding")
      const res = await fetch("/api/seed", { method: "POST" })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(json?.detail || json?.error || `Reset failed (${res.status})`)
      }
      if (json?.seeded === false && (json?.existingCount ?? 0) > 0) {
        throw new Error("Clearing existing submissions didn't fully complete, so the reset was skipped. Try again.")
      }
      // Drafts live in each browser, not the database. Clear this browser's
      // now; other browsers clear theirs on next load via the reset stamp
      // (lib/demoReset.ts). Without the stamp (demo_state not migrated),
      // still clear here so the admin's own view is clean.
      try {
        if (json?.resetAt) syncDraftsWithDemoReset(json.resetAt, window.localStorage)
        else clearAllDrafts(window.localStorage)
      } catch {
        /* storage unavailable (private mode) — nothing to clear */
      }
      setResetStage("refreshing")
      await refetchSubmissions()
      toast({
        title: "Demo data reset",
        // FIX-11: plain words on ES2; other sites unchanged.
        description: tenant.features.cockpitLook
          ? `${json?.insertedCount ?? "The"} sample idea${json?.insertedCount === 1 ? " is" : "s are"} back. Reload and check the count.`
          : `Restored ${json?.insertedCount ?? "the"} ${tenant.orgName} demo submission${json?.insertedCount === 1 ? "" : "s"} to the golden state.`,
      })
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Reset failed",
        description: error instanceof Error ? error.message : errToDetail(error),
      })
    } finally {
      setResettingDemoData(false)
      setResetStage(null)
    }
  }

  const handleClearAllSubmissions = async () => {
    if (!confirm("Clear ALL submissions in the database (visible to every visitor)? This cannot be undone.")) return
    setClearingSubmissions(true)
    try {
      await clearSubmissions()
      await refetchSubmissions()
      toast({ title: "Submissions cleared", description: "All submissions have been removed." })
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Clear failed",
        description: error instanceof Error ? error.message : errToDetail(error),
      })
    } finally {
      setClearingSubmissions(false)
    }
  }

  const toggleCompareSelect = (id: string) => {
    setSelectedForCompare((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else if (next.size < 4) next.add(id)
      return next
    })
  }

  const clearCompareSelect = () => {
    setSelectedForCompare(new Set())
    setShowComparison(false)
  }

  // Submissions are hydrated from the shared cache via the dataLoaded effect
  // above — no separate mount hydration needed now that data lives in Supabase.

  // Shape submissions to match the UI's expected "draft" structure so the
  // existing rendering code works unchanged.
  const officeLabel = (o: string): string => {
    const map: Record<string, string> = {
      patents: "Patents",
      trademarks: "Trademarks",
      ocio: "OCIO",
      ocfo: "OCFO",
      ogc: "OGC",
      opia: "OPIA",
      hr: "Human Resources",
      other: "Other",
    }
    return map[o] || (o ? o : "Unknown")
  }
  const realDrafts = submissions.map((s) => ({
    id: s.id,
    title: s.formData.useCaseTitle || "Untitled idea",
    submitter: s.formData.submitterName || "Anonymous",
    department: officeLabel(s.formData.submitterOffice || ""),
    lastUpdated: formatKeystoneDate(s.submittedAt),
    status: "needs_review" as const,
    completionRate: 100,
    step: 11,
    isWithheld: s.formData.isWithheld || "",
    readinessScore: (s.formData.readinessScore || "needs_work") as
      | "ready"
      | "needs_work"
      | "early_stage",
  }))

  // Prefer real submissions; fall back to mocks only if there are none yet,
  // so the demo still shows visual content on a fresh browser.
  const drafts = hydrated && realDrafts.length > 0 ? realDrafts : []

  // --- Overview stats + funnel (derived from the real pipeline, not mocked) ---
  const statusCounts = STATUS_ORDER.reduce<Record<string, number>>((acc, st) => {
    acc[st] = submissions.filter((s) => getStatus(s) === st).length
    return acc
  }, {})
  const totalSubmissions = submissions.length

  // The "submitted" tab embeds DecisionCenter, which — like the standalone
  // /decisions page — only ever shows candidates a reviewer has approved
  // (lib/decisionCenter's decisionCenterCandidates). `submissions` above
  // stays the full scoped set: the funnel/pipeline/table views on this page
  // need every status, not just approved.
  const decisionCenterSubmissions = useMemo(() => {
    if (!session) return []
    const viewer = { role: session.role, email: session.email, businessUnit: session.businessUnit, office: session.office }
    return decisionCenterCandidates(submissions, viewer)
  }, [submissions, session])
  const approvedCount = statusCounts.approved || 0
  const rejectedCount = statusCounts.rejected || 0
  const decidedCount = approvedCount + rejectedCount
  const successRateLabel = decidedCount > 0 ? `${Math.round((approvedCount / decidedCount) * 100)}%` : "—"
  const inVettingCount = totalSubmissions - approvedCount - rejectedCount
  const recentSubmissions = [...submissions]
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
    .slice(0, 3)

  // --- Analytics (derived from the real pipeline, not random) ---
  const buCounts = drafts.reduce<Record<string, number>>((acc, d) => {
    const key = d.department || "Unknown"
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})
  const buRows = Object.entries(buCounts).sort((a, b) => b[1] - a[1])
  const maxBuCount = Math.max(1, ...buRows.map(([, n]) => n))
  const readinessCounts = drafts.reduce<Record<string, number>>((acc, d) => {
    const key = d.readinessScore || "needs_work"
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})
  const readinessRows: { key: string; label: string; color: string }[] = [
    { key: "ready", label: "Ready", color: "bg-green-500" },
    { key: "needs_work", label: "Needs Work", color: "bg-amber-500" },
    { key: "early_stage", label: "Early Stage", color: "bg-gray-400" },
  ]
  const totalDrafts = drafts.length || 1

  const toggleSummary = (id: string) => {
    setExpandedSummaries(prev => {
      const newSet = new Set(prev)
      if (newSet.has(id)) {
        newSet.delete(id)
      } else {
        newSet.add(id)
      }
      return newSet
    })
  }

  const getReadinessBadge = (score: string | undefined) => {
    switch (score) {
      case "ready":
        return (
          <Badge className="bg-green-100 text-green-800 border-green-300">
            Ready
          </Badge>
        )
      case "needs_work":
        return (
          <Badge className="bg-amber-100 text-amber-800 border-amber-300">
            Needs Work
          </Badge>
        )
      case "early_stage":
        return (
          <Badge className="bg-gray-100 text-gray-600 border-gray-300">
            Early Stage
          </Badge>
        )
      default:
        return (
          <Badge variant="outline" className="text-muted-foreground">
            Not Assessed
          </Badge>
        )
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "in_progress":
        return (
          <Badge variant="secondary">
            <Clock className="w-3 h-3 mr-1" />
            Draft (In Progress)
          </Badge>
        )
      case "needs_review":
        return (
          <Badge variant="default">
            <Eye className="w-3 h-3 mr-1" />
            Submitted for Vetting
          </Badge>
        )
      case "stalled":
        return (
          <Badge variant="destructive">
            <AlertCircle className="w-3 h-3 mr-1" />
            Needs Input
          </Badge>
        )
      case "under_review":
        return (
          <Badge variant="secondary">
            <Eye className="w-3 h-3 mr-1" />
            Under Review
          </Badge>
        )
      case "approved":
        return (
          <Badge className="bg-green-600">
            <CheckCircle className="w-3 h-3 mr-1" />
            Approved
          </Badge>
        )
      case "in_development":
        return (
          <Badge className="bg-blue-600">
            <Clock className="w-3 h-3 mr-1" />
            In Development
          </Badge>
        )
      case "deployed":
        return (
          <Badge className="bg-green-800">
            <CheckCircle className="w-3 h-3 mr-1" />
            Deployed
          </Badge>
        )
      case "rejected":
        return (
          <Badge variant="destructive">
            <AlertCircle className="w-3 h-3 mr-1" />
            Rejected
          </Badge>
        )
      case "active":
        return (
          <Badge variant="default">
            <CheckCircle className="w-3 h-3 mr-1" />
            Active
          </Badge>
        )
      case "planning":
        return (
          <Badge variant="secondary">
            <Clock className="w-3 h-3 mr-1" />
            Planning
          </Badge>
        )
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getWithholdBadge = (isWithheld: string) => {
    switch (isWithheld) {
      case "no":
        return (
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
            Public
          </Badge>
        )
      case "yes_risk_to_disclosure":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
            Withheld - risk to disclosure
          </Badge>
        )
      case "yes_disclosure_prohibited":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
            Withheld - prohibited by law
          </Badge>
        )
      case "other":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
            Withheld - other
          </Badge>
        )
      default:
        return <Badge variant="outline">Not Set</Badge>
    }
  }

  const addOKR = () => {
    if (newOKR.title && newOKR.description) {
      setOKRs([
        ...okrs,
        {
          id: Date.now(),
          ...newOKR,
          status: "planning",
          progress: 0,
        },
      ])
      setNewOKR({ title: "", description: "", category: "" })
    }
  }

  const deleteOKR = (id: number) => {
    setOKRs(okrs.filter((okr) => okr.id !== id))
  }

  // Don't render the dashboard until BOTH the auth check has run AND the
  // shared data cache has loaded — prevents a flash where toggles/submissions
  // render from an empty cache (everything appears "on" / no submissions).
  if (!authChecked || !dataLoaded) {
    return <div className={cn("min-h-screen", tenant.features.cockpitLook ? "bg-[var(--surface-canvas)]" : "bg-gray-50")} />
  }

  const cockpit = !!tenant.features.cockpitLook
  // NL-11 (#312): no pills or rounded tiles on ES2.
  const RF = cockpit ? "" : "rounded-full"
  const RL = cockpit ? "" : "rounded-lg"
  const page = (
    <div className={tenant.features.cockpitLook ? "" : "min-h-screen bg-gray-50"}>
      {!tenant.features.cockpitLook && <Header />}

      <div className="container py-8">
        {!cockpit && (
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-uspto-gray-text">Administration Dashboard</h1>
            <p className="text-muted-foreground mt-2">
              Manage {tenant.okrsLabel}, monitor the AI idea pipeline, and oversee vetting operations
            </p>
          </div>
          {session && (
            <div className="text-right text-sm flex flex-col items-end gap-2">
              <div>
                <p className="font-medium">{session.name}</p>
                <p className="text-xs text-muted-foreground capitalize">{session.role}</p>
              </div>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="w-3 h-3 mr-1" />
                Sign out
              </Button>
            </div>
          )}
        </div>
        )}

        <Tabs value={tab} onValueChange={setTab} className="space-y-6">
          <TabsList className={cockpit ? COCKPIT_TABS_LIST : "grid w-full grid-cols-7"}>
            <TabsTrigger value="overview" className={cockpit ? COCKPIT_TAB : undefined}>Overview</TabsTrigger>
            <TabsTrigger value="okrs" className={cockpit ? COCKPIT_TAB : undefined}>{tenant.okrsLabel}</TabsTrigger>
            <TabsTrigger value="drafts" className={cockpit ? COCKPIT_TAB : undefined}>Submissions</TabsTrigger>
            <TabsTrigger value="submitted" className={cockpit ? COCKPIT_TAB : undefined}>Decision Center</TabsTrigger>
            <TabsTrigger value="analytics" className={cockpit ? COCKPIT_TAB : undefined}>Analytics</TabsTrigger>
            <TabsTrigger value="formconfig" className={cockpit ? COCKPIT_TAB : undefined}>Form Config</TabsTrigger>
            <TabsTrigger value="settings" className={cockpit ? COCKPIT_TAB : undefined}>Settings</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-6 md:grid-cols-3">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Ideas Submitted</CardTitle>
                  <FileText className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{totalSubmissions}</div>
                  <p className="text-xs text-muted-foreground">All-time submissions</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">In Vetting</CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{inVettingCount}</div>
                  <p className="text-xs text-muted-foreground">Awaiting a decision</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Success Rate</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{successRateLabel}</div>
                  <p className="text-xs text-muted-foreground">
                    {decidedCount > 0 ? "Approved of decided ideas" : "No decisions yet"}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Pipeline Funnel Visualization */}
            <Card>
              <CardHeader>
                <CardTitle>Idea Pipeline Funnel</CardTitle>
                <CardDescription>Flow of ideas from submission to decision</CardDescription>
              </CardHeader>
              <CardContent>
                {totalSubmissions === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No submissions yet. The funnel will populate as ideas come in.
                  </p>
                ) : (
                  <div className="flex items-center justify-between gap-2 overflow-x-auto pb-2">
                    {STATUS_ORDER.map((st, i) => {
                      const n = statusCounts[st] || 0
                      const pct = Math.round((n / totalSubmissions) * 100)
                      const style = FUNNEL_STYLES[st]
                      return (
                        <Fragment key={st}>
                          <div className="flex-1 min-w-[140px]">
                            <div className={`${style.bg} border-2 ${style.border} ${RL} p-4 text-center`}>
                              <div className={`text-2xl font-bold ${style.text}`}>{n}</div>
                              <div className={`text-sm font-medium ${style.subtext}`}>{STATUS_LABEL[st]}</div>
                              <div className={`text-xs ${style.subtext} mt-1`}>{pct}% of submitted</div>
                            </div>
                          </div>
                          {i < STATUS_ORDER.length - 1 && (
                            <ArrowRight className="w-6 h-6 text-gray-400 flex-shrink-0" />
                          )}
                        </Fragment>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Recent Activity</CardTitle>
                </CardHeader>
                <CardContent>
                  {recentSubmissions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No submissions yet.</p>
                  ) : (
                    <div className="space-y-4">
                      {recentSubmissions.map((s) => (
                        <div key={s.id} className="flex items-center gap-3">
                          <div className={`w-2 h-2 bg-blue-500 ${RF}`}></div>
                          <div className="flex-1">
                            <p className="text-sm font-medium">
                              New idea: {s.formData.useCaseTitle || "Untitled idea"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatKeystoneDate(s.submittedAt)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>{tenant.tierLabels.department} Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {buRows.map(([bu, count]) => (
                      <div key={bu} className="flex justify-between items-center">
                        <span className="text-sm">{businessUnitLabel(bu)}</span>
                        <span className="text-sm font-medium">
                          {count} submission{count === 1 ? "" : "s"}
                        </span>
                      </div>
                    ))}
                    {buRows.length === 0 && (
                      <p className="text-sm text-muted-foreground">No submissions yet.</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="okrs" className="space-y-6">
            <div className="flex justify-between items-center gap-3">
              <AdminHeading cockpit={cockpit} title={`${tenant.okrsLabel} Management`} />
              <div className="flex items-center gap-2">
                {bureausWithFocusAreas.length > 0 && (
                  <Select value={okrBureau || "__department__"} onValueChange={(v) => setOkrBureau(v === "__department__" ? "" : v)}>
                    <SelectTrigger className="w-[240px]">
                      <SelectValue placeholder={`${tenant.tierLabels.department}-level (all ${tenant.tierLabels.unitPlural.toLowerCase()})`} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__department__">
                        {tenant.tierLabels.department}-level (all {tenant.tierLabels.unitPlural.toLowerCase()})
                      </SelectItem>
                      {bureausWithFocusAreas.map((b) => (
                        <SelectItem key={b.value} value={b.value}>
                          {b.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button onClick={() => setEditingOKR(-1)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Add New OKR
                </Button>
              </div>
            </div>

            {editingOKR === -1 && (
              <Card>
                <CardHeader>
                  <CardTitle>Add New OKR</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="okr-title">Title</Label>
                    <Input
                      id="okr-title"
                      value={newOKR.title}
                      onChange={(e) => setNewOKR({ ...newOKR, title: e.target.value })}
                      placeholder="Enter OKR title"
                    />
                  </div>
                  <div>
                    <Label htmlFor="okr-description">Description</Label>
                    <Textarea
                      id="okr-description"
                      value={newOKR.description}
                      onChange={(e) => setNewOKR({ ...newOKR, description: e.target.value })}
                      placeholder="Enter OKR description"
                    />
                  </div>
                  <div>
                    <Label htmlFor="okr-category">Category</Label>
                    <Input
                      id="okr-category"
                      value={newOKR.category}
                      onChange={(e) => setNewOKR({ ...newOKR, category: e.target.value })}
                      placeholder="e.g., Operational Excellence"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={addOKR}>Add OKR</Button>
                    <Button variant="outline" onClick={() => setEditingOKR(null)}>
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid gap-4">
              {okrs.map((okr) => (
                <Card key={okr.id}>
                  <CardHeader>
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle className="text-lg">{okr.title}</CardTitle>
                        <CardDescription className="mt-2">{okr.description}</CardDescription>
                      </div>
                      <div className="flex gap-2">
                        {getStatusBadge(okr.status)}
                        <Button variant="ghost" size="sm">
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => deleteOKR(okr.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Progress</span>
                        <span>{okr.progress}%</span>
                      </div>
                      <div className={`w-full bg-gray-200 ${RF} h-2`}>
                        <div
                          className={`bg-uspto-blue-primary h-2 ${RF}`}
                          style={{ width: `${okr.progress}%` }}
                        ></div>
                      </div>
                      <p className="text-sm text-muted-foreground">Category: {okr.category}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="drafts" className="space-y-6">
            {showComparison && selectedForCompare.size >= 2 && (
              <ComparisonView
                submissions={submissions.filter((s) => selectedForCompare.has(s.id))}
                onClose={clearCompareSelect}
              />
            )}
            {selectedForCompare.size > 0 && !showComparison && (
              <div className={`flex items-center justify-between p-3 ${RL} border-2 border-primary/40 bg-primary/5`}>
                <p className="text-sm">
                  <span className="font-semibold">{selectedForCompare.size}</span> selected for comparison
                  {selectedForCompare.size === 1 && ", pick 1 more to compare"}
                  {selectedForCompare.size >= 4 && " (max 4)"}
                </p>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={clearCompareSelect}>
                    Clear
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setShowComparison(true)}
                    disabled={selectedForCompare.size < 2}
                  >
                    <Scale className="w-4 h-4 mr-2" />
                    Compare {selectedForCompare.size}
                  </Button>
                </div>
              </div>
            )}
            <div className="flex justify-between items-center">
              <AdminHeading cockpit={cockpit} title="Idea Pipeline" />
              <div className="flex gap-2">
                <div className={cn("flex border", !cockpit && "rounded-md")}>
                  <Button
                    variant={draftsViewMode === "cards" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setDraftsViewMode("cards")}
                    className="rounded-r-none"
                  >
                    <LayoutGrid className="w-4 h-4 mr-2" />
                    Card View
                  </Button>
                  <Button
                    variant={draftsViewMode === "table" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setDraftsViewMode("table")}
                    className="rounded-l-none"
                  >
                    <TableIcon className="w-4 h-4 mr-2" />
                    Table View
                  </Button>
                </div>
                <Button variant="outline">
                  <Download className="w-4 h-4 mr-2" />
                  Export All
                </Button>
              </div>
            </div>

            {draftsViewMode === "cards" ? (
              <div className="grid gap-4">
                {drafts.map((draft) => (
                  <Card key={draft.id}>
                    <CardContent className="pt-6">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <h3 className="font-semibold text-lg">{draft.title}</h3>
                          <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
                            <span>Submitter: {draft.submitter}</span>
                            <span>{tenant.tierLabels.unit}: {draft.department}</span>
                            <span>Last Updated: {draft.lastUpdated}</span>
                            <div className="flex items-center gap-1">
                              <span>Classification:</span>
                              {getWithholdBadge(draft.isWithheld)}
                            </div>
                          </div>
                          <div className="mt-3">
                            <div className="flex justify-between text-sm mb-1">
                              <span>Completion Rate</span>
                              <span>{draft.completionRate}%</span>
                            </div>
                            <div className={`w-full bg-gray-200 ${RF} h-2`}>
                              <div
                                className={`bg-green-500 h-2 ${RF}`}
                                style={{ width: `${draft.completionRate}%` }}
                              ></div>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 ml-4">
                          {getReadinessBadge(draft.readinessScore)}
                          {getStatusBadge(draft.status)}
                          {submissions.some((s) => s.id === draft.id) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => toggleCompareSelect(draft.id)}
                              title={selectedForCompare.has(draft.id) ? "Remove from comparison" : "Select for comparison"}
                            >
                              {selectedForCompare.has(draft.id) ? (
                                <CheckCircle2 className="w-4 h-4 text-primary" />
                              ) : (
                                <Circle className="w-4 h-4" />
                              )}
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" title="View details" aria-label="View details">
                            <Eye className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className={cn("w-[300px]", cockpit && COCKPIT_TH)}>Title</TableHead>
                        <TableHead className={cockpit ? COCKPIT_TH : undefined}>Submitter</TableHead>
                        <TableHead className={cockpit ? COCKPIT_TH : undefined}>{tenant.tierLabels.unit}</TableHead>
                        <TableHead className={cockpit ? COCKPIT_TH : undefined}>Status</TableHead>
                        <TableHead className={cockpit ? COCKPIT_TH : undefined}>Progress</TableHead>
                        <TableHead className={cockpit ? COCKPIT_TH : undefined}>Last Updated</TableHead>
                        <TableHead className={cockpit ? COCKPIT_TH : undefined}>Classification</TableHead>
                        <TableHead className={cockpit ? COCKPIT_TH : undefined}>Readiness</TableHead>
                        <TableHead className={cn("text-right", cockpit && COCKPIT_TH)}>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {drafts.map((draft) => (
                        <TableRow key={draft.id}>
                          <TableCell className="font-medium">
                            <div className="max-w-[280px] truncate" title={draft.title}>
                              {draft.title}
                            </div>
                          </TableCell>
                          <TableCell>{draft.submitter}</TableCell>
                          <TableCell>{draft.department}</TableCell>
                          <TableCell>{getStatusBadge(draft.status)}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className={`w-16 bg-gray-200 ${RF} h-2`}>
                                <div
                                  className={`bg-green-500 h-2 ${RF}`}
                                  style={{ width: `${draft.completionRate}%` }}
                                ></div>
                              </div>
                              <span className="text-sm text-muted-foreground">{draft.completionRate}%</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{draft.lastUpdated}</TableCell>
                          <TableCell>{getWithholdBadge(draft.isWithheld)}</TableCell>
                          <TableCell>{getReadinessBadge(draft.readinessScore)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="sm" title="View details" aria-label="View details">
                                <Eye className="w-4 h-4" />
                              </Button>
                              <Button variant="ghost" size="sm" title="Download" aria-label="Download">
                                <Download className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="submitted" className="space-y-6">
            <DecisionCenter submissions={decisionCenterSubmissions} />
          </TabsContent>

          <TabsContent value="analytics" className="space-y-6">
            <AdminHeading cockpit={cockpit} title="Platform Analytics" />

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Submissions by {tenant.tierLabels.unit}</CardTitle>
                  <CardDescription>Where ideas are coming from across the agency.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {buRows.map(([bu, count]) => (
                      <div key={bu}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="font-medium">{bu}</span>
                          <span className="text-muted-foreground">{count}</span>
                        </div>
                        <div className={`w-full bg-gray-100 ${RF} h-2.5`}>
                          <div
                            className={`bg-uspto-blue-primary h-2.5 ${RF} transition-all`}
                            style={{ width: `${(count / maxBuCount) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                    {buRows.length === 0 && (
                      <p className="text-sm text-muted-foreground">No submissions yet.</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Readiness Breakdown</CardTitle>
                  <CardDescription>AI readiness verdict across the current pipeline.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className={`flex h-3 w-full overflow-hidden ${RF} bg-gray-100`}>
                      {readinessRows.map((r) => {
                        const n = readinessCounts[r.key] || 0
                        if (n === 0) return null
                        return (
                          <div
                            key={r.key}
                            className={r.color}
                            style={{ width: `${(n / totalDrafts) * 100}%` }}
                            title={`${r.label}: ${n}`}
                          />
                        )
                      })}
                    </div>
                    <div className="space-y-2">
                      {readinessRows.map((r) => {
                        const n = readinessCounts[r.key] || 0
                        const pct = Math.round((n / totalDrafts) * 100)
                        return (
                          <div key={r.key} className="flex items-center justify-between text-sm">
                            <span className="flex items-center gap-2">
                              <span className={`inline-block h-2.5 w-2.5 ${RF} ${r.color}`} />
                              {r.label}
                            </span>
                            <span className="text-muted-foreground">
                              {n} · {pct}%
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="formconfig" className="space-y-6">
            <AdminHeading cockpit={cockpit} title="Form Configuration" />
            <p className="text-sm text-muted-foreground -mt-4 max-w-3xl">{formConfigLockedNote(tenant)}</p>
            <FormConfigPanel />
          </TabsContent>

          <TabsContent value="settings" className="space-y-6">
            <AdminHeading cockpit={cockpit} title="System Settings" />

            <div className="grid gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Platform Configuration</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label>Default Submission Timeout (days)</Label>
                    <Input type="number" defaultValue="30" className="mt-1" />
                  </div>
                  <div>
                    <Label>{tenant.assistantName} AI Model</Label>
                    <Input
                      defaultValue={process.env.NEXT_PUBLIC_MODEL_DISPLAY_NAME ?? "Default (configured by administrator)"}
                      className="mt-1"
                    />
                  </div>
                  {tenant.features.rallyExport && (
                    <div>
                      <Label>Rally Integration Endpoint</Label>
                      <Input defaultValue="https://rally1.rallydev.com/..." className="mt-1" />
                    </div>
                  )}
                  <Button>Save Settings</Button>
                </CardContent>
              </Card>

              {isAdmin(session) ? (
                <UserManagement />
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>User Management</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                      User management is restricted to Admin role. Contact your administrator to request changes.
                    </p>
                  </CardContent>
                </Card>
              )}

              {/* Demo data controls — one-click reset to the tenant's golden demo state */}
              <Card className={cockpit ? undefined : "border-amber-200 bg-amber-50/30"}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    {cockpit ? null : <Sparkles className="w-5 h-5 text-amber-600" />}
                    Demo Data
                  </CardTitle>
                  <CardDescription>
                    Pre-loaded sample submissions across {tenant.unit.label.toLowerCase()}s for the Decision Center
                    demo — every review status (including a draft and a rejected idea), a comparison pair, and{" "}
                    {tenant.inventoryShortLabel} reportability variety. Use these controls if the seed didn't load or you want a clean slate.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      onClick={handleResetDemoData}
                      disabled={resettingDemoData || clearingSubmissions}
                    >
                      {resettingDemoData ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          {RESET_STAGE_LABEL[resetStage ?? "clearing"]}
                        </>
                      ) : (
                        "Reset Demo Data"
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleClearAllSubmissions}
                      disabled={resettingDemoData || clearingSubmissions}
                    >
                      {clearingSubmissions ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Clearing…
                        </>
                      ) : (
                        "Clear All Submissions"
                      )}
                    </Button>
                  </div>
                  {cockpit ? (
                  <p className="text-xs text-muted-foreground">
                    Reset Demo Data deletes every idea on this demo site and loads the sample ideas again. It also clears
                    unsent drafts in each visitor&apos;s browser the next time they open the site. Clear All Submissions
                    deletes every idea and loads nothing. Both change what every visitor sees, and neither can be undone.
                  </p>
                  ) : (
                  <p className="text-xs text-muted-foreground">
                    Reset Demo Data wipes the Supabase submissions table and re-inserts this tenant&apos;s deterministic
                    demo set, and clears unsubmitted drafts in every visitor&apos;s browser the next time they load the site. Clear All wipes everything with nothing re-seeded. Both actions affect what every
                    visitor to the demo site sees.
                  </p>
                  )}
                </CardContent>
              </Card>
            </div>
            </TabsContent>
        </Tabs>
      </div>
    </div>
  )

  // NL-2 (#283): on ES2 the page sits inside the same band as every other
  // signed-in page. Every other tenant keeps its own Header, untouched.
  if (!tenant.features.cockpitLook) return page
  return (
    <CockpitShell
      baseScope={getDashboardScope(session)}
      hierarchy={{ bureaus: [] }}
      selection={null}
      onSelect={() => {}}
      breadcrumb="Admin"
      tenant={tenant}
    >
      {page}
    </CockpitShell>
  )
}
