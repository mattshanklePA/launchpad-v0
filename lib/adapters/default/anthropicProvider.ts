/*
 * LaunchPad — (c) 2026 Packaged Agile, LLC. All rights reserved.
 * Proprietary and confidential. Default adapter; not for redistribution.
 */

import { anthropic } from "@ai-sdk/anthropic"
import { defaultSettingsMiddleware, wrapLanguageModel } from "ai"
import type { ModelProvider } from "@/lib/ports/model"

/**
 * Default model id. Overridable by env without code changes; falls back to the
 * model LaunchPad has been using.
 */
const DEFAULT_MODEL_ID = process.env.LAUNCHPAD_MODEL_ID ?? "claude-sonnet-4-5-20250929"

/**
 * Default ModelProvider: Anthropic via the Vercel AI SDK.
 *
 * Structured output uses the provider's native `output_format` mode. The SDK's
 * default sends a forced tool choice (type "tool"), which newer models refuse
 * with HTTP 400. Setting the mode here, on the model, covers every
 * generateObject call site without touching any of them.
 */
export function anthropicModelProvider(): ModelProvider {
  const model = wrapLanguageModel({
    model: anthropic(DEFAULT_MODEL_ID),
    middleware: defaultSettingsMiddleware({
      settings: { providerOptions: { anthropic: { structuredOutputMode: "outputFormat" } } },
    }),
  })
  return { model, id: DEFAULT_MODEL_ID }
}
