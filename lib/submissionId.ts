// FIX-10: one id per draft. Made once, kept in the form state, reused on a retry.

export function newSubmissionId(): string {
  return `sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}
