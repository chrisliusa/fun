# Project Plan — Camera & Content Flow

## 1. Overview

**What it is:** one place to track every camera and every story from handoff to post, so nothing slips and the founders only spend creative time where it counts.

**Core idea:** brand deals and discovery stories are different kinds of work and shouldn't be tracked the same way. **Brand deals** run on fixed deadlines and committed deliverables — they can't slip. **Discovery stories** are exploratory: you keep talking to strangers until one is genuinely good, and most don't make it because the photos or story aren't strong enough. The tool makes brand deadlines visible and lets discovery move at its own pace.

**Status:** Working prototype (`index.html`), seeded with illustrative data. No backend.

**Maps to JD:** "Create and run the end-to-end content production workflow (idea → shoot → edit → post) to reduce last-minute scrambling." "Own scheduling, logistics, and project tracking." "Ensure organic episodes and brand partnerships move smoothly."

---

## 2. Problem it solves

A small team hand-delivers cameras around the world and turns the film into cinematic shorts. Today that's coordinated across a group chat, a calendar, and a scratch Airtable. Three things break:

1. **Brand deadlines sneak up.** Brand work is committed and dated, but it lives in the same undifferentiated list as everything else, so it becomes a last-minute scramble.
2. **Cameras get lost.** Handoff is in person, so the only risk is the return mail — a stranger, sometimes abroad, mailing a camera back. Nothing makes an overdue camera impossible to forget.
3. **Discovery has no visible pipeline.** Most subjects don't become episodes — usually because the story isn't strong enough. That's a healthy creative filter, but without a place to see what's in flight, in review, or set aside, things get dropped or forgotten rather than decided.

The goal is not to churn out more videos per camera — it's to keep the operation organized so the founders can stay on the creative call.

---

## 3. The model

**One pipeline, two kinds of work:**
- **Brand** stories carry a deadline and a committed deliverable set. Deadline is shown on the card (amber as it approaches).
- **Discovery** stories are exploratory. The **Review** stage is the creative gate — the founders' call on whether the photos and story are strong enough to pursue. Ones that aren't move to *Not pursued* (with the reason), rather than lingering.

**Stages:** Sourced → Shooting → Developing → Review → Editing → Scheduled → Published.

**Cameras** are tracked separately for return assurance (who's holding one, how long, overdue/lapsed).

**Deliverables** fan out from a story: brand deals ship a committed set of cuts; strong discovery stories fan out too. Each cut has a **format-aware gate** — long-form YouTube needs cleared music (or it's demonetized); a Substack essay needs interview quotes.

---

## 4. Airtable-native vs. needs code

| Piece | Verdict |
|-------|---------|
| Stories / Cameras / Deliverables tables + views (board, table) | **Pure Airtable.** Schema + views. |
| Brand-deadline highlighting | **Airtable formula** (days-until). |
| Overdue / lapsed camera detection + nudge | **Worth code** — a clean days-out threshold with an action. |
| Format-aware gates | **Borderline** — a formula could, code is cleaner. |
| Public camera-return form | **Worth code** — a branded page beats an Airtable form. *(Next step, not built.)* |

---

## 5. What's built

- **Pipeline** — the board, with brand vs. discovery clearly marked, brand deadlines visible, and a *Not pursued* strip showing why a story was set aside (story not strong enough / camera never returned).
- **Cameras** — return-assurance table; auto-flags overdue past a 30-day window, marks *lapsed* past 75 days (stops chasing), one-click nudge.
- **Deliverables** — the fan-out with live format-aware gates.

---

## 6. Caveats

- **Illustrative data.** Subjects, brands, dates, camera IDs are seeded to show the model.
- **No backend.** State resets on refresh. A real build sits on Airtable's API so it's the team's actual data.
- **Windows are guesses.** The 30-day return and 75-day lapse thresholds should come from their real return history and likely vary by geography.
- **Long-form / Substack are partly aspirational** — built ahead of the roadmap on purpose.

---

## 7. Next steps

- [ ] Wire to the team's Airtable so it reflects real records.
- [ ] Public branded **camera-return form** (subject drops the tracking number → camera moves to "in transit," nudges stop).
- [ ] Notify on an approaching brand deadline and on an overdue camera.
- [ ] Link a brand story to its **Deal Desk** entry so sold deliverables + rights land on the board automatically.

---

## 8. Files
```
camera_content_flow/
├── index.html          # Pipeline · Cameras · Deliverables
└── project_plan.md      # This file
```
