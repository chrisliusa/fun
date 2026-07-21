# Project Plan — Camera & Content Flow

## 1. Overview

**Working title:** One system from camera-in-hand to every cut going live.

**One-line thesis:** Life on Film is operationally a *physical-logistics business wearing a content studio's clothes* — the core asset is a camera handed to a stranger that has to come back — and the production pipeline is not one line but a **two-tier graph**: a story runs *once* through a physical pipeline, then fans out into *many* deliverables across platforms and formats. Model it that way and last-minute scrambling mostly disappears.

**Status:** Working interactive prototype (`index.html`). Seeded with illustrative data that mirrors real LoF episode types (Provence farmer, Swiss Alps, Medellín skater, NYC night out). No backend — this is a clickable demo of the model, not a production deployment.

**Maps to JD:** "Create and run the end-to-end content production workflow (idea → shoot → edit → post) to reduce last-minute scrambling." "Remove operational burdens by owning scheduling, logistics, and project tracking."

---

## 2. Problem Statement

A 3–5 person team hand-delivers physical cameras to strangers around the world and turns the returned film into cinematic shorts that each carry ~$100–150K of enterprise value. Today that is almost certainly coordinated across a group chat, a shared calendar, and a scratch Airtable. Three things break at this scale:

1. **The return leg is uncontrolled.** Handoff is in person (and is itself footage), so there's no outbound shipping to manage — but the camera then depends on a stranger, sometimes abroad, mailing it back. A lost camera is a five-to-six-figure lost episode. Nothing today makes an overdue camera *impossible to forget*.
2. **The pipeline is modeled as "one episode = one video."** The move into long-form YouTube and Substack breaks that: one subject now yields short-form cuts on three platforms *plus* long-form *plus* an essay — "different versions of the same story." A single flat board can't express that fan-out.
3. **Format-specific requirements get discovered too late.** Long-form YouTube needs owned/cleared music or it's demonetized; a Substack essay needs interview quotes. If those prerequisites aren't gated up front, you find out three weeks into post.
4. **Most cameras never become episodes — and that goes unmeasured.** Thousands of cameras have gone out; ~60 became episodes. Cameras leak out at two points: they never come back (user error, lost interest, lost mail), or they come back and don't hit. A pipeline that only models the survivors hides the numbers that actually run the business — return rate, hit rate, true cost per episode, and how many cameras you must distribute to hit a content target.

---

## 3. The Model

### Tier 1 — Story pipeline (runs once per subject)
```
Sourced → Handoff (filmed) → Shooting → Camera returning → Developing → Assets ready → In post → Published
```
Linear, physical, shared. All camera logistics live here. **Optional interview modules** (`in-person` / `virtual` / `written`) attach to *some* stories and are prerequisites for certain downstream formats.

### Tier 2 — Deliverable fan-out (spawns from "Assets ready")
```
Master assets ─┬─ TikTok      → edit → review → schedule → post
               ├─ IG Reel     → …
               ├─ YT Short    → …
               ├─ YT long-form→ … (gate: owned/cleared music)   [roadmap]
               └─ Substack    → … (gate: interview quotes)       [roadmap]
```
Parent→child linked records. Each cut moves independently with its own status and its own **format-aware gate**.

### Rollout calendar
Deliverables plotted by publish date so one subject's cuts are *staggered* (short-form day 0 → Shorts day 2 → long-form day 7 → essay day 10), turning one hard-won subject into ~2 weeks of cross-platform content.

### The funnel wrapped around all of it
Both tiers sit inside a conversion funnel — `distributed → returned → greenlit → published` — with terminal exits at each leak: a camera can **lapse** (write-off; stop chasing) and a returned roll can be **shelved** (came back, didn't hit). Only *greenlit* subjects reach the Tier-1 board; the rest live in the funnel's aggregate and a "did not proceed" strip. This reframes the camera tracker's real job: not "get every camera back," but **maximize return rate** and **triage returns fast**, and it lets the team size distribution against an episode target (work backwards from published episodes ÷ end-to-end conversion).

---

## 4. What's Airtable-native vs. what needs code

Deliberately labeled, because knowing when *not* to build custom is the job.

| Piece | Verdict |
|-------|---------|
| Stories / Cameras / Deliverables / Interviews tables + linked records | **Pure Airtable.** A schema + views job. Kanban = a grouped view; rollout = a Calendar view. |
| Overdue-return detection + automated nudge | **Worth code.** Airtable can formula-flag a date, but a clean "days out > window → alert + one-click nudge" loop is nicer built. |
| Format-aware clearance gates | **Borderline.** A heroic Airtable formula could do it; a few lines of code is cleaner and cross-table. |
| Public "I mailed it back — here's the tracking #" form | **Worth code.** Airtable Forms exist but are off-brand; a branded return page closes the loop better. *(Noted as next step, not yet built.)* |

---

## 5. What's Built (in the prototype)

- **Funnel** — aggregate conversion (distributed → returned → greenlit → published) with return rate, hit rate, cameras-per-episode, and end-to-end %; plus a work-backwards planner (episode target → cameras to distribute).
- **Stories board** — Tier-1 Kanban of *greenlit* subjects across 8 stages; cards surface camera status, interview module, and deliverable count. A "did not proceed" strip shows lapsed and shelved exits.
- **Camera Tracker** — return-assurance table; auto-flags overdue cameras past a 30-day return window, warns in the 7-day run-up, one-click nudge, and marks cameras **lapsed / written off** past a 75-day window (stops chasing). Sorted so outstanding cameras float up.
- **Deliverables board** — Tier-2 fan-out with live format-aware gates (long-form music clearance; essay-needs-interview dependency).
- **Rollout calendar** — 14-day staggered-drop view across formats.

---

## 6. Limitations & Honest Caveats

- **Illustrative data.** Subjects, camera IDs, and dates are seeded to demonstrate the model, not real records.
- **No persistence / backend.** State resets on refresh; nudges are simulated. A real build would sit on Airtable's API (or a light DB) so it's the *same* data the team already lives in.
- **The return window (30 days), lapse window (75 days), and funnel numbers are guesses.** Return rate, hit rate, and cameras-per-episode are illustrative — the real figures live in their history and are the first thing I'd want to pull. Windows likely vary a lot by geography.
- **Multi-format is partly aspirational.** Long-form/Substack lanes are built ahead of the roadmap on purpose; today's real fan-out is the three short-form platforms.
- **Gate logic is simplified.** Real music clearance and rights states are messier than a boolean.

---

## 7. Next Steps

**High priority**
- [ ] Wire to Airtable API so it reflects the team's real base rather than seed data.
- [ ] Build the public branded **camera-return form** (subject submits tracking # → auto-updates the camera to "in transit," stops the nudges).
- [ ] Auto-spawn the deliverable cards when a story hits "Assets ready" (with the format set chosen per deal/story).

**Medium priority**
- [ ] Notifications (Slack/email) on overdue cameras and on a deliverable scheduled with an unmet gate.
- [ ] Per-story rollout templates (e.g., "standard organic," "brand-partner" with extra brand cut).
- [ ] Tie a story to a brand deal (link to the Deal Desk) so the sold deliverables + rights flow straight onto the board.

**Lower priority**
- [ ] Camera inventory reconciliation (how many physical cameras exist vs. how many are out).
- [ ] Simple per-episode cost roll-up (film dev, shipping, travel, editor hours) for the P&L / accountant handoff.

---

## 8. Files
```
camera_content_flow/
├── index.html          # Interactive prototype (stories, cameras, deliverables, rollout)
└── project_plan.md      # This file
```
