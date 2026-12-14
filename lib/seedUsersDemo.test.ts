import { describe, it, expect } from "vitest"
import fs from "node:fs"
import path from "node:path"
import { demoSeedSubmissions, demoSeedEmails } from "@/lib/seedSubmissionsDemo"
import { demo } from "@/lib/tenant/demo"
import { getBureauSignoff } from "@/lib/bureauSignoff"
import { getBusinessUnit } from "@/lib/reviewWorkflow"

// U3-2 (#494): the demo site's user script, run by a person on the demo site's
// database. Nothing here runs SQL; it reads the file and checks it.

const sql = fs.readFileSync(path.join(process.cwd(), "db/migrations/demo/0001_demo_users_seed.sql"), "utf8")
const PLACEHOLDER = "CHANGE-ME-BEFORE-RUNNING"
const allEmails = sql.match(/[A-Za-z0-9._-]+@[A-Za-z0-9.-]+/g) ?? []
const seededEmails = new Set(sql.match(/'([a-z.]+@[a-z.]+)'/g)?.map((m) => m.replace(/'/g, "")) ?? [])

describe("db/migrations/demo/0001_demo_users_seed.sql", () => {
  it("carries every submitter and reviewer email the sample ideas use", () => {
    const needed = new Set<string>(demoSeedEmails)
    for (const s of demoSeedSubmissions) {
      needed.add(String((s.formData as unknown as Record<string, unknown>).submitterEmail))
      const sign = getBureauSignoff(s)
      if (sign) needed.add(sign.signedOffByEmail)
    }
    expect(needed.size).toBeGreaterThanOrEqual(4)
    for (const e of needed) expect(seededEmails.has(e), `${e} missing from the user script`).toBe(true)
  })

  it("has every email at agency.example", () => {
    expect(allEmails.length).toBeGreaterThan(0)
    for (const e of allEmails) expect(e, e).toMatch(/^[a-z.]+@agency\.example$/)
  })

  it("is guarded on email for every insert, so running it twice changes nothing", () => {
    const inserts = sql.match(/insert into users/g) ?? []
    const guards = sql.match(/where not exists \(select 1 from users where email =/g) ?? []
    expect(inserts.length).toBeGreaterThanOrEqual(10)
    expect(guards.length).toBe(inserts.length)
  })

  it("holds the password on one line at the top, and that line holds only the placeholder", () => {
    const lines = sql.split("\n").filter((l) => !l.trim().startsWith("--") && l.trim() !== "")
    const first = lines[0]
    expect(first).toContain("set_config('demo.seed_password'")
    expect(first).toContain(`'${PLACEHOLDER}'`)
    expect(first.match(/'[^']*'/g)).toEqual(["'demo.seed_password'", `'${PLACEHOLDER}'`])
    // No other line may carry a password literal.
    expect(sql.match(/set_config\('demo\.seed_password'/g)).toHaveLength(1)
    expect(sql).not.toMatch(/'launchpad'/)
    expect(sql).not.toMatch(/password\s*[:=]\s*'/i)
  })

  it("stops with a plain error while the placeholder is still there", () => {
    expect(sql).toMatch(/raise exception[^;]*password/i)
    expect(sql).toContain(`current_setting('demo.seed_password') = '${PLACEHOLDER}'`)
    // Every insert also refuses to run on the placeholder.
    const inserts = sql.match(/insert into users/g) ?? []
    const refusals = sql.match(new RegExp(`current_setting\\('demo\\.seed_password'\\) <> '${PLACEHOLDER}'`, "g")) ?? []
    expect(refusals.length).toBe(inserts.length)
  })

  it("says in its header that a person runs it and that it removes nobody", () => {
    const header = sql.split("\n").slice(0, 35).join("\n")
    expect(header).toMatch(/^-- run by a person/im)
    expect(header).toMatch(/^-- run it after 0000_demo_database_setup\.sql/im)
    expect(header).toMatch(/does not remove users/i)
  })

  it("uses only component and office codes from demo.ts", () => {
    const units = new Map(demo.unit.options.map((o) => [o.value, new Set((o.offices ?? []).map((x) => x.value))]))
    const rows = [...sql.matchAll(/'(admin|reviewer|submitter)', current_setting\([^)]*\), '(\w+)', (null|'\w+'), (null|'\w+'), now\(\)/g)]
    expect(rows.length).toBeGreaterThanOrEqual(10)
    const roles = new Set(demo.submitterRoles.map((r) => r.value))
    for (const m of rows) {
      expect(roles.has(m[2]), `job_role ${m[2]}`).toBe(true)
      if (m[3] !== "null") {
        const unit = m[3].replace(/'/g, "")
        expect(units.has(unit), `component ${unit}`).toBe(true)
        if (m[4] !== "null") expect(units.get(unit)!.has(m[4].replace(/'/g, "")), `office ${m[4]}`).toBe(true)
      }
    }
  })

  it("has a submitter and a reviewer for every component with sample ideas", () => {
    const withIdeas = new Set(demoSeedSubmissions.map(getBusinessUnit))
    for (const unit of withIdeas) {
      for (const role of ["submitter", "reviewer"]) {
        expect(sql, `${role} for ${unit}`).toMatch(new RegExp(`'${role}', current_setting\\([^)]*\\), '\\w+', '${unit}'`))
      }
    }
  })

  it("seeds the four named people with the right roles", () => {
    const role = (email: string) => sql.match(new RegExp(`'${email}', '[^']+', '(\\w+)'`))?.[1]
    expect(role("dana.whitfield@agency.example")).toBe("submitter")
    expect(role("alan.brooks@agency.example")).toBe("reviewer")
    expect(role("jordan.pierce@agency.example")).toBe("reviewer")
    expect(role("avery.lang@agency.example")).toBe("admin")
  })

  it("shares no name or email name-part with the ES2 users script, except the four story people", () => {
    const es2 = fs.readFileSync(path.join(process.cwd(), "db/migrations/es2/0001_es2_users_seed.sql"), "utf8")
    const story = new Set(["Dana Whitfield", "Alan Brooks", "Jordan Pierce", "Avery Lang"])
    const rows = (text: string) =>
      [...text.matchAll(/select '[^']+', '([a-z.]+)@[^']+', '([^']+)'/g)].map((m) => ({ part: m[1], name: m[2] }))
    const demoRows = rows(sql)
    const es2Rows = rows(es2)
    expect(demoRows).toHaveLength(13)
    expect(es2Rows.length).toBeGreaterThan(0)
    const es2Names = new Set(es2Rows.map((r) => r.name))
    const es2Parts = new Set(es2Rows.map((r) => r.part))
    for (const r of demoRows) {
      if (story.has(r.name)) continue
      expect(es2Names.has(r.name), `${r.name} is also in the ES2 script`).toBe(false)
      expect(es2Parts.has(r.part), `${r.part} is also in the ES2 script`).toBe(false)
    }
  })
})
