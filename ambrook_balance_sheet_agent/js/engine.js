/*
 * Balance sheet setup engine: the deterministic half of the agent.
 *
 * Input: a workspace (business, start date, processed documents with extracted facts,
 * customer/specialist answers, current Ambrook accounts). Output: document verdicts,
 * candidate accounts with checks, opening-balance resolutions, issues, and versioned
 * proposals. Pure function of its input - the UI calls evaluate() on every render.
 *
 * What lives here on purpose: currency math, date cutoffs, identity matching, running-
 * balance and footing checks, duplicate detection, the rules for when evidence supports an
 * opening balance, and which questions to ask. None of it is delegated to a model.
 */
(function (root) {
  'use strict';
  const U = root.U || require('./util.js');

  // Draft accounting policy. Every value here needs sign-off from an Ambrook specialist.
  const POLICY = {
    version: 'draft-2026-09',
    cutoff: 'Opening balance on the start date = balance at the close of the day before.',
    immaterialCents: 50000,
    bridgeMaxDays: 31,
    accumulatedDepreciationIncludesSection179: true,
    assetGrouping: 'One account per Ambrook asset type; the asset list is kept on each account.',
    loanTerm: 'Equipment and real estate loans are long-term; lines of credit and revolving accounts are current. The current portion of long-term debt is not split out yet.',
    source: 'Conventions marked (help center) follow Ambrook support articles "Balance Sheet Accounts Overview" and "Adding, Editing and Deleting Balance Sheet Accounts".',
    items: [
      ['Starting Date (help center)', 'The date books start in Ambrook, or the date the asset or loan was acquired if that is later.'],
      ['Starting Balance (help center)', 'Existing assets open at purchase price. Existing liabilities open at the balance for the first month you tag transactions.'],
      ['Acquired after the start (help center)', 'New assets and loans open at $0. Their value comes from tagging the purchase and loan transactions, which avoids extra Opening Balance Equity.'],
      ['Direction (help center)', 'Only matters for accounts that carry a negative balance, like Accumulated Depreciation (credit normal).'],
      ['Stale connected loans (help center)', 'Use Stop Sync: history stays and future syncing stops. Never Delete (loses history) or Disconnect (removes every account on that connection).'],
      ['Corrections (help center)', 'A wrong starting balance is fixed by editing Starting Balance in the account Details, with evidence. Adjust Balance is never used to hide missing transactions.'],
      ['Cutoff', 'A balance at the close of Dec 31 supports a Jan 1 opening balance. A nearby date alone does not.'],
      ['Principal only', 'Loans open at principal. Payoff amounts, accrued interest, and amounts due are never used as balances.'],
      ['Bridging a short gap', 'If a stated balance is dated up to 31 days before the start date and no scheduled payment falls in the gap, the customer may confirm there was no activity. This is recorded as customer confirmation, not lender verification.'],
      ['Scheduled payment in the gap', 'The customer cannot bridge the gap by confirmation alone unless the lender printed the principal portion of that payment.'],
      ['Conflicting lender figures', 'Differences of $500 or less are logged. Larger ones block the affected balance and go to a specialist; the customer is never asked to pick.'],
      ['Fixed assets', 'Assets open at cost (purchase price) from the latest depreciation schedule, with accumulated depreciation (including Section 179) in its own Accumulated Depreciation account. Posting waits until the schedule foots.'],
      ['Assets bought after the schedule', 'Customer-provided purchase prices can open an asset if it was bought before the start date; the loan balance is never used as the asset cost.'],
    ],
  };

  const BALANCE_FIELDS = ['principal_balance', 'current_balance', 'balance', 'ending_balance', 'beginning_balance'];

  const FIELD_INFO = {
    principal_balance: { use: true, meaning: 'What is still owed, not counting interest. This is the number your balance sheet tracks.' },
    current_balance: { use: true, meaning: 'The lender’s current principal balance on this line.' },
    balance: { use: true, meaning: 'Amount owed on a revolving account, including purchases and any finance charges already added.' },
    ending_balance: { use: true, meaning: 'Account balance at the close of the statement period.' },
    beginning_balance: { use: true, meaning: 'Account balance at the start of the statement period (the close of the day before).' },
    payoff_amount: { use: false, meaning: 'Principal plus interest to the payoff date. Good only through that date, so it is not a starting balance.' },
    amount_due: { use: false, meaning: 'Your next payment, part principal and part interest. Not what you owe.' },
    principal_due: { use: false, meaning: 'The principal part of the next payment.' },
    interest_due: { use: false, meaning: 'Interest in the next payment. It becomes an expense when paid.' },
    fees_due: { use: false, meaning: 'Fees in the next payment.' },
    past_due: { use: false, meaning: 'Unpaid amount from earlier bills.' },
    accrued_interest: { use: false, meaning: 'Interest built up since the last payment. Recorded as an expense when paid, never added to the loan balance.' },
    original_amount: { use: false, meaning: 'What the loan started at, or the credit limit on a line. Not what is owed today.' },
    per_diem: { use: false, meaning: 'Interest charged per day.' },
    ytd_interest_paid: { use: false, meaning: 'Interest paid so far this year (useful to confirm no payments were made).' },
    previous_principal_balance: { use: false, meaning: 'Principal at the previous statement, used to check the math.' },
    contract_payment: { use: false, meaning: 'Regular payment amount under the contract.' },
    interest_paid_prior_year: { use: false, meaning: 'Interest paid last year. Useful for taxes, not the balance sheet.' },
    minimum_payment: { use: false, meaning: 'Minimum payment due. Not the balance.' },
  };

  const KINDS = {
    installment_loan: { kind: 'loan', group: 'liability', type: 'Loan', term: 'long_term', section: 'Loans', sheet: 'long_term_liabilities', label: 'Loan', fields: ['principal_balance'] },
    line_of_credit: { kind: 'line_of_credit', group: 'liability', type: 'Line of Credit', term: 'current', section: 'Lines of Credit', sheet: 'current_liabilities', label: 'Line of credit', fields: ['principal_balance', 'current_balance'] },
    revolving: { kind: 'revolving', group: 'liability', type: 'Credit Card', term: 'current', section: 'Credit Cards', sheet: 'current_liabilities', label: 'Revolving account', fields: ['balance'] },
    deposit: { kind: 'bank', group: 'asset', type: 'Bank Account', term: 'current', section: 'Banks & Cash', sheet: 'current_assets', label: 'Bank account', fields: ['ending_balance', 'beginning_balance'] },
  };

  // The six sections the Accounts page and balance sheet are organized into (help center).
  const SHEET_SECTIONS = [
    { key: 'current_assets', label: 'Current Assets', group: 'asset' },
    { key: 'inventory', label: 'Inventory Assets', group: 'asset' },
    { key: 'long_term_assets', label: 'Long-term Assets', group: 'asset' },
    { key: 'current_liabilities', label: 'Current Liabilities', group: 'liability' },
    { key: 'long_term_liabilities', label: 'Long-term Liabilities', group: 'liability' },
    { key: 'equity', label: 'Equities', group: 'equity' },
  ];

  const ASSET_GROUPS = {
    land: { type: 'Land', name: 'Land', icon: 'grid', term: 'long_term' },
    structure: { type: 'Structure', name: 'Buildings & structures', icon: 'building', term: 'long_term' },
    equipment: { type: 'Equipment', name: 'Machinery & equipment', icon: 'tractor', term: 'long_term' },
    vehicle: { type: 'Vehicle', name: 'Vehicles', icon: 'car', term: 'long_term' },
  };

  const NON_PRINCIPAL = /interest|late charge|charge payment|waive|\badj\b|adj\.|status change|renewal|rate change|^loan extension$/i;

  // ------------------------------------------------------------------ identity

  const STOP = new Set(['llc', 'inc', 'co', 'corp', 'company', 'the', 'and', 'member', 'dba', 'farm', 'farms', 'ranch', 'of']);
  function tokens(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t && t.length > 1 && !STOP.has(t));
  }
  function nameMatches(a, b) {
    const ta = tokens(a);
    const tb = new Set(tokens(b));
    if (!ta.length || !tb.size) return false;
    const [small, big] = ta.length <= tb.size ? [ta, tb] : [Array.from(tb), new Set(ta)];
    return small.every((t) => big.has(t));
  }
  function matchesBusiness(partyName, biz) {
    return [biz.name].concat(biz.aliases || [], biz.people || []).some((n) => nameMatches(partyName, n));
  }

  function slug(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  // ------------------------------------------------------------- history math

  function historyBalanceAt(h, day) {
    if (!h || !h.rows || !h.rows.length) return null;
    const rows = h.rows;
    const first = rows[0];
    const earliest = h.coverageStart ? U.addDays(h.coverageStart, -1) : h.openingBalanceCents != null ? U.addDays(first.date, -1) : first.date;
    if (h.coverageEnd && day > h.coverageEnd) return null;
    if (day < earliest) return null;
    const upTo = rows.filter((r) => r.date <= day);
    if (upTo.length) {
      const row = upTo[upTo.length - 1];
      return { valueCents: row.balanceCents, basis: 'history', row, dayIsCoverageEnd: day === h.coverageEnd };
    }
    if (h.openingBalanceCents != null) return { valueCents: h.openingBalanceCents, basis: 'history_opening', row: first };
    if (first.amountKind === 'money' && first.amountCents != null) {
      // Balance before the first listed row. Assumes that row moved principal by its full amount,
      // which we check against later rows with the same description.
      const same = rows.slice(1).filter((r) => normDesc(r.description) === normDesc(first.description) && r.amountKind === 'money');
      let consistent = 0;
      let prev = first.balanceCents;
      for (const r of rows.slice(1)) {
        if (same.includes(r) && r.balanceCents - prev === r.amountCents) consistent++;
        prev = r.balanceCents;
      }
      return { valueCents: first.balanceCents - first.amountCents, basis: 'derived_pre_first', row: first, sameType: same.length, consistent };
    }
    return null;
  }

  function normDesc(s) {
    return String(s || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  }

  function historyFindings(h) {
    const out = { rowsChecked: 0, ok: 0, findings: [], directionNote: null };
    if (!h || !h.rows || !h.rows.length) return out;
    let prev = h.openingBalanceCents != null ? h.openingBalanceCents : null;
    let inverted = 0;
    let labelled = 0;
    for (const r of h.rows) {
      if (prev === null) {
        prev = r.balanceCents;
        continue;
      }
      out.rowsChecked++;
      const delta = r.balanceCents - prev;
      const amt = r.amountKind === 'money' ? r.amountCents || 0 : 0;
      if (/transfer (from|to) dda/i.test(r.description) && delta !== 0) {
        labelled++;
        const saysFrom = /from dda/i.test(r.description);
        if ((saysFrom && delta > 0) || (!saysFrom && delta < 0)) inverted++;
      }
      if (r.breakdown && r.breakdown.length) {
        const sum = r.breakdown.reduce((s, b) => s + b.amountCents, 0);
        const principal = r.breakdown.filter((b) => b.component === 'principal').reduce((s, b) => s + b.amountCents, 0);
        if (sum !== amt) {
          out.findings.push({ kind: 'breakdown_sum', row: r, expected: amt, observed: sum, diff: sum - amt });
        } else if (principal !== delta) {
          out.findings.push({ kind: 'principal_component', row: r, principal, observed: delta, diff: delta - principal });
        } else out.ok++;
      } else if (delta === amt) out.ok++;
      else if (delta === 0 && NON_PRINCIPAL.test(r.description)) out.ok++;
      else out.findings.push({ kind: 'running_balance', row: r, expected: amt, observed: delta, diff: delta - amt });
      prev = r.balanceCents;
    }
    if (labelled && inverted === labelled) {
      out.directionNote = 'Transfers labeled "from DDA" raise the balance and "to DDA" lower it, the reverse of what the wording suggests. When we match these to checking transactions later, we will go by the balance change, not the label.';
    }
    return out;
  }

  // ------------------------------------------------------------------ evaluate

  function evaluate(ws) {
    const S = ws.startDate;
    const cutoff = U.addDays(S, -1);
    const answers = ws.answers || {};
    const accounts = ws.accounts || [];
    const issues = new Map();
    const out = { startDate: S, cutoff, policy: POLICY, docs: [], candidates: [], assetSets: [], bank: [], discoveries: [], checklist: [], issues: [], proposals: [], areas: {} };

    function raise(issue) {
      const existing = issues.get(issue.id);
      if (existing) {
        for (const a of issue.affects || []) if (!existing.affects.includes(a)) existing.affects.push(a);
        return existing;
      }
      const i = Object.assign({ affects: [], options: [], refs: [], severity: 'needs_you', owner: 'customer' }, issue);
      const ans = answers[i.id];
      i.answer = ans || null;
      i.status = ans ? (i.pendingValues && i.pendingValues.includes(ans.value) ? 'waiting' : 'resolved') : 'open';
      issues.set(i.id, i);
      return i;
    }

    // ---- 1. documents: identity, duplicates, doc-level checks
    const seen = new Map();
    const included = [];
    for (const d of ws.documents || []) {
      const x = d.extraction || {};
      const r = {
        id: d.id,
        filename: d.filename,
        synthetic: !!d.synthetic,
        live: !!d.live,
        status: d.status || 'processed',
        docType: x.docType,
        docTypeLabel: x.docTypeLabel,
        issuer: x.issuer && x.issuer.value,
        documentDate: x.documentDate || null,
        checks: [],
        identity: null,
        included: false,
        accountsFound: (x.accounts || []).length,
        assetsFound: (x.assets || []).length || (x.valuationYears ? x.valuationYears.reduce((s, y) => s + y.items.length, 0) : 0),
      };
      out.docs.push(r);
      if (r.status !== 'processed') continue;

      if (d.sha256 && seen.has(d.sha256)) {
        r.identity = { status: 'duplicate', detail: 'Same file as ' + seen.get(d.sha256).filename + '. Only the first copy is used.' };
        r.checks.push({ id: 'duplicate', label: 'Repeat upload', status: 'warn', detail: r.identity.detail });
        continue;
      }
      if (d.sha256) seen.set(d.sha256, d);

      const parties = x.parties || [];
      const match = parties.find((p) => matchesBusiness(p.name, ws.business));
      if (match) {
        r.identity = { status: 'match', party: match.name, ref: match.ref, detail: 'Addressed to ' + match.name + '.' };
      } else if (!parties.length) {
        const i = raise({
          id: 'identity:' + d.id,
          area: (x.accounts || []).length ? ((x.accounts[0].productHint === 'deposit') ? 'bank' : 'loans') : x.assets || x.valuationYears ? 'assets' : 'documents',
          kind: 'identity',
          title: 'Is this ' + (r.issuer || 'document') + ' summary for ' + ws.business.name + '?',
          body: 'The page shows accounts but no customer name, so we can’t tell whose they are. We won’t use it until you confirm.',
          docId: d.id,
          options: [
            { value: 'ours', label: 'Yes, these are ours' },
            { value: 'not_ours', label: 'No, leave it out' },
          ],
        });
        if (i.answer && i.answer.value === 'ours') r.identity = { status: 'confirmed', detail: 'You confirmed these accounts belong to ' + ws.business.name + '.' };
        else if (i.answer && i.answer.value === 'not_ours') r.identity = { status: 'excluded', detail: 'You said this document is not for ' + ws.business.name + '.' };
        else r.identity = { status: 'unknown', detail: 'No customer name on the document.' };
      } else {
        const p = parties[0];
        const i = raise({
          id: 'other_business:' + d.id,
          area: 'documents',
          kind: 'identity',
          severity: 'info',
          title: 'Addressed to ' + p.name + ', not ' + ws.business.name,
          body: 'We set this document aside so its balances don’t end up on the wrong balance sheet. If it is yours (a trade name or a related entity), tell us and we’ll include it.',
          docId: d.id,
          refs: p.ref ? [Object.assign({ docId: d.id, label: 'Name on document' }, p.ref)] : [],
          options: [
            { value: 'set_aside', label: 'Keep it separate' },
            { value: 'ours', label: 'It’s ours, include it' },
          ],
        });
        if (!i.answer) {
          i.status = 'resolved';
          i.autoResolved = 'Kept separate by default';
        }
        if (i.answer && i.answer.value === 'ours') r.identity = { status: 'confirmed', party: p.name, detail: 'Addressed to ' + p.name + '; you confirmed it belongs to ' + ws.business.name + '.' };
        else r.identity = { status: 'mismatch', party: p.name, ref: p.ref, detail: 'Addressed to ' + p.name + '.' };
      }
      r.included = r.identity.status === 'match' || r.identity.status === 'confirmed';
      r.checks.push({ id: 'identity', label: 'Business', status: r.included ? 'pass' : r.identity.status === 'unknown' ? 'needs_info' : 'warn', detail: r.identity.detail });

      const pg = x.pages || {};
      if (pg.declaredTotal && (pg.supplied || []).length < pg.declaredTotal) {
        r.checks.push({ id: 'pages', label: 'Pages', status: 'warn', detail: 'Pages ' + pg.supplied.join(', ') + ' of ' + pg.declaredTotal + ' supplied. Some pages may be check images or may hold more transactions.', ref: pg.ref ? Object.assign({ docId: d.id }, pg.ref) : null });
      } else {
        r.checks.push({ id: 'pages', label: 'Pages', status: 'pass', detail: (pg.supplied || []).length + ' page' + ((pg.supplied || []).length === 1 ? '' : 's') + (pg.declaredTotal ? ' of ' + pg.declaredTotal : '') + ' supplied.' });
      }
      if (/depreciation/i.test(d.filename || '') && x.docType === 'property_tax_valuation') {
        r.checks.push({ id: 'doctype', label: 'Document type', status: 'warn', detail: 'The file name says depreciation schedule, but it is a county property-tax valuation report. Tax values are not book values.' });
      } else {
        r.checks.push({ id: 'doctype', label: 'Document type', status: 'pass', detail: x.docTypeLabel || 'Recognized' });
      }
      const latest = latestDate(x);
      if (latest && U.daysBetween(latest, cutoff) > 400) {
        r.checks.push({ id: 'age', label: 'Date', status: 'warn', detail: 'Latest date on the document is ' + U.fmtDate(latest) + ', more than a year before your start date.' });
      }
      (x.notes || []).forEach((n) => r.checks.push({ id: 'note', label: 'Note', status: 'info', detail: n }));
      if (r.included) included.push({ doc: d, result: r });
    }

    // ---- 2. candidate accounts, merged across documents by lender + account number
    const byKey = new Map();
    for (const { doc } of included) {
      for (const a of doc.extraction.accounts || []) {
        const key = a.key || slug(a.lender) + '_' + U.last4(a.accountNumber && a.accountNumber.value);
        let c = byKey.get(key);
        if (!c) {
          const k = KINDS[a.productHint] || KINDS.installment_loan;
          c = {
            key,
            lender: a.lender,
            name: a.name && a.name.value,
            accountNumber: a.accountNumber && a.accountNumber.value,
            last4: U.last4(a.accountNumber && a.accountNumber.value),
            productHint: a.productHint,
            kind: k.kind,
            ambrook: k,
            collateralHint: a.collateralHint || null,
            terms: a.terms || {},
            docIds: [],
            amounts: [],
            schedule: [],
            histories: [],
            extras: [],
            nameRef: a.name && a.name.ref ? Object.assign({ docId: doc.id }, a.name.ref) : null,
          };
          byKey.set(key, c);
        }
        if (!c.docIds.includes(doc.id)) c.docIds.push(doc.id);
        (a.amounts || []).forEach((m) => c.amounts.push(Object.assign({ docId: doc.id, synthetic: !!doc.synthetic }, m)));
        (a.schedule || []).forEach((s) => c.schedule.push(Object.assign({ docId: doc.id }, s)));
        if (a.history) c.histories.push(Object.assign({ docId: doc.id, synthetic: !!doc.synthetic }, a.history));
        if (a.summary || a.deposits) c.extras.push({ docId: doc.id, account: a, pages: doc.extraction.pages });
      }
    }

    const lenderDues = {};
    for (const c of byKey.values()) (lenderDues[c.lender + '|' + c.kind] = lenderDues[c.lender + '|' + c.kind] || []).push(...c.schedule.map((s) => s.dueDate));
    for (const c of byKey.values()) {
      c.lenderDues = (lenderDues[c.lender + '|' + c.kind] || []).slice().sort();
      analyzeCandidate(c, ws, S, cutoff, answers, raise, accounts, out);
      out.candidates.push(c);
    }

    // ---- 3. fixed assets from depreciation schedules
    for (const { doc } of included) {
      if (doc.extraction.docType === 'depreciation_schedule') {
        out.assetSets.push(analyzeAssets(doc, ws, S, cutoff, answers, raise, out.candidates));
      }
      if (doc.extraction.docType === 'property_tax_valuation') {
        out.assetSets.push(analyzeValuation(doc, S, cutoff, raise));
      }
    }

    // ---- 4. existing connected bank accounts without a statement check
    for (const acc of accounts.filter((a) => a.group === 'asset' && a.type === 'Bank Account')) {
      const cand = out.candidates.find((c) => c.kind === 'bank' && c.last4 && c.last4 === acc.last4);
      if (!cand) {
        raise({
          id: 'evidence:' + acc.id + ':statement',
          area: 'bank',
          kind: 'evidence',
          severity: 'needs_you',
          title: 'Check ' + acc.name + ' against your December statement',
          body: 'Ambrook pulled a starting balance of ' + U.money(acc.startingBalanceCents) + ' when you connected this account. Bank connections don’t always start on the right day, so we compare it with the balance at the close of ' + U.fmtDate(cutoff, 'long') + ' on your statement.',
          evidence: { what: 'Your statement that ends on ' + U.fmtDate(cutoff) + ' (or any statement covering that date)', where: 'Online banking → Statements, or the paper statement mailed in early January' },
          affects: [acc.id],
          accountId: acc.id,
          options: [{ value: 'later', label: 'I’ll upload it later' }],
          pendingValues: ['later'],
        });
        out.bank.push({ account: acc, status: 'needs_info', candidate: null });
      } else {
        out.bank.push({ account: acc, status: cand.opening.status, candidate: cand });
      }
    }

    // ---- 5. things that might be missing
    const known = out.candidates.filter((c) => c.last4).map((c) => ({ last4: c.last4, name: c.displayName, key: c.key }));
    for (const c of out.candidates) {
      for (const e of c.extras) {
        discoverFromBank(e.account, e.docId).forEach((sig) => {
          const k = known.find((kn) => kn.key !== c.key && sig.descriptions.some((d) => d.includes(kn.last4)));
          if (k) {
            sig.linkedTo = k.name;
            sig.linkedKey = k.key;
          }
          out.discoveries.push(sig);
        });
      }
    }
    for (const item of ws.checklist || []) {
      const ans = answers['check:' + item.id];
      out.checklist.push(Object.assign({}, item, { answer: ans ? ans.value : null }));
    }

    // ---- 6. proposals
    buildProposals(out, ws, S, accounts, answers, issues);

    out.issues = Array.from(issues.values());
    out.areas = summarizeAreas(out, ws);
    return out;
  }

  function latestDate(x) {
    const dates = [];
    if (x.documentDate) dates.push(x.documentDate);
    (x.accounts || []).forEach((a) => (a.amounts || []).forEach((m) => m.asOf && dates.push(m.asOf)));
    if (x.periodEnd) dates.push(x.periodEnd);
    return dates.sort().pop() || null;
  }

  // ------------------------------------------------------- candidate analysis

  function analyzeCandidate(c, ws, S, cutoff, answers, raise, accounts, out) {
    const k = c.ambrook;
    c.checks = [];
    c.issueIds = [];
    c.displayName = displayName(c);

    // amount meaning: which printed amounts we use and why the others are not balances
    c.meaning = c.amounts.map((m) => {
      const info = FIELD_INFO[m.field] || { use: false, meaning: 'Recorded for reference.' };
      const used = info.use && k.fields.includes(m.field);
      return Object.assign({}, m, { meaningText: info.meaning, usable: used });
    });

    // consistency across all histories and payment breakdowns
    const findings = [];
    let rowsChecked = 0;
    let rowsOk = 0;
    let directionNote = null;
    for (const h of c.histories) {
      const f = historyFindings(h);
      rowsChecked += f.rowsChecked;
      rowsOk += f.ok;
      f.findings.forEach((x) => findings.push(Object.assign({ docId: h.docId }, x)));
      if (f.directionNote) directionNote = f.directionNote;
    }
    const due = c.amounts.find((m) => m.field === 'amount_due');
    if (due) {
      const parts = c.amounts.filter((m) => ['principal_due', 'interest_due', 'fees_due', 'past_due'].includes(m.field));
      if (parts.length >= 2) {
        const sum = parts.reduce((s, m) => s + m.valueCents, 0);
        rowsChecked++;
        if (sum === due.valueCents) rowsOk++;
        else findings.push({ kind: 'due_sum', expected: due.valueCents, observed: sum, diff: sum - due.valueCents, docId: due.docId });
      }
    }
    // bank statements: summary roll-forward, listed items vs summary, daily balances
    c.bankChecks = [];
    for (const e of c.extras) {
      const a = e.account;
      if (!a.summary) continue;
      const beg = a.amounts.find((m) => m.field === 'beginning_balance');
      const end = a.amounts.find((m) => m.field === 'ending_balance');
      const sm = a.summary;
      const roll = beg && end ? beg.valueCents + sm.depositsCents - sm.withdrawalsCents : null;
      if (roll != null) {
        rowsChecked++;
        if (roll === end.valueCents) rowsOk++;
        c.bankChecks.push({ id: 'rollforward', label: 'Summary adds up', status: roll === end.valueCents ? 'pass' : 'fail', detail: 'Beginning ' + U.money(beg.valueCents) + ' + deposits ' + U.money(sm.depositsCents) + ' \u2212 withdrawals ' + U.money(sm.withdrawalsCents) + ' = ' + U.money(roll) + (roll === end.valueCents ? ', matching the ending balance.' : ' vs ending ' + U.money(end.valueCents) + '.') });
      }
      const dep = a.deposits || [];
      const out_ = (a.checks || []).concat(a.debits || []);
      const depSum = dep.reduce((s, t) => s + t.amountCents, 0);
      const outSum = out_.reduce((s, t) => s + t.amountCents, 0);
      const depOk = dep.length === sm.depositsCount && depSum === sm.depositsCents;
      const outOk = out_.length === sm.withdrawalsCount && outSum === sm.withdrawalsCents;
      c.bankChecks.push({
        id: 'listed',
        label: 'Listed items match the summary',
        status: depOk && outOk ? 'pass' : 'fail',
        detail: 'Deposits: ' + dep.length + ' listed (' + U.money(depSum) + ') vs ' + sm.depositsCount + ' (' + U.money(sm.depositsCents) + ') in the summary. Withdrawals: ' + out_.length + ' listed (' + U.money(outSum) + ') vs ' + sm.withdrawalsCount + ' (' + U.money(sm.withdrawalsCents) + ').' + (depOk && outOk ? '' : ' Missing pages could explain part of this.'),
      });
      if ((a.dailyBalances || []).length && beg) {
        let bal = beg.valueCents;
        let firstBad = null;
        const days = Array.from(new Set(dep.concat(out_).map((t) => t.date).concat(a.dailyBalances.map((d) => d.date)))).sort();
        for (const day of days) {
          bal += dep.filter((t) => t.date === day).reduce((s, t) => s + t.amountCents, 0) - out_.filter((t) => t.date === day).reduce((s, t) => s + t.amountCents, 0);
          const printed = a.dailyBalances.find((d) => d.date === day);
          if (printed && printed.balanceCents !== bal && !firstBad) firstBad = { day, printed: printed.balanceCents, calc: bal, ref: printed.ref };
        }
        c.bankChecks.push({ id: 'daily', label: 'Daily balances', status: firstBad ? 'fail' : 'pass', detail: firstBad ? 'Listed transactions stop matching the printed daily balance on ' + U.fmtDate(firstBad.day) + ' (' + U.money(firstBad.printed) + ' printed vs ' + U.money(firstBad.calc) + ' from listed items).' : 'Listed transactions reproduce every printed daily balance.', ref: firstBad && firstBad.ref ? Object.assign({ docId: e.docId }, firstBad.ref) : null });
      }
      if (e.pages && e.pages.declaredTotal && e.pages.supplied.length < e.pages.declaredTotal) {
        c.bankChecks.push({ id: 'pages', label: 'All pages', status: 'warn', detail: 'Pages ' + e.pages.supplied.join(', ') + ' of ' + e.pages.declaredTotal + ' supplied.' });
      }
    }

    // cross-field: a stated current balance should equal the running balance on the same day
    for (const h of c.histories) {
      const cur = c.amounts.find((m) => m.field === 'current_balance' && m.docId === h.docId && m.asOf);
      if (cur) {
        const hb = historyBalanceAt(h, h.coverageEnd);
        if (hb && hb.valueCents === cur.valueCents) {
          c.corroboration = 'The statement’s Current Balance (' + U.money(cur.valueCents) + ') matches the running balance at the end of the history.';
        } else if (hb) {
          findings.push({ kind: 'cross_field', expected: cur.valueCents, observed: hb.valueCents, diff: hb.valueCents - cur.valueCents, docId: h.docId });
        }
      }
    }
    c.findings = findings;
    c.directionNote = directionNote;

    // existing Ambrook account match (duplicates)
    c.match = findExisting(c, accounts);

    // opening balance at the start date
    c.opening = resolveOpening(c, ws, S, cutoff, answers, raise);
    const shown = c.amounts.filter((m) => c.ambrook.fields.includes(m.field)).sort((a, b) => U.cmp(b.asOf || '', a.asOf || ''))[0];
    c.statedDisplay = shown ? { valueCents: shown.valueCents, asOf: shown.asOf || null, label: shown.label } : null;

    // material conflicts block the opening balance when the balance depends on the conflicting row
    const material = findings.filter((f) => Math.abs(f.diff) > POLICY.immaterialCents);
    const immaterial = findings.filter((f) => Math.abs(f.diff) <= POLICY.immaterialCents);
    for (const f of material) {
      const rowDate = f.row ? f.row.date : null;
      const affectsOpening = c.opening.valueCents != null && rowDate && rowDate <= cutoff && c.opening.basis !== 'derived_pre_first';
      const alt = f.kind === 'principal_component' && c.opening.valueCents != null ? c.opening.valueCents - f.diff : null;
      const id = 'conflict:' + c.key + ':' + (rowDate || f.kind);
      const iss = raise({
        id,
        area: areaFor(c),
        kind: 'conflict',
        owner: 'specialist',
        severity: affectsOpening ? 'blocking' : 'non_blocking',
        title: conflictTitle(c, f),
        body: conflictBody(c, f, alt, affectsOpening, S),
        affects: [c.key],
        candidateKey: c.key,
        finding: f,
        altValueCents: alt,
        refs: (f.row ? [f.row.ref] : []).filter(Boolean).map((r) => Object.assign({ docId: f.docId, label: 'Row on statement' }, r)).concat((f.row && f.row.breakdown ? f.row.breakdown : []).filter((b) => b.ref).map((b) => Object.assign({ docId: f.docId, label: b.label }, b.ref))),
        lenderMessage: lenderMessage(c, f, ws),
        options: [
          { value: 'send_specialist', label: 'Send to Ambrook specialist', who: 'customer' },
          { value: 'lender_balance_correct', label: 'Lender confirmed the balance', who: 'specialist', hint: 'Use ' + U.money(c.opening.valueCents) + '; the payment breakdown was mislabeled.' },
          alt != null ? { value: 'breakdown_correct', label: 'Lender corrected the balance', who: 'specialist', hint: 'Use ' + U.money(alt) + '; the breakdown was right.' } : null,
          { value: 'await_lender', label: 'Waiting on lender', who: 'specialist' },
        ].filter(Boolean),
        pendingValues: ['send_specialist', 'await_lender'],
      });
      c.issueIds.push(id);
      if (affectsOpening) {
        const a = iss.answer && iss.answer.value;
        if (a === 'lender_balance_correct') {
          c.opening.reviewedBy = 'specialist';
          c.opening.evidence.push({ level: 'specialist', text: 'Ambrook specialist confirmed ' + U.money(c.opening.valueCents) + ' with the lender.' });
        } else if (a === 'breakdown_correct' && alt != null) {
          c.opening.evidence.push({ level: 'specialist', text: 'Ambrook specialist confirmed the lender corrected the balance to ' + U.money(alt) + '.' });
          c.opening.valueCents = alt;
          c.opening.basis = 'specialist_adjusted';
          c.opening.reviewedBy = 'specialist';
        } else {
          c.opening.status = 'blocked';
          c.opening.blockers.push(id);
          c.opening.altValueCents = alt;
        }
      }
    }
    if (immaterial.length) {
      const total = immaterial.reduce((s, f) => s + Math.abs(f.diff), 0);
      const id = 'note:' + c.key + ':immaterial';
      raise({
        id,
        area: areaFor(c),
        kind: 'note',
        owner: 'specialist',
        severity: 'info',
        title: 'Small difference in the ' + c.lender + ' history (' + U.money(immaterial[0].diff < 0 ? -immaterial[0].diff : immaterial[0].diff) + ')',
        body: immaterial.map((f) => describeFinding(f)).join(' ') + ' This is within the $500 tolerance, so we use the lender’s stated principal and keep a note for your accountant.',
        affects: [c.key],
        refs: immaterial.filter((f) => f.row && f.row.ref).map((f) => Object.assign({ docId: f.docId, label: f.row.description }, f.row.ref)),
        status: 'resolved',
      }).status = 'resolved';
      c.issueIds.push(id);
    }

    // checks shown on the account
    const docResults = c.docIds.map((id) => out.docs.find((d) => d.id === id)).filter(Boolean);
    const identityConfirmed = docResults.some((d) => d.identity && d.identity.status === 'confirmed');
    c.checks.push({
      id: 'identity',
      label: 'Right business',
      status: 'pass',
      detail: identityConfirmed ? 'You confirmed these accounts are yours (the document shows no name).' : docResults.map((d) => d.identity.detail).join(' '),
      evidenceLevel: identityConfirmed ? 'customer' : 'document',
    });
    c.checks.push({ id: 'date', label: 'Right date', status: c.opening.dateStatus, detail: c.opening.dateDetail });
    const used = c.meaning.find((m) => m.usable && m.asOf);
    const ignored = c.meaning.filter((m) => !m.usable && ['payoff_amount', 'amount_due', 'accrued_interest', 'original_amount'].includes(m.field));
    c.checks.push({
      id: 'meaning',
      label: 'Right amount',
      status: used || c.opening.valueCents != null ? 'pass' : 'needs_info',
      detail: (c.opening.valueCents != null ? 'Uses ' + (c.opening.sourceLabel || (used ? used.label : 'the balance')) + '.' : used ? 'The ' + used.label + ' is the right kind of amount, but its date doesn\u2019t fit your start date (see Right date).' : 'No dated balance yet.') + (ignored.length ? ' Not used: ' + ignored.map((m) => m.label + ' (' + U.money(m.valueCents) + ')').join(', ') + '.' : ''),
    });
    const bankBad = c.bankChecks.filter((b) => b.status === 'fail');
    const consistency = material.length || bankBad.length ? 'fail' : immaterial.length ? 'warn' : rowsChecked ? 'pass' : 'na';
    c.checks.push({
      id: 'consistency',
      label: 'Math adds up',
      status: consistency,
      detail: rowsChecked
        ? (c.kind === 'bank' ? c.bankChecks.map((b) => b.detail).join(' ') : rowsOk + ' of ' + rowsChecked + ' rows reconcile.' + (findings.length ? ' ' + findings.map((f) => describeFinding(f)).join(' ') : '') + (c.corroboration ? ' ' + c.corroboration : ''))
        : 'No transaction history on the document to check against.',
    });
    c.checks.push({
      id: 'duplicate',
      label: 'Not a duplicate',
      status: c.match ? (c.match.appliedFromSetup ? 'pass' : 'info') : 'pass',
      detail: c.match
        ? c.match.appliedFromSetup
          ? 'Already on your balance sheet from this setup.'
          : 'Matches your existing account “' + c.match.account.name + '” (' + c.match.reason + '). We’ll update it instead of creating a second one.'
        : 'No existing Ambrook account with this lender and account number.',
    });
    if (directionNote) c.checks.push({ id: 'labels', label: 'Transaction labels', status: 'info', detail: directionNote });
  }

  function displayName(c) {
    const l4 = c.last4 ? ' ••' + c.last4 : '';
    if (c.kind === 'line_of_credit') return shortLender(c.lender) + ' line of credit' + l4;
    if (c.kind === 'revolving') return (c.lender.includes('Deere') ? 'John Deere ' : '') + c.name + l4;
    if (c.kind === 'bank') return shortLender(c.lender) + ' ' + (c.name || 'account').toLowerCase() + l4;
    const n = c.name && c.name.startsWith('John Deere ') ? 'JD ' + c.name.slice(11) : c.lender + ' ' + (c.name || 'loan');
    return n + (/\bloan$/i.test(n) ? '' : ' loan') + l4;
  }
  function shortLender(l) {
    return String(l || '').replace(/ of Middlebury/, '').replace(/ \(.*\)/, '');
  }
  function areaFor(c) {
    return c.kind === 'bank' ? 'bank' : 'loans';
  }

  function findExisting(c, accounts) {
    for (const acc of accounts) {
      if (acc.source && acc.source.candidateKey === c.key) return { account: acc, reason: 'created by this setup', appliedFromSetup: true };
    }
    for (const acc of accounts) {
      if (!acc.last4 || acc.last4 !== c.last4) continue;
      const lenderHit = acc.lender ? nameMatches(acc.lender, c.lender) || tokens(acc.lender).some((t) => tokens(c.lender).includes(t)) : true;
      const groupHit = acc.group === c.ambrook.group;
      if (lenderHit && groupHit) return { account: acc, reason: 'same lender, account ending ' + c.last4, appliedFromSetup: false };
    }
    return null;
  }

  function resolveOpening(c, ws, S, cutoff, answers, raise) {
    const k = c.ambrook;
    const res = { status: 'needs_info', valueCents: null, basis: null, evidence: [], blockers: [], sourceRefs: [], dateStatus: 'needs_info', dateDetail: '' };
    const sLong = U.fmtDate(S, 'long');
    const cutoffShort = U.fmtDate(cutoff);

    // (a) running balance history that covers the cutoff
    for (const h of c.histories) {
      const hb = historyBalanceAt(h, cutoff);
      if (!hb) continue;
      res.valueCents = hb.valueCents;
      res.status = 'supported';
      res.sourceRefs = hb.row && hb.row.ref ? [Object.assign({ docId: h.docId, label: hb.row.description + ' (' + U.fmtDate(hb.row.date) + ')' }, hb.row.ref)] : [];
      if (h.coverageRef) res.sourceRefs.push(Object.assign({ docId: h.docId, label: 'Statement date range' }, h.coverageRef));
      if (hb.basis === 'derived_pre_first') {
        res.basis = 'derived_pre_first';
        res.sourceLabel = 'the principal balance before the ' + U.fmtDate(hb.row.date) + ' ' + hb.row.description.toLowerCase();
        res.evidence.push({ level: 'lender_history', text: 'History starts ' + U.fmtDate(h.coverageStart) + '. First entry: ' + hb.row.description + ' of ' + U.money(hb.row.amountCents) + ' on ' + U.fmtDate(hb.row.date) + ', leaving ' + U.money(hb.row.balanceCents) + '.' });
        res.evidence.push({ level: 'derived', text: 'So the balance at the close of ' + cutoffShort + ' was ' + U.money(hb.row.balanceCents) + ' − ' + U.money(hb.row.amountCents) + ' = ' + U.money(hb.valueCents) + '.' + (hb.sameType ? ' The ' + hb.sameType + ' later entries of this type each moved the balance by their full amount (' + hb.consistent + ' of ' + hb.sameType + ').' : '') });
        res.dateStatus = 'pass';
        res.dateDetail = 'Lender history covers ' + U.fmtDate(h.coverageStart) + ' onward; the ' + cutoffShort + ' balance is derived from the first entry.';
      } else {
        res.basis = 'history';
        res.sourceLabel = 'the running principal balance on ' + U.fmtDate(hb.row.date);
        res.evidence.push({ level: 'lender_history', text: 'Lender history runs through ' + U.fmtDate(h.coverageEnd) + '. Last entry on or before ' + cutoffShort + ': ' + hb.row.description + ' (' + U.fmtDate(hb.row.date) + '), principal balance ' + U.money(hb.valueCents) + '.' });
        if (hb.row.date < cutoff) res.evidence.push({ level: 'lender_history', text: 'No entries between ' + U.fmtDate(U.addDays(hb.row.date, 1)) + ' and ' + cutoffShort + ', so the balance carries to ' + sLong + '.' });
        res.dateStatus = 'pass';
        res.dateDetail = 'Lender history covers ' + (h.coverageStart ? U.fmtDate(h.coverageStart) : 'the prior statement') + ' through ' + U.fmtDate(h.coverageEnd) + ', which includes the close of ' + cutoffShort + '.';
      }
      if (c.corroboration) res.evidence.push({ level: 'lender_stated', text: c.corroboration });
      if (h.synthetic) {
        res.synthetic = true;
        res.evidence.push({ level: 'synthetic', text: 'Source is a synthetic demo document, not a real statement.' });
      }
      return res;
    }

    const stated = c.amounts.filter((m) => BALANCE_FIELDS.includes(m.field) && k.fields.includes(m.field));
    const obs = stated
      .filter((m) => m.asOf)
      .map((m) => Object.assign({}, m, { endOf: m.field === 'beginning_balance' ? U.addDays(m.asOf, -1) : m.asOf }));

    // (b) a stated balance at the close of the cutoff day
    const exact = obs.find((o) => o.endOf === cutoff);
    if (exact) {
      res.valueCents = exact.valueCents;
      res.status = 'supported';
      res.basis = 'stated';
      res.sourceLabel = exact.label + ' on ' + U.fmtDate(exact.asOf);
      res.sourceRefs = exact.ref ? [Object.assign({ docId: exact.docId, label: exact.label }, exact.ref)] : [];
      res.evidence.push({ level: exact.synthetic ? 'synthetic' : 'lender_stated', text: exact.label + ' of ' + U.money(exact.valueCents) + ' ' + (exact.field === 'beginning_balance' ? 'at the start of ' + U.fmtDate(exact.asOf) : 'on ' + U.fmtDate(exact.asOf)) + '.' + (exact.synthetic ? ' (Synthetic demo document.)' : '') });
      res.dateStatus = 'pass';
      res.dateDetail = 'Balance is stated at the close of ' + cutoffShort + ', the day before your books start.';
      return res;
    }

    const before = obs.filter((o) => o.endOf < cutoff).sort((a, b) => U.cmp(b.endOf, a.endOf))[0];
    const after = obs.filter((o) => o.endOf > cutoff).sort((a, b) => U.cmp(a.endOf, b.endOf))[0];

    if (before) {
      const gapStart = U.addDays(before.endOf, 1);
      const days = U.daysBetween(before.endOf, cutoff);
      const inGap = c.schedule.filter((s) => s.dueDate > before.endOf && s.dueDate <= cutoff && s.amountCents > 0);
      res.sourceRefs = before.ref ? [Object.assign({ docId: before.docId, label: before.label + ' on ' + U.fmtDate(before.asOf) }, before.ref)] : [];
      res.evidence.push({ level: 'lender_stated', text: before.label + ' of ' + U.money(before.valueCents) + ' on ' + U.fmtDate(before.asOf) + '.' });
      res.sourceLabel = before.label + ' on ' + U.fmtDate(before.asOf);

      if (inGap.length) {
        const s = inGap[0];
        const id = 'sched_gap:' + c.key;
        const i = raise({
          id,
          area: areaFor(c),
          kind: 'question',
          title: 'Did you make the ' + U.money(s.amountCents) + ' payment due ' + U.fmtDate(s.dueDate) + '?',
          body: 'Your ' + c.lender + ' statement shows ' + U.money(before.valueCents) + ' on ' + U.fmtDate(before.asOf) + ', but a payment was due before your books start on ' + sLong + '. We need to know whether it was paid to get the balance right.',
          affects: [c.key],
          candidateKey: c.key,
          refs: s.ref ? [Object.assign({ docId: s.docId, label: s.label }, s.ref)] : [],
          evidence: { what: 'A ' + c.lender + ' statement dated ' + U.fmtDate(cutoff) + ' or later', where: c.lender + ' online account or your January statement' },
          options: [
            { value: 'paid_as_billed', label: 'Yes, paid as billed' },
            { value: 'not_paid', label: 'No, not paid yet' },
            { value: 'unsure', label: 'Not sure' },
          ],
          pendingValues: ['unsure'],
        });
        res.blockers.push(id);
        const a = i.answer && i.answer.value;
        if (a === 'paid_as_billed' && s.principalCents != null) {
          res.valueCents = before.valueCents - s.principalCents;
          res.status = 'supported';
          res.basis = 'derived_confirmed';
          res.evidence.push({ level: 'customer', text: 'You confirmed the ' + U.fmtDate(s.dueDate) + ' payment was made as billed.' });
          res.evidence.push({ level: 'derived', text: 'The bill shows ' + U.money(s.principalCents) + ' of that payment was principal: ' + U.money(before.valueCents) + ' − ' + U.money(s.principalCents) + ' = ' + U.money(res.valueCents) + '. A statement after ' + cutoffShort + ' would confirm it.' });
          res.dateStatus = 'warn';
          res.dateDetail = 'Balance on ' + U.fmtDate(before.asOf) + ', adjusted for the payment you confirmed. Not yet lender-verified for ' + cutoffShort + '.';
          res.blockers = [];
        } else if (a === 'not_paid') {
          res.valueCents = before.valueCents;
          res.status = 'supported';
          res.basis = 'carried_forward_confirmed';
          res.evidence.push({ level: 'customer', text: 'You said the ' + U.fmtDate(s.dueDate) + ' payment was not made, so principal is unchanged. Unpaid interest is not added to the loan.' });
          res.dateStatus = 'warn';
          res.dateDetail = 'Carried forward from ' + U.fmtDate(before.asOf) + ' based on your answer.';
          res.blockers = [];
        } else {
          res.dateStatus = 'needs_info';
          res.dateDetail = 'Statement is dated ' + U.fmtDate(before.asOf) + ' and a payment was due before ' + sLong + '.';
        }
        return res;
      }

      if (days <= POLICY.bridgeMaxDays) {
        const id = 'bridge:' + slug(c.lender) + ':' + before.endOf;
        const i = raise({
          id,
          area: areaFor(c),
          kind: 'question',
          title: 'Any ' + c.lender + ' payments between ' + U.fmtDate(gapStart, 'short') + ' and ' + U.fmtDate(cutoff, 'short') + '?',
          body: 'Your balances are from ' + U.fmtDate(before.asOf) + ', ' + days + ' days before your books start. No scheduled payments fall in that window (the next ones are due ' + nextDue(c) + '), so if you didn’t make an extra payment, these balances carry forward to ' + sLong + '.',
          affects: [c.key],
          evidence: { what: 'A ' + c.lender + ' statement or account summary dated ' + cutoffShort + ' or later', where: c.lender.includes('Deere') ? 'MyFinancial → Accounts → Statements (or call 1-800-356-9722)' : c.lender + ' online account' },
          options: [
            { value: 'none', label: 'No payments' },
            { value: 'some', label: 'Yes, I made one' },
            { value: 'unsure', label: 'Not sure' },
          ],
          pendingValues: ['some', 'unsure'],
        });
        res.blockers.push(id);
        const a = i.answer && i.answer.value;
        if (a === 'none') {
          res.valueCents = before.valueCents;
          res.status = 'supported';
          res.basis = 'carried_forward_confirmed';
          res.evidence.push({ level: 'customer', text: 'You confirmed no payments or advances between ' + U.fmtDate(gapStart) + ' and ' + cutoffShort + '.' });
          res.dateStatus = 'warn';
          res.dateDetail = 'Statement balance from ' + U.fmtDate(before.asOf) + ', carried forward ' + days + ' days on your confirmation (not lender-verified).';
          res.blockers = [];
        } else {
          res.dateStatus = 'needs_info';
          res.dateDetail = a ? 'You weren’t sure or made a payment, so we need a statement dated ' + cutoffShort + ' or later.' : 'Balance is from ' + U.fmtDate(before.asOf) + ', ' + days + ' days before your start date.';
        }
        return res;
      }

      const id = 'evidence:' + c.key + ':closer';
      raise({
        id,
        area: areaFor(c),
        kind: 'evidence',
        title: 'Need a ' + c.lender + ' balance closer to ' + sLong,
        body: 'The latest balance we have is from ' + U.fmtDate(before.asOf) + ', ' + days + ' days earlier. Too much can happen in that time to carry it forward.',
        affects: [c.key],
        evidence: { what: 'A statement dated ' + cutoffShort + ' or later', where: c.lender + ' online account' },
        options: [{ value: 'later', label: 'I’ll upload it later' }],
        pendingValues: ['later'],
      });
      res.blockers.push(id);
      res.dateStatus = 'needs_info';
      res.dateDetail = 'Latest balance is ' + days + ' days before your start date.';
      return res;
    }

    if (after) {
      const id = 'evidence:' + slug(c.lender) + ':earlier:' + cutoff;
      const i = raise({
        id,
        area: areaFor(c),
        kind: 'evidence',
        title: 'Need your ' + c.lender + ' balances on ' + U.fmtDate(S),
        body: 'The balances we have are dated ' + U.fmtDate(after.asOf) + ', after your books start on ' + sLong + '. Payments made in between would be counted twice if we used them, so we need the balances as of the start date. If an account was opened after ' + U.fmtDate(S) + ', it starts at $0 and its balance builds from your transactions.',
        affects: [c.key],
        evidence: { what: 'A statement showing the balance at the close of ' + cutoffShort + ' (for example, your December ' + cutoff.slice(0, 4) + ' statement)', where: c.lender + ' online account or year-end statement' },
        options: [
          { value: 'later', label: 'I’ll upload it later' },
          { value: 'opened_after', label: 'Opened after ' + U.fmtDate(S) },
        ],
        pendingValues: ['later'],
      });
      res.sourceRefs = after.ref ? [Object.assign({ docId: after.docId, label: after.label + ' on ' + U.fmtDate(after.asOf) }, after.ref)] : [];
      if (i.answer && i.answer.value === 'opened_after') {
        res.valueCents = 0;
        res.status = 'supported';
        res.basis = 'new_after_start';
        res.sourceLabel = 'a $0 starting balance (opened after your books start)';
        res.evidence.push({ level: 'customer', text: 'You said this account was opened after ' + sLong + '. New accounts start at $0; the balance builds from your transactions (for a loan, the advance and each payment).' });
        res.dateStatus = 'pass';
        res.dateDetail = 'Opened after your ' + U.fmtDate(S) + ' start, so the starting balance is $0.';
        return res;
      }
      res.blockers.push(id);
      res.dateStatus = 'fail';
      res.dateDetail = 'Only balance is dated ' + U.fmtDate(after.asOf) + ', after your ' + U.fmtDate(S) + ' start.';
      return res;
    }

    const undated = stated.find((m) => !m.asOf);
    const id = 'evidence:' + c.key + ':' + (undated ? 'undated' : 'none');
    raise({
      id,
      area: areaFor(c),
      kind: 'evidence',
      title: undated ? 'The ' + c.name + ' balance has no date' : 'No balance found for ' + displayName(c),
      body: undated
        ? 'The summary shows ' + U.money(undated.valueCents) + ' but not when. On a revolving account it changes with every purchase, so we need the statement that closes on or near ' + cutoffShort + '.'
        : 'We found the account but not a balance we can use.',
      affects: [c.key],
      candidateKey: c.key,
      refs: undated && undated.ref ? [Object.assign({ docId: undated.docId, label: undated.label }, undated.ref)] : [],
      evidence: { what: 'The ' + c.name + ' statement covering ' + cutoffShort, where: c.lender.includes('Deere') ? 'MyFinancial → Multi-Use Account → Statements' : c.lender + ' online account' },
      options: [{ value: 'later', label: 'I’ll upload it later' }],
      pendingValues: ['later'],
    });
    res.blockers.push(id);
    res.dateStatus = 'needs_info';
    res.dateDetail = undated ? 'Balance shown without a date.' : 'No balance found.';
    return res;
  }

  function nextDue(c) {
    const d = (c.lenderDues && c.lenderDues.length ? c.lenderDues : c.schedule.map((s) => s.dueDate)).slice().sort();
    if (!d.length) return 'later';
    return d.length > 1 ? U.fmtDate(d[0]) + ' to ' + U.fmtDate(d[d.length - 1]) : U.fmtDate(d[0]);
  }

  function describeFinding(f) {
    const r = f.row;
    switch (f.kind) {
      case 'principal_component':
        return 'On ' + U.fmtDate(r.date) + ', a ' + U.money(-r.amountCents) + ' payment lowered the principal balance by ' + U.money(-f.observed) + ', but its breakdown says only ' + U.money(-f.principal) + ' went to principal.';
      case 'breakdown_sum':
        return 'On ' + U.fmtDate(r.date) + ', the breakdown adds to ' + U.money(f.observed) + ' but the payment was ' + U.money(f.expected) + '.';
      case 'running_balance':
        return 'On ' + U.fmtDate(r.date) + ', “' + r.description + '” (' + U.money(f.expected, { sign: true }) + ') moved the balance by ' + U.money(f.observed, { sign: true }) + '.';
      case 'due_sum':
        return 'Amount due parts add to ' + U.money(f.observed) + ' vs ' + U.money(f.expected) + ' printed.';
      case 'cross_field':
        return 'Running balance ' + U.money(f.observed) + ' differs from Current Balance ' + U.money(f.expected) + '.';
      default:
        return 'Figures don’t reconcile.';
    }
  }

  function conflictTitle(c, f) {
    if (f.kind === 'principal_component') return c.lender + ': ' + U.fmtDate(f.row.date) + ' payment doesn’t match the balance change (' + U.money(Math.abs(f.diff)) + ')';
    return c.lender + ': figures don’t reconcile (' + U.money(Math.abs(f.diff)) + ')';
  }

  function conflictBody(c, f, alt, affectsOpening, S) {
    let s = describeFinding(f) + ' Both figures come from the lender, so we won’t pick one or ask you to.';
    if (affectsOpening && alt != null) {
      s += ' Your opening balance is ' + U.money(c.opening.valueCents) + ' if the running balance is right, or ' + U.money(alt) + ' if the breakdown is right. An Ambrook specialist will confirm with ' + c.lender + ' before this balance is used.';
    } else if (f.row && f.row.date >= S) {
      s += ' It doesn’t change your opening balance, but it decides how much of that payment is interest expense for ' + f.row.date.slice(0, 4) + '.';
    } else {
      s += ' It doesn’t change your opening balance.';
    }
    return s;
  }

  function lenderMessage(c, f, ws) {
    if (f.kind !== 'principal_component') return null;
    const r = f.row;
    return (
      'Hello,\n\nI’m reviewing the activity statement for account ' + (c.accountNumber || '') + ' (' + ws.business.name + '). ' +
      'On ' + U.fmtDate(r.date, 'long') + ', the ' + U.money(-r.amountCents) + ' payment (' + r.description + ') reduced the principal balance by ' + U.money(-f.observed) +
      ', but the payment breakdown lists ' + U.money(-f.principal) + ' principal, ' + r.breakdown.filter((b) => b.component !== 'principal').map((b) => U.money(-b.amountCents) + ' ' + b.affects.toLowerCase()).join(' and ') +
      '.\n\nCould you confirm which is correct, and send a corrected statement if needed? I also need the principal balance at the close of December 31, 2025.\n\nThank you,\n' + (ws.business.people[0] || '')
    );
  }

  // -------------------------------------------------------------- fixed assets

  function assetGroupOf(row) {
    if (row.section === 'REAL ESTATE & LAND') return /\bLAND\b/.test(row.description) ? 'land' : 'structure';
    if (row.section === 'TRANSPORTATION EQUIPMENT') return 'vehicle';
    return 'equipment';
  }

  function analyzeAssets(doc, ws, S, cutoff, answers, raise, candidates) {
    const x = doc.extraction;
    const rows = x.assets;
    const set = { docId: doc.id, kind: 'depreciation_schedule', taxYear: x.taxYear, periodEnd: x.periodEnd, rows: [], checks: [], footing: [], groups: {}, proposals: [], financedNew: [], status: 'needs_info' };
    const sum = (list, k) => list.reduce((s, r) => s + (r[k] || 0), 0);
    const fields = ['cost', 'sec179', 'basis', 'begAccum', 'curDeduction', 'endAccum'];

    // footing by section against printed subtotals
    for (const st of x.subtotals) {
      const secRows = rows.filter((r) => r.section === st.section);
      for (const f of fields) {
        if (st[f] == null) continue;
        const calc = sum(secRows, f);
        if (calc !== st[f]) set.footing.push({ section: st.section, field: f, printed: st[f], calculated: calc, diff: calc - st[f], ref: st.ref });
      }
    }
    if (x.grandTotal) {
      for (const f of fields) {
        if (x.grandTotal[f] == null) continue;
        const printedSubs = sum(x.subtotals, f);
        if (printedSubs !== x.grandTotal[f]) set.footing.push({ section: 'GRAND TOTAL', field: f, printed: x.grandTotal[f], calculated: printedSubs, diff: printedSubs - x.grandTotal[f], ref: x.grandTotal.ref });
      }
    }
    // each row: beginning + this year = ending; cost - 179 - reduction = basis
    let rowIssues = 0;
    for (const r of rows) {
      const endCalc = (r.begAccum || 0) + (r.curDeduction || 0) + (r.curSec179 || 0);
      const basisCalc = (r.cost || 0) - (r.sec179 || 0) - (r.basisReduction || 0);
      const okEnd = r.endAccum == null || endCalc === r.endAccum;
      const okBasis = r.basis == null || basisCalc === r.basis;
      if (!okEnd || !okBasis) rowIssues++;
      set.rows.push(Object.assign({}, r, { group: assetGroupOf(r), rowOk: okEnd && okBasis }));
    }
    const FIELD_LABEL = { cost: 'cost', sec179: 'Section 179', basis: 'depreciable basis', begAccum: 'beginning accumulated depreciation', curDeduction: 'current-year depreciation', endAccum: 'ending accumulated depreciation' };
    set.checks.push({ id: 'rows', label: 'Each asset adds up', status: rowIssues ? 'fail' : 'pass', detail: rowIssues ? rowIssues + ' rows don’t add up.' : 'All ' + rows.length + ' rows: beginning + this year = ending accumulated depreciation, and cost − Section 179 = basis.' });
    set.checks.push({
      id: 'footing',
      label: 'Section totals match the assets listed',
      status: set.footing.length ? 'fail' : 'pass',
      detail: set.footing.length
        ? (() => {
            const bad = Array.from(new Set(set.footing.map((f) => f.section)));
            const good = x.subtotals.map((st) => st.section).filter((sec) => !bad.includes(sec));
            return listNames(bad.map(titleCase)) + (bad.length === 1 ? ' total differs' : ' totals differ') + ' from the assets listed above (' + set.footing.length + ' figures).' + (good.length ? ' ' + listNames(good.map(titleCase)) + (good.length === 1 ? ' matches.' : ' match.') : '');
          })()
        : 'Every section total matches its rows.',
    });

    const disposed = set.rows.filter((r) => r.disposed);
    const sec179 = set.rows.filter((r) => r.sec179);
    const gapDays = U.daysBetween(x.periodEnd, cutoff);
    set.gapDays = gapDays;
    set.checks.push({
      id: 'date',
      label: 'Right date',
      status: gapDays === 0 ? 'pass' : gapDays > 0 ? 'warn' : 'fail',
      detail: gapDays === 0
        ? 'Schedule ends ' + U.fmtDate(x.periodEnd) + ', the day before your books start.'
        : gapDays > 0
          ? 'Schedule ends ' + U.fmtDate(x.periodEnd) + '. Anything bought, sold, or depreciated in the ' + Math.round(gapDays / 30.4) + ' months before ' + U.fmtDate(S) + ' is not on it yet.'
          : 'Schedule ends after your start date.',
    });
    if (sec179.length) {
      set.checks.push({ id: 'sec179', label: 'Section 179', status: 'info', detail: sec179.map((r) => r.description + ' took ' + U.money(r.sec179, { noCents: true }) + ' of Section 179').join('; ') + '. It is included in accumulated depreciation (draft policy).' });
    }

    // issues
    const blockers = [];
    if (set.footing.length) {
      const id = 'footing:' + doc.id;
      const i = raise({
        id,
        area: 'assets',
        kind: 'conflict',
        owner: 'specialist',
        severity: 'blocking',
        title: 'Depreciation schedule totals don’t match the assets listed',
        body: 'Section totals on your ' + x.taxYear + ' schedule differ from the rows above them (for example, ' + titleCase(set.footing[0].section) + ' ' + FIELD_LABEL[set.footing[0].field] + ' prints ' + U.money(set.footing[0].printed, { noCents: true }) + ' but the assets add to ' + U.money(set.footing[0].calculated, { noCents: true }) + '). It could be a typo or a missing asset. An Ambrook specialist will check with your tax preparer before anything is posted.',
        affects: ['assets:' + doc.id],
        refs: dedupeRefs(set.footing.map((f) => Object.assign({ docId: doc.id, label: titleCase(f.section) + ' total' }, f.ref))),
        footing: set.footing,
        options: [
          { value: 'send_specialist', label: 'Send to Ambrook specialist', who: 'customer' },
          { value: 'use_line_items', label: 'Preparer confirmed: use the listed assets', who: 'specialist', hint: 'Totals were typos; each asset row is correct.' },
          { value: 'request_corrected', label: 'Waiting on corrected schedule', who: 'specialist' },
        ],
        pendingValues: ['send_specialist', 'request_corrected'],
      });
      if (!(i.answer && i.answer.value === 'use_line_items')) blockers.push(id);
    }
    if (disposed.length) {
      const id = 'disposed:' + doc.id;
      const i = raise({
        id,
        area: 'assets',
        kind: 'question',
        title: 'Do you still own ' + listNames(disposed.map((r) => titleCase(r.description))) + '?',
        body: 'Your ' + x.taxYear + ' schedule marks ' + (disposed.length === 1 ? 'it' : 'them') + ' “(D) disposed” but still lists ' + (disposed.length === 1 ? 'it' : 'them') + ' in the totals. If ' + (disposed.length === 1 ? 'it was' : 'they were') + ' sold or scrapped, we leave ' + (disposed.length === 1 ? 'it' : 'them') + ' off your balance sheet.',
        affects: ['assets:' + doc.id],
        refs: disposed.map((r) => Object.assign({ docId: doc.id, label: r.description }, r.ref)),
        options: [
          { value: 'gone', label: 'Sold or gone' },
          { value: 'still_own', label: 'Still own ' + (disposed.length === 1 ? 'it' : 'them') },
          { value: 'unsure', label: 'Not sure' },
        ],
        pendingValues: ['unsure'],
      });
      const a = i.answer && i.answer.value;
      if (a === 'gone') set.rows.forEach((r) => r.disposed && (r.excluded = 'Disposed (you confirmed)'));
      else if (a !== 'still_own') blockers.push(id);
    }

    // financed equipment that isn't on the schedule
    const models = (s) => (String(s || '').toUpperCase().match(/[A-Z]*\d+[A-Z0-9]*/g) || []).filter((t) => t.length >= 3);
    const financed = candidates.filter((c) => c.kind === 'loan' && c.collateralHint);
    const missing = financed.filter((c) => {
      const ms = models(c.collateralHint);
      return ms.length && !rows.some((r) => ms.some((m) => new RegExp('\\b' + m + '\\b').test(r.description.toUpperCase())));
    });
    if (missing.length) {
      const id = 'financed_new:' + doc.id;
      const bookedAfter = x.periodEnd >= cutoff;
      const i = raise({
        id,
        area: 'assets',
        kind: 'question',
        title: plural(missing.length, 'machine') + ' with ' + missing[0].lender + ' loans ' + (missing.length === 1 ? 'isn’t' : 'aren’t') + ' on your ' + x.taxYear + ' schedule',
        body: listNames(missing.map((c) => c.collateralHint)) + ' ' + (missing.length === 1 ? 'has a loan' : 'have loans') + ' but ' + (missing.length === 1 ? 'doesn’t' : 'don’t') + ' appear on your depreciation schedule. If you bought ' + (missing.length === 1 ? 'it' : 'them') + ' after ' + U.fmtDate(x.periodEnd) + ', ' + (bookedAfter ? 'the purchase falls inside your books, so ' + (missing.length === 1 ? 'it starts' : 'each starts') + ' at $0 and gets its value from the purchase transaction.' : 'we need what you paid (the price, not the loan amount) to add ' + (missing.length === 1 ? 'it' : 'them') + ' at cost.'),
        affects: ['assets:' + doc.id].concat(missing.map((c) => c.key)),
        machines: missing.map((c) => ({ key: c.key, name: c.collateralHint, loanCents: c.opening.valueCents != null ? c.opening.valueCents : c.statedDisplay && c.statedDisplay.valueCents })),
        options: [
          { value: 'bought_after', label: 'Bought after ' + U.fmtDate(x.periodEnd, 'short') + ' ' + x.periodEnd.slice(0, 4) },
          { value: 'on_other_schedule', label: 'They’re older, on another schedule' },
          { value: 'unsure', label: 'Ask my accountant' },
        ],
        pendingValues: ['unsure', 'on_other_schedule'],
        bookedAfter,
      });
      const a = i.answer && i.answer.value;
      set.financedNew = missing.map((c) => ({ key: c.key, name: c.collateralHint, lender: c.lender, loanCents: c.opening.valueCents != null ? c.opening.valueCents : c.statedDisplay && c.statedDisplay.valueCents, priceCents: null }));
      if (a === 'bought_after' && !bookedAfter) {
        const prices = (answers['prices:' + doc.id] && answers['prices:' + doc.id].value) || {};
        set.financedNew.forEach((m) => (m.priceCents = prices[m.key] != null ? prices[m.key] : null));
        const pid = 'prices:' + doc.id;
        const filled = set.financedNew.filter((m) => m.priceCents != null).length;
        const pi = raise({
          id: pid,
          area: 'assets',
          kind: 'input',
          title: 'What did you pay for ' + (missing.length === 1 ? 'it' : 'each machine') + '?',
          body: 'Enter the purchase price from the bill of sale or dealer invoice (before trade-in credit is fine; we’ll note it). The loan balance isn’t the price, since down payments and trade-ins aren’t in it.',
          affects: ['assets:' + doc.id],
          machines: set.financedNew,
          options: [],
        });
        pi.status = filled === set.financedNew.length ? 'resolved' : 'open';
        pi.progress = filled + ' of ' + set.financedNew.length;
      } else if (a === 'bought_after' && bookedAfter) {
        // Help center: an asset bought after the Starting Date gets a $0 starting balance; the purchase is a transaction.
        set.financedNew.forEach((m) => {
          m.priceCents = 0;
          m.afterStart = true;
        });
        set.financedNote = 'Bought after your books start: each machine gets a $0 starting balance, and the purchase is recorded as a transaction (asset adjustment, or a loan-funded purchase).';
      }
    }

    // other changes during the gap
    if (gapDays > 0) {
      const id = 'asset_changes:' + doc.id;
      const i = raise({
        id,
        area: 'assets',
        kind: 'question',
        title: 'Anything else bought or sold in ' + (x.taxYear + 1) + '?',
        body: 'Besides anything above, did you buy or sell land, buildings, vehicles, or equipment between ' + U.fmtDate(U.addDays(x.periodEnd, 1)) + ' and ' + U.fmtDate(cutoff) + '? These won’t be on your schedule until your ' + (x.taxYear + 1) + ' return is done.',
        affects: ['assets:' + doc.id],
        options: [
          { value: 'none', label: 'Nothing else' },
          { value: 'some', label: 'Yes, I’ll list them' },
        ],
        pendingValues: ['some'],
      });
      set.accumNote = 'Accumulated depreciation is through ' + U.fmtDate(x.periodEnd) + '. Your accountant’s ' + (x.taxYear + 1) + ' depreciation (about ' + U.money(sum(rows.filter((r) => !r.disposed), 'curDeduction'), { noCents: true }) + ' if similar to ' + x.taxYear + ') gets added when your ' + (x.taxYear + 1) + ' return is filed.';
      if (!i.answer) blockers.push(id);
    }
    set.blockers = blockers;

    // proposals by Ambrook asset type
    const active = set.rows.filter((r) => !r.excluded);
    for (const g of Object.keys(ASSET_GROUPS)) {
      const gr = active.filter((r) => r.group === g);
      if (!gr.length) continue;
      set.groups[g] = { rows: gr, costCents: sum(gr, 'cost'), accumCents: sum(gr, 'endAccum') + (POLICY.accumulatedDepreciationIncludesSection179 ? sum(gr, 'sec179') : 0) };
    }
    set.accumCents = Object.values(set.groups).reduce((s, g) => s + g.accumCents, 0);
    set.costCents = Object.values(set.groups).reduce((s, g) => s + g.costCents, 0);
    set.status = blockers.length ? (blockers.some((b) => b.startsWith('footing:')) ? 'with_specialist' : 'needs_info') : 'ready';
    return set;
  }

  function analyzeValuation(doc, S, cutoff, raise) {
    const x = doc.extraction;
    const set = { docId: doc.id, kind: 'property_tax_valuation', years: x.valuationYears, checks: [], overlaps: [], uncertain: [], nonAsset: [], status: 'reference_only' };
    const norm = (s) => String(s).toUpperCase().replace(/^'\d\d\s+/, '').replace(/[^A-Z0-9]+/g, ' ').replace(/\bAIR SEEDER\b/, 'AIR SEEDER').trim();
    const ys = x.valuationYears;
    for (let i = 0; i < ys.length - 1; i++) {
      const later = ys[i + 1];
      for (const add of ys[i].handwrittenAdditions.filter((a) => a.amountCents != null)) {
        const hit = later.items.find((it) => it.adjBasisCents === add.amountCents || tokensOverlap(norm(it.description), norm(add.description)));
        if (hit) set.overlaps.push({ add, year: ys[i].taxYear, item: hit, laterYear: later.taxYear });
      }
    }
    ys.forEach((y) => y.handwrittenAdditions.forEach((a) => {
      if (a.uncertain) set.uncertain.push(Object.assign({ year: y.taxYear }, a));
      if (a.nonAsset) set.nonAsset.push(Object.assign({ year: y.taxYear }, a));
    }));
    set.checks.push({ id: 'doctype', label: 'Document type', status: 'warn', detail: 'County property-tax valuation, not a depreciation schedule. “Tax Value” is the county’s assessment and “Adj Basis” may not be your book cost. Useful as an equipment checklist, not for balances.' });
    set.checks.push({ id: 'overlap', label: 'Repeated across years', status: set.overlaps.length ? 'warn' : 'pass', detail: set.overlaps.length ? set.overlaps.length + ' items handwritten as additions in ' + ys[0].taxYear + ' appear in the ' + ys[ys.length - 1].taxYear + ' list. Counting both would double them.' : 'No overlap.' });
    set.checks.push({ id: 'uncertain', label: 'Handwritten notes', status: set.uncertain.length ? 'warn' : 'pass', detail: (set.uncertain.length ? set.uncertain.map((u) => u.description).join(', ') + ' are marked with “?”. ' : '') + (set.nonAsset.length ? set.nonAsset.map((u) => '“' + u.description + '”').join(' and ') + ' are notes, not assets.' : '') });
    return set;
  }

  function tokensOverlap(a, b) {
    const ta = a.split(' ').filter((t) => t.length > 2);
    const tb = new Set(b.split(' ').filter((t) => t.length > 2));
    const hits = ta.filter((t) => tb.has(t)).length;
    return hits >= 2;
  }

  function discoverFromBank(a, docId) {
    const out = [];
    const all = (a.deposits || []).map((t) => Object.assign({ dir: 'in' }, t)).concat((a.debits || []).map((t) => Object.assign({ dir: 'out' }, t)));
    const rules = [
      { re: /LOC ADVANCE|LINE OF CREDIT/i, kind: 'line_of_credit', label: 'Line of credit', why: 'Deposits labeled “LOC Advance” mean a line of credit is funding this account.' },
      { re: /CREDIT CRD|CARD PYMT|CREDIT CARD/i, kind: 'credit_card', label: 'Credit card', why: 'A payment to a credit card suggests a card that should be on the balance sheet.' },
      { re: /To \*(\d{4})/i, kind: 'other_account', label: 'Another account', why: 'Transfers to an account ending in a different number.' },
      { re: /MACHINERY|IMPLEMENT|EQUIPMENT|TRACTOR/i, kind: 'equipment', label: 'Equipment dealer', why: 'Payments to an equipment dealer could be a purchase or dealer financing.' },
      { re: /FSA|CCC/i, kind: 'fsa', label: 'FSA / CCC', why: 'Farm Service Agency activity; check for FSA loans.' },
      { re: /LOAN PMT|LOAN PAYMENT/i, kind: 'loan', label: 'Loan payment', why: 'Loan payments from this account.' },
    ];
    for (const r of rules) {
      const hits = all.filter((t) => r.re.test(t.description));
      if (!hits.length) continue;
      const m = r.kind === 'other_account' ? hits[0].description.match(r.re) : null;
      out.push({
        kind: r.kind,
        label: r.label + (m ? ' ending ' + m[1] : ''),
        why: r.why,
        count: hits.length,
        totalCents: hits.reduce((s, t) => s + t.amountCents, 0),
        descriptions: hits.map((t) => t.description),
        docId,
        refs: hits.filter((t) => t.ref).map((t) => Object.assign({ docId, label: U.fmtDate(t.date) + ' ' + t.description.slice(0, 40) }, t.ref)),
      });
    }
    return out;
  }

  // ---------------------------------------------------------------- proposals

  function buildProposals(out, ws, S, accounts, answers, issues) {
    const P = [];
    for (const c of out.candidates) {
      const k = c.ambrook;
      const match = c.match;
      const account = {
        name: match && c.kind === 'bank' ? match.account.name : c.displayName,
        group: k.group,
        type: k.type,
        section: k.section,
        term: k.term,
        lender: c.lender,
        last4: c.last4,
        startingBalanceCents: c.opening.valueCents,
        startingDate: S,
        sheet: k.sheet,
        direction: k.group === 'liability' ? 'Credit' : 'Debit',
        stopSync: !!(match && match.account.connection && k.group === 'liability'),
      };
      const p = {
        id: 'acct:' + c.key,
        area: areaFor(c),
        candidateKey: c.key,
        action: match ? 'update' : 'create',
        target: match ? match.account : null,
        account,
        basis: c.opening.basis,
        evidence: c.opening.evidence,
        sourceRefs: c.opening.sourceRefs,
        docIds: c.docIds,
        status: c.opening.status === 'supported' ? 'ready' : c.opening.status === 'blocked' ? 'blocked' : 'needs_info',
        blockers: c.opening.blockers.slice(),
        evidenceLevel: evidenceLevel(c.opening),
        notes: [],
      };
      if (match) p.notes.push('Applied as an edit to Starting Balance in the account’s Details (with this evidence attached), not as an Adjust Balance entry.');
      if (match && match.account.connection && k.group === 'liability') p.notes.push('Stop Sync on the connection (keeps its history). Loan connections don’t send payments, so the balance would go stale again.');
      finishProposal(p, accounts, ws);
      P.push(p);
    }

    for (const set of out.assetSets.filter((s) => s.kind === 'depreciation_schedule')) {
      for (const [g, grp] of Object.entries(set.groups)) {
        const meta = ASSET_GROUPS[g];
        const p = {
          id: 'asset:' + set.docId + ':' + g,
          area: 'assets',
          action: 'create',
          account: { name: meta.name, group: 'asset', type: meta.type, section: 'Fixed Assets', sheet: 'long_term_assets', term: 'long_term', startingBalanceCents: grp.costCents, startingDate: S, direction: 'Debit', assetCount: grp.rows.length },
          basis: 'schedule_cost',
          evidence: [{ level: 'document', text: grp.rows.length + ' asset' + (grp.rows.length === 1 ? '' : 's') + ' at cost from your ' + set.taxYear + ' depreciation schedule.' }],
          sourceRefs: grp.rows.slice(0, 12).map((r) => Object.assign({ docId: set.docId, label: '#' + r.assetNo + ' ' + r.description }, r.ref)),
          docIds: [set.docId],
          status: set.blockers.length ? (set.status === 'with_specialist' ? 'blocked' : 'needs_info') : 'ready',
          blockers: set.blockers.slice(),
          evidenceLevel: 'document',
          assetRows: grp.rows,
          notes: [],
        };
        finishProposal(p, accounts, ws);
        P.push(p);
      }
      if (set.accumCents) {
        const p = {
          id: 'asset:' + set.docId + ':accum',
          area: 'assets',
          action: 'create',
          account: { name: 'Accumulated depreciation', group: 'asset', type: 'Accumulated Depreciation', section: 'Fixed Assets', sheet: 'long_term_assets', term: 'long_term', startingBalanceCents: -set.accumCents, startingDate: S, direction: 'Credit' },
          basis: 'schedule_accumulated',
          evidence: [{ level: 'document', text: 'Ending accumulated depreciation' + (POLICY.accumulatedDepreciationIncludesSection179 ? ' plus Section 179' : '') + ' through ' + U.fmtDate(set.periodEnd) + ' for the assets above.' }].concat(set.accumNote ? [{ level: 'note', text: set.accumNote }] : []),
          sourceRefs: [],
          docIds: [set.docId],
          status: set.blockers.length ? (set.status === 'with_specialist' ? 'blocked' : 'needs_info') : 'ready',
          blockers: set.blockers.slice(),
          evidenceLevel: 'document',
          notes: set.accumNote ? [set.accumNote] : [],
        };
        finishProposal(p, accounts, ws);
        P.push(p);
      }
      for (const m of set.financedNew || []) {
        if (m.priceCents == null) continue;
        const p = {
          id: 'asset:new:' + m.key,
          area: 'assets',
          action: 'create',
          account: { name: m.name, group: 'asset', type: 'Equipment', section: 'Fixed Assets', sheet: 'long_term_assets', term: 'long_term', startingBalanceCents: m.priceCents, startingDate: S, direction: 'Debit' },
          basis: m.afterStart ? 'new_after_start' : 'customer_provided',
          evidence: m.afterStart
            ? [{ level: 'customer', text: 'You said this was bought after ' + U.fmtDate(S, 'long') + '. New assets start at $0; record the purchase as a transaction (financed with ' + m.lender + ').' }, { level: 'note', text: 'Your accountant adds it to the ' + S.slice(0, 4) + ' depreciation schedule.' }]
            : [{ level: 'customer', text: 'Purchase price you entered. Bought after ' + U.fmtDate(set.periodEnd) + '; financed with ' + m.lender + ' (loan balance ' + U.money(m.loanCents) + ').' }, { level: 'note', text: 'Your accountant adds it to the ' + (set.taxYear + 1) + ' depreciation schedule.' }],
          sourceRefs: [],
          docIds: [set.docId],
          status: 'ready',
          blockers: [],
          evidenceLevel: 'customer',
          notes: [],
        };
        finishProposal(p, accounts, ws);
        P.push(p);
      }
    }
    out.proposals = P;
  }

  function evidenceLevel(o) {
    if (o.status !== 'supported') return 'none';
    if (o.basis === 'specialist_adjusted' || o.reviewedBy === 'specialist') return 'specialist';
    if (o.synthetic || o.evidence.some((e) => e.level === 'synthetic')) return 'synthetic';
    if (o.basis === 'stated' || o.basis === 'history') return 'lender';
    if (o.basis === 'derived_pre_first') return 'derived';
    return 'customer';
  }

  function finishProposal(p, accounts, ws) {
    const a = p.account;
    p.version = U.hash({ id: p.id, name: a.name, type: a.type, bal: a.startingBalanceCents, date: a.startingDate, basis: p.basis, level: p.evidenceLevel });
    const applied = accounts.find((acc) => acc.source && acc.source.proposalId === p.id);
    if (applied) {
      p.applied = { accountId: applied.id, version: applied.source.version, at: applied.source.appliedAt, applyId: applied.source.applyId };
      const same = applied.startingBalanceCents === a.startingBalanceCents && applied.startingDate === a.startingDate && applied.name === a.name;
      if (applied.source.version === p.version || (same && p.status === 'ready')) {
        p.status = 'applied';
      } else if (p.status === 'ready') {
        p.action = 'update';
        p.target = applied;
        p.changedSinceApply = true;
      }
    }
    if (p.target && p.status !== 'applied') {
      p.before = { name: p.target.name, startingBalanceCents: p.target.startingBalanceCents, startingDate: p.target.startingDate, connected: !!(p.target.connection && p.target.connection.status === 'connected') };
      p.deltaCents = a.startingBalanceCents != null ? a.startingBalanceCents - p.target.startingBalanceCents : null;
    }
    const appr = (ws.approvals || {})[p.id];
    p.approval = appr || null;
    p.approved = !!(appr && appr.version === p.version && p.status === 'ready');
    p.approvalStale = !!(appr && appr.version !== p.version && p.status !== 'applied');
  }

  // --------------------------------------------------------------- summaries

  function summarizeAreas(out, ws) {
    const byArea = (a) => out.proposals.filter((p) => p.area === a);
    const openIssues = (a) => out.issues.filter((i) => i.area === a && i.status !== 'resolved');
    const docsFor = (types) => out.docs.filter((d) => d.included && types.includes(d.docType));
    function status(props, iss, assessed) {
      if (!assessed) return 'not_started';
      const needsYou = iss.filter((i) => i.owner === 'customer' && i.status === 'open' && i.severity !== 'info');
      const withSpecialist = iss.filter((i) => i.owner !== 'customer' && i.severity === 'blocking');
      if (needsYou.length) return 'needs_you';
      if (props.some((p) => p.status === 'ready')) return 'ready_for_review';
      if (withSpecialist.length) return 'with_specialist';
      if (props.some((p) => p.status === 'needs_info')) return 'needs_you';
      if (props.length && props.every((p) => p.status === 'applied')) return 'applied';
      return props.length ? 'in_progress' : 'assessed';
    }
    const loans = byArea('loans');
    const assets = byArea('assets');
    const bank = byArea('bank');
    const loanDocs = docsFor(['lender_portal_summary', 'loan_activity_statement', 'loan_statement', 'revolving_statement']);
    const assetDocs = docsFor(['depreciation_schedule', 'property_tax_valuation']);
    const otherAnswered = out.checklist.filter((c) => c.answer).length;
    return {
      bank: { status: status(bank, openIssues('bank'), true), proposals: bank, issues: openIssues('bank'), docs: docsFor(['bank_statement']) },
      loans: { status: status(loans, openIssues('loans'), loanDocs.length > 0), proposals: loans, issues: openIssues('loans'), docs: loanDocs },
      assets: { status: status(assets, openIssues('assets'), assetDocs.length > 0), proposals: assets, issues: openIssues('assets'), docs: assetDocs },
      other: { status: otherAnswered === 0 ? 'not_started' : otherAnswered < out.checklist.length ? 'in_progress' : out.checklist.some((c) => c.answer === 'yes' || c.answer === 'unsure') ? 'needs_you' : 'assessed', answered: otherAnswered, total: out.checklist.length, proposals: [], issues: [] },
    };
  }

  function titleCase(s) {
    return String(s || '').toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\bJd\b/g, 'JD').replace(/\bAnd\b/g, 'and');
  }
  function listNames(arr) {
    if (arr.length <= 1) return arr.join('');
    if (arr.length === 2) return arr[0] + ' and ' + arr[1];
    return arr.slice(0, -1).join(', ') + ', and ' + arr[arr.length - 1];
  }
  function plural(n, w) {
    return n + ' ' + w + (n === 1 ? '' : 's');
  }
  function dedupeRefs(refs) {
    const seen = new Set();
    return refs.filter((r) => {
      const k = r.docId + ':' + r.page + ':' + (r.bbox || []).join(',');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  const Engine = { evaluate, POLICY, FIELD_INFO, KINDS, SHEET_SECTIONS, ASSET_GROUPS, historyBalanceAt, historyFindings, nameMatches, matchesBusiness, titleCase, describeFinding };
  root.Engine = Engine;
  if (typeof module !== 'undefined') module.exports = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
