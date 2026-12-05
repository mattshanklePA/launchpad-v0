import { describe, it, expect, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// FIX-29: the Status tab as a one-page PDF, drawn with the library's own text
// and line calls (the report's approach), never rendered from HTML.
const { recorded } = vi.hoisted(() => ({ recorded: [] as { text: string | string[]; page: number }[] }))
vi.mock("jspdf", async (importOriginal) => {
  const actual = await importOriginal<typeof import("jspdf")>()
  function RecordingPdf(...args: unknown[]) {
    const doc = new (actual.jsPDF as any)(...args)
    const realText = doc.text.bind(doc)
    doc.text = (...call: any[]) => {
      recorded.push({ text: call[0], page: doc.internal.getCurrentPageInfo().pageNumber })
      return realText(...call)
    }
    return doc
  }
  return { ...actual, jsPDF: RecordingPdf }
})

import { buildStatusPDF, statusPdfFileName, type StatusPdfInput } from "./statusPdf"

const input: StatusPdfInput = {
  kicker: "Decision Center · Status · Week of Dec 1",
  title: "Where your cleared ideas stand",
  sample: "Every idea, office and number on this page is sample data for the demo.",
  byTrackHeading: "By next step",
  bars: [{ label: "To decide", count: 3 }, { label: "Buy", count: 1 }],
  attentionHeading: "Needs your attention",
  attentionNone: "Nothing needs your attention.",
  attention: [{ title: "Idea c", tag: "BLOCKED", line: "Buy · Waiting on funds" }],
  officeHeading: "By office",
  officeHeader: ["Office", "To decide", "Find"],
  officeRows: [["ATR", "1", "0"], ["Total", "1", "0"]],
}
const texts = () => recorded.flatMap((r) => (Array.isArray(r.text) ? r.text : [r.text]))

describe("FIX-29 Status PDF", () => {
  it("includes the three Status blocks and the sample-data line on one page", () => {
    recorded.length = 0
    const doc = buildStatusPDF(input)
    const t = texts()
    for (const s of ["By next step", "To decide", "Needs your attention", "Idea c", "Waiting on funds", "By office", "ATR", "Total", input.sample]) {
      expect(t.join("\n")).toContain(s)
    }
    expect(doc.getNumberOfPages()).toBe(1)
    expect(recorded.every((r) => r.page === 1)).toBe(true)
  })
  it("stays on one page with a long list", () => {
    const many = { ...input, attention: Array.from({ length: 80 }, (_, i) => ({ title: `Idea ${i}`, tag: "WAITING", line: "x" })), officeRows: Array.from({ length: 60 }, (_, i) => [`O${i}`, "1", "1"]) }
    expect(buildStatusPDF(many).getNumberOfPages()).toBe(1)
  })
  it("says so when nothing needs attention", () => {
    recorded.length = 0
    buildStatusPDF({ ...input, attention: [] })
    expect(texts().join("\n")).toContain("Nothing needs your attention.")
  })
  it("names the file and never uses the library's HTML path", () => {
    expect(statusPdfFileName("2026-12-04T15:00:00.000Z")).toBe("decision-center-status-2026-12-04.pdf")
    const src = readFileSync(join(__dirname, "statusPdf.ts"), "utf8")
    expect(src).not.toMatch(/\.html\(|html2canvas/)
  })
})
