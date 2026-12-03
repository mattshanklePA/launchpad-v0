// FIX-15: ES2 wording and sample inventory; the other sites keep the board off.
import { describe, it, expect } from "vitest"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { DEFAULT_COPY } from "@/lib/tenant/copy"

describe("FIX-15 ES2 sample inventory", () => {
  it("no item name carries an ES2 office label or short name", () => {
    // Office labels and short names, read from the ES2 setup: "Label (SHORT)" gives both.
    const words = new Set<string>()
    for (const o of es2.unit.options) {
      for (const x of [o, ...((o as any).offices ?? [])] as { value: string; label: string }[]) {
        words.add(x.value)
        const m = x.label.match(/^(.*?)\s*\(([^)]+)\)\s*$/)
        words.add(m ? m[1] : x.label)
        if (m) words.add(m[2])
      }
    }
    expect(words.size).toBeGreaterThan(5)
    const has = (name: string, w: string) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i").test(name)
    for (const item of es2.itInventory ?? []) {
      for (const w of words) expect(has(item.name, w), `${item.name} / ${w}`).toBe(false)
    }
  })
  it("renames the two sample teams", () => {
    const names = (es2.itInventory ?? []).map((i) => i.name)
    expect(names).toContain("Workflow automation team")
    expect(names).toContain("Data quality team")
  })
})

describe("FIX-15 Buy help line", () => {
  it("ES2 text is the new line", () => {
    expect(es2.nextStepHelp?.buy).toContain("Common paths for software")
    expect(es2.nextStepHelp?.buy).not.toContain("Other Transaction")
  })
  it("the shared default never mentions Tradewinds", () => {
    expect(JSON.stringify(DEFAULT_COPY)).not.toContain("Tradewinds")
  })
})

describe("FIX-15 other sites", () => {
  it.each([["uspto", uspto], ["doc", doc], ["dow", dow]])("%s has the board off", (_n, t) => {
    expect(t.features.investmentBoard).not.toBe(true)
  })
})

describe("FIX-15 wording is shared defaults", () => {
  it("has the new keys", () => {
    expect(DEFAULT_COPY.ibSuggestedBy).toBe("Suggested by {name}:")
    expect(DEFAULT_COPY.ibShowAll).toBe("Show all")
    expect(DEFAULT_COPY.nsAdviceTitleRule).toBe("Suggested next step")
    expect(DEFAULT_COPY.ibRowAdvice).toBe("Suggested next step")
    expect(DEFAULT_COPY.ibAdviceAssistant).toBe("From {assistant}")
    expect(DEFAULT_COPY.ibSampleInventory).toBe("Sample inventory. Not a record of real tools, teams or contracts.")
  })
})
