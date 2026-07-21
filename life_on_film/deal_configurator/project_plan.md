# Project Plan — Deal Desk (Configurator + Sandbox)

## 1. Overview

**Working title:** A deal desk for a studio that prices on prestige, not impressions.

**One-line thesis:** ~90% of Life on Film's seven-figure revenue is inbound brand deals, now represented by CAA. At ~35M guaranteed views per story, a *market-rate* CPM would spit out ~$875K for one post — a number no brand pays — which proves the deals are priced on **prestige, scarcity, and authenticity**, not reach. The right internal tool runs a reach-based engine on a *lower effective CPM*, then adds the value reach doesn't capture (rights, exclusivity, integration depth) back as explicit, trackable layers.

**Status:** Working interactive prototype (`index.html`). Economics are reverse-engineered from LoF's public figures and clearly labeled as estimates.

**Maps to JD:** "Serve as the financial operational backbone… managing project spend… primary point of contact for our accountants." "Operationalize workflows like ensuring brand partnerships move smoothly." "Build custom dashboards, databases and workflows."

---

## 2. Scope & Posture (read this first)

Pricing brand deals is a **founder + CAA** decision with real conviction behind it. This tool is deliberately built to *respect that line*, not cross it:

- The **operational layer is the point** — capturing what was sold (deliverables + rights + term + exclusivity) so nothing gets mis-produced or mis-invoiced, and so there's a clean per-deal summary to hand the accountants. That's squarely the ops mandate.
- The **pricing calculator is an explicitly-labeled sandbox** — a first-pass estimator to *pressure-test* a number and to make the value layers visible, not a claim about what a deal "should" cost. Final pricing stays with the founders and CAA.

Framed that way it shows financial range *and* the judgment to know whose call pricing actually is.

---

## 3. How brand deals actually price (the mental model)

Two schools, blended in mature deals:

- **Bottoms-up (CPM):** `price = (views ÷ 1,000) × CPM`. The engine. But full market CPM ($15–40) breaks at LoF's reach, so real deals run on a lower *effective* CPM (huge guaranteed reach earns a volume discount).
- **Top-down (value):** a negotiated premium for prestige, scarcity, authenticity, access.

The tool reconciles them:
```
BASE       = (total reach ÷ 1,000) × effective CPM × integration multiplier
+ layers   = usage/rights, category exclusivity, license term, modifiers (talent, rush)
= Recommended ask   (shown as floor / target / stretch)
```
The single most-underpriced layer in practice is **usage rights / paid whitelisting** — brands running the video as an ad. Studios pricing on gut often give it away inside a flat fee; the configurator prices it as its own line (+50–150% of base is typical) and shows it in the breakdown.

---

## 4. What's Built (in the prototype)

- **Reach inputs** per platform (short-form ×3, plus roadmap long-form + Substack), auto-summed.
- **Editable effective CPM** slider (seeded at $3.00 — reverse-engineered so default toggles land ~$150K, matching the ~$100–150K/deal implied by their public numbers).
- **Value-layer toggles:** integration depth, usage/rights, category exclusivity, license term, talent, rush.
- **Live breakdown bar** — "$X from reach / $Y from rights / $Z from exclusivity" — the money shot: it shows how much value sits *above* a bare organic post.
- **Implied-CPM sanity gauge** vs. the $15–40 market band, with the "you're in the value zone, not underpricing blindly" explainer.
- **Deal terms summary** that reads like the handoff doc to production + billing (what to make, what rights to write into the contract, what to invoice).

---

## 5. Limitations & Honest Caveats

- **All economics are estimates** reverse-engineered from public figures (7-figure revenue, ~90% brand, ~5 deals/yr, ~12M views/platform). The layer percentages ($, +%) are industry-typical placeholders, not LoF's real card. Drop in real deal data to calibrate.
- **CPM at this scale is a floor/benchmark, not a mechanism.** The tool treats it correctly (an engine to be over-ridden by value), but a naïve reading of "implied CPM" out of context can mislead.
- **No pipeline/CRM yet.** This prices a *single* deal. It does not yet track deals through inbound → qualified → contracted → delivered → invoiced → paid (see next steps).
- **No integration with CAA's process.** Real deals flow through the agency; this is an internal thinking + record tool that would sit alongside, not replace, that.

---

## 6. Next Steps

**High priority**
- [ ] Turn the single-deal calculator into a **deal pipeline** (inbound → … → paid), each deal storing its configured terms.
- [ ] Generate the **contract-ready terms sheet** (deliverables, rights grant, exclusivity window, term) as an export.
- [ ] Link a won deal to the **Camera & Content Flow** board so sold deliverables + rights auto-populate the production pipeline.

**Medium priority**
- [ ] Per-deal **P&L**: subtract production spend (film, travel, editor hours, talent) → margin, for the accountant handoff.
- [ ] Replace placeholder percentages with LoF's real historical deal data; back-test the model against past deals.
- [ ] A benchmarking view: implied CPM across past deals to spot systematically under-priced layers.

**Lower priority**
- [ ] Recurring anchor-sponsor modeling (e.g., a season sponsor) as a separate deal type.
- [ ] Scenario compare (organic-only vs. full-rights) side by side for negotiation.

---

## 7. Files
```
deal_configurator/
├── index.html          # Interactive prototype (configurator + sandbox + terms summary)
└── project_plan.md      # This file
```
