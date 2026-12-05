// FIX-36 (ES2): "See what is missing." in a risk line is a link that opens the list of missing risk steps
// (step 2 of the review). Only ES2's copy carries that sentence, so other tenants' lines pass through unchanged.

import type { ReactNode } from "react"
import { RISK_MISSING_ANCHOR } from "@/lib/reviewStepScreen"

const SENTENCE = "See what is missing."

export function withMissingLink(text: string): ReactNode {
  const at = text.indexOf(SENTENCE)
  if (at < 0) return text
  return (
    <>
      {text.slice(0, at)}
      <a href={`#${RISK_MISSING_ANCHOR}`} data-review="see-missing" className="font-semibold text-[var(--ks-active-blue-dark)] underline underline-offset-2">
        {SENTENCE}
      </a>
      {text.slice(at + SENTENCE.length)}
    </>
  )
}
