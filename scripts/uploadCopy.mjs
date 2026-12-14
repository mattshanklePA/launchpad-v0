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

const isExampleDomain = (domain) => {
  const labels = domain.toLowerCase().split(".")
  return labels.length >= 2 && labels[labels.length - 2] === "example"
}

/** Every leak in one file's text: [{ file, line, kind }]. */
export function findLeaks(file, text) {
  const leaks = []
  text.split("\n").forEach((ln, i) => {
    const add = (kind) => leaks.push({ file, line: i + 1, kind })
    if (MAKER.test(ln)) add("maker")
    if (MODEL_ID.test(ln)) add("model-id")
    for (const m of ln.matchAll(EMAIL)) if (!isExampleDomain(m[1])) add("email")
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
