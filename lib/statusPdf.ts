// FIX-29 (ES2): the Decision Center Status tab as a one-page PDF. Same approach
// as lib/portfolioReportPdf.ts: drawn from data with the library's own text and
// line calls, never rendered from HTML. Order follows the tab: by next step,
// needs your attention, by office, with the sample-data line. Lists that would
// not fit are cut short with a "+ n more" line so the PDF stays one page.

import { jsPDF } from "jspdf"

export type StatusPdfInput = {
  kicker: string
  title: string
  /** The sample-data line, printed under the title. */
  sample: string
  byTrackHeading: string
  bars: { label: string; count: number }[]
  attentionHeading: string
  attentionNone: string
  attention: { title: string; tag: string; line: string }[]
  officeHeading: string
  officeHeader: string[]
  officeRows: string[][]
}

export const statusPdfFileName = (nowIso: string) => `decision-center-status-${nowIso.slice(0, 10)}.pdf`

const INK: [number, number, number] = [30, 37, 44]
const GRAY: [number, number, number] = [95, 102, 110]
const RULE: [number, number, number] = [190, 190, 190]
const MARGIN = 48
const PAGE_W = 612
const PAGE_H = 792
const CONTENT_W = PAGE_W - MARGIN * 2
const BOTTOM = PAGE_H - 48

export function buildStatusPDF(input: StatusPdfInput): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "letter" })
  const font = (style: "normal" | "bold", size: number, color: [number, number, number] = INK) => {
    doc.setFont("helvetica", style)
    doc.setFontSize(size)
    doc.setTextColor(...color)
  }
  const rule = (y: number, weight = 0.5, color = RULE) => {
    doc.setDrawColor(...color)
    doc.setLineWidth(weight)
    doc.line(MARGIN, y, PAGE_W - MARGIN, y)
  }
  const fit = (text: string, width: number) => (doc.splitTextToSize(text, width) as string[])[0] ?? ""

  font("normal", 8, GRAY)
  doc.text(input.kicker, MARGIN, MARGIN + 8)
  font("bold", 18)
  doc.text(fit(input.title, CONTENT_W), MARGIN, MARGIN + 32)
  font("normal", 9, GRAY)
  doc.text(fit(input.sample, CONTENT_W), MARGIN, MARGIN + 48)
  let y = MARGIN + 58
  rule(y, 1.5, INK)
  y += 14

  const heading = (text: string) => {
    font("bold", 13)
    doc.text(text, MARGIN, y + 11)
    y += 22
  }

  // By next step: a label, a bar, the count.
  heading(input.byTrackHeading)
  const max = Math.max(1, ...input.bars.map((b) => b.count))
  const barX = MARGIN + 150
  const barW = CONTENT_W - 150 - 36
  for (const b of input.bars) {
    font("normal", 9.5)
    doc.text(fit(b.label, 140), MARGIN, y + 8)
    doc.setFillColor(...GRAY)
    if (b.count > 0) doc.rect(barX, y, Math.max(2, (b.count / max) * barW), 8, "F")
    doc.text(String(b.count), PAGE_W - MARGIN, y + 8, { align: "right" })
    y += 14
  }
  y += 8

  // Room kept for the office block, so the attention list gives way first.
  const officeNeed = 22 + (input.officeRows.length + 1) * 14 + 8
  heading(input.attentionHeading)
  if (input.attention.length === 0) {
    font("normal", 9.5)
    doc.text(input.attentionNone, MARGIN, y + 8)
    y += 16
  } else {
    const room = Math.max(0, Math.floor((BOTTOM - officeNeed - 14 - y) / 24))
    const shown = input.attention.length > room ? Math.max(room - 1, 0) : input.attention.length
    for (const a of input.attention.slice(0, shown)) {
      rule(y, 0.5)
      font("bold", 9.5)
      doc.text(fit(a.title, CONTENT_W - 90), MARGIN, y + 11)
      font("normal", 8, GRAY)
      doc.text(a.tag, PAGE_W - MARGIN, y + 11, { align: "right" })
      font("normal", 8.5, GRAY)
      doc.text(fit(a.line, CONTENT_W), MARGIN, y + 21)
      y += 24
    }
    if (shown < input.attention.length) {
      font("normal", 9, GRAY)
      doc.text(`+ ${input.attention.length - shown} more`, MARGIN, y + 9)
      y += 14
    }
  }
  y += 10

  // By office: as many rows as fit; the last row (the total) always prints.
  heading(input.officeHeading)
  const cols = input.officeHeader.length
  const firstW = 150
  const otherW = (CONTENT_W - firstW) / Math.max(cols - 1, 1)
  const line = (cells: string[], style: "normal" | "bold", color: [number, number, number] = INK) => {
    font(style, 8.5, color)
    cells.forEach((c, i) => {
      if (i === 0) doc.text(fit(c, firstW - 6), MARGIN, y + 9)
      else doc.text(fit(c, otherW - 4), MARGIN + firstW + (i - 1) * otherW + otherW - 4, y + 9, { align: "right" })
    })
    y += 14
  }
  line(input.officeHeader, "bold", GRAY)
  const body = input.officeRows
  const rowRoom = Math.max(1, Math.floor((BOTTOM - y) / 14))
  const rows = body.length > rowRoom ? [...body.slice(0, Math.max(rowRoom - 2, 0)), body[body.length - 1]] : body
  for (const r of rows) {
    rule(y, 0.5)
    line(r, r === body[body.length - 1] ? "bold" : "normal")
  }
  return doc
}

export function generateStatusPDF(input: StatusPdfInput, nowIso: string): void {
  buildStatusPDF(input).save(statusPdfFileName(nowIso))
}
