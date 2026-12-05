// FIX-41 (ES2): the decided record's top panel, Matt's pick "B" of 5 Dec
// (Design canvas "Keystone decided record: top box options"): a tinted verdict
// panel on the left (label, the decision in large type, the risk level and its
// reason), the other facts in a two-column grid on the right, and the lock
// shown beside the Record line instead of as a separate tag.
import { describe, it, expect } from "vitest"
import { render } from "@/components/cockpit/test-utils"
import { DecisionBlock } from "./record-cockpit"

const facts = (decision: "approved" | "rejected") => [
  { role: "decision" as const, label: "Decision", value: decision === "approved" ? "Approved" : "Not approved", tag: true, tone: decision === "approved" ? ("healthy" as const) : ("alert" as const) },
  { label: "Decided by", value: "Alan Brooks · AT&R" },
  { label: "Date", value: "4 Nov 2026" },
  { role: "risk" as const, label: "Risk", value: "High", reason: "Scores people for promotion; a person must decide.", tag: true, tone: "alert" as const, wide: true },
  { label: "Decided in", value: "15 days" },
  { label: "Record", value: "Signed off 4 Nov 2026; contact the office to reopen." },
  { role: "lock" as const, label: "Record", value: "Locked", tag: true, tone: "neutral" as const },
]

describe("FIX-41 decision panel, option B", () => {
  it("puts the verdict in large type in a tinted left panel, with the risk level and reason under it", () => {
    const el = render(<DecisionBlock title="The decision" decision="rejected" facts={facts("rejected")} />)
    const lead = el.querySelector('[data-cockpit="decision-lead"]') as HTMLElement
    expect(lead.textContent).toContain("The decision")
    const verdict = el.querySelector('[data-cockpit="decision-verdict"]') as HTMLElement
    expect(verdict.textContent).toBe("Not approved")
    expect(verdict.className).toContain("text-[30px]")
    expect(lead.textContent).toContain("High")
    expect(lead.textContent).toContain("Scores people for promotion; a person must decide.")
    expect(lead.getAttribute("data-tone")).toBe("rejected")
  })

  it("shows the other facts in a two-column grid, without the risk, and the lock beside Record", () => {
    const el = render(<DecisionBlock title="The decision" decision="rejected" facts={facts("rejected")} />)
    const grid = el.querySelector('[data-cockpit="decision-facts"]') as HTMLElement
    expect(grid.className).toContain("sm:grid-cols-2")
    const labels = Array.from(grid.querySelectorAll("dt")).map((d) => d.textContent)
    expect(labels).toEqual(["Decided by", "Date", "Decided in", "Record"])
    const record = Array.from(grid.querySelectorAll("dd")).pop() as HTMLElement
    expect(record.textContent).toBe("Locked · Signed off 4 Nov 2026; contact the office to reopen.")
    expect(record.querySelector("svg")).not.toBeNull()
    // FIX-48: icon and words are one piece, so they cannot wrap apart.
    expect(record.querySelector('[data-cockpit="record-locked"] svg')).not.toBeNull()
    expect(el.querySelectorAll('[data-cockpit="square-tag"]').length).toBe(1)
  })

  it("uses the on-track tint for an approved idea and leaves Record plain when not locked", () => {
    const f = facts("approved").filter((x) => x.role !== "lock")
    const el = render(<DecisionBlock title="The decision" decision="approved" facts={f} />)
    expect(el.querySelector('[data-cockpit="decision-lead"]')?.getAttribute("data-tone")).toBe("approved")
    expect(el.querySelector('[data-cockpit="decision-verdict"]')?.textContent).toBe("Approved")
    const record = Array.from(el.querySelectorAll('[data-cockpit="decision-facts"] dd')).pop() as HTMLElement
    expect(record.textContent).toBe("Signed off 4 Nov 2026; contact the office to reopen.")
  })
})
