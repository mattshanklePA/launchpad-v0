// MOCK-3 (#440): the plumb line with its bob, as the approved mocks draw it beside Plumb's advice and Plumb's read.

export function PlumbBob({ className }: { className?: string }) {
  return (
    <svg width="22" height="40" viewBox="0 0 22 40" aria-hidden="true" className={className}>
      <line x1="11" y1="0" x2="11" y2="26" stroke="var(--ks-ink-900)" strokeWidth="1.5" />
      <path d="M5 26h12l-6 12z" fill="var(--ks-active-blue)" />
    </svg>
  )
}
