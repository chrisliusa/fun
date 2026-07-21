# Life on Film — Ops Prototypes

An independent 0→1 operations exploration built for a conversation about the founding operations role at [Life on Film](https://www.lifeonfilm.tv/). Not affiliated with or endorsed by the company. All financial and performance figures are **illustrative estimates reverse-engineered from public information** — meant to be swapped for real data.

## The operating insight

Life on Film is a **low-volume, ultra-high-value** business — roughly $900K on ~5 brand deals and ~12 posts a year, where each episode carries ~$100–150K of value and takes *months* to earn. And operationally it's a **physical-logistics business** wearing a content studio's clothes: the core asset is a camera handed to a stranger that has to come back.

At that scarcity, ops isn't overhead. It's (1) not dropping six-figure balls, and (2) squeezing more content and revenue out of every hard-won subject. Everything here is built on that.

## What's here

| Project | Status | What it is |
|---------|--------|------------|
| [`camera_content_flow/`](camera_content_flow/) | **Working demo** | The production pipeline as a two-tier graph — camera-return tracker → multi-format deliverable fan-out → rollout calendar, with format-aware clearance gates. |
| [`deal_configurator/`](deal_configurator/) | **Working demo** | A deal desk: reach-engine pricing + the value layers reach doesn't capture (rights, exclusivity), with a terms summary for the production/accountant handoff. Framed as a sandbox, not a replacement for founder/CAA judgment. |
| `index.html` | Landing | Ties the thesis and the tools together. **Open this first.** |

Each project has a `project_plan.md` documenting its model, what's Airtable-native vs. what needs code, honest caveats, and next steps.

## Design principle

Built to feel like the **Airtable + Notion** the team already uses — linked tables, status views, calendars — and to reach for code *only* where no-code can't do it (overdue detection, format-aware gates, pricing logic, a branded public form). Knowing when *not* to build custom is part of the job.

## Running

Everything is self-contained static HTML — no build, no dependencies. Open `index.html` in a browser, or serve the folder:

```bash
cd life_on_film && python3 -m http.server 8000   # then visit localhost:8000
```
