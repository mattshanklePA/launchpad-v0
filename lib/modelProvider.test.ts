// The request the app's model sends for a structured (generateObject) call must
// not force a tool choice: the newer model refuses `tool_choice` of type "tool"
// or "any" with HTTP 400. No real network: fetch is stubbed.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { z } from "zod"
import { generateObject } from "ai"

vi.stubEnv("ANTHROPIC_API_KEY", "test-key")

import { getModel } from "@/lib/modelProvider"

const schema = z.object({ title: z.string(), score: z.number() })

function reply(text: string) {
  return new Response(
    JSON.stringify({
      id: "msg_1",
      type: "message",
      role: "assistant",
      model: "test-model",
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  )
}

let bodies: Record<string, unknown>[]
let nextText: string

beforeEach(() => {
  bodies = []
  nextText = JSON.stringify({ title: "Fund NIST first", score: 3 })
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: unknown, init?: { body?: string }) => {
      bodies.push(JSON.parse(String(init?.body)))
      return reply(nextText)
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

describe("getModel() structured-output request", () => {
  it("sends no forced tool_choice (type tool or any)", async () => {
    // Only the request is under test here; the answer may or may not parse.
    await generateObject({ model: getModel(), schema, prompt: "x" }).catch(() => undefined)
    expect(bodies).toHaveLength(1)
    const choice = bodies[0].tool_choice as { type?: string } | undefined
    expect(choice?.type).not.toBe("tool")
    expect(choice?.type).not.toBe("any")
  })

  it("returns a valid structured answer as the parsed object", async () => {
    const { object } = await generateObject({ model: getModel(), schema, prompt: "x" })
    expect(object).toEqual({ title: "Fund NIST first", score: 3 })
  })

  it("rejects a malformed answer so the existing failure path still runs", async () => {
    nextText = JSON.stringify({ title: 5 })
    await expect(generateObject({ model: getModel(), schema, prompt: "x" })).rejects.toThrow()
  })
})
