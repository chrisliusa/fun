/* Small view helpers shared by pages and panels. All return HTML strings. */
(function (root) {
  'use strict';
  const U = root.U;
  const esc = U.esc;
  const V = (root.V = root.V || {});

  V.areaStatus = function (s) {
    const m = {
      not_started: ['pill-gray', 'Not started', null],
      needs_you: ['pill-amber', 'Needs you', 'dot'],
      with_specialist: ['pill-blue', 'With specialist', 'specialist'],
      ready_for_review: ['pill-green', 'Ready to review', 'check'],
      applied: ['pill-dark', 'On balance sheet', 'check'],
      in_progress: ['pill-gray', 'In progress', null],
      assessed: ['pill-green', 'Checked', 'check'],
    }[s] || ['pill-gray', s, null];
    return '<span class="pill ' + m[0] + '">' + (m[2] ? icon(m[2], 13) : '') + esc(m[1]) + '</span>';
  };

  V.proposalStatus = function (p, ev) {
    if (p.status === 'applied') return '<span class="pill pill-dark">' + icon('check', 13) + 'On balance sheet</span>';
    if (p.status === 'ready' && p.approved) return '<span class="pill pill-green">' + icon('check', 13) + 'Approved</span>';
    if (p.status === 'ready') return '<span class="pill pill-outline">Ready to review</span>';
    if (p.status === 'blocked') {
      const spec = (p.blockers || []).some((b) => {
        const i = ev && ev.issues.find((x) => x.id === b);
        return i && i.owner !== 'customer';
      });
      return spec ? '<span class="pill pill-blue">' + icon('specialist', 13) + 'With specialist</span>' : '<span class="pill pill-red">Blocked</span>';
    }
    return '<span class="pill pill-amber">Needs info</span>';
  };

  V.evidence = function (p) {
    const lvl = p.evidenceLevel;
    const basis = p.basis;
    let cls = 'ev-' + lvl;
    let label;
    let ic = 'file';
    switch (lvl) {
      case 'lender':
        label = 'Lender statement';
        break;
      case 'derived':
        label = 'Derived from lender history';
        ic = 'layers';
        break;
      case 'customer':
        label = basis === 'customer_provided' ? 'Your answer' : basis === 'new_after_start' ? 'New after start · $0' : basis === 'derived_confirmed' ? 'Bill + your answer' : 'Statement + your confirmation';
        ic = 'user';
        break;
      case 'specialist':
        label = 'Specialist-reviewed';
        ic = 'specialist';
        break;
      case 'synthetic':
        label = 'Synthetic demo doc';
        ic = 'flask';
        break;
      case 'document':
        label = 'Depreciation schedule';
        ic = 'file';
        break;
      default:
        label = 'Needs evidence';
        ic = 'clock';
        cls = 'ev-none';
    }
    return '<span class="ev ' + cls + '">' + icon(ic, 13) + esc(label) + '</span>';
  };

  V.checkIcon = function (status) {
    const m = { pass: 'check-circle', warn: 'alert', fail: 'x-circle', needs_info: 'clock', info: 'info', na: 'minus' }[status] || 'info';
    return '<span class="status-ic st-' + status + '">' + icon(m, 17) + '</span>';
  };

  V.checks = function (list) {
    if (!list || !list.length) return '';
    return (
      '<div class="checks">' +
      list
        .map(
          (c) =>
            '<div class="check">' + V.checkIcon(c.status) + '<div class="lbl">' + esc(c.label) + '</div><div class="det">' + esc(c.detail) + (c.ref ? ' ' + V.refLink(c.ref, 'See source') : '') + '</div></div>'
        )
        .join('') +
      '</div>'
    );
  };

  V.refLink = function (ref, text) {
    if (!ref || !ref.docId) return '';
    return '<button class="link small" data-act="open-doc" data-doc="' + esc(ref.docId) + '" data-page="' + (ref.page || 1) + '" data-bbox="' + esc((ref.bbox || []).join(',')) + '">' + esc(text || 'Source') + '</button>';
  };

  // A crop of the source page with the value highlighted.
  V.snippet = function (ref, opts) {
    const o = opts || {};
    const doc = App.docMeta(ref.docId);
    if (!doc) return '';
    const label = ref.label || 'Source';
    const pageImg = doc.pageImages && doc.pageImages[(ref.page || 1) - 1];
    if (!pageImg || !ref.bbox) {
      return (
        '<div class="snip" data-act="open-doc" data-doc="' + esc(ref.docId) + '" data-page="' + (ref.page || 1) + '">' +
        '<div class="snip-text">' + esc(ref.quote || label) + '</div>' +
        '<div class="snip-cap">' + icon('file', 13) + '<span>' + esc(doc.filename) + (ref.page ? ' · p' + ref.page : '') + '</span></div></div>'
      );
    }
    const [pw, ph] = doc.pageSize;
    const [x0, y0, x1, y1] = ref.bbox;
    const padX = o.padX != null ? o.padX : 14;
    const padY = o.padY != null ? o.padY : 9;
    const cx0 = Math.max(0, x0 - padX);
    const cy0 = Math.max(0, y0 - padY);
    const cx1 = Math.min(pw, x1 + padX);
    const cy1 = Math.min(ph, y1 + padY);
    const cw = cx1 - cx0;
    const ch = cy1 - cy0;
    const maxW = o.maxW || (cw > 420 ? 680 : 520);
    const s = Math.max(0.8, Math.min(1.6, maxW / cw));
    const W = Math.round(cw * s);
    const H = Math.round(ch * s);
    return (
      '<div class="snip" data-act="open-doc" data-doc="' + esc(ref.docId) + '" data-page="' + (ref.page || 1) + '" data-bbox="' + esc(ref.bbox.join(',')) + '" title="Open ' + esc(doc.filename) + '">' +
      '<div class="snip-img" style="width:' + W + 'px;height:' + H + 'px;background-image:url(\'' + esc(pageImg) + '\');background-size:' + Math.round(pw * s) + 'px auto;background-position:-' + Math.round(cx0 * s) + 'px -' + Math.round(cy0 * s) + 'px">' +
      '<div class="hl" style="left:' + Math.round((x0 - cx0) * s - 2) + 'px;top:' + Math.round((y0 - cy0) * s - 2) + 'px;width:' + Math.round((x1 - x0) * s + 4) + 'px;height:' + Math.round((y1 - y0) * s + 4) + 'px"></div>' +
      '</div><div class="snip-cap">' + icon('file', 13) + '<span>' + esc(label) + ' · ' + esc(doc.filename) + ' p' + (ref.page || 1) + '</span></div></div>'
    );
  };

  V.snippets = function (refs, opts) {
    const list = (refs || []).filter((r) => r && r.docId);
    if (!list.length) return '';
    return '<div class="snips">' + list.map((r) => V.snippet(r, opts)).join('') + '</div>';
  };

  V.docIcon = function (d) {
    const badge = d.identity
      ? d.included
        ? '<span class="badge st-pass">' + icon('check-circle', 14) + '</span>'
        : d.identity.status === 'unknown'
          ? '<span class="badge st-needs_info">' + icon('help', 14) + '</span>'
          : '<span class="badge st-info">' + icon('minus', 14) + '</span>'
      : '';
    return '<div class="doc-ic">' + icon('file', 16) + badge + '</div>';
  };

  V.identityChip = function (d) {
    if (!d.identity) return '<span class="pill pill-gray">' + icon('clock', 13) + 'Reading</span>';
    switch (d.identity.status) {
      case 'match':
        return '<span class="pill pill-green">' + icon('check', 13) + esc(d.identity.party) + '</span>';
      case 'confirmed':
        return '<span class="pill pill-green">' + icon('user', 13) + 'Confirmed by you</span>';
      case 'unknown':
        return '<span class="pill pill-amber">' + icon('help', 13) + 'No name — confirm</span>';
      case 'mismatch':
        return '<span class="pill pill-gray" title="Kept out of this setup">' + esc(d.identity.party) + ' · kept separate</span>';
      case 'excluded':
        return '<span class="pill pill-gray">Left out</span>';
      case 'duplicate':
        return '<span class="pill pill-gray">Repeat upload</span>';
      default:
        return '';
    }
  };

  V.docDates = function (d) {
    const x = App.docMeta(d.id).extraction || {};
    const acc = (x.accounts || [])[0];
    if (acc && acc.history && acc.history.coverageStart) return U.fmtDate(acc.history.coverageStart) + ' – ' + U.fmtDate(acc.history.coverageEnd);
    if (acc && acc.period) return U.fmtDate(acc.period.start) + ' – ' + U.fmtDate(acc.period.end);
    if (x.periodEnd) return 'Tax year ' + x.taxYear;
    if (x.valuationYears) return 'Tax years ' + x.valuationYears.map((y) => y.taxYear).join(', ');
    const balanceFields = ['principal_balance', 'current_balance', 'balance', 'ending_balance'];
    const dated = (x.accounts || []).flatMap((a) => (a.amounts || []).filter((m) => m.asOf && balanceFields.includes(m.field)).map((m) => m.asOf)).sort();
    if (dated.length) return 'Balances as of ' + U.fmtDate(dated[dated.length - 1]);
    if (x.documentDate) return 'Dated ' + U.fmtDate(x.documentDate);
    return 'No date printed';
  };

  // Which of the six balance sheet sections an account belongs to, for accounts saved without one.
  V.sheetFor = function (a) {
    const bySection = { 'Banks & Cash': 'current_assets', 'Accounts Receivable': 'current_assets', Inventory: 'inventory', 'Fixed Assets': 'long_term_assets', 'Long-Term Assets': 'long_term_assets', 'Credit Cards': 'current_liabilities', 'Lines of Credit': 'current_liabilities', Loans: 'long_term_liabilities' };
    if (bySection[a.section]) return bySection[a.section];
    if (a.group === 'equity') return 'equity';
    if (a.group === 'liability') return a.term === 'current' ? 'current_liabilities' : 'long_term_liabilities';
    return a.term === 'current' ? 'current_assets' : 'long_term_assets';
  };

  V.accountIcon = function (a) {
    const t = a.type;
    if (t === 'Bank Account') return 'bank';
    if (t === 'Cash') return 'cash';
    if (t === 'Credit Card') return 'card';
    if (t === 'Line of Credit' || t === 'Loan') return 'loan';
    if (t === 'Land') return 'grid';
    if (t === 'Structure') return 'building';
    if (t === 'Vehicle') return 'car';
    if (t === 'Equipment') return 'tractor';
    if (t === 'Accumulated Depreciation') return 'trending';
    return 'file';
  };

  V.issueIcon = function (i) {
    if (i.status === 'resolved') return '<div class="issue-ic resolved">' + icon('check', 17) + '</div>';
    if (i.severity === 'info') return '<div class="issue-ic info">' + icon('info', 17) + '</div>';
    if (i.owner !== 'customer') return '<div class="issue-ic specialist">' + icon('specialist', 17) + '</div>';
    const m = { identity: 'help', question: 'question', evidence: 'upload', input: 'file', conflict: 'alert' }[i.kind] || 'dot';
    return '<div class="issue-ic customer">' + icon(m, 17) + '</div>';
  };

  V.issueStateLabel = function (i) {
    if (i.status === 'resolved') return '<span class="pill pill-green">' + icon('check', 13) + 'Resolved</span>';
    if (i.status === 'waiting') {
      if (i.owner !== 'customer') return '<span class="pill pill-blue">' + icon('specialist', 13) + (i.answer && i.answer.value === 'await_lender' ? 'Waiting on lender' : 'With specialist') + '</span>';
      return '<span class="pill pill-gray">' + icon('clock', 13) + 'Waiting on a document</span>';
    }
    if (i.owner !== 'customer') return '<span class="pill pill-blue">' + icon('specialist', 13) + 'Specialist</span>';
    return i.severity === 'info' ? '<span class="pill pill-gray">Note</span>' : '<span class="pill pill-amber">Needs you</span>';
  };

  V.answerText = function (i) {
    if (!i.answer) return i.autoResolved || '';
    const opt = (i.options || []).find((o) => o.value === i.answer.value);
    const who = i.answer.by === 'specialist' ? 'Specialist' : i.answer.by === 'agent' ? 'Assistant' : 'You';
    if (i.kind === 'input') return who + ' entered ' + Object.keys(i.answer.value || {}).length + ' prices';
    return who + ': “' + (opt ? opt.label : i.answer.value) + '”' + (i.answer.at ? ' · ' + App.timeAgo(i.answer.at) : '');
  };

  V.moneyCell = function (cents) {
    return '<span class="tabnum">' + U.money(cents) + '</span>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
