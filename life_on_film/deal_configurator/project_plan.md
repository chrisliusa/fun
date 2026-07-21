# Project Plan — Deal Desk

## 1. Overview

**What it is:** a tool to turn an inbound brand deal into a clean, committed spec — deliverables, rights, term — so production knows what to make and billing knows what to invoice. It also gives a first-pass price estimate to sanity-check against the founders' and CAA's judgment.

**Status:** Working prototype (`index.html`). Economics are illustrative, from public figures.

**Maps to JD:** "Financial operational backbone… managing project spend… primary point of contact for our accountants." "Ensure brand partnerships move smoothly."

---

## 2. Posture (read first)

Pricing brand deals is a founder + CAA call. This tool respects that line:

- The **useful part is the spec** — capturing exactly what was sold (deliverables, rights, exclusivity, term) so nothing gets mis-produced or mis-invoiced, and there's a clean summary to hand off. That's ops.
- The **price is an explicitly-labeled estimate** — a first-pass number to pressure-test, not a claim about what a deal should cost.

---

## 3. How the estimate works

Brand deals aren't priced on impressions — at ~35M views a market CPM would imply absurd numbers no brand pays for one post. So the tool runs a reach engine on a low *effective* CPM, then adds the value reach doesn't capture as explicit layers:

```
base   = (reach ÷ 1,000) × effective CPM × integration depth
+ layers = usage/rights, exclusivity, license term, modifiers (talent, rush)
= estimate
```

Implied CPM is shown only as a sanity check. The most-negotiated layer is **usage rights / paid whitelisting** — worth capturing explicitly so it's in the contract, not given away by accident.

---

## 4. What's built

- Per-platform reach inputs (short-form ×3, plus roadmap long-form + Substack).
- Editable effective CPM + value-layer selectors (integration, rights, exclusivity, term, modifiers).
- A live fee estimate with a breakdown, an implied-CPM sanity line, and a **deal spec** summary that reads like the handoff to production + billing.

---

## 5. Caveats

- **All economics are estimates** from public figures — the effective CPM and layer percentages are placeholders to replace with real deal data.
- **Prices a single deal**, not a pipeline (see next steps).
- **Sits alongside CAA's process**, not replacing it.

---

## 6. Next steps

- [ ] Extend into a simple deal pipeline (inbound → contracted → delivered → invoiced → paid).
- [ ] Export the spec as a contract-ready terms sheet.
- [ ] Link a won deal to the **Camera & Content Flow** board so sold deliverables + rights populate production.
- [ ] Per-deal spend vs. fee → margin, for the accountant handoff.

---

## 7. Files
```
deal_configurator/
├── index.html          # Configurator + spec summary
└── project_plan.md      # This file
```
