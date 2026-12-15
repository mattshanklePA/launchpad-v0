import { describe, it, expect } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { isExcluded, findLeaks, buildUploadCopy } from "../scripts/uploadCopy.mjs"

// GK-3 (#510). The upload copy must hold the app and nothing else. These tests
// build the forbidden strings from fragments so this file does not itself carry
// the words the scan looks for.
const maker = ["an", "thropic"].join("")
const family = ["cl", "aude"].join("")
const modelId = `${family}-${["son", "net"].join("")}-4-5`

describe("isExcluded", () => {
  it.each([
    "demo/LaunchPad_demo_runbook.md",
    "army/notes.md",
    ".claude/skills/SKILL.md",
    "docs/research/x.md",
    "docs/design/00 Components Sheet.dc.html",
    "docs/design/_ds/a/b.css",
    ".github/workflows/claude.yml",
    "CLAUDE.md",
    "context/RE_ Thank you _ Follow Up.eml",
  ])("leaves out %s", (p) => expect(isExcluded(p)).toBe(true))

  it.each([
    "app/page.tsx",
    "lib/auth.ts",
    "context/form-context.tsx",
    ".github/workflows/ci.yml",
    "docs/nist-rmf-mapping.md",
    "package.json",
  ])("keeps %s", (p) => expect(isExcluded(p)).toBe(false))
})

describe("findLeaks", () => {
  it("flags the maker name, a model id and a real email", () => {
    const kinds = findLeaks("a.ts", `x ${maker}\n${modelId}\nwho@uspto.gov`).map((l) => l.kind)
    expect(kinds).toEqual(expect.arrayContaining(["maker", "model-id", "email"]))
  })
  it("reports file and line", () => {
    expect(findLeaks("a.ts", `ok\n${maker}`)[0]).toMatchObject({ file: "a.ts", line: 2 })
  })
  it("allows emails at example domains", () => {
    expect(findLeaks("a.ts", "a@example.com b@mail.example.org c@example.gov")).toEqual([])
  })
  it.each(["a@mail.example", "a@host.test", "a@host.invalid", "a@es2.demo", "a@packagedagile.com", "a@sub.packagedagile.com"])(
    "allows an address at %s",
    (addr) => expect(findLeaks("a.ts", addr)).toEqual([]),
  )
  it.each(["a@uspto.gov", "a@army.mil", "a@doc.gov", "a@notpackagedagile.com", "a@packagedagile.com.evil.io", "a@es2.demo.evil.io"])(
    "still flags an address at %s",
    (addr) => expect(findLeaks("a.ts", addr).map((l) => l.kind)).toEqual(["email"]),
  )
  it("still flags the maker's name in an ordinary file", () => {
    expect(findLeaks("lib/ordinary.ts", `// ${maker}`).map((l) => l.kind)).toEqual(["maker"])
  })
  it("skips the maker and model-id checks in a listed banned-word file", () => {
    expect(findLeaks("lib/tenant/modelNeutrality.test.ts", `${maker} ${modelId}`)).toEqual([])
  })
  it("still checks addresses in a listed banned-word file", () => {
    expect(findLeaks("lib/tenant/modelNeutrality.test.ts", `${maker} a@uspto.gov`).map((l) => l.kind)).toEqual(["email"])
  })
  it("ignores scoped package names", () => {
    expect(findLeaks("a.ts", 'import x from "@radix-ui/react-slot"')).toEqual([])
  })
})

describe("buildUploadCopy", () => {
  function repo(files: Record<string, string>) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "up-src-"))
    const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, stdio: "pipe" })
    git("init", "-q")
    for (const [f, c] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true })
      fs.writeFileSync(path.join(dir, f), c)
    }
    git("add", "-A")
    git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", "x")
    return dir
  }

  it("copies app files only, with no git history, and lists them", () => {
    const dir = repo({ "app/a.ts": "ok", "demo/d.md": "x", ".claude/s.md": "x" })
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "up-out-")), "copy")
    const r = buildUploadCopy({ repoDir: dir, commit: "HEAD", outDir: out })
    expect(r.files).toEqual(["app/a.ts"])
    expect(r.leaks).toEqual([])
    expect(fs.existsSync(path.join(out, ".git"))).toBe(false)
    expect(fs.existsSync(path.join(out, "demo"))).toBe(false)
  })

  it("reports leaks that survive the exclusions", () => {
    const dir = repo({ "app/a.ts": `// ${maker}` })
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "up-out-")), "copy")
    expect(buildUploadCopy({ repoDir: dir, commit: "HEAD", outDir: out }).leaks).toHaveLength(1)
  })
})
