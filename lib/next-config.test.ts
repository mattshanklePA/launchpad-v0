import { describe, expect, it } from "vitest"
import nextConfig from "../next.config.mjs"

// SEC-5 (#263): the Image Optimization API has carried critical advisories in
// several framework versions and Keystone does not need it. Keep
// `images.unoptimized: true`. Do not remove or weaken this test.
describe("next.config.mjs image optimization guard", () => {
  it("keeps images.unoptimized === true", () => {
    expect(nextConfig.images?.unoptimized).toBe(true)
  })
})
