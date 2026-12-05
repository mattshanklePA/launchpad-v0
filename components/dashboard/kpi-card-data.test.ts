import { describe, it, expect } from "vitest"
import {
  kpiStatusAccentClass,
  kpiTrendTextClass,
  isDuplicateClusterEntry,
  kpiDrilldownEntriesFor,
  previewKpiDrilldownEntries,
  kpiDrilldownOverflowCount,
  kpiDrilldownEntryHref,
  presentCardField,
} from "./kpi-card-data"
import type { KpiDrilldown, KpiDrilldownItem, DuplicateClusterDrilldownItem } from "@/lib/dashboard/drilldown"

describe("kpiStatusAccentClass", () => {
  it("defaults to the neutral accent when no status is given", () => {
    expect(kpiStatusAccentClass()).toBe("border-l-neutral")
  })

  it("returns a distinct accent per status, mapped onto the DS healthy/attention/alert vocabulary", () => {
    expect(kpiStatusAccentClass("good")).toBe("border-l-healthy")
    expect(kpiStatusAccentClass("warning")).toBe("border-l-attention")
    expect(kpiStatusAccentClass("critical")).toBe("border-l-alert")
  })
})

describe("kpiTrendTextClass", () => {
  it("returns a distinct color per trend direction", () => {
    expect(kpiTrendTextClass("up")).toContain("emerald")
    expect(kpiTrendTextClass("down")).toContain("red")
    expect(kpiTrendTextClass("flat")).toBe("text-muted-foreground")
  })
})

function item(id: string): KpiDrilldownItem {
  return { id, title: `Idea ${id}`, bureau: "uspto", bureauLabel: "USPTO", stage: "Submitted", cardField: "field" }
}

function cluster(id: string, memberIds: string[]): DuplicateClusterDrilldownItem {
  return { ...item(id), memberIds }
}

describe("isDuplicateClusterEntry", () => {
  it("is false for a plain submission entry", () => {
    expect(isDuplicateClusterEntry(item("1"))).toBe(false)
  })

  it("is true for a cluster entry (carries memberIds)", () => {
    expect(isDuplicateClusterEntry(cluster("1", ["1", "2"]))).toBe(true)
  })
})

describe("kpiDrilldownEntriesFor", () => {
  const drilldown: KpiDrilldown = {
    pipeline: [item("p1")],
    readiness: [],
    "high-impact": [item("h1"), item("h2")],
    "omb-reportable": [],
    "omb-review": [],
    signoff: [],
    duplicates: [cluster("d1", ["d1", "d2"])],
    rmf: [],
    "time-to-decision": [],
  }

  it("returns [] when no drilldown has loaded yet", () => {
    expect(kpiDrilldownEntriesFor("pipeline", undefined)).toEqual([])
  })

  it("returns [] for a card id the drilldown doesn't recognize", () => {
    expect(kpiDrilldownEntriesFor("not-a-card", drilldown)).toEqual([])
  })

  it("looks up the matching list by card id", () => {
    expect(kpiDrilldownEntriesFor("high-impact", drilldown)).toHaveLength(2)
    expect(kpiDrilldownEntriesFor("duplicates", drilldown)).toEqual(drilldown.duplicates)
  })
})

describe("previewKpiDrilldownEntries / kpiDrilldownOverflowCount", () => {
  const items = [item("1"), item("2"), item("3"), item("4"), item("5"), item("6")]

  it("previews only the first `limit` entries and reports the rest as overflow", () => {
    expect(previewKpiDrilldownEntries(items, 4)).toEqual(items.slice(0, 4))
    expect(kpiDrilldownOverflowCount(items, 4)).toBe(2)
  })

  it("has no overflow once every entry fits within the limit", () => {
    expect(previewKpiDrilldownEntries(items, 10)).toEqual(items)
    expect(kpiDrilldownOverflowCount(items, 10)).toBe(0)
  })
})

describe("presentCardField", () => {
  it("splits a trailing parenthetical (omb-reportable's reason + consolidation status) into badge + descriptor", () => {
    expect(
      presentCardField({ ...item("1"), cardField: "Supports mission delivery, included at any stage. (Individual)" }),
    ).toEqual({ badge: "Individual", descriptor: "Supports mission delivery, included at any stage." })
    expect(presentCardField({ ...item("2"), cardField: "Matches a prior submission. (Consolidated)" })).toEqual({
      badge: "Consolidated",
      descriptor: "Matches a prior submission.",
    })
  })

  it("treats a short categorical value as badge-only", () => {
    expect(presentCardField({ ...item("1"), cardField: "Ready" })).toEqual({ badge: "Ready", descriptor: null })
    expect(presentCardField({ ...item("1"), cardField: "Pending rationalization" })).toEqual({
      badge: "Pending rationalization",
      descriptor: null,
    })
  })

  it("drops the badge when cardField just repeats stage (pipeline)", () => {
    expect(presentCardField({ ...item("1"), stage: "Approved", cardField: "Approved" })).toEqual({
      badge: null,
      descriptor: null,
    })
    expect(presentCardField({ ...item("1"), stage: "approved", cardField: "Approved" })).toEqual({
      badge: null,
      descriptor: null,
    })
  })

  it("keeps a long rationale (high-impact) as a bare descriptor", () => {
    const cardField =
      "AI output could meaningfully affect the safety of individuals (OMB M-25-21 Section 5). AI output could meaningfully affect an enforcement action (OMB M-25-21 Section 5)."
    expect(presentCardField({ ...item("1"), cardField })).toEqual({ badge: null, descriptor: cardField })
  })
})

describe("kpiDrilldownEntryHref", () => {
  it("links a plain entry to its own submission", () => {
    expect(kpiDrilldownEntryHref(item("abc"))).toBe("/submissions/abc")
  })

  it("links a cluster entry to its dedicated cluster page (RD-4), id is already the cluster's", () => {
    expect(kpiDrilldownEntryHref(cluster("lead-1", ["lead-1", "member-2"]))).toBe("/clusters/lead-1")
  })
})

// FIX-14: overlap groups open as groups, not as a list of use cases.
import { drilldownHeading, clusterEntrySummary } from "./kpi-card-data"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { uspto } from "@/lib/tenant/uspto"

describe("drilldownHeading (FIX-14)", () => {
  const idea = item("a")
  const group = (n: number) => ({
    ...cluster(`g${n}`, Array.from({ length: n }, (_, i) => `m${i}`)),
    bureauLabel: "LOG-FIN / BTS",
  })

  it("counts groups when every entry is an overlap group", () => {
    expect(drilldownHeading([group(2)])).toBe("1 overlap group")
    expect(drilldownHeading([group(2), group(3)])).toBe("2 overlap groups")
  })

  // FIX-37: ES2 counts "ideas"; uspto, doc and dow keep "use case".
  it.each([
    ["uspto", uspto, "use case"],
    ["doc", doc, "use case"],
    ["dow", dow, "use case"],
    ["es2", es2, "idea"],
  ] as const)("keeps counting the tenant's noun otherwise (%s)", (_name, tenant, noun) => {
    expect(drilldownHeading([idea], tenant)).toBe(`1 ${noun}`)
    expect(drilldownHeading([], tenant)).toBe(`0 ${noun}s`)
    expect(drilldownHeading([idea, group(2)], tenant)).toBe(`2 ${noun}s`)
  })

  it("summarizes a group by its size and offices", () => {
    expect(clusterEntrySummary(group(3))).toBe("3 ideas in LOG-FIN / BTS")
    expect(clusterEntrySummary(idea)).toBeNull()
  })
})
