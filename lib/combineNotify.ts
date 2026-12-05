// FIX-28 (ES2): send the same words through the Notifier port, one message per
// person, the way lib/nextStepNotify.ts does. A failed or missing channel never
// stops the decision: every error stops here.

import type { Notifier } from "@/lib/ports/notify"
import { channelMessage, type NewUpdate } from "@/lib/updates"

export async function notifyCombineDecision(
  getNotifier: () => Notifier,
  updates: NewUpdate[],
  ctx: { reason: string; decidedBy: string },
): Promise<void> {
  let notifier: Notifier
  try {
    notifier = getNotifier()
  } catch (error) {
    console.error("notifyCombineDecision: no channel:", error)
    return
  }
  for (const u of updates) {
    try {
      await notifier.send(channelMessage(u, ctx))
    } catch (error) {
      console.error("notifyCombineDecision: could not send:", error)
    }
  }
}
