import { describe, it, expect } from "vitest"
import { landingPathFor, afterSignInPath } from "./landingPath"
import { es2 } from "./tenant/es2"
import { doc } from "./tenant/doc"
import { uspto } from "./tenant/uspto"
import { dow } from "./tenant/dow"

const s = (role: "admin" | "reviewer" | "submitter", businessUnit?: string) => ({ role, businessUnit })

describe("landingPathFor (F5-3, #320)", () => {
  it("sends an enterprise-wide admin on ES2 to /report", () => {
    expect(landingPathFor(s("admin"), es2)).toBe("/report")
    expect(landingPathFor(s("admin", "os"), es2)).toBe("/report")
  })
  it("sends an admin tied to one office, a reviewer and a submitter to /home", () => {
    expect(landingPathFor(s("admin", "census"), es2)).toBe("/home")
    expect(landingPathFor(s("reviewer"), es2)).toBe("/home")
    expect(landingPathFor(s("submitter"), es2)).toBe("/home")
  })
  it("sends nobody to /report with the switch off", () => {
    for (const t of [uspto, doc, dow, { ...es2, features: { ...es2.features, portfolioReport: false } }]) {
      expect(landingPathFor(s("admin"), t)).toBe("/home")
      expect(landingPathFor(s("admin", "os"), t)).toBe("/home")
    }
  })
  it("sends no session to /home", () => {
    expect(landingPathFor(null, es2)).toBe("/home")
  })
})

describe("afterSignInPath (FIX-11)", () => {
  it("an ES2 executive sent to sign in from /home or / lands on the report", () => {
    for (const next of ["/home", "/", null, undefined, ""]) expect(afterSignInPath(next, s("admin"), es2)).toBe("/report")
  })
  it("keeps any other next as it is", () => {
    expect(afterSignInPath("/submissions/abc", s("admin"), es2)).toBe("/submissions/abc")
    expect(afterSignInPath("/decisions", s("admin"), es2)).toBe("/decisions")
  })
  it("changes nothing on the other three sites or for other roles", () => {
    for (const t of [doc, uspto, dow]) expect(afterSignInPath("/home", s("admin"), t)).toBe("/home")
    expect(afterSignInPath("/home", s("submitter"), es2)).toBe("/home")
    expect(afterSignInPath("/home", s("reviewer"), es2)).toBe("/home")
  })
})
