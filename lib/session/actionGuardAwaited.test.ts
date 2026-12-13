import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

// UPG-1 (#242): from Next.js 15 on, reading cookies is async, so
// requireActionSession() returns a Promise. A call without `await` in front of
// it would let a server action run without its sign-in check, and neither the
// type check nor the action's own code would notice. This test reads every
// source file and fails on any call that is not awaited.

const ROOTS = ["app", "lib", "components", "hooks"]
const CALL = /requireActionSession\s*\(/g

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      if (name === "node_modules" || name.startsWith(".")) continue
      out.push(...sourceFiles(full))
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) {
      out.push(full)
    }
  }
  return out
}

function unawaitedCalls(): string[] {
  const misses: string[] = []
  const root = process.cwd()
  for (const top of ROOTS) {
    for (const file of sourceFiles(join(root, top))) {
      const lines = readFileSync(file, "utf8").split("\n")
      lines.forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, "")
        if (/^\s*\*/.test(code)) return // doc comment line
        for (const m of code.matchAll(CALL)) {
          const before = code.slice(0, m.index ?? 0)
          if (/\bfunction\s+$/.test(before)) continue // the definition itself
          if (!/\bawait\s+$/.test(before)) misses.push(`${relative(root, file)}:${i + 1}`)
        }
      })
    }
  }
  return misses
}

describe("server action sign-in guard", () => {
  it("every requireActionSession() call is awaited", () => {
    expect(unawaitedCalls()).toEqual([])
  })

  it("finds the calls it is guarding (the scan is not empty)", () => {
    let count = 0
    for (const top of ROOTS) {
      for (const file of sourceFiles(join(process.cwd(), top))) {
        count += (readFileSync(file, "utf8").match(/await\s+requireActionSession\s*\(/g) ?? []).length
      }
    }
    // 15 calls in 9 files on 11 Dec 2026. More is fine; fewer means a call
    // was removed and should be looked at.
    expect(count).toBeGreaterThanOrEqual(15)
  })
})
