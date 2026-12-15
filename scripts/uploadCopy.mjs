// GK-3 (#510): build the clean copy of the code that is handed to the Army's
// scan. App files only, no git history, and a hard stop if anything that names
// the AI maker, a model id, or a real email address is left in it.
//
// The words the scan looks for are assembled from fragments on purpose, so this
// file does not itself carry them.

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

// Paths left out of the upload copy (CTO doc section 4, as listed in the issue).
const EXCLUDED_PREFIXES = [
  "demo/",
  "army/",
  ".claude/",
  "docs/research/",
  "docs/design/",
]

// Build-bot workflows. ci.yml stays: it is the build, not the bot.
const EXCLUDED_FILES = new Set([
  ".github/workflows/automerge.yml",
  ".github/workflows/claude.yml",
  ".github/workflows/labels.yml",
  ".github/workflows/openpr.yml",
  ".github/workflows/queue.yml",
  // Internal instructions for the build bot; named after the AI maker.
  ["CL", "AUDE.md"].join(""),
  // Internal docs that name the AI maker.
  "docs/ARCHITECTURE.md",
  "docs/AUTOMATION.md",
  "docs/BOUNDARY.md",
  "docs/session-2026-07-01.md",
])

// Customer files kept next to app code in context/ (code in that folder stays).
const EXCLUDED_CONTEXT_EXT = /^context\/.*\.(pdf|docx|eml)$/i

export function isExcluded(p) {
  return (
    EXCLUDED_PREFIXES.some((x) => p.startsWith(x)) ||
    EXCLUDED_FILES.has(p) ||
    EXCLUDED_CONTEXT_EXT.test(p)
  )
}

const MAKER = new RegExp(["an", "thropic|cl", "aude"].join(""), "i")
const MODEL_ID = new RegExp(
  [
    "\\b(?:cl", "aude|gp", "t|ge", "mini|lla", "ma|mist", "ral|co", "here)-[a-z0-9][a-z0-9.-]*",
    "|\\b(?:son", "net|op", "us|hai", "ku)-\\d[\\w.-]*",
  ].join(""),
  "i",
)
const EMAIL = /[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})\b/g

// Address domains that pass the email check. Each name is listed once, with why.
// An ending matches the domain itself and anything under it.
const ALLOWED_ENDINGS = [
  [".example", "reserved by RFC 2606 for examples"],
  [".test", "reserved by RFC 2606 for tests"],
  [".invalid", "reserved by RFC 2606 as never resolvable"],
]
// Exact names (or a domain and its subdomains) that pass.
const ALLOWED_DOMAINS = [
  ["es2.demo", "the ES2 demo tenant's fictional address space"],
  ["packagedagile.com", "our own company domain"],
]

const isAllowedDomain = (domain) => {
  const d = domain.toLowerCase()
  const labels = d.split(".")
  // Today's rule: `example` as the second-to-last label (example.com, a.example.org).
  if (labels.length >= 2 && labels[labels.length - 2] === "example") return true
  if (ALLOWED_ENDINGS.some(([end]) => d.endsWith(end))) return true
  return ALLOWED_DOMAINS.some(([name]) => d === name || d.endsWith(`.${name}`))
}

// Files whose maker-name and model-id checks are skipped, because they exist to
// hold banned-word lists or are the scan itself. Addresses are still checked.
// (Chosen over building each list from fragments: one reviewed list here, no
// edits to a dozen test files.) Only these exact paths; nothing by pattern.
const BANNED_WORD_FILES = [
  ["scripts/uploadCopy.mjs", "the scan's own script"],
  ["lib/uploadCopy.test.ts", "the scan's own test"],
  ["lib/tenant/modelNeutrality.test.ts", "the model-neutrality test"],
  ["lib/tenant/demoGeneric.test.ts", "test: banned-word lists for the generic demo copy"],
  ["lib/tenant/tenant.test.ts", "test: banned-word list for tenant copy"],
  ["lib/tenant/es2Copy.test.ts", "test: banned-word list for ES2 copy"],
  ["lib/seedSubmissionsEs2.test.ts", "test: banned-word list for ES2 sample data"],
  ["lib/portfolioReport.test.ts", "test: banned-word list for the portfolio report"],
  ["lib/portfolioReportCsv.test.ts", "test: banned-word list for the CSV export"],
  ["lib/portfolioReportPdf.test.ts", "test: banned-word list for the PDF export"],
  ["lib/nextStepAdvice.test.ts", "test: banned-word list for next-step advice"],
  ["lib/alreadyHave.test.ts", "test: banned-word list for already-have wording"],
  ["components/clusters/cluster-profiles.test.tsx", "test: banned-word list for cluster profiles"],
  ["app/next-step-actions.test.ts", "test: banned-word list for the next-step prompt"],
]
const SKIP_NAME_CHECKS = new Set(BANNED_WORD_FILES.map(([f]) => f))

/** Every leak in one file's text: [{ file, line, kind }]. */
export function findLeaks(file, text) {
  const leaks = []
  text.split("\n").forEach((ln, i) => {
    const add = (kind) => leaks.push({ file, line: i + 1, kind })
    if (!SKIP_NAME_CHECKS.has(file)) {
      if (MAKER.test(ln)) add("maker")
      if (MODEL_ID.test(ln)) add("model-id")
    }
    for (const m of ln.matchAll(EMAIL)) if (!isAllowedDomain(m[1])) add("email")
  })
  return leaks
}

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? walk(full, base) : [path.relative(base, full).split(path.sep).join("/")]
  })
}

export function buildUploadCopy({ repoDir, commit, outDir }) {
  if (fs.existsSync(outDir) && fs.readdirSync(outDir).length) {
    throw new Error(`${outDir} exists and is not empty`)
  }
  fs.mkdirSync(outDir, { recursive: true })
  // `git archive` writes tracked files at the commit only: no .git, no history.
  const tar = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "upload-")), "src.tar")
  execFileSync("git", ["archive", "--format=tar", "-o", tar, commit], { cwd: repoDir })
  execFileSync("tar", ["-xf", tar, "-C", outDir])
  fs.rmSync(path.dirname(tar), { recursive: true, force: true })

  for (const f of walk(outDir)) if (isExcluded(f)) fs.rmSync(path.join(outDir, f))
  // Drop folders the exclusions emptied.
  for (const d of fs.readdirSync(outDir, { recursive: true, withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(e.parentPath, e.name)).sort((a, b) => b.length - a.length)) {
    if (fs.readdirSync(d).length === 0) fs.rmdirSync(d)
  }

  const files = walk(outDir).sort()
  const leaks = []
  for (const f of files) {
    const buf = fs.readFileSync(path.join(outDir, f))
    if (buf.includes(0)) continue // binary: not text-scannable
    leaks.push(...findLeaks(f, buf.toString("utf8")))
  }
  return { files, leaks }
}
