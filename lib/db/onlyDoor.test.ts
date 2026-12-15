// @vitest-environment node
// Guard (PKG-0a, issue #535): lib/db/ is the only door to the database.
// No file outside lib/db/ and lib/supabaseClient.ts may call `.from("<table>")`
// on the database client, except the files named below. The list may only get
// shorter: move a file's calls into lib/db/, then delete its line here.

import { describe, it, expect } from "vitest"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"

const ROOT = process.cwd()
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "coverage", "dist", "out"])

// Files not yet moved. May only get shorter.
const NOT_YET_MOVED: string[] = [
  "app/actions.ts",
  "app/api/combine/route.ts",
  "app/api/export/approval/route.ts",
  "app/api/export/omb/route.ts",
  "app/api/form-config/route.ts",
  "app/api/next-step/route.ts",
  "app/api/public-summary/route.ts",
  "app/api/seed/route.ts",
  "app/api/submissions/route.ts",
  "app/api/updates/route.ts",
  "app/api/users/[id]/route.ts",
  "app/api/users/login/route.ts",
  "app/api/users/route.ts",
  "app/cluster-actions.ts",
  "app/next-step-actions.ts",
  "app/sent-actions.ts",
]

// A database call: `.from("table")` with one string-literal argument. This
// skips Buffer.from("x", "utf8") and Array.from(...).
const DB_FROM = /\.from\(\s*["'`][A-Za-z_][A-Za-z0-9_]*["'`]\s*\)/

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(relative(ROOT, full).split(sep).join("/"))
  }
}

function filesCallingFrom(): string[] {
  const all: string[] = []
  walk(ROOT, all)
  return all
    .filter((f) => !f.startsWith("lib/db/") && f !== "lib/supabaseClient.ts")
    .filter((f) => DB_FROM.test(readFileSync(join(ROOT, f), "utf8")))
    .sort()
}

describe("lib/db is the only door to the database", () => {
  it("no file outside lib/db/ calls .from( except the named list", () => {
    const offenders = filesCallingFrom().filter((f) => !NOT_YET_MOVED.includes(f))
    expect(offenders).toEqual([])
  })

  it("every file on the list still calls .from( (the list may only get shorter)", () => {
    const calling = filesCallingFrom()
    expect(NOT_YET_MOVED.filter((f) => !calling.includes(f))).toEqual([])
  })
})
