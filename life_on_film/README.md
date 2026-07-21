# Life on Film — Ops Prototypes

Working prototypes for the founding operations role at [Life on Film](https://www.lifeonfilm.tv/). Independent, not affiliated with the company. Figures are illustrative estimates from public information.

The aim: keep production and brand deals organized so the founders can stay on the creative work — built to sit next to the Airtable and Notion the team already uses.

## What's here

| Project | What it is |
|---------|-----------|
| [`camera_content_flow/`](camera_content_flow/) | Track every camera and story from handoff to post — brand deals on deadlines, discovery stories by quality — so nothing slips and no camera gets lost. Pipeline · Cameras · Deliverables. |
| [`deal_configurator/`](deal_configurator/) | Turn an inbound brand deal into a clean spec — deliverables, rights, term — for the production and billing handoff. Pricing is a first-pass estimate to check against the founders' and CAA's call. |
| `index.html` | Landing page. **Open this first.** |

Each project has a `project_plan.md` with the model, what's Airtable-native vs. what needs code, caveats, and next steps.

## Running

Self-contained static HTML — no build. Open `index.html`, or:
```bash
cd life_on_film && python3 -m http.server 8000
```
