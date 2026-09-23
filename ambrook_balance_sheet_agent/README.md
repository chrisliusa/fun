# Balance sheet setup agent (Ambrook product ops case prototype)

A working prototype of the highest-leverage slice of a balance sheet setup agent: it turns the documents a farmer already has into **evidence-backed opening balances** for the day their books start. It reads them, checks that they belong to this business, that their dates fit the start date, and that the math adds up. It asks only for facts the documents can't provide, and it proposes changes that are applied only after approval.

The UI mirrors the Ambrook app: dark forest sidebar, warm off-white workspace, Inter type, slide-over panels, olive primary and amber Tips buttons, and peach tip callouts. Loans and lines of credit are built in depth. Fixed assets and bank balances are included and follow the same pattern.

> Case prototype. The accounts, follow-up documents, and specialist actions are simulated. See [What's real](#whats-real-and-whats-simulated).

## Run it

No build step and no dependencies.

```bash
# either open the file directly
open index.html            # macOS; or double-click it

# or serve the folder
python3 -m http.server 8000   # then visit http://localhost:8000
```

State is kept in the browser's `localStorage`. **Settings → Reset demo** starts over.

Run the acceptance cases in Node:

```bash
node tests/run.js      # 15/15 cases, same suite as the in-app Test bench (#/tests)
```

## Demo script (about 6 minutes)

1. **Balances** (`#/accounts`). The starting point, organized into the help center's six sections (Current Assets, Inventory Assets, Long-term Assets, Current Liabilities, Long-term Liabilities, Equities): a connected checking account with an unverified balance, and a connected John Deere loan whose balance stopped updating in June. The **New Account** dropdown offers the existing paths (New Balance Sheet Account, Import Spreadsheet) plus **Guided setup**. Click **Start setup**.
2. **Use the 7 sample documents.** The assistant logs each step as it goes (`read_document → classify_document → identify_business → extract_facts → run_checks → lookup_existing_accounts`). Four documents belong to other businesses and are **kept separate**. The John Deere summary has no customer name, so it is held until you confirm it.
3. **Documents tab → Statement 2.pdf.** A side-by-side viewer shows every extracted value highlighted on the page. It also shows which amount is used as the balance and why the payoff, amount due, and accrued interest are not.
4. **To resolve.** Answer "Yes, these are ours". One question then covers all six John Deere loans ("Any payments between Dec 22 and Dec 31?"). Answer **No payments** and six changes become ready, labeled *Statement + your confirmation*, not lender-verified.
5. **The $3,250 conflict.** Open the First State Bank issue. The Nov 14 payment breakdown says $2,350 principal, but the running balance dropped $5,600. The panel shows both candidate balances ($481,750 vs $485,000), the cropped source rows, and a drafted question for the bank. The customer can only hand it off. Play the specialist with **Lender confirmed the balance**.
6. **Multi-Use Account** (undated balance) → **Use sample: Dec 2025 statement** (synthetic). The proposal updates in the same session.
7. **Review changes.** Tick all, then click **Simulate failure**. Nothing is written, because apply is all-or-nothing. **Export for import** downloads the approved new accounts in the Accounts import template's columns (Account Name, Account Type, Opening Date, Opening Balance); updates to existing accounts are left out, since those are edits in Details. Click **Apply**. The done page lists before and after values with an undo option.
8. **Balances.** Each new account carries its source and evidence level. Open the S670 loan: its **Details** show the corrected Starting Balance and the connection as *Sync stopped* (history kept), per the help center's Stop Sync option. Opening balance equity is system-generated.
9. **Books start → January 1, 2025.** Every check re-runs. The line of credit now opens at **$320,000** (derived from the first 2025 entry), and the Dec 2025 John Deere balances are rejected for a 2025 start (one grouped request for earlier statements). That request also offers **Opened after Jan 1, 2025**: per the help center, anything opened or bought after the start date gets a $0 starting balance and builds from transactions. The machines missing from the 2024 schedule follow the same rule, so no purchase prices are asked for.
10. **Inspector** (top right) shows the raw activity log, extracted facts, policy, and state for reviewers. **Test bench** runs the acceptance cases live.

Shortcut: **Settings → Fast-forward** loads everything and applies scripted customer and specialist answers, leaving 20 changes ready to apply.

## What the sample documents contain

| File | What it actually is | What the agent does with it |
| --- | --- | --- |
| Statement 2.pdf | First State Bank LOC activity, **Redwood Bend Farm LLC**, all of 2025 | 2026 start: $481,750 running balance at Dec 31, blocked by the Nov 14 principal/interest conflict ($3,250) until a specialist confirms. 2025 start: $320,000, derived from the Jan 2 entry. Notes that "from/to DDA" labels run opposite to the balance change. |
| Depreciation Schedule 2.pdf | 2024 Sch F depreciation report, **Redwood Bend Farm LLC** | 27 assets; 2 marked (D) disposed; Real Estate and Machinery section totals don't foot to their rows (7 figures); Section 179 on one asset. Asks about disposals and 2025 purchases. |
| Loan Statement 1.pdf | John Deere portal summary, **no customer name** | Asks whose it is. Six equipment loans dated Dec 21, 2025 (one bridge question) plus an undated Multi-Use balance. The S670 loan matches the connected ••1782 account (update, not duplicate). None of the six machines is on the 2024 schedule, so the agent asks for purchase prices (not loan balances). |
| Loan Statement 2.pdf | AgDirect statement, Cascade Valley Seed Co. | Kept separate. In its own test: principal $174,900 vs payoff $191,560.44 vs amount due $33,439.80; $150 fee-row mismatch logged as immaterial; for a 2026 start, the Nov 1 payment must be confirmed. |
| Statement 1.pdf | Sheffield installment loan, Marcus Reeder, Jan 2024 | Kept separate; flagged as two years old. |
| Statement 3.pdf | Choice Bank checking, Gerald Hensley, pages 1-2 of 5 | Kept separate. In its own test: starts Jan 13 (too late for Jan 1), missing pages, listed items don't reconcile, and $290,000 of "LOC Advance" deposits reveal a line of credit. |
| Depreciation Schedule 1.pdf | York County **property-tax valuation** (not a depreciation schedule), 2023 and 2024 | Kept separate. In its own test: reclassified, repeated items across years, "?" handwritten items, and non-asset notes. |

## What's real and what's simulated

| Piece | In this prototype |
| --- | --- |
| Extraction of the 7 sample PDFs | **Cached**: `tools/extract_samples.py` (PyMuPDF) pulls labeled facts plus a page and bounding box for each value into `js/data/sample-extractions.js`. It decides nothing. |
| Extraction of other PDFs | **Live** (optional): with an Anthropic API key in Settings, the browser calls Claude (`claude-opus-5`, structured output against the same schema, server-side refusal fallback). The SDK is vendored (`vendor/`), so it works from `file://`. Not exercised against the real API in this repo. It was tested with a stubbed SDK. |
| Checks, questions, opening-balance rules, proposals | **Real**: `js/engine.js`, a pure function re-run on every change. |
| Accounts, apply, undo | **Simulated** store (`js/store.js`): atomic, idempotent (apply key = hash of approved proposal versions), with undo. Stands in for Ambrook's accounts API. |
| Follow-up documents, purchase prices | **Synthetic**, labeled everywhere they appear (`js/data/scenario.js`). |
| Specialist decisions | Buttons on the issue panel ("Specialist decision · Demo"). |

## How it's built

```
index.html                 loads everything as classic scripts (works from file://)
css/app.css                Ambrook-style tokens and components
js/util.js                 money in integer cents, ISO date math, hashing
js/engine.js               identity, date cutoffs, running balances, footing, duplicates,
                           opening-balance resolution, issues, versioned proposals, draft policy
js/store.js                simulated accounts API: atomic idempotent apply, undo, totals
js/agent.js                step-by-step processing log; live Claude extraction + normalization
js/app.js                  state, persistence, routing, actions
js/views/*.js              pages, panels (document viewer, account, issue), inspector
js/data/sample-extractions.js   generated by tools/extract_samples.py
js/data/scenario.js        business, starting accounts, synthetic follow-ups, checklist
tests/cases.js, run.js     acceptance cases (Node and in-app)
assets/docs/*.png          rendered pages for the source viewer
samples/*.pdf              the case's sample documents
```

**Division of labor.** The model reports what is printed on a document (type, parties, amounts with labels and dates, history rows, page and quote). Code decides what that means for the start date: principal vs payoff, whether a Dec 21 balance can open Jan 1, whether a running balance reconciles, whether an account already exists, and what to ask. People supply what only they know: the customer confirms ownership, gaps, and prices; a specialist settles conflicting lender figures. The customer is never asked to pick between two lender numbers.

**Evidence levels** are tracked per balance and shown everywhere: lender statement, derived from lender history, statement + your confirmation, your answer, specialist-reviewed, synthetic. A customer confirmation is never presented as lender verification.

**Approvals are per version.** If new evidence changes a proposal, its version hash changes, the approval goes stale, and it can't be applied until reviewed again.

**Draft policy** (`Engine.POLICY`, shown in About and the Inspector) states each accounting rule. Examples: the cutoff convention, the $500 immateriality threshold, the 31-day bridge limit, and Section 179 inside accumulated depreciation. Rules taken from Ambrook's help center are marked as such; the rest need specialist sign-off.

**Help center conventions followed** ("Balance Sheet Accounts Overview" and "Adding, Editing and Deleting Balance Sheet Accounts"):

| Help center says | Prototype does |
| --- | --- |
| Starting Date is the day books start in Ambrook, or the purchase/open date if later | Proposals use the start date; $0 accounts note that the purchase or loan date also works |
| Starting Balance: purchase price for existing assets; balance owed for liabilities; **$0** for anything new since joining | Assets at cost from the schedule; loans at principal; `new_after_start` proposals at $0, labeled "New after start · $0" |
| Six sections: Current, Inventory, Long-term Assets; Current, Long-term Liabilities; Equities | Every account carries a `sheet` key; Balances is grouped by it |
| Direction only matters for negative-balance accounts like Accumulated Depreciation | Accumulated depreciation is proposed with Direction = Credit and explained |
| Import template columns: Account Name, Account Type, Opening Date, Opening Balance | Review → Export for import writes exactly those columns |
| Edit Starting Balance under Details; don't use Adjust Balance to hide missing transactions | Updates are applied as Details edits with evidence attached; the account panel has a Details section |
| Connected accounts: Hide, **Stop Sync** (keeps data), or Close | A stale connected loan is updated and its sync stopped, not disconnected |

## Regenerating the cached extraction

```bash
pip install pymupdf
python3 tools/extract_samples.py   # rewrites js/data/sample-extractions.js and assets/docs/*.png
node tests/run.js
```

## Assumptions

- The sample PDFs cover several unrelated businesses. The demo business is **Redwood Bend Farm LLC**, because the line of credit statement and the 2024 depreciation schedule are addressed to it. The unnamed John Deere summary is used only after the customer confirms it.
- The default start date is Jan 1, 2026, following the brief. Jan 1, 2025 is supported.
- Account setup conventions follow the two current help center articles (see the table above). Posting details beyond them (opening balance equity mechanics, splitting the current portion of long-term debt, which is not done here) are approximated from the Jan 2025 balance sheet webinar and need confirmation.
- The Balances page keeps the title from the product screenshots; the help center calls the same place the Accounts page.
- Layout and wording follow the product as shown in the webinars and screenshots. The live product may differ.
- Not built: reconciliation of loan payments through today, lender statement retrieval, posting depreciation each year, and asset extraction from new schedules in the live path.
