// FIX-54: Continue on My work. Where `features.serverDraftResume` is on (ES2), the
// owner of a record that is still a draft can load it into this browser's draft
// and open the form at the last step. Sending it saves over the same record,
// because the draft's `draftId` is the record's id.

import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import type { TenantConfig } from "@/lib/tenant"
import { getOwnerEmail, getStatus } from "@/lib/reviewWorkflow"
import {
  DRAFT_FORM_KEY_BASE,
  DRAFT_LAST_STEP,
  DRAFT_STEP_KEY_BASE,
  scopedDraftKey,
} from "@/lib/draftStorage"

export const CONTINUE_DRAFT_HREF = "/submit?resume=1"

/** Only the record's owner, only while its status is "draft", only where the switch is on. */
export function canContinueDraft(
  s: Submission,
  viewerEmail: string | null | undefined,
  tenant: Pick<TenantConfig, "features">,
): boolean {
  if (tenant.features.serverDraftResume !== true) return false
  const me = (viewerEmail || "").trim().toLowerCase()
  if (!me) return false
  return getStatus(s) === "draft" && getOwnerEmail(s) === me
}

/**
 * Writes the record's form data, with `draftId` set to its id, into this browser's
 * draft for the user (the same scoped keys the form reads), and the saved step to
 * the form's last step. Replaces whatever draft the browser held for that user.
 */
export function writeRecordAsDraft(s: Submission, userId: string | null | undefined): void {
  if (typeof window === "undefined") return
  // FIX-55: a stored risk sentence is not the owner's to carry into the record.
  const { riskPlainReason: _riskPlainReason, ...rest } = s.formData as FormData & { riskPlainReason?: unknown }
  const form: FormData = { ...initialFormData, ...rest, draftId: s.id }
  try {
    localStorage.setItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, userId), JSON.stringify(form))
    localStorage.setItem(scopedDraftKey(DRAFT_STEP_KEY_BASE, userId), String(DRAFT_LAST_STEP))
  } catch (error) {
    console.error("Failed to load the draft into this browser:", error)
  }
}
