import { describe, it, expect, afterEach } from "vitest"
import { plumbAgreementSentence, DecisionTab } from "@/components/submissions/decision-tab"
import { render } from "@/components/cockpit/test-utils"
import { tenantCopy } from "@/lib/tenant/copy"
import { es2 } from "@/lib/tenant/es2"
import { demo } from "@/lib/tenant/demo"
import { doc } from "@/lib/tenant/doc"
import { uspto } from "@/lib/tenant/uspto"
import { dow } from "@/lib/tenant/dow"

const assist = {
  verdict: "Solid, decision-ready submission.",
  strengths: [],
  gaps: [],
  suggestedDisposition: "reject" as const,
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
  const renderTab = (cockpit: boolean) =>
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
        assist={read}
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

  it("ES2 (cockpit) shows the new sentence, read from its own setup, and never says 'recommended'", () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const lead = tenantCopy(es2).decisionAgreementLead.replace("{assistant}", "Plumb")
    const el = renderTab(true)
    expect(el.textContent).toContain(`${lead} requesting more info; the reviewer decided otherwise.`)
    expect(el.textContent).toContain("Plumb's earlier read suggested requesting more info")
    expect(el.textContent).not.toContain("recommended")
  })

  it("the demo site (cockpit) shows the same new sentence", () => {
    process.env.NEXT_PUBLIC_TENANT = "demo"
    const lead = tenantCopy(demo).decisionAgreementLead.replace("{assistant}", "Plumb")
    expect(renderTab(true).textContent).toContain(`${lead} requesting more info; the reviewer decided otherwise.`)
  })

  it("USPTO, Commerce and DoW keep today's sentence word for word", () => {
    for (const t of [uspto, doc, dow]) {
      process.env.NEXT_PUBLIC_TENANT = t.id
      const el = renderTab(false)
      expect(el.textContent).toContain("Plumb recommended requesting more info; the reviewer decided otherwise.")
      expect(el.textContent).not.toContain("earlier read")
    }
  })
})
