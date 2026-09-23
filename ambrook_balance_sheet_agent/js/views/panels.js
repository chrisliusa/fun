/* Slide-over panels: add documents, document viewer, proposed account, issue, account detail,
   and the reviewer inspector. */
(function (root) {
  'use strict';
  const U = root.U;
  const esc = U.esc;
  const V = root.V;

  function head(title, sub, right) {
    return (
      '<div class="panel-head"><button class="panel-back" data-act="close-panel" aria-label="Close">' + icon('arrow-left', 22) + '</button>' +
      '<div style="flex:1;min-width:0"><h2 class="panel-title">' + title + '</h2>' + (sub ? '<div class="panel-sub">' + sub + '</div>' : '') + '</div>' + (right || '') + '</div>'
    );
  }

  V.panel = function (st, ev) {
    const p = st.ui.panel;
    if (!p) return '';
    let html = '';
    let wide = false;
    if (p.type === 'add') html = addPanel(st, ev);
    else if (p.type === 'doc') {
      html = docPanel(st, ev, p);
      wide = true;
    } else if (p.type === 'proposal') html = proposalPanel(st, ev, p.id);
    else if (p.type === 'issue') html = issuePanel(st, ev, p.id);
    else if (p.type === 'account') html = accountPanel(st, ev, p.id);
    return '<div class="overlay" data-act="close-panel"></div><section class="panel' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + html + '</section>';
  };

  // ------------------------------------------------------------- add docs

  function addPanel(st, ev) {
    const added = new Set(st.ws.documents.map((d) => d.id));
    const samples = Object.values(root.SAMPLE_EXTRACTIONS);
    const selected = st.ui.addSelection || samples.filter((s) => !added.has(s.id)).map((s) => s.id);
    const fu = Object.values(root.SCENARIO.followUps);
    const live = !!st.settings.apiKey;
    return (
      head('Add documents', 'Loan and line of credit statements, depreciation schedules, bank statements.', '<button class="btn btn-primary" data-act="add-selected"' + (selected.filter((id) => !added.has(id)).length ? '' : ' disabled') + '>Add ' + selected.filter((id) => !added.has(id)).length + ' selected</button>') +
      '<div class="panel-body stack-lg">' +
      '<div class="dropzone" data-drop="1"><div>' + icon('upload', 24, 'muted') + '</div><div class="big">Drop PDFs here</div><div class="small muted">' +
      (live ? 'Claude will read new PDFs (' + esc(st.settings.model || 'claude-opus-5') + '). Sample PDFs are recognized by file hash.' : 'Sample PDFs are recognized by file hash. To read your own PDFs, add an API key in <a class="link" href="#/settings" data-act="close-panel">Settings</a>.') +
      '</div><div style="margin-top:10px"><button class="btn btn-secondary btn-sm" data-act="pick-file">Choose files</button></div></div>' +
      '<div><div class="row"><div class="sub-title" style="margin:0">Sample case documents</div><span class="spacer"></span><span class="xsmall muted">Cached extraction</span></div>' +
      '<div class="callout plain small" style="margin:8px 0 10px">' + icon('info', 16) + '<div>These come from several different businesses. The assistant should use only the ones for ' + esc(st.business.name) + '.</div></div>' +
      '<div class="card">' +
      samples
        .map((s) => {
          const isAdded = added.has(s.id);
          return (
            '<label class="doc-mini" style="cursor:' + (isAdded ? 'default' : 'pointer') + '"><input type="checkbox" class="cbx" style="margin-top:9px" data-act="toggle-add" data-id="' + esc(s.id) + '"' + (isAdded ? ' checked disabled' : selected.includes(s.id) ? ' checked' : '') + '>' +
            '<div class="doc-ic">' + icon('file', 16) + '</div><div style="flex:1;min-width:0"><div class="fn">' + esc(s.filename) + '</div><div class="dt">' + s.pageCount + ' page' + (s.pageCount === 1 ? '' : 's') + (isAdded ? ' · added' : '') + '</div></div></label>'
          );
        })
        .join('') +
      '</div></div>' +
      '<div><div class="row"><div class="sub-title" style="margin:0">Follow-up documents</div><span class="spacer"></span><span class="tag tag-synth">Synthetic</span></div>' +
      '<p class="small muted" style="margin:6px 0 10px">Invented for the demo to show what happens when the evidence the assistant asked for arrives. Not real statements.</p><div class="card">' +
      fu
        .map(
          (f) =>
            '<div class="doc-mini" style="cursor:default"><div class="doc-ic">' + icon('file', 16) + '</div><div style="flex:1;min-width:0"><div class="fn">' + esc(f.filename) + '</div><div class="dt">' + esc(f.summaryLines[2] || '') + '</div></div>' +
            (added.has(f.id) ? '<span class="xsmall muted">Added</span>' : '<button class="btn btn-secondary btn-xs" data-act="add-followup" data-id="' + esc(f.id) + '">Add</button>') + '</div>'
        )
        .join('') +
      '</div></div></div>'
    );
  }

  // ------------------------------------------------------------ doc viewer

  function docFacts(meta, ev) {
    const x = meta.extraction || {};
    const out = [];
    const push = (group, label, value, ref, o) => out.push(Object.assign({ group, label, value, ref: ref && ref.bbox ? ref : ref && ref.quote ? ref : null }, o || {}));
    if (x.issuer) push('Document', 'Issuer', x.issuer.value, x.issuer.ref);
    (x.parties || []).forEach((p) => push('Document', 'Name on document', p.name + ' (' + p.role + ')', p.ref, { tone: ev.docs.find((d) => d.id === meta.id && d.identity && d.identity.status === 'mismatch') ? 'neg' : null }));
    if (x.documentDate) push('Document', 'Document date', U.fmtDate(x.documentDate), null);
    const cand = (key) => ev.candidates.find((c) => c.key === key);
    (x.accounts || []).forEach((a) => {
      const g = (a.name ? a.name.value : 'Account') + (a.accountNumber ? ' ••' + U.last4(a.accountNumber.value) : '');
      const c = cand(a.key);
      if (a.accountNumber) push(g, 'Account number', a.accountNumber.value, a.accountNumber.ref);
      (a.amounts || []).forEach((m) => {
        const info = Engine.FIELD_INFO[m.field] || {};
        const used = c ? c.opening.valueCents != null && c.opening.sourceRefs.some((r) => r.bbox && m.ref && r.bbox.join() === m.ref.bbox.join()) : null;
        const usable = info.use && (Engine.KINDS[a.productHint] || Engine.KINDS.installment_loan).fields.includes(m.field);
        push(g, m.label, U.money(m.valueCents), m.ref, {
          when: m.asOf ? 'as of ' + U.fmtDate(m.asOf) : m.dueDate ? 'due ' + U.fmtDate(m.dueDate) : m.field === 'balance' ? 'no date printed' : null,
          meaning: info.meaning,
          used: usable ? (used ? 'used' : 'balance') : 'not_balance',
        });
      });
      (a.schedule || []).forEach((s) => {
        if (s.label === 'Total Amount Due') return;
        push(g, 'Next payment', U.money(s.amountCents), s.ref, { when: 'due ' + U.fmtDate(s.dueDate), used: 'not_balance', meaning: 'Used to check for payments between the balance date and your start date.' });
      });
      if (a.history) {
        const h = a.history;
        push(g, 'Transaction history', h.rows.length + ' entries', h.coverageRef || (h.rows[0] && h.rows[0].ref), { when: (h.coverageStart ? U.fmtDate(h.coverageStart) : '') + ' – ' + U.fmtDate(h.coverageEnd), meaning: 'Each running balance is checked against the one before it.' });
        const findings = c ? c.findings : Engine.historyFindings(h).findings;
        findings.filter((f) => f.row && f.row.ref).forEach((f) => push(g, 'Doesn’t reconcile', U.fmtDate(f.row.date), f.row.ref, { tone: 'neg', meaning: Engine.describeFinding(f) }));
        (findings.filter((f) => f.kind === 'principal_component')).forEach((f) => (f.row.breakdown || []).forEach((b) => b.ref && push(g, b.label, U.money(b.amountCents), b.ref, { tone: 'neg', meaning: 'Part of the ' + U.fmtDate(f.row.date) + ' payment breakdown.' })));
        const last = h.rows[h.rows.length - 1];
        if (last && last.ref) push(g, 'Last entry', U.money(last.balanceCents), last.ref, { when: U.fmtDate(last.date), meaning: last.description });
      }
      if (a.summary) {
        push(g, 'Deposits (summary)', a.summary.depositsCount + ' · ' + U.money(a.summary.depositsCents), a.summary.depositsRef);
        push(g, 'Withdrawals (summary)', a.summary.withdrawalsCount + ' · ' + U.money(a.summary.withdrawalsCents), a.summary.withdrawalsRef);
        (a.deposits || []).concat(a.debits || []).filter((t) => /LOC|CRD|To \*|MACHINERY|FSA/i.test(t.description)).forEach((t) => push(g, 'Worth a look', U.money(t.amountCents), t.ref, { when: U.fmtDate(t.date), meaning: t.description }));
      }
    });
    if (x.assets) {
      const set = ev.assetSets.find((s) => s.docId === meta.id);
      (x.subtotals || []).forEach((s) => {
        const bad = set && set.footing.filter((f) => f.section === s.section);
        push('Totals', Engine.titleCase(s.label), U.money(s.cost, { noCents: true }), s.ref, { tone: bad && bad.length ? 'neg' : null, meaning: bad && bad.length ? bad.map((f) => f.field + ': printed ' + U.money(f.printed, { noCents: true }) + ', rows add to ' + U.money(f.calculated, { noCents: true })).join('; ') : 'Matches the rows above it.' });
      });
      if (x.grandTotal) push('Totals', 'Grand total', U.money(x.grandTotal.cost, { noCents: true }), x.grandTotal.ref, { meaning: 'Sum of the printed section totals.' });
      x.assets.filter((r) => r.disposed).forEach((r) => push('Flagged assets', '#' + r.assetNo + ' ' + Engine.titleCase(r.description), U.money(r.cost, { noCents: true }), r.ref, { tone: 'neg', meaning: 'Marked (D) disposed.' }));
      x.assets.filter((r) => r.sec179).forEach((r) => push('Flagged assets', '#' + r.assetNo + ' ' + Engine.titleCase(r.description), U.money(r.cost, { noCents: true }), r.ref, { meaning: 'Section 179 of ' + U.money(r.sec179, { noCents: true }) + '.' }));
      push('Assets', x.assets.length + ' assets listed', U.money(x.assets.reduce((s, r) => s + r.cost, 0), { noCents: true }), null, { meaning: 'Cost of all listed rows.' });
    }
    if (x.valuationYears) {
      x.valuationYears.forEach((y) => {
        push('Tax year ' + y.taxYear, 'Total valuation', U.money(y.totalValuationCents, { noCents: true }), y.totalRef, { meaning: 'County tax value, not book value.', used: 'not_balance' });
        y.handwrittenAdditions.forEach((a) => push('Tax year ' + y.taxYear, a.uncertain ? 'Handwritten (with ?)' : a.nonAsset ? 'Handwritten note' : 'Handwritten addition', a.amountCents != null ? U.money(a.amountCents, { noCents: a.amountCents % 100 === 0 }) : '—', a.ref, { meaning: a.description, tone: a.uncertain || a.nonAsset ? 'neg' : null }));
      });
    }
    let n = 0;
    out.forEach((f) => {
      if (f.ref && f.ref.bbox) f.n = ++n;
    });
    return out;
  }

  function docPanel(st, ev, p) {
    const meta = App.docMeta(p.id);
    const d = ev.docs.find((x) => x.id === p.id) || { checks: [] };
    const facts = docFacts(meta, ev);
    const focus = p.focus || null;
    const focusN = focus && focus.n ? focus.n : null;
    const focusBox = focus && focus.bbox ? focus.bbox.join(',') : null;

    let pagesHtml;
    if (meta.pageImages && meta.pageImages.length) {
      const [pw, ph] = meta.pageSize;
      pagesHtml = meta.pageImages
        .map((img, i) => {
          const pg = i + 1;
          const hls = facts.filter((f) => f.ref && f.ref.page === pg && f.n);
          let extra = '';
          if (focusBox && focus.page === pg && !hls.some((f) => f.ref.bbox.join(',') === focusBox)) {
            const b = focus.bbox;
            extra = '<div class="hl focus" data-focus="1" style="left:' + ((b[0] - 2) / pw) * 100 + '%;top:' + ((b[1] - 2) / ph) * 100 + '%;width:' + ((b[2] - b[0] + 4) / pw) * 100 + '%;height:' + ((b[3] - b[1] + 4) / ph) * 100 + '%"></div>';
          }
          return (
            '<div class="page-wrap" style="max-width:' + (pw > ph ? 1100 : 760) + 'px"><img src="' + esc(img) + '" alt="Page ' + pg + ' of ' + esc(meta.filename) + '">' +
            hls
              .map((f) => {
                const b = f.ref.bbox;
                const isF = f.n === focusN || (focusBox && b.join(',') === focusBox);
                return '<div class="hl' + (f.tone === 'neg' ? ' neg' : '') + (isF ? ' focus' : '') + '"' + (isF ? ' data-focus="1"' : '') + ' data-act="focus-fact" data-n="' + f.n + '" title="' + esc(f.label + ': ' + f.value) + '" style="left:' + ((b[0] - 2) / pw) * 100 + '%;top:' + ((b[1] - 2) / ph) * 100 + '%;width:' + ((b[2] - b[0] + 4) / pw) * 100 + '%;height:' + ((b[3] - b[1] + 4) / ph) * 100 + '%"><span class="hl-num">' + f.n + '</span></div>';
              })
              .join('') +
            extra + '</div><div class="page-label">Page ' + pg + ' of ' + meta.pageImages.length + '</div>'
          );
        })
        .join('');
    } else if (meta.synthetic) {
      pagesHtml = '<div class="synthetic-page">' + meta.summaryLines.map((l) => '<div>' + esc(l) + '</div>').join('') + '</div>';
    } else if (meta.objectUrl) {
      pagesHtml = '<iframe src="' + esc(meta.objectUrl) + '#page=' + (focus && focus.page ? focus.page : 1) + '" style="width:100%;height:100%;min-height:70vh;border:0;background:#fff"></iframe>';
    } else {
      pagesHtml = '<div class="empty">' + icon('file', 28) + '<div>Original PDF isn’t kept after reload. Quotes are shown with each fact.</div></div>';
    }

    let lastGroup = null;
    const factsHtml = facts
      .map((f) => {
        const g = f.group !== lastGroup ? '<div class="eyebrow" style="margin:16px 0 4px">' + esc(f.group) + '</div>' : '';
        lastGroup = f.group;
        const usedTag = f.used === 'used' ? '<span class="tag" style="background:var(--green-bg);color:var(--green-fg)">Used</span>' : f.used === 'not_balance' ? '<span class="tag">Not a balance</span>' : '';
        return (
          g + '<div class="fact' + (f.n && f.n === focusN ? ' focus' : '') + '"' + (f.n ? ' data-act="focus-fact" data-n="' + f.n + '"' : '') + '>' +
          (f.n ? '<span class="n">' + f.n + '</span>' : '<span class="n" style="background:var(--gray-bg);color:var(--text-4)">·</span>') +
          '<div style="flex:1;min-width:0"><div class="row" style="align-items:baseline"><span style="flex:1">' + esc(f.label) + (f.when ? ' <span class="muted small">' + esc(f.when) + '</span>' : '') + '</span><span class="v' + (f.tone === 'neg' ? ' st-fail' : '') + '">' + esc(f.value) + '</span></div>' +
          (f.meaning ? '<div class="m">' + esc(f.meaning) + ' ' + usedTag + '</div>' : usedTag ? '<div class="m">' + usedTag + '</div>' : '') +
          (f.ref && f.ref.quote && !f.ref.bbox ? '<div class="m">“' + esc(f.ref.quote) + '” · p' + (f.ref.page || '?') + '</div>' : '') +
          '</div></div>'
        );
      })
      .join('');

    const accountsHere = ev.candidates.filter((c) => c.docIds.includes(meta.id));
    return (
      head(
        esc(meta.filename),
        esc(d.docTypeLabel || '') + (meta.synthetic ? ' · <span class="tag tag-synth">Synthetic</span>' : meta.live ? ' · <span class="tag tag-live">Live extraction</span>' : ' · <span class="tag tag-cached">Cached extraction</span>'),
        (meta.pdf ? '<a class="btn btn-secondary btn-sm" href="' + esc(meta.pdf) + '" target="_blank" rel="noopener">' + icon('external', 14) + 'Original PDF</a>' : '') +
          (d.identity && d.identity.status === 'unknown' ? ' <button class="btn btn-primary btn-sm" data-act="open-panel" data-type="issue" data-id="identity:' + esc(meta.id) + '">Confirm it’s yours</button>' : '')
      ) +
      '<div class="panel-body" style="padding:0;overflow:hidden"><div class="viewer"><div class="viewer-pages">' + pagesHtml + '</div>' +
      '<div class="viewer-facts">' +
      '<div class="row" style="margin-bottom:10px">' + V.identityChip(d) + '</div>' +
      V.checks(d.checks.filter((c) => c.id !== 'note')) +
      (accountsHere.length
        ? '<div class="eyebrow" style="margin:18px 0 6px">Accounts from this document</div>' +
          accountsHere.map((c) => {
            const pr = ev.proposals.find((x) => x.candidateKey === c.key);
            return '<div class="fact" data-act="open-panel" data-type="proposal" data-id="' + esc(pr.id) + '"><span class="n" style="background:var(--green-bg);color:var(--green-fg)">' + icon('loan', 12) + '</span><div style="flex:1"><div class="row"><span style="flex:1">' + esc(c.displayName) + '</span><span class="v">' + (c.opening.valueCents != null ? U.money(c.opening.valueCents) : '—') + '</span></div><div class="m">' + V.proposalStatus(pr, ev) + '</div></div></div>';
          }).join('')
        : '') +
      '<div class="eyebrow" style="margin:18px 0 0">Extracted facts</div>' +
      '<div class="xsmall muted" style="margin:2px 0 4px">Click a fact to see it on the page. ' + esc((meta.extraction && meta.extraction.extractor) || '') + '</div>' +
      factsHtml + '</div></div></div>'
    );
  }

  // ------------------------------------------------------------- proposal

  function evidenceChain(p, c, ev, st) {
    const lvlName = { lender_stated: 'Lender statement', lender_history: 'Lender history', derived: 'Calculated', customer: 'Your answer', specialist: 'Ambrook specialist', synthetic: 'Synthetic document', note: 'Note', document: 'Document' };
    const steps = (p.evidence || []).map((e) => '<div class="chain-step ' + esc(e.level) + '"><div class="lvl">' + esc(lvlName[e.level] || e.level) + '</div><div>' + esc(e.text) + '</div></div>');
    if (p.status === 'ready' || p.status === 'applied') {
      steps.push('<div class="chain-step result"><div class="lvl">Opening balance on ' + U.fmtDate(st.ws.startDate) + '</div><div class="chain-result tabnum">' + U.money(p.account.startingBalanceCents) + '</div></div>');
    } else {
      const bl = (p.blockers || []).map((b) => ev.issues.find((i) => i.id === b)).filter(Boolean);
      steps.push(
        '<div class="chain-step"><div class="lvl">Still needed</div>' +
          (bl.length ? bl.map((i) => '<div style="margin-top:4px"><button class="link" data-act="open-panel" data-type="issue" data-id="' + esc(i.id) + '">' + esc(i.title) + '</button> ' + V.issueStateLabel(i) + '</div>').join('') : '<div>' + esc((c && c.opening.dateDetail) || 'More information') + '</div>') +
          (c && c.opening.altValueCents != null ? '<div class="small muted" style="margin-top:6px">Either ' + U.money(c.opening.valueCents) + ' (running balance) or ' + U.money(c.opening.altValueCents) + ' (payment breakdown). Not used until confirmed.</div>' : '') +
          '</div>'
      );
    }
    return '<div class="chain">' + steps.join('') + '</div>';
  }

  function proposalPanel(st, ev, id) {
    const p = ev.proposals.find((x) => x.id === id);
    if (!p) return head('Not found') + '<div class="panel-body">This change no longer exists.</div>';
    const c = p.candidateKey ? ev.candidates.find((x) => x.key === p.candidateKey) : null;
    const a = p.account;
    const set = p.area === 'assets' ? ev.assetSets.find((s) => p.docIds.includes(s.docId) && s.kind === 'depreciation_schedule') : null;
    const termLabel = a.group === 'liability' ? (a.term === 'long_term' ? 'Long-term liability' : 'Current liability') : a.term === 'long_term' ? 'Long-term asset' : 'Current asset';
    const field = (label, value, help) => '<div class="field"><div class="label">' + label + '</div><div class="box readonly">' + value + '</div>' + (help ? '<div class="help">' + help + '</div>' : '') + '</div>';

    const approveBtn =
      p.status === 'ready'
        ? '<button class="btn ' + (p.approved ? 'btn-secondary' : 'btn-primary') + '" data-act="approve" data-id="' + esc(p.id) + '">' + (p.approved ? icon('check', 16) + 'Approved' : 'Approve') + '</button>'
        : '';

    const meaning = c
      ? '<div class="sub-title" style="margin-top:4px">Amounts on the document</div><div class="card"><table class="table table-compact"><thead><tr><th>Label on document</th><th class="num">Amount</th><th>Date</th><th>What it means</th></tr></thead><tbody>' +
        c.meaning
          .map(
            (m) =>
              '<tr><td>' + esc(m.label) + (m.usable ? ' <span class="tag" style="background:var(--green-bg);color:var(--green-fg)">Balance</span>' : '') + (m.synthetic ? ' <span class="tag tag-synth">Synthetic</span>' : '') + '</td><td class="num">' + U.money(m.valueCents) + '</td><td class="small nowrap">' + (m.asOf ? U.fmtDate(m.asOf) : m.dueDate ? 'due ' + U.fmtDate(m.dueDate) : m.field === 'balance' ? '<span class="st-warn">none printed</span>' : '—') + '</td><td class="small muted">' + esc(m.meaningText) + '</td></tr>'
          )
          .join('') +
        '</tbody></table></div>'
      : '';

    const assetTable =
      p.assetRows && p.assetRows.length
        ? '<div class="sub-title">' + p.assetRows.length + ' assets in this account</div><div class="card"><table class="table table-compact"><thead><tr><th>#</th><th>Asset</th><th class="num">Cost</th><th class="num">Accum. depr.</th></tr></thead><tbody>' +
          p.assetRows.map((r) => '<tr class="click" data-act="open-doc" data-doc="' + esc(set.docId) + '" data-page="' + r.ref.page + '" data-bbox="' + r.ref.bbox.join(',') + '"><td class="muted">' + r.assetNo + '</td><td>' + esc(Engine.titleCase(r.description)) + '</td><td class="num">' + U.money(r.cost, { noCents: true }) + '</td><td class="num">' + U.money((r.endAccum || 0) + (r.sec179 || 0), { noCents: true }) + '</td></tr>').join('') +
          '</tbody></table></div>'
        : '';

    return (
      head(esc(a.name), (p.action === 'update' ? 'Update your existing account' + (p.target ? ' “' + esc(p.target.name) + '”' : '') : 'New account') + ' · ' + V.evidence(p), V.proposalStatus(p, ev)) +
      '<div class="panel-body stack-lg">' +
      (p.approvalStale ? '<div class="callout warn">' + icon('alert', 18) + '<div>This changed after you approved it (new evidence or answers). Review it again.</div></div>' : '') +
      (p.changedSinceApply ? '<div class="callout warn">' + icon('alert', 18) + '<div>Already on your balance sheet, but the evidence now points to a different number. Approve to update it.</div></div>' : '') +
      '<div class="form-grid">' +
      field('Account Type', esc(a.type) + ' <span class="muted small">· ' + termLabel + '</span>') +
      field('Name', esc(a.name) + (p.before && p.before.name !== a.name ? ' <span class="was">' + esc(p.before.name) + '</span>' : '')) +
      field('Direction', esc(a.direction), a.type === 'Accumulated Depreciation' ? 'Credit, because it reduces the value of the assets above. This is the one account here where Direction matters.' : 'Set automatically for this account type. You don’t need to change it.') +
      field('Starting balance', '<b class="tabnum">' + (a.startingBalanceCents != null ? U.money(a.startingBalanceCents) : '—') + '</b>' + (p.before && p.status !== 'applied' ? ' <span class="was">' + U.money(p.before.startingBalanceCents) + '</span>' : ''), a.group === 'liability' ? 'Principal only. Interest is tagged as an expense when you pay it.' : a.type === 'Accumulated Depreciation' ? 'Shown as a negative asset. It reduces the value of the assets above.' : null) +
      field('Starting date', U.fmtDate(a.startingDate, 'numeric'), p.basis === 'new_after_start' ? 'You can change it to the day you bought it or took out the loan. With a $0 balance, your books’ start date works too.' : 'The day your books start in Ambrook.') +
      (a.stopSync ? field('Bank connection', '<span class="st-warn">' + icon('link', 15) + '</span> Stop Sync (keeps history)', 'Loan connections don’t send payments, so the balance goes stale. Stopping sync keeps the connection’s transactions; payments you tag keep the balance current.') : a.lender ? field('Lender', esc(a.lender)) : '') +
      '</div>' +
      '<div><div class="sub-title">How we got this number</div>' + evidenceChain(p, c, ev, st) + '</div>' +
      (c ? '<div><div class="sub-title">Checks</div>' + V.checks(c.checks) + '</div>' : set ? '<div><div class="sub-title">Checks</div>' + V.checks(set.checks) + '</div>' : '') +
      meaning +
      assetTable +
      (p.sourceRefs && p.sourceRefs.length ? '<div><div class="sub-title">Sources</div>' + V.snippets(p.sourceRefs.concat(c && c.nameRef ? [Object.assign({ label: 'Account on document' }, c.nameRef)] : [])) + '</div>' : '') +
      (p.notes.length ? '<div class="callout plain small">' + icon('info', 16) + '<div>' + p.notes.map(esc).join('<br>') + '</div></div>' : '') +
      '</div>' +
      '<div class="panel-foot">' + (p.status === 'applied' ? '<span class="small muted">Applied ' + App.timeAgo(p.applied.at) + ' · <span class="mono">' + esc(p.applied.applyId) + '</span></span>' : p.status === 'ready' ? '<span class="small muted">Approving records that you reviewed this version (<span class="mono">' + esc(p.version) + '</span>).</span>' : '<span class="small muted">Can’t be approved until the items above are resolved.</span>') + '<span class="spacer"></span>' + approveBtn + '</div>'
    );
  }

  // ---------------------------------------------------------------- issue

  function issuePanel(st, ev, id) {
    const i = ev.issues.find((x) => x.id === id);
    if (!i) {
      const seen = st.ws.seenIssues[id];
      return head(esc(seen ? seen.title : 'Resolved')) + '<div class="panel-body"><div class="callout success">' + icon('check-circle', 18) + '<div>Resolved by new evidence. Nothing more is needed here.</div></div></div>';
    }
    const affected = (i.affects || []).map((k) => ev.candidates.find((c) => c.key === k)).filter(Boolean);
    const cust = (i.options || []).filter((o) => o.who !== 'specialist');
    const spec = (i.options || []).filter((o) => o.who === 'specialist');
    const cur = i.answer && i.answer.value;
    const fu = Object.values(root.SCENARIO.followUps).filter((f) => i.id.startsWith(f.forIssuePrefix) && !st.ws.documents.some((d) => d.id === f.id));

    let body = '<div class="issue-body" style="font-size:14.5px;max-width:none">' + esc(i.body) + '</div>';

    if (affected.length) {
      body +=
        '<div><div class="sub-title">Affects</div><div class="card">' +
        affected
          .map((c) => {
            const pr = ev.proposals.find((p) => p.candidateKey === c.key);
            return '<div class="doc-mini" data-act="open-panel" data-type="proposal" data-id="' + esc(pr.id) + '"><span class="acc-ic" style="width:28px;height:28px;border-radius:50%;border:1px solid var(--border-2);display:inline-flex;align-items:center;justify-content:center;color:var(--text-3)">' + icon('loan', 14) + '</span><div style="flex:1"><div class="fn">' + esc(c.displayName) + '</div><div class="dt">' + esc(c.opening.dateDetail) + '</div></div><div class="tabnum" style="font-weight:550;text-align:right">' + (c.opening.valueCents != null ? U.money(c.opening.valueCents) : c.statedDisplay ? '<span class="muted">' + U.money(c.statedDisplay.valueCents) + '</span><div class="xsmall muted" style="font-weight:400">' + (c.statedDisplay.asOf ? 'on ' + U.fmtDate(c.statedDisplay.asOf) : 'no date printed') + '</div>' : '—') + '</div></div>';
          })
          .join('') +
        '</div></div>';
    }

    if (i.kind === 'conflict' && i.altValueCents != null) {
      const c = affected[0];
      body +=
        '<div class="form-grid"><div class="card card-pad"><div class="eyebrow">If the running balance is right</div><div class="big-number tabnum">' + U.money(c ? c.opening.valueCents : null) + '</div><div class="small muted">Matches the statement’s Current Balance</div></div>' +
        '<div class="card card-pad"><div class="eyebrow">If the payment breakdown is right</div><div class="big-number tabnum">' + U.money(i.altValueCents) + '</div><div class="small muted">' + U.money(Math.abs(i.finding.diff)) + ' more still owed</div></div></div>';
    }
    if (i.footing && i.footing.length) {
      body +=
        '<div class="card"><table class="table table-compact"><thead><tr><th>Section</th><th>Column</th><th class="num">Printed total</th><th class="num">Assets add to</th><th class="num">Difference</th></tr></thead><tbody>' +
        i.footing.map((f) => '<tr><td>' + esc(Engine.titleCase(f.section)) + '</td><td class="small">' + esc({ cost: 'Cost', sec179: 'Section 179', basis: 'Basis', begAccum: 'Beginning accum.', curDeduction: 'Current year', endAccum: 'Ending accum.' }[f.field]) + '</td><td class="num">' + U.money(f.printed, { noCents: true }) + '</td><td class="num">' + U.money(f.calculated, { noCents: true }) + '</td><td class="num st-fail">' + U.money(f.diff, { noCents: true, sign: true }) + '</td></tr>').join('') +
        '</tbody></table></div>';
    }
    if (i.refs && i.refs.length) body += '<div><div class="sub-title">Where we saw this</div>' + V.snippets(i.refs.slice(0, 6)) + '</div>';

    if (i.kind === 'input') {
      body +=
        '<div class="card"><table class="table table-compact"><thead><tr><th>Machine</th><th class="num">Loan balance</th><th class="num" style="width:180px">Purchase price</th></tr></thead><tbody>' +
        i.machines.map((m) => '<tr><td>' + esc(m.name) + '</td><td class="num muted">' + U.money(m.loanCents) + '</td><td class="num"><input class="input input-money" inputmode="decimal" placeholder="$0.00" value="' + (m.priceCents != null ? esc(U.money(m.priceCents)) : '') + '" data-change="price" data-issue="' + esc(i.id) + '" data-key="' + esc(m.key) + '"></td></tr>').join('') +
        '</tbody></table></div><div class="row"><button class="btn btn-secondary btn-sm" data-act="fill-prices" data-issue="' + esc(i.id) + '">' + icon('flask', 14) + 'Fill with sample prices</button><span class="tag tag-synth">Synthetic</span><span class="small muted">Prices you type are recorded as your answer, not lender-verified.</span></div>';
    }

    let answerHtml = '';
    if (cust.length && i.kind !== 'input') {
      answerHtml =
        '<div><div class="sub-title">' + (i.kind === 'evidence' ? 'Don’t have it yet?' : i.owner === 'customer' ? 'Your answer' : 'What you can do') + '</div><div class="options">' +
        cust.map((o) => '<button class="opt' + (cur === o.value ? ' selected' : '') + '" data-act="answer" data-issue="' + esc(i.id) + '" data-value="' + esc(o.value) + '">' + esc(o.label) + '</button>').join('') +
        '</div>' + (i.answer ? '<div class="answer-line">' + esc(V.answerText(i)) + ' <button class="link-muted" data-act="clear-answer" data-issue="' + esc(i.id) + '">Clear</button></div>' : '') + '</div>';
    }
    let evidenceHtml = '';
    if (i.evidence) {
      const pending = !i.answer || (i.pendingValues || []).includes(cur) || i.kind === 'evidence';
      if (pending) {
        evidenceHtml =
          '<div class="evidence-req"><dl style="margin:0"><dt>What would settle it</dt><dd>' + esc(i.evidence.what) + '</dd><dt>Where to find it</dt><dd>' + esc(i.evidence.where) + '</dd></dl>' +
          '<div class="row" style="flex-wrap:wrap"><button class="btn btn-primary btn-sm" data-act="pick-file">' + icon('upload', 14) + 'Upload it</button>' +
          fu.map((f) => '<button class="btn btn-secondary btn-sm" data-act="add-followup" data-id="' + esc(f.id) + '">' + icon('flask', 14) + 'Use sample: ' + esc(f.filename.replace(/ \(SYNTHETIC\)\.pdf$/, '')) + '</button>').join('') +
          (fu.length ? '<span class="tag tag-synth">Synthetic</span>' : '') + '</div>' +
          '<div class="xsmall muted" style="margin-top:8px">Your progress is saved. When it arrives, the checks re-run and the affected proposals update. Anything you approved that changes will need your OK again.</div></div>';
      }
    }
    body += i.kind === 'evidence' ? evidenceHtml + answerHtml : answerHtml + evidenceHtml;

    if (i.lenderMessage) {
      body += '<div><div class="row"><div class="sub-title" style="margin:0">Question for ' + esc(affected[0] ? affected[0].lender : 'the lender') + '</div><span class="spacer"></span><button class="btn btn-ghost btn-xs" data-act="copy" data-issue="' + esc(i.id) + '">' + icon('copy', 13) + 'Copy</button></div><div class="msg-box" style="margin-top:8px">' + esc(i.lenderMessage) + '</div><div class="xsmall muted" style="margin-top:6px">Drafted for you or your specialist to send. Nothing is sent automatically.</div></div>';
    }

    if (spec.length) {
      body +=
        '<div class="card card-pad" style="border-style:dashed;background:var(--surface-2)"><div class="row"><span class="issue-ic specialist" style="width:28px;height:28px">' + icon('specialist', 15) + '</span><div class="sub-title" style="margin:0">Specialist decision</div><span class="tag">Demo</span></div>' +
        '<div class="small muted" style="margin:6px 0 10px">In production this arrives in the ops queue with the documents, checks, and the question above attached, so no one has to redo the discovery. Here you can play the specialist.</div><div class="options">' +
        spec.map((o) => '<button class="opt opt-block specialist' + (cur === o.value ? ' selected' : '') + '" data-act="answer" data-issue="' + esc(i.id) + '" data-value="' + esc(o.value) + '" data-by="specialist">' + esc(o.label) + (o.hint ? '<span class="hint">' + esc(o.hint) + '</span>' : '') + '</button>').join('') +
        '</div></div>';
    }

    return head(esc(i.title), V.issueStateLabel(i) + (i.severity === 'blocking' && i.status !== 'resolved' ? ' <span class="small" style="color:var(--red-fg)">Holds back a balance until resolved</span>' : '')) + '<div class="panel-body stack-lg">' + body + '</div>';
  }

  // -------------------------------------------------------------- account

  function accountPanel(st, ev, id) {
    const a = st.store.accounts.find((x) => x.id === id);
    if (!a) return head('Account') + '<div class="panel-body">Not found.</div>';
    const src = a.source;
    const p = src ? ev.proposals.find((x) => x.id === src.proposalId) : null;
    const sheet = Engine.SHEET_SECTIONS.find((x) => x.key === (a.sheet || V.sheetFor(a)));
    const edit = '<button class="icon-btn" data-act="toast" data-msg="Editing isn’t simulated here. In Ambrook: click the pencil, enter the new value, Save." aria-label="Edit">' + icon('pencil', 14) + '</button>';
    const field = (label, value, editable) => '<div class="detail-row"><div class="label">' + label + '</div><div class="v">' + value + '</div>' + (editable ? edit : '<span></span>') + '</div>';
    const conn = a.connection;
    const connLabel = conn ? { connected: 'Connected', sync_stopped: 'Sync stopped', disconnected: 'Disconnected' }[conn.status] || conn.status : '';
    const direction = a.type === 'Accumulated Depreciation' ? 'Credit' : a.group === 'liability' || a.group === 'equity' ? 'Credit' : 'Debit';
    const details =
      '<div><div class="sub-title">Details</div><div class="details">' +
      field('Account Name', esc(a.name), true) +
      field('Account Type', esc(a.type) + (sheet ? ' <span class="muted small">· ' + esc(sheet.label) + '</span>' : ''), true) +
      field('Starting Date', U.fmtDate(a.startingDate, 'numeric'), true) +
      field('Starting Balance', '<b class="tabnum">' + U.money(a.startingBalanceCents) + '</b>', true) +
      field('Direction', direction, false) +
      (conn ? field('Connection', esc(connLabel) + ' · ' + esc(conn.provider) + ' · last synced ' + U.fmtDate(conn.lastSynced), false) : '') +
      '</div>' +
      (src && src.basis !== 'new_after_start' ? '<div class="xsmall muted" style="margin-top:6px">If this number turns out wrong, edit Starting Balance here with the new evidence. Don’t use Adjust Balance to cover missing transactions.</div>' : '') +
      '</div>';
    return (
      head(esc(a.name), esc(a.type) + (src ? ' · added by balance sheet setup' : conn ? ' · connected via ' + esc(conn.provider) : '')) +
      '<div class="panel-body stack-lg">' +
      (conn && conn.note ? '<div class="callout ' + (a.group === 'liability' && conn.status === 'connected' ? 'warn' : 'plain') + ' small">' + icon('info', 16) + '<div>' + esc(conn.note) + '</div></div>' : '') +
      (src
        ? '<div><div class="sub-title">Where this came from</div><div class="chain">' + src.evidence.map((t) => '<div class="chain-step"><div>' + esc(t) + '</div></div>').join('') + '<div class="chain-step result"><div class="lvl">Applied ' + App.timeAgo(src.appliedAt) + '</div><div class="small mono">' + esc(src.applyId) + ' · v' + esc(src.version) + '</div></div></div></div>' +
          '<div class="row" style="flex-wrap:wrap">' + (src.docIds || []).map((d) => '<button class="btn btn-secondary btn-sm" data-act="open-doc" data-doc="' + esc(d) + '">' + icon('file', 14) + esc(App.docMeta(d) ? App.docMeta(d).filename : d) + '</button>').join('') + (p ? '<button class="btn btn-ghost btn-sm" data-act="open-panel" data-type="proposal" data-id="' + esc(p.id) + '">Full evidence' + icon('chevron-right', 14) + '</button>' : '') + '</div>'
        : '<div class="callout plain small">' + icon('info', 16) + '<div>' + (a.origin === 'bank_connection' ? 'Starting balance came from the bank connection, not a statement.' : 'Created before setup.') + '</div></div>') +
      details +
      '<div class="xsmall muted">' + (conn ? 'Remove Account offers Hide the Account, Stop Sync (keeps its history) or Close Account.' : 'Remove Account offers Close Account (keeps history) or Delete Account.') + ' Closing needs a $0 balance.</div>' +
      '</div>'
    );
  }

  // ------------------------------------------------------------ inspector

  V.inspector = function (st, ev) {
    if (!st.ui.inspector) return '';
    const tab = st.ui.inspectorTab || 'activity';
    let body = '';
    if (tab === 'activity') {
      const log = st.ws.log.slice().reverse();
      body = log.length
        ? log.map((e) => '<div class="ev-row"><div class="row"><span class="tool">' + esc(e.tool) + '</span><span class="spacer"></span><span class="when">' + esc(App.clock(e.at)) + '</span></div><div style="margin:3px 0">' + esc(e.summary) + '</div>' + (e.input ? '<pre><span class="k">in </span>' + esc(JSON.stringify(e.input)) + '</pre>' : '') + (e.output ? '<pre><span class="k">out </span>' + esc(JSON.stringify(e.output, null, 1)) + '</pre>' : '') + '</div>').join('')
        : '<div class="k">No activity yet. Add documents to see each step the assistant takes.</div>';
    } else if (tab === 'selected') {
      const p = st.ui.panel;
      let obj = null;
      if (p && p.type === 'doc') obj = { result: ev.docs.find((d) => d.id === p.id), extraction: App.docMeta(p.id).extraction };
      else if (p && p.type === 'proposal') {
        const pr = ev.proposals.find((x) => x.id === p.id);
        obj = { proposal: pr, candidate: pr && pr.candidateKey ? strip(ev.candidates.find((c) => c.key === pr.candidateKey)) : undefined };
      } else if (p && p.type === 'issue') obj = ev.issues.find((x) => x.id === p.id);
      else if (p && p.type === 'account') obj = st.store.accounts.find((x) => x.id === p.id);
      body = obj ? '<pre>' + esc(JSON.stringify(obj, null, 1)) + '</pre>' : '<div class="k">Open a document, account, change, or issue to see its raw data here.</div>';
    } else if (tab === 'policy') {
      body = '<div class="k" style="margin-bottom:6px">Draft policy ' + esc(Engine.POLICY.version) + '. Needs specialist sign-off.</div>' + Engine.POLICY.items.map((p) => '<div class="pol"><b>' + esc(p[0]) + '.</b> ' + esc(p[1]) + '</div>').join('') + '<h4>Constants</h4><pre>' + esc(JSON.stringify({ immaterialCents: Engine.POLICY.immaterialCents, bridgeMaxDays: Engine.POLICY.bridgeMaxDays, accumulatedDepreciationIncludesSection179: Engine.POLICY.accumulatedDepreciationIncludesSection179 }, null, 1)) + '</pre>';
    } else {
      body = '<h4>Answers</h4><pre>' + esc(JSON.stringify(st.ws.answers, null, 1)) + '</pre><h4>Approvals (proposal → approved version)</h4><pre>' + esc(JSON.stringify(st.ws.approvals, null, 1)) + '</pre><h4>Apply log</h4><pre>' + esc(JSON.stringify(st.store.applyLog, null, 1)) + '</pre>';
    }
    return (
      '<aside class="inspector"><div class="inspector-head">' + icon('code', 16) + '<span class="t">Inspector</span><span class="k">for reviewers, not customers</span><span class="spacer"></span><button class="btn btn-ghost btn-xs" style="color:#cfd6c9" data-act="toggle-inspector">' + icon('x', 15) + '</button></div>' +
      '<div class="inspector-tabs">' + ['activity', 'selected', 'policy', 'state'].map((t) => '<button class="' + (t === tab ? 'active' : '') + '" data-act="inspector-tab" data-tab="' + t + '">' + t[0].toUpperCase() + t.slice(1) + '</button>').join('') + '</div>' +
      '<div class="inspector-body">' + body + '</div></aside>'
    );
  };

  function strip(c) {
    if (!c) return c;
    const o = Object.assign({}, c);
    o.histories = o.histories.map((h) => ({ docId: h.docId, coverageStart: h.coverageStart, coverageEnd: h.coverageEnd, rows: h.rows.length }));
    o.extras = o.extras.length;
    return o;
  }

  // ------------------------------------------------------------------ menus

  V.menu = function (st) {
    const m = st.ui.menu;
    if (!m) return '';
    if (m.id === 'start') {
      const opts = root.SCENARIO.startDateOptions;
      return (
        '<div class="menu" style="left:' + m.x + 'px;top:' + m.y + 'px">' +
        opts.map((d) => '<button data-act="set-start" data-date="' + d + '">' + (st.ws.startDate === d ? icon('check', 16, 'st-pass') : '<span style="width:16px"></span>') + '<div><div class="strong">' + U.fmtDate(d, 'long') + '</div><div class="d">' + (d.endsWith('2026-01-01') || d === '2026-01-01' ? 'Most common: the first of this year' : 'Start a year earlier and catch up on 2025') + '</div></div></button>').join('') +
        '<div class="xsmall muted" style="padding:6px 10px 4px">Changing this re-runs every check. Balances dated for one start don’t carry to another.</div></div>'
      );
    }
    if (m.id === 'new-account') {
      const item = (act, ic, title, d, extra) => '<button ' + act + '>' + icon(ic, 16, 'muted') + '<div><div class="strong">' + title + (extra || '') + '</div><div class="d">' + d + '</div></div></button>';
      return (
        '<div class="menu" style="left:' + m.x + 'px;top:' + m.y + 'px;width:340px">' +
        item('data-act="toast" data-msg="Manual entry isn’t simulated in this prototype. Guided setup drafts these accounts for you."', 'plus', 'New Balance Sheet Account', 'Choose an account type, then enter the name, starting date and starting balance.') +
        item('data-act="toast" data-msg="Import isn’t simulated here. Guided setup exports approved balances in the template’s columns (Review → Export)."', 'grid', 'Import Spreadsheet', 'Accounts Excel template: Account Name, Account Type, Opening Date, Opening Balance.') +
        '<a class="menu-link" href="#/setup">' + icon('sparkles', 16, 'muted') + '<div><div class="strong">Guided setup <span class="nav-new">NEW</span></div><div class="d">Upload statements and schedules. We draft the balances with their evidence for you to approve.</div></div></a>' +
        '</div>'
      );
    }
    if (m.id === 'balance-tips') {
      return (
        '<div class="menu" style="left:' + m.x + 'px;top:' + m.y + 'px;width:360px;padding:12px 14px" data-act="noop"><div class="stack-sm small">' +
        '<div><b>Starting Date</b> is the day your books start in Ambrook, or the day you bought the asset or took on the loan if that came later.</div>' +
        '<div><b>Starting Balance</b> is the balance on that date: cost for assets you already owned, what you owed for loans. Anything bought after you start opens at $0 and gets its value from transactions.</div>' +
        '<div><b>Direction</b> only matters for accounts that reduce a section, like Accumulated Depreciation (Credit).</div>' +
        '<div><b>Loan connections go stale.</b> Stop Sync keeps the history; tag each payment’s principal as a Liability Adjustment and the interest as an expense.</div>' +
        '</div></div>'
      );
    }
    if (m.id === 'tips') {
      return (
        '<div class="menu" style="left:' + m.x + 'px;top:' + m.y + 'px;width:360px;padding:12px 14px" data-act="noop"><div class="stack-sm small">' +
        '<div><b>Use principal, not payoff.</b> Payoff includes interest to a date. The balance sheet tracks what’s left of the loan itself.</div>' +
        '<div><b>Loans are positive liabilities.</b> A $50,000 loan shows as $50,000 owed. It isn’t entered as a negative.</div>' +
        '<div><b>Don’t rely on loan connections.</b> Banks don’t send loan payments, so connected loan balances go stale. Stop Sync keeps the history.</div>' +
        '<div><b>Bought it after your start?</b> New assets and loans open at $0. The purchase and the loan come in as transactions.</div>' +
        '<div><b>Interest is an expense.</b> Split each loan payment: principal lowers the loan, interest goes on your P&L.</div>' +
        '</div></div>'
      );
    }
    return '';
  };
})(typeof window !== 'undefined' ? window : globalThis);
