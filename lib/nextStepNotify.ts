// IB-6: tell the owner when a next step is set, through the existing notifier
// port (lib/ports/notify.ts). It may send nothing (no owner, or a site with no
// channel for it) and it must never fail the save: every error stops here.

import type { Notifier } from "@/lib/ports/notify"
import { getTrack, type NextStep } from "@/lib/nextSteps"

export async function notifyNextStepOwner(notifier: Notifier, ideaTitle: string, next: NextStep): Promise<void> {
  if (!next.owner) return
  try {
    await notifier.send(`${next.owner.name} is the owner of "${ideaTitle}". Next step: ${getTrack(next.track).label}.`)
  } catch (error) {
    console.error("notifyNextStepOwner: could not send:", error)
  }
}
