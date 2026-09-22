/*
 * Agent orchestration: the steps the assistant takes for each document, logged so a reviewer
 * can see them (Inspector), plus the live extraction path that sends a new PDF to Claude.
 *
 * The model's job is narrow on purpose: classify the document and report what is printed on
 * it, with page and quote for every value. Deciding what a balance means for the start date,
 * checking the math, asking questions, and proposing changes all happen in js/engine.js.
 */
(function (root) {
  'use strict';
  const U = root.U;

  const DEFAULT_MODEL = 'claude-opus-5';
  const SDK_SRC = 'vendor/anthropic-sdk-0.128.0.iife.js';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ------------------------------------------------------------ processing

  async function process(app, ids, opts) {
    const o = opts || {};
    const delay = o.fast ? 0 : 170;
    const st = app.state;
    st.ui.processing = true;
    app.refresh();
    for (const id of ids) {
      const d = st.ws.documents.find((x) => x.id === id);
      if (!d) continue;
      if (d.status === 'needs_key') continue;
      const meta = app.docMeta(id);
      d.status = 'reading';
      app.log('read_document', 'Read ' + meta.filename + ' (' + (meta.pageCount || '?') + ' page' + (meta.pageCount === 1 ? '' : 's') + ')', { file: meta.filename }, { pages: meta.pageCount, source: meta.synthetic ? 'synthetic fixture' : meta.live ? 'uploaded PDF' : 'sample PDF' });
      app.refresh();
      await sleep(delay);

      if (meta.live && !meta.extraction) {
        d.status = 'extracting';
        app.refresh();
        const t0 = Date.now();
        try {
          const x = await extractLive(meta, st.settings);
          meta.extraction = x;
          meta.pageCount = (x.pages && x.pages.supplied.length) || null;
          app.log('extract_facts', 'Claude read ' + meta.filename + ': ' + x.docTypeLabel + ', ' + (x.accounts || []).length + ' account(s)', { model: st.settings.model || DEFAULT_MODEL, file: meta.filename }, { docType: x.docType, accounts: (x.accounts || []).map((a) => a.name.value), seconds: Math.round((Date.now() - t0) / 100) / 10 });
        } catch (err) {
          d.status = 'error';
          d.error = err.message;
          app.log('extract_facts', 'Couldn’t read ' + meta.filename + ': ' + err.message, { file: meta.filename }, { error: err.message });
          app.refresh();
          continue;
        }
      }

      const x = meta.extraction;
      d.status = 'extracting';
      app.log('classify_document', x.docTypeLabel + (x.issuer ? ' from ' + x.issuer.value : ''), { file: meta.filename }, { docType: x.docType });
      app.refresh();
      await sleep(delay);

      const parties = x.parties || [];
      const match = parties.find((p) => Engine.matchesBusiness(p.name, app.state.business));
      app.log(
        'identify_business',
        match ? 'Addressed to ' + match.name + '. Matches this business.' : parties.length ? 'Addressed to ' + parties[0].name + '. Not ' + app.state.business.name + ', so it is set aside.' : 'No customer name on the document. Will ask before using it.',
        { parties: parties.map((p) => p.name), business: app.state.business.name },
        { result: match ? 'match' : parties.length ? 'mismatch' : 'unknown' }
      );
      await sleep(delay);

      const counts = factCounts(x);
      app.log('extract_facts', 'Found ' + [counts.accounts && U.plural(counts.accounts, 'account'), counts.amounts && U.plural(counts.amounts, 'labeled amount'), counts.rows && U.plural(counts.rows, 'history row'), counts.assets && U.plural(counts.assets, 'asset')].filter(Boolean).join(', ') + (counts.located ? ', each with its page location' : ''), { mode: meta.live ? 'live (Claude)' : meta.synthetic ? 'synthetic fixture' : 'cached extraction' }, counts);
      d.status = 'checking';
      app.refresh();
      await sleep(delay);

      d.status = 'processed';
      const ev = app.evaluate();
      const r = ev.docs.find((z) => z.id === id);
      const cands = ev.candidates.filter((c) => c.docIds.includes(id));
      if (r && r.included) {
        const findings = cands.reduce((s, c) => s + c.findings.length, 0);
        const set = ev.assetSets.find((s) => s.docId === id);
        const rowsChecked = cands.reduce((s, c) => s + c.checks.filter((k) => k.id === 'consistency').length, 0);
        const summary = set
          ? (set.footing ? set.footing.length + ' totals don’t foot' : set.overlaps ? set.overlaps.length + ' items repeat across years' : 'checked') + (set.rows ? ', ' + set.rows.filter((z) => z.disposed).length + ' disposed' : '')
          : cands.map((c) => c.displayName + ': ' + c.opening.dateDetail).slice(0, 2).join(' ') + (cands.length > 2 ? ' (+' + (cands.length - 2) + ' more)' : '') + (findings ? ' ' + findings + ' figure(s) don’t reconcile.' : '');
        app.log('run_checks', summary, { checks: ['identity', 'date', 'meaning', 'consistency', 'duplicate'], accounts: cands.length || undefined }, { findings, rowsChecked: rowsChecked || undefined });
        const matches = cands.filter((c) => c.match && !c.match.appliedFromSetup);
        if (cands.length) {
          app.log('lookup_existing_accounts', matches.length ? matches.map((c) => c.displayName + ' matches “' + c.match.account.name + '”').join('; ') : 'No existing Ambrook accounts match.', { lenders: Array.from(new Set(cands.map((c) => c.lender))) }, { matches: matches.map((c) => c.match.account.id) });
        }
      }
      app.refresh();
      await sleep(delay);
    }
    st.ui.processing = false;
    const ev = app.evaluate();
    const c = app.counts(ev);
    app.log('plan_next_steps', [c.ready && c.ready + ' change(s) ready to review', c.needsYou && c.needsYou + ' question(s) for you', c.specialist && c.specialist + ' item(s) for a specialist'].filter(Boolean).join(', ') || 'Nothing new.', null, { ready: c.ready, needsYou: c.needsYou, specialist: c.specialist });
    app.refresh();
  }

  function factCounts(x) {
    let amounts = 0;
    let rows = 0;
    let located = 0;
    let total = 0;
    (x.accounts || []).forEach((a) => {
      amounts += (a.amounts || []).length;
      rows += a.history ? a.history.rows.length : 0;
      (a.amounts || []).forEach((m) => {
        total++;
        if (m.ref) located++;
      });
    });
    const assets = (x.assets || []).length + (x.valuationYears ? x.valuationYears.reduce((s, y) => s + y.items.length, 0) : 0);
    return { accounts: (x.accounts || []).length, amounts, rows, assets, located: total > 0 && located === total };
  }

  // --------------------------------------------------------- live extraction

  const MONEY_FIELDS = ['principal_balance', 'current_balance', 'balance', 'ending_balance', 'beginning_balance', 'payoff_amount', 'amount_due', 'principal_due', 'interest_due', 'fees_due', 'past_due', 'accrued_interest', 'original_amount', 'per_diem', 'ytd_interest_paid', 'previous_principal_balance', 'minimum_payment', 'other'];
  const nullable = (t, extra) => Object.assign({ anyOf: [{ type: t }, { type: 'null' }] }, extra || {});
  const obj = (props) => ({ type: 'object', additionalProperties: false, required: Object.keys(props), properties: props });
  const SCHEMA = obj({
    docType: { type: 'string', enum: ['loan_statement', 'loan_activity_statement', 'lender_portal_summary', 'revolving_statement', 'bank_statement', 'depreciation_schedule', 'property_tax_valuation', 'balance_sheet', 'other'] },
    docTypeLabel: { type: 'string', description: 'Short plain-English description, e.g. "Equipment loan statement"' },
    issuer: { type: 'string' },
    parties: { type: 'array', items: obj({ name: { type: 'string' }, role: { type: 'string' }, page: { type: 'integer' }, quote: { type: 'string' } }) },
    documentDate: nullable('string', { description: 'Statement or print date as YYYY-MM-DD, or null if none printed' }),
    pagesSupplied: { type: 'integer' },
    pagesDeclaredTotal: nullable('integer', { description: 'Total pages if the document says "page X of N", else null' }),
    notes: { type: 'array', items: { type: 'string' }, description: 'Anything unusual: missing pages, handwriting, conflicting figures, no customer name' },
    accounts: {
      type: 'array',
      items: obj({
        lender: { type: 'string' },
        name: { type: 'string', description: 'Account name or collateral as printed, e.g. "John Deere S670 Combine"' },
        accountNumber: { type: 'string' },
        productHint: { type: 'string', enum: ['installment_loan', 'line_of_credit', 'revolving', 'deposit'] },
        collateral: nullable('string'),
        amounts: {
          type: 'array',
          items: obj({
            field: { type: 'string', enum: MONEY_FIELDS },
            label: { type: 'string', description: 'Label exactly as printed' },
            amount: { type: 'string', description: 'Amount exactly as printed, e.g. "$1,234.56" or "(1,234.56)"' },
            asOf: nullable('string', { description: 'YYYY-MM-DD the amount is stated as of, only if printed on the document; null otherwise' }),
            dueDate: nullable('string', { description: 'YYYY-MM-DD if this is an amount due' }),
            page: { type: 'integer' },
            quote: { type: 'string', description: 'The printed text around the value' },
          }),
        },
        scheduledPayments: { type: 'array', items: obj({ dueDate: { type: 'string' }, amount: { type: 'string' }, principalPortion: nullable('string'), page: { type: 'integer' }, quote: { type: 'string' } }) },
        history: {
          anyOf: [
            { type: 'null' },
            obj({
              coverageStart: nullable('string'),
              coverageEnd: nullable('string'),
              rows: {
                type: 'array',
                items: obj({
                  date: { type: 'string' },
                  description: { type: 'string' },
                  amount: nullable('string', { description: 'Signed as printed; null for non-money rows such as rate changes' }),
                  runningBalance: { type: 'string' },
                  page: { type: 'integer' },
                  breakdown: { type: 'array', items: obj({ component: { type: 'string', enum: ['principal', 'interest', 'late_charge', 'fee', 'other'] }, label: { type: 'string' }, amount: { type: 'string' } }) },
                }),
              },
            }),
          ],
        },
      }),
    },
  });

  const SYSTEM =
    'You read farm financial documents so an accounting product can set up a balance sheet. ' +
    'Report only what is printed. Do not calculate, infer, or reconcile balances; a separate rules engine does that. ' +
    'Label each money amount with the field that matches what the lender or bank calls it: a principal balance is not a payoff amount, and neither is an amount due. ' +
    'If a balance has no printed date, set asOf to null. Dates are YYYY-MM-DD. Keep amounts exactly as printed. ' +
    'For every amount and party, give the page number and a short quote of the printed text around it. ' +
    'If there is no customer name on the document, return an empty parties list. Put anything unusual in notes.';

  let sdkPromise = null;
  function loadSdk() {
    if (root.AnthropicSDK) return Promise.resolve(root.AnthropicSDK);
    if (!sdkPromise) {
      sdkPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = SDK_SRC;
        s.onload = () => (root.AnthropicSDK ? resolve(root.AnthropicSDK) : reject(new Error('SDK did not load')));
        s.onerror = () => reject(new Error('Could not load ' + SDK_SRC));
        document.head.appendChild(s);
      });
    }
    return sdkPromise;
  }

  async function extractLive(meta, settings) {
    if (!settings.apiKey) throw new Error('Add an Anthropic API key in Settings to read new PDFs.');
    if (!meta.base64) throw new Error('The PDF is no longer in memory. Upload it again.');
    const SDK = await loadSdk();
    const Anthropic = SDK.default || SDK.Anthropic;
    const client = new Anthropic({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });
    let msg;
    try {
      const stream = client.beta.messages.stream({
        model: settings.model || DEFAULT_MODEL,
        max_tokens: 64000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        output_config: { format: { type: 'json_schema', schema: SCHEMA } },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: meta.base64 } },
              { type: 'text', text: 'Extract this document (' + meta.filename + ') into the schema.' },
            ],
          },
        ],
      });
      msg = await stream.finalMessage();
    } catch (err) {
      const is = (C) => typeof C === 'function' && err instanceof C;
      if (is(Anthropic.AuthenticationError)) throw new Error('The API key was rejected.');
      if (is(Anthropic.RateLimitError)) throw new Error('Rate limited. Try again in a minute.');
      if (is(Anthropic.BadRequestError)) throw new Error('Request rejected: ' + err.message);
      if (is(Anthropic.APIConnectionError)) throw new Error('Couldn\u2019t reach the Anthropic API from this browser.');
      if (is(Anthropic.APIError)) throw new Error('API error ' + err.status + ': ' + err.message);
      throw err;
    }
    if (msg.stop_reason === 'refusal') throw new Error('The model declined to read this document.');
    if (msg.stop_reason === 'max_tokens') throw new Error('The document was too long to extract in one pass.');
    const text = (msg.content || []).find((b) => b.type === 'text');
    if (!text) throw new Error('No extraction returned.');
    return normalize(JSON.parse(text.text), meta);
  }

  // Convert the model's output to the same extraction contract the sample fixtures use.
  function normalize(raw, meta) {
    const q = (page, quote) => ({ page, quote });
    const money = (s) => U.parseMoney(s);
    const accounts = (raw.accounts || []).map((a) => {
      const digits = String(a.accountNumber || '').replace(/\D/g, '');
      const key = String(a.lender || 'acct').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '_' + (digits || U.hash(a.name).slice(0, 6));
      const amounts = (a.amounts || [])
        .filter((m) => money(m.amount) != null)
        .map((m) => ({ field: m.field, label: m.label, valueCents: money(m.amount), asOf: m.asOf || null, dueDate: m.dueDate || undefined, dateSource: m.asOf ? 'printed' : 'none_printed', ref: q(m.page, m.quote) }));
      const schedule = (a.scheduledPayments || []).map((s) => ({ field: 'next_payment', label: 'Payment due', dueDate: s.dueDate, amountCents: money(s.amount), principalCents: s.principalPortion ? money(s.principalPortion) : undefined, ref: q(s.page, s.quote) }));
      let history = null;
      if (a.history && a.history.rows && a.history.rows.length) {
        history = {
          coverageStart: a.history.coverageStart,
          coverageEnd: a.history.coverageEnd || a.history.rows[a.history.rows.length - 1].date,
          rows: a.history.rows.map((r) => ({
            date: r.date,
            description: r.description,
            amountKind: r.amount == null || /%/.test(r.amount) ? 'rate' : 'money',
            amountCents: r.amount == null || /%/.test(r.amount) ? null : money(r.amount),
            balanceCents: money(r.runningBalance),
            ref: q(r.page, r.date + ' ' + r.description),
            breakdown: (r.breakdown || []).map((b) => ({ label: b.label, component: b.component, affects: b.label, amountCents: money(b.amount) })),
          })),
        };
      }
      return { key, lender: a.lender, name: { value: a.name, ref: null }, accountNumber: { value: a.accountNumber, ref: null }, productHint: a.productHint, collateralHint: a.collateral, amounts, schedule, history };
    });
    return {
      extractor: 'live: Claude (' + (App.state.settings.model || DEFAULT_MODEL) + ') structured output',
      docType: raw.docType,
      docTypeLabel: raw.docTypeLabel,
      issuer: { value: raw.issuer, ref: null },
      parties: (raw.parties || []).map((p) => ({ name: p.name, role: p.role, ref: q(p.page, p.quote) })),
      documentDate: raw.documentDate,
      notes: (raw.notes || []).concat(raw.docType === 'depreciation_schedule' ? ['Asset rows from new depreciation schedules are not extracted in the live path yet.'] : []),
      pages: { supplied: Array.from({ length: raw.pagesSupplied || 1 }, (_, i) => i + 1), declaredTotal: raw.pagesDeclaredTotal },
      accounts,
    };
  }

  async function sha256Hex(buf) {
    if (root.crypto && root.crypto.subtle) {
      const h = await root.crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return null;
  }

  function toBase64(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  root.Agent = { process, extractLive, normalize, sha256Hex, toBase64, SCHEMA, SYSTEM, DEFAULT_MODEL };
})(typeof window !== 'undefined' ? window : globalThis);
