/*
 * Acceptance cases from the working plan, run against the real engine and store.
 * Shared by the in-app Test bench (#/tests) and `node tests/run.js`.
 * Each case builds its own workspace; none depend on each other or on UI state.
 */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && typeof window === 'undefined';
  const U = root.U || require('../js/util.js');
  const SAMPLES = root.SAMPLE_EXTRACTIONS || require('../js/data/sample-extractions.js');
  const SC = root.SCENARIO || require('../js/data/scenario.js');
  const Engine = root.Engine || require('../js/engine.js');
  const Store = root.Store || require('../js/store.js');

  const BIZ = {
    redwood: SC.business,
    cascade: { name: 'Cascade Valley Seed Co.', aliases: [], people: [] },
    reeder: { name: 'Marcus D Reeder', aliases: [], people: ['Marcus Reeder'] },
    hensley: { name: 'Gerald P. Hensley', aliases: [], people: [] },
  };

  function doc(id) {
    const base = id.split('#')[0];
    const m = SAMPLES[base] || SC.followUps[base];
    return { id, filename: m.filename, sha256: m.sha256, extraction: m.extraction, status: 'processed', synthetic: !!m.synthetic };
  }
  function ws(o) {
    return {
      business: BIZ[o.business || 'redwood'],
      startDate: o.start || '2026-01-01',
      documents: (o.docs || []).map(doc),
      answers: Object.fromEntries(Object.entries(o.answers || {}).map(([k, v]) => [k, { value: v, by: 'test' }])),
      approvals: o.approvals || {},
      accounts: o.accounts || U.clone(SC.seedAccounts),
      checklist: SC.checklist,
    };
  }
  const ev = (o) => Engine.evaluate(ws(o));
  const chk = (label, ok, actual) => ({ label, ok: !!ok, actual });
  const cand = (r, key) => r.candidates.find((c) => c.key === key);
  const prop = (r, id) => r.proposals.find((p) => p.id === id);
  const issue = (r, id) => r.issues.find((i) => i.id === id);
  const JD = ['jd_5100029341782', 'jd_5100029558104', 'jd_5100029672931', 'jd_5100029487205', 'jd_5100029903416', 'jd_5100029215689'];
  const OURS = { 'identity:loan_statement_1': 'ours' };
  const BRIDGE = 'bridge:john-deere-financial:2025-12-21';
  const approveReady = (r) => Object.fromEntries(r.proposals.filter((p) => p.status === 'ready').map((p) => [p.id, { version: p.version }]));

  const CASES = [
    {
      name: 'AgDirect: competing amounts',
      docs: 'Loan Statement 2.pdf',
      expected: 'Uses principal $174,900 for Jan 1, 2025; keeps payoff and amount due as different fields; for Jan 1, 2026 the Nov 1 payment blocks until answered.',
      run() {
        const r = ev({ business: 'cascade', start: '2025-01-01', docs: ['loan_statement_2'] });
        const c = r.candidates[0];
        const m = (f) => c.meaning.find((x) => x.field === f);
        const r26 = ev({ business: 'cascade', start: '2026-01-01', docs: ['loan_statement_2'] });
        const c26 = r26.candidates[0];
        const paid = ev({ business: 'cascade', start: '2026-01-01', docs: ['loan_statement_2'], answers: { 'sched_gap:agd_5182640': 'paid_as_billed' } }).candidates[0];
        return [
          chk('Opening for Jan 1, 2025 = $174,900.00 from history', c.opening.valueCents === 17490000 && c.opening.basis === 'history', U.money(c.opening.valueCents) + ' ' + c.opening.basis),
          chk('Payoff $191,560.44 not used as a balance', m('payoff_amount').valueCents === 19156044 && !m('payoff_amount').usable, m('payoff_amount').usable),
          chk('Total amount due $33,439.80 not used as a balance', m('amount_due').valueCents === 3343980 && !m('amount_due').usable, m('amount_due').usable),
          chk('$150 fee rows logged as immaterial, not blocking', !!issue(r, 'note:agd_5182640:immaterial') && prop(r, 'acct:agd_5182640').status === 'ready', prop(r, 'acct:agd_5182640').status),
          chk('Jan 1, 2026: payment due Nov 1 raises a question and blocks', !!issue(r26, 'sched_gap:agd_5182640') && c26.opening.status === 'needs_info', c26.opening.status),
          chk('Jan 1, 2026 after "paid as billed": $157,627.52, marked as your answer', paid.opening.valueCents === 15762752 && paid.opening.basis === 'derived_confirmed', U.money(paid.opening.valueCents)),
        ];
      },
    },
    {
      name: 'John Deere multi-account summary',
      docs: 'Loan Statement 1.pdf',
      expected: 'Nothing is used until the customer confirms the unnamed document. Then six dated principal balances plus a Multi-Use Account that needs a dated statement.',
      run() {
        const r0 = ev({ docs: ['loan_statement_1'] });
        const r = ev({ docs: ['loan_statement_1'], answers: OURS });
        const dated = r.candidates.filter((c) => c.amounts.some((a) => a.field === 'principal_balance' && a.asOf === '2025-12-21'));
        const mu = cand(r, 'jd_1235458264');
        return [
          chk('Before confirmation: identity question, no accounts', !!issue(r0, 'identity:loan_statement_1') && r0.candidates.length === 0, r0.candidates.length),
          chk('After confirmation: 7 accounts', r.candidates.length === 7, r.candidates.length),
          chk('6 principal balances dated Dec 21, 2025', dated.length === 6, dated.length),
          chk('Multi-Use Account flagged as undated, not proposed', mu.opening.status === 'needs_info' && !!issue(r, 'evidence:jd_1235458264:undated'), mu.opening.status),
          chk('No proposal is ready before the gap is addressed', r.proposals.filter((p) => p.status === 'ready').length === 0, r.proposals.filter((p) => p.status === 'ready').length),
        ];
      },
    },
    {
      name: 'Dec 21 evidence for a Jan 1, 2026 start',
      docs: 'Loan Statement 1.pdf (+ synthetic Dec 31 summary)',
      expected: 'One question covers all six loans. "No payments" makes them ready as your confirmation (not lender-verified). "Not sure" asks for a statement; the Dec 31 statement then supports them directly.',
      run() {
        const r = ev({ docs: ['loan_statement_1'], answers: OURS });
        const b = issue(r, BRIDGE);
        const rNone = ev({ docs: ['loan_statement_1'], answers: Object.assign({ [BRIDGE]: 'none' }, OURS) });
        const rUnsure = ev({ docs: ['loan_statement_1'], answers: Object.assign({ [BRIDGE]: 'unsure' }, OURS) });
        const rDoc = ev({ docs: ['loan_statement_1', 'fu_jd_loans_dec31'], answers: Object.assign({ [BRIDGE]: 'unsure' }, OURS) });
        const levels = JD.map((k) => prop(rNone, 'acct:' + k).evidenceLevel);
        return [
          chk('One bridge question affects all 6 loans', b && b.affects.length === 6, b && b.affects.length),
          chk('"No payments" → 6 ready, evidence = customer confirmation', JD.every((k) => prop(rNone, 'acct:' + k).status === 'ready') && levels.every((l) => l === 'customer'), levels.join(',')),
          chk('"Not sure" → still needs info, issue waits for a document', JD.every((k) => prop(rUnsure, 'acct:' + k).status === 'needs_info') && issue(rUnsure, BRIDGE).status === 'waiting', issue(rUnsure, BRIDGE).status),
          chk('Dec 31 statement → stated balance, question no longer needed', JD.every((k) => cand(rDoc, k).opening.basis === 'stated') && !issue(rDoc, BRIDGE), cand(rDoc, JD[0]).opening.basis),
        ];
      },
    },
    {
      name: 'Conflicting repayment breakdown',
      docs: 'Statement 2.pdf',
      expected: 'Flags the $3,250 gap between the Nov 14 breakdown and the balance change. For a 2026 start it blocks the opening balance and goes to a specialist; the customer can only hand it off.',
      run() {
        const r = ev({ docs: ['statement_2'] });
        const id = 'conflict:fsb_7318:2025-11-14';
        const i = issue(r, id);
        const p = prop(r, 'acct:fsb_7318');
        const customerChoices = i.options.filter((o) => o.who !== 'specialist').map((o) => o.value);
        const ok = ev({ docs: ['statement_2'], answers: { [id]: 'lender_balance_correct' } });
        const alt = ev({ docs: ['statement_2'], answers: { [id]: 'breakdown_correct' } });
        const r25 = ev({ docs: ['statement_2'], start: '2025-01-01' });
        return [
          chk('Conflict of $3,250.00 found', i && Math.abs(i.finding.diff) === 325000, i && i.finding.diff),
          chk('Owner is specialist, severity blocking', i.owner === 'specialist' && i.severity === 'blocking', i.owner + '/' + i.severity),
          chk('Opening balance blocked, alternative $485,000.00 shown', p.status === 'blocked' && i.altValueCents === 48500000, p.status + ' ' + U.money(i.altValueCents)),
          chk('Customer cannot pick a number (only hand off)', customerChoices.join() === 'send_specialist', customerChoices.join()),
          chk('Specialist confirms lender balance → $481,750.00 ready', prop(ok, 'acct:fsb_7318').status === 'ready' && prop(ok, 'acct:fsb_7318').account.startingBalanceCents === 48175000, U.money(prop(ok, 'acct:fsb_7318').account.startingBalanceCents)),
          chk('Specialist says breakdown was right → $485,000.00', prop(alt, 'acct:fsb_7318').account.startingBalanceCents === 48500000, U.money(prop(alt, 'acct:fsb_7318').account.startingBalanceCents)),
          chk('2025 start: $320,000.00 derived, conflict non-blocking', prop(r25, 'acct:fsb_7318').account.startingBalanceCents === 32000000 && issue(r25, id).severity === 'non_blocking', U.money(prop(r25, 'acct:fsb_7318').account.startingBalanceCents)),
        ];
      },
    },
    {
      name: 'Partial checking statement',
      docs: 'Statement 3.pdf',
      expected: 'Identifies pages 1–2 of 5 and that the statement starts Jan 13, after a Jan 1, 2025 start; asks for the earlier statement; surfaces the line of credit it reveals.',
      run() {
        const r = ev({ business: 'hensley', start: '2025-01-01', docs: ['statement_3'] });
        const d = r.docs[0];
        const c = r.candidates[0];
        return [
          chk('Page coverage warning (2 of 5)', d.checks.some((k) => k.id === 'pages' && k.status === 'warn'), d.checks.map((k) => k.id + ':' + k.status).join(',')),
          chk('Opening needs an earlier statement', c.opening.status === 'needs_info' && !!issue(r, 'evidence:choice-bank:earlier:2024-12-31'), c.opening.status),
          chk('Listed withdrawals don’t match the summary', c.bankChecks.some((b) => b.id === 'listed' && b.status === 'fail'), c.bankChecks.map((b) => b.id + ':' + b.status).join(',')),
          chk('Line of credit advances spotted ($290,000)', r.discoveries.some((x) => x.kind === 'line_of_credit' && x.totalCents === 29000000), r.discoveries.map((x) => x.kind).join(',')),
        ];
      },
    },
    {
      name: 'Different customer or business',
      docs: 'All 7 sample documents into Redwood Bend Farm LLC',
      expected: 'Four documents addressed to other people or businesses are kept separate and contribute no accounts.',
      run() {
        const r = ev({ docs: Object.keys(SAMPLES) });
        const mism = r.docs.filter((d) => d.identity.status === 'mismatch').map((d) => d.id).sort();
        const keys = r.candidates.map((c) => c.key);
        return [
          chk('4 mismatched documents', mism.join() === ['depreciation_schedule_1', 'loan_statement_2', 'statement_1', 'statement_3'].join(), mism.join()),
          chk('No accounts from AgDirect, Sheffield, or Choice Bank', !keys.some((k) => /^(agd|sfc|choice)/.test(k)), keys.join(',')),
          chk('Mismatches are set aside by default (not questions)', mism.every((id) => issue(r, 'other_business:' + id).status === 'resolved'), 'ok'),
        ];
      },
    },
    {
      name: 'Property-tax report with annotations',
      docs: 'Depreciation Schedule 1.pdf',
      expected: 'Classified as a county valuation, not a depreciation schedule; repeats across years and "?" items flagged; no book values proposed.',
      run() {
        const r = ev({ business: 'reeder', start: '2024-01-01', docs: ['depreciation_schedule_1'] });
        const set = r.assetSets[0];
        return [
          chk('Classified as property-tax valuation', r.docs[0].docType === 'property_tax_valuation' && r.docs[0].checks.some((k) => k.id === 'doctype' && k.status === 'warn'), r.docs[0].docType),
          chk('2023 additions repeated in the 2024 list', set.overlaps.length >= 4, set.overlaps.length),
          chk('2 "?" items and 2 non-asset notes', set.uncertain.length === 2 && set.nonAsset.length === 2, set.uncertain.length + '/' + set.nonAsset.length),
          chk('No asset proposals', r.proposals.filter((p) => p.area === 'assets').length === 0, r.proposals.length),
        ];
      },
    },
    {
      name: 'Disposed assets and totals that don’t foot',
      docs: 'Depreciation Schedule 2.pdf',
      expected: 'Two (D) assets flagged; section totals that don’t match their rows go to a specialist; nothing posts until both are resolved.',
      run() {
        const r = ev({ docs: ['depreciation_schedule_2'], start: '2025-01-01' });
        const set = r.assetSets[0];
        const assetProps = r.proposals.filter((p) => p.area === 'assets');
        const ok = ev({ docs: ['depreciation_schedule_2'], start: '2025-01-01', answers: { 'footing:depreciation_schedule_2': 'use_line_items', 'disposed:depreciation_schedule_2': 'gone' } });
        const okSet = ok.assetSets[0];
        return [
          chk('27 assets, 2 disposed', set.rows.length === 27 && set.rows.filter((x) => x.disposed).length === 2, set.rows.length),
          chk('Footing mismatches found in 2 sections', new Set(set.footing.map((f) => f.section)).size === 2, Array.from(new Set(set.footing.map((f) => f.section))).join(',')),
          chk('All asset proposals blocked', assetProps.length > 0 && assetProps.every((p) => p.status !== 'ready'), assetProps.map((p) => p.status).join(',')),
          chk('After specialist + disposal answer: ready, disposed excluded', ok.proposals.filter((p) => p.area === 'assets').every((p) => p.status === 'ready') && okSet.rows.filter((x) => x.excluded).length === 2, okSet.costCents),
          chk('Accumulated depreciation includes Section 179', okSet.accumCents === okSet.rows.filter((x) => !x.excluded).reduce((s, x) => s + (x.endAccum || 0) + (x.sec179 || 0), 0), U.money(okSet.accumCents)),
        ];
      },
    },
    {
      name: 'Existing matching account and repeated upload',
      docs: 'Loan Statement 1.pdf twice',
      expected: 'The S670 loan updates the connected ••1782 account instead of creating a duplicate; the second copy of the file is ignored.',
      run() {
        const r = ev({ docs: ['loan_statement_1', 'loan_statement_1#2'], answers: Object.assign({ [BRIDGE]: 'none' }, OURS) });
        const p = prop(r, 'acct:jd_5100029341782');
        return [
          chk('Second upload flagged as a repeat', r.docs[1].identity.status === 'duplicate', r.docs[1].identity.status),
          chk('Still 7 accounts, not 14', r.candidates.length === 7, r.candidates.length),
          chk('S670 proposal updates the connected account', p.action === 'update' && p.target.id === 'acc_jd_connected_1782', p.action),
          chk('Before/after shown: $201,118.40 → $187,430.55', p.before.startingBalanceCents === 20111840 && p.account.startingBalanceCents === 18743055, U.money(p.deltaCents)),
          chk('Sync stopped on apply (history kept)', p.account.stopSync === true, p.account.stopSync),
        ];
      },
    },
    {
      name: 'New evidence after an issue',
      docs: 'Loan Statement 1.pdf, then synthetic Dec 31 summary',
      expected: 'Same session resumes; dependent checks re-run; an approval made before the new evidence is stale and can’t be applied until reviewed again.',
      run() {
        const base = { docs: ['loan_statement_1'], answers: Object.assign({ [BRIDGE]: 'none' }, OURS) };
        const r1 = ev(base);
        const approvals = approveReady(r1);
        const r2 = ev(Object.assign({}, base, { docs: ['loan_statement_1', 'fu_jd_loans_dec31'], approvals }));
        const p1 = prop(r1, 'acct:jd_5100029558104');
        const p2 = prop(r2, 'acct:jd_5100029558104');
        const res = Store.apply(Store.create(SC.seedAccounts), r2.proposals);
        return [
          chk('Evidence upgraded from your confirmation to lender statement', p1.evidenceLevel === 'customer' && p2.evidenceLevel === 'synthetic', p1.evidenceLevel + ' → ' + p2.evidenceLevel),
          chk('Version changed, approval now stale', p1.version !== p2.version && p2.approvalStale && !p2.approved, p2.approvalStale),
          chk('Apply writes nothing with only stale approvals', res.status === 'nothing', res.status),
        ];
      },
    },
    {
      name: 'Double click, failed apply, retry',
      docs: 'Loan Statement 1.pdf',
      expected: 'A failure mid-batch leaves no partial writes; applying succeeds once; a second identical apply writes nothing.',
      run() {
        const base = { docs: ['loan_statement_1'], answers: Object.assign({ [BRIDGE]: 'none' }, OURS) };
        const r = ev(Object.assign({}, base, { approvals: approveReady(ev(base)) }));
        const store = Store.create(SC.seedAccounts);
        const failed = Store.apply(store, r.proposals, { failAt: 2 });
        const ok = Store.apply(failed.store, r.proposals);
        const again = Store.apply(ok.store, r.proposals);
        const after = Engine.evaluate(Object.assign(ws(base), { accounts: ok.store.accounts, approvals: approveReady(ev(base)) }));
        return [
          chk('Failed apply: accounts unchanged', failed.status === 'failed' && JSON.stringify(failed.store.accounts) === JSON.stringify(store.accounts), failed.status),
          chk('Retry applies 6 changes', ok.status === 'applied' && ok.items.length === 6, ok.items && ok.items.length),
          chk('Second apply: already applied, same accounts', again.status === 'already_applied' && again.store.accounts.length === ok.store.accounts.length, again.status),
          chk('Proposals show as on the balance sheet', JD.every((k) => prop(after, 'acct:' + k).status === 'applied'), JD.map((k) => prop(after, 'acct:' + k).status).join(',')),
        ];
      },
    },
    {
      name: 'Clean synthetic evidence',
      docs: 'Loan Statement 1.pdf + synthetic Multi-Use statement',
      expected: 'The Multi-Use Account completes: dated balance, history that adds up, labeled synthetic, approved and applied with its source.',
      run() {
        const base = { docs: ['loan_statement_1', 'fu_jd_multiuse_dec2025'], answers: OURS };
        const r = ev(base);
        const c = cand(r, 'jd_1235458264');
        const p = prop(r, 'acct:jd_1235458264');
        const res = Store.apply(Store.create(SC.seedAccounts), ev(Object.assign({}, base, { approvals: { [p.id]: { version: p.version } } })).proposals);
        const acc = res.store.accounts.find((a) => a.source && a.source.proposalId === p.id);
        return [
          chk('Balance $18,742.16 at the close of Dec 31, 2025', c.opening.valueCents === 1874216 && c.opening.dateStatus === 'pass', U.money(c.opening.valueCents)),
          chk('History reconciles', c.checks.find((k) => k.id === 'consistency').status === 'pass', c.checks.find((k) => k.id === 'consistency').status),
          chk('Evidence labeled synthetic', p.evidenceLevel === 'synthetic', p.evidenceLevel),
          chk('Applied with source attached', res.status === 'applied' && acc && acc.source.docIds.includes('fu_jd_multiuse_dec2025'), res.status),
        ];
      },
    },
    {
      name: 'Full setup applies cleanly and stays applied',
      docs: 'All 7 samples + synthetic follow-ups, every question answered',
      expected: 'All 20 proposals become ready, apply in one batch, and re-evaluating afterwards shows nothing left to apply (no phantom updates).',
      run() {
        const answers = Object.assign(
          {
            [BRIDGE]: 'none',
            'conflict:fsb_7318:2025-11-14': 'lender_balance_correct',
            'footing:depreciation_schedule_2': 'use_line_items',
            'disposed:depreciation_schedule_2': 'gone',
            'financed_new:depreciation_schedule_2': 'bought_after',
            'prices:depreciation_schedule_2': SC.samplePurchasePrices,
            'asset_changes:depreciation_schedule_2': 'none',
          },
          OURS
        );
        const base = { docs: Object.keys(SAMPLES).concat(['fu_jd_multiuse_dec2025', 'fu_checking_dec2025']), answers };
        const r = ev(base);
        const ready = r.proposals.filter((p) => p.status === 'ready');
        const res = Store.apply(Store.create(SC.seedAccounts), ev(Object.assign({}, base, { approvals: approveReady(r) })).proposals);
        const after = ev(Object.assign({}, base, { accounts: res.store.accounts, approvals: approveReady(r) }));
        const t = Store.totals(res.store.accounts);
        const exp = Store.importTemplateCsv(ready);
        const csv = exp.csv;
        return [
          chk('20 proposals ready', ready.length === 20 && r.proposals.length === 20, ready.length + '/' + r.proposals.length),
          chk('Applied 20 in one batch', res.status === 'applied' && res.items.length === 20, res.items && res.items.length),
          chk('Nothing left to apply afterwards', after.proposals.every((p) => p.status === 'applied'), after.proposals.filter((p) => p.status !== 'applied').map((p) => p.id + ':' + p.status).join(',')),
          chk('Checking corrected to $58,934.10 (statement), not duplicated', res.store.accounts.filter((a) => a.last4 === '4412').length === 1 && res.store.accounts.find((a) => a.last4 === '4412').startingBalanceCents === 5893410, U.money(res.store.accounts.find((a) => a.last4 === '4412').startingBalanceCents)),
          chk('Assets = liabilities + opening equity', t.assets === t.liabilities + t.openingBalanceEquity, U.money(t.openingBalanceEquity)),
          chk('Import export: new accounts only, template columns', csv.split('\r\n')[0] === 'Account Name,Account Type,Opening Date,Opening Balance' && exp.creates.length + exp.updates.length === 20 && exp.updates.length === 2 && csv.includes(',Line of Credit,1/1/2026,481750.00'), exp.creates.length + ' new, ' + exp.updates.length + ' updates'),
        ];
      },
    },
    {
      name: 'Start date changes the answer',
      docs: 'Statement 2.pdf, Loan Statement 1.pdf',
      expected: 'Line of credit opens at $481,750.00 for 2026 (after review) and $320,000.00 for 2025; Dec 2025 John Deere balances can’t be used for a 2025 start.',
      run() {
        const answers = Object.assign({ 'conflict:fsb_7318:2025-11-14': 'lender_balance_correct', [BRIDGE]: 'none' }, OURS);
        const r26 = ev({ docs: ['statement_2', 'loan_statement_1'], answers });
        const r25 = ev({ docs: ['statement_2', 'loan_statement_1'], answers, start: '2025-01-01' });
        return [
          chk('2026: LOC $481,750.00', prop(r26, 'acct:fsb_7318').account.startingBalanceCents === 48175000, U.money(prop(r26, 'acct:fsb_7318').account.startingBalanceCents)),
          chk('2025: LOC $320,000.00 derived', prop(r25, 'acct:fsb_7318').account.startingBalanceCents === 32000000 && prop(r25, 'acct:fsb_7318').basis === 'derived_pre_first', prop(r25, 'acct:fsb_7318').basis),
          chk('2025: JD loans need earlier balances (one grouped request)', JD.every((k) => prop(r25, 'acct:' + k).status === 'needs_info') && issue(r25, 'evidence:john-deere-financial:earlier:2024-12-31').affects.length === 6, JD.map((k) => prop(r25, 'acct:' + k).status).join(',')),
        ];
      },
    },
    {
      name: 'Opened after the start date starts at $0',
      docs: 'Loan Statement 1.pdf, Depreciation Schedule 2.pdf',
      expected: 'For a 2025 start, loans the customer says were opened during 2025, and machines bought during 2025, get a $0 starting balance (help center rule), labeled as the customer’s answer. The connected S670 loan is updated with Stop Sync, not duplicated.',
      run() {
        const answers = Object.assign({ 'evidence:john-deere-financial:earlier:2024-12-31': 'opened_after', 'financed_new:depreciation_schedule_2': 'bought_after' }, OURS);
        const r = ev({ docs: ['loan_statement_1', 'depreciation_schedule_2'], answers, start: '2025-01-01' });
        const loans = JD.map((k) => prop(r, 'acct:' + k));
        const machines = JD.map((k) => prop(r, 'asset:new:' + k));
        const s670 = prop(r, 'acct:jd_5100029341782');
        return [
          chk('Six loans ready at $0', loans.every((p) => p.status === 'ready' && p.account.startingBalanceCents === 0), loans.map((p) => p.status + ' ' + p.account.startingBalanceCents).join(',')),
          chk('Labeled as your answer, not lender evidence', loans.every((p) => p.basis === 'new_after_start' && p.evidenceLevel === 'customer'), loans.map((p) => p.evidenceLevel).join(',')),
          chk('Six machines added at $0, no price asked', machines.every((p) => p && p.account.startingBalanceCents === 0) && !issue(r, 'prices:depreciation_schedule_2'), machines.filter(Boolean).length),
          chk('Connected S670 loan updated with Stop Sync', s670.action === 'update' && s670.account.stopSync === true, s670.action),
          chk('Loans filed under Long-term Liabilities', loans.every((p) => p.account.sheet === 'long_term_liabilities'), loans[0].account.sheet),
        ];
      },
    },
  ];

  function runAll() {
    return CASES.map((c) => {
      let checks;
      try {
        checks = c.run();
      } catch (err) {
        checks = [chk('Case ran without error', false, err && err.message)];
      }
      return { name: c.name, docs: c.docs, expected: c.expected, checks, pass: checks.every((x) => x.ok) };
    });
  }

  const TestCases = { CASES, runAll };
  root.TestCases = TestCases;
  root.TEST_CASES = CASES;
  if (isNode) module.exports = TestCases;
})(typeof window !== 'undefined' ? window : globalThis);
