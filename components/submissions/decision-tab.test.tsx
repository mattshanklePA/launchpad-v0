import { describe, it, expect, afterEach } from "vitest"
import { plumbAgreementSentence, DecisionTab } from "@/components/submissions/decision-tab"
import { render } from "@/components/cockpit/test-utils"
import { es2 } from "@/lib/tenant/es2"
import { demo } from "@/lib/tenant/demo"
import { doc } from "@/lib/tenant/doc"
import { uspto } from "@/lib/tenant/uspto"
import { dow } from "@/lib/tenant/dow"

const assist = {
  verdict: "Solid, decision-ready submission.",
  strengths: [],
  gaps: [],
  suggestedDisposition: "reject" as "approve" | "reject" | "request_info",
  draftRequestInfo: "",
}

describe("plumbAgreementSentence", () => {
  it("returns null when there's no assist read to compare against", () => {
    expect(plumbAgreementSentence(null, "approved")).toBeNull()
  })

  it("names 'the reviewer's decision' when the recorded decision matches Plumb's recommendation", () => {
    const sentence = plumbAgreementSentence({ ...assist, suggestedDisposition: "reject" }, "rejected")
    expect(sentence).toBe("Plumb recommended rejecting; the reviewer's decision agrees.")
  })

  it("names 'the reviewer' (not 'the reviewer's decision') when the recorded decision disagrees (RD-8, issue #218)", () => {
    const sentence = plumbAgreementSentence({ ...assist, suggestedDisposition: "request_info" }, "rejected")
    expect(sentence).toBe("Plumb recommended requesting more info; the reviewer decided otherwise.")
    expect(sentence).not.toContain("the reviewer's decision decided otherwise")
  })

  it("with a lead given, says 'suggested' in the lead's own words (FIX-58)", () => {
    const sentence = plumbAgreementSentence({ ...assist, suggestedDisposition: "request_info" }, "approved", "Plumb's earlier read suggested")
    expect(sentence).toBe("Plumb's earlier read suggested requesting more info; the reviewer decided otherwise.")
  })

  it("with a lead given and a matching decision, says the decision agrees", () => {
    const sentence = plumbAgreementSentence({ ...assist, suggestedDisposition: "approve" }, "approved", "Plumb's earlier read suggested")
    expect(sentence).toBe("Plumb's earlier read suggested approving; the reviewer's decision agrees.")
  })

  it("with no lead, is exactly today's sentence (FIX-58)", () => {
    const sentence = plumbAgreementSentence({ ...assist, suggestedDisposition: "request_info" }, "approved")
    expect(sentence).toBe("Plumb recommended requesting more info; the reviewer decided otherwise.")
  })
})

describe("DecisionTab agreement line per site (FIX-58)", () => {
  const read = { ...assist, suggestedDisposition: "request_info" as const }
  const renderTab = (cockpit: boolean, theRead: typeof assist = read) =>
    render(
      <DecisionTab
        reasonText="Because."
        decision="approved"
        status="approved"
        busy={false}
        onApprove={() => {}}
        onReject={() => {}}
        onRequestInfo={() => {}}
        reversibilityText=""
        showDispositionButtons={false}
        assistantName="Plumb"
        assisting={false}
        assist={theRead}
        comments={[]}
        submitterFirstName="Sam"
        onSeeAllConversation={() => {}}
        cockpit={cockpit}
      />,
    )
  const prev = process.env.NEXT_PUBLIC_TENANT
  afterEach(() => {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
    else process.env.NEXT_PUBLIC_TENANT = prev
  })

  const GONE = ["earlier read suggested", "decided otherwise", "decision agrees"]
  for (const [name, t] of [["ES2", es2], ["the demo site", demo]] as const) {
    for (const suggestion of ["request_info", "approve"] as const) {
      it(`${name} (cockpit) shows the read's verdict and no comparison sentence (suggestion ${suggestion}, approved)`, () => {
        process.env.NEXT_PUBLIC_TENANT = t.id
        const el = renderTab(true, { ...assist, suggestedDisposition: suggestion })
        expect(el.textContent).toContain(assist.verdict)
        for (const phrase of GONE) expect(el.textContent).not.toContain(phrase)
      })
    }
  }

  it("USPTO, Commerce and DoW keep today's sentence word for word", () => {
    for (const t of [uspto, doc, dow]) {
      process.env.NEXT_PUBLIC_TENANT = t.id
      const el = renderTab(false)
      expect(el.textContent).toContain("Plumb recommended requesting more info; the reviewer decided otherwise.")
      expect(el.textContent).not.toContain("earlier read")
    }
  })
})
