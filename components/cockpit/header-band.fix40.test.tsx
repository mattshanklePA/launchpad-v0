// FIX-40 (ES2): the band keeps the signed-in person pinned top right and lets
// the page controls wrap inside their own column, so narrowing the window does
// not throw the name onto a line of its own (Matt, 5 Dec).
import { describe, it, expect } from "vitest"
import { render } from "./test-utils"
import { HeaderBand } from "./header-band"

describe("FIX-40 HeaderBand layout", () => {
  it("puts the account in its own slot on the title row, after the actions", () => {
    const el = render(
      <HeaderBand eyebrow="E" title="T" actions={<button>Act</button>} account={<button>Avery</button>} />,
    )
    const row = el.querySelector('[data-cockpit="band-row"]') as HTMLElement
    const account = el.querySelector('[data-cockpit="band-account"]') as HTMLElement
    const actions = el.querySelector('[data-cockpit="band-actions"]') as HTMLElement
    expect(account.textContent).toBe("Avery")
    expect(account.parentElement).toBe(row)
    expect(actions.parentElement).toBe(row)
    expect(account.className).toContain("shrink-0")
    expect(account.className).toContain("ml-auto")
  })

  it("lets the actions shrink and wrap inside their column, right aligned on wide screens", () => {
    const el = render(<HeaderBand eyebrow="E" title="T" actions={<button>Act</button>} />)
    const actions = el.querySelector('[data-cockpit="band-actions"]') as HTMLElement
    for (const c of ["min-w-0", "flex-wrap", "md:flex-1", "md:justify-end"]) expect(actions.className).toContain(c)
  })

  it("keeps the title from being squeezed to nothing", () => {
    const el = render(<HeaderBand eyebrow="E" title="T" actions={<button>Act</button>} />)
    const title = el.querySelector("h1")?.parentElement as HTMLElement
    expect(title.className).toContain("min-w-[12rem]")
    // FIX-48: no early cap that wraps a normal page title.
    expect(title.className).not.toContain("max-w-[36rem]")
  })
})
