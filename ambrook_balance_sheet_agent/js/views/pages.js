/* Page-level views: app shell, Accounts, Balance sheet setup (overview, documents, resolve,
   review, done, area detail), test bench, about, settings. */
(function (root) {
  'use strict';
  const U = root.U;
  const esc = U.esc;
  const V = root.V;

  // ------------------------------------------------------------------ shell

  V.sidebar = function (route) {
    const top = route.split('/')[1] || 'accounts';
    const item = (key, ic, label, href, extra) =>
      '<a class="nav-item' + (top === key ? ' active' : '') + '" href="' + href + '">' + icon(ic, 18) + '<span>' + label + '</span>' + (extra || '') + '</a>';
    const inAccounts = top === 'accounts' || top === 'setup';
    return (
      '<aside class="sidebar">' +
      '<div class="brand">ambrook</div>' +
      '<nav class="nav">' +
      item('search', 'search', 'Search', '#/search', '<kbd>/</kbd>') +
      item('ledger', 'ledger', 'Ledger', '#/ledger') +
      '<a class="nav-item' + (inAccounts ? ' active' : '') + '" href="#/accounts">' + icon('accounts', 18) + '<span>Accounts</span></a>' +
      (inAccounts
        ? '<div class="nav-sub"><a href="#/accounts" class="' + (top === 'accounts' ? 'active' : '') + '">Balances</a><a href="#/setup" class="' + (top === 'setup' ? 'active' : '') + '">Guided setup <span class="nav-new">NEW</span></a></div>'
        : '') +
      item('receipts', 'receipt', 'Receipts', '#/receipts') +
      item('wallet', 'wallet', 'Wallet', '#/wallet') +
      item('bills', 'bills', 'Bills', '#/bills') +
      item('invoices', 'invoices', 'Invoices', '#/invoices') +
      item('analytics', 'analytics', 'Analytics', '#/analytics') +
      item('reports', 'reports', 'Reports', '#/reports') +
      '</nav>' +
      '<div class="nav-bottom">' +
      '<div class="proto-tag"><b>Case prototype.</b> Simulated accounts and data, not the live product.<div style="margin-top:6px;display:flex;gap:10px"><a href="#/about" style="text-decoration:underline">About</a><a href="#/tests" style="text-decoration:underline">Test bench</a><a href="#" data-act="toggle-inspector" style="text-decoration:underline">Inspector</a></div></div>' +
      item('support', 'support', 'Support', '#/support', '<span style="margin-left:auto;color:var(--sidebar-muted)">' + icon('more', 16) + '</span>') +
      item('settings', 'settings', 'Settings', '#/settings') +
      '</div></aside>'
    );
  };

  V.placeholder = function (route) {
    const name = (route.split('/')[1] || '').replace(/^\w/, (c) => c.toUpperCase());
    return (
      '<div class="page"><h1 class="page-title">' + esc(name) + '</h1>' +
      '<div class="card card-pad" style="margin-top:22px;max-width:620px"><div class="row-top">' + icon('info', 20, 'muted') +
      '<div><div class="strong">Not part of this prototype</div><div class="muted small" style="margin-top:4px">This slice covers balance sheet setup. Go to <a class="link" href="#/setup">Balance sheet setup</a> or <a class="link" href="#/accounts">Balances</a>.</div></div></div></div></div>'
    );
  };

  // --------------------------------------------------------------- Accounts

  V.accountsPage = function (st, ev) {
    const accts = st.store.accounts;
    const t = Store.totals(accts);
    const S = st.ws.startDate;
    const readyCount = ev.proposals.filter((p) => p.status === 'ready').length;
    const appliedCount = ev.proposals.filter((p) => p.status === 'applied').length;
    const open = ev.issues.filter((i) => i.status === 'open' && i.owner === 'customer' && i.severity !== 'info').length;
    // The six sections from the help center, each split into the familiar sub-groups.
    const SUB = {
      current_assets: [{ key: 'Banks & Cash' }, { key: 'Accounts Receivable' }],
      inventory: [{ key: 'Inventory', label: 'Grain, feed & livestock' }],
      long_term_assets: [{ key: 'Fixed Assets', label: 'Land, buildings & equipment', alt: ['Long-Term Assets'] }],
      current_liabilities: [{ key: 'Credit Cards' }, { key: 'Lines of Credit' }],
      long_term_liabilities: [{ key: 'Loans' }],
    };
    const sheetOf = (a) => a.sheet || V.sheetFor(a);
    const sheets = Engine.SHEET_SECTIONS.filter((x) => SUB[x.key]).map((x) => {
      const inSheet = accts.filter((a) => sheetOf(a) === x.key);
      const subs = SUB[x.key].map((s) => ({ s, list: inSheet.filter((a) => a.section === s.key || (s.alt || []).includes(a.section)) }));
      const other = inSheet.filter((a) => !subs.some((g) => g.list.includes(a)));
      if (other.length) subs.push({ s: { key: 'Other' }, list: other });
      return { x, subs, total: inSheet.reduce((sum, a) => sum + a.startingBalanceCents, 0) };
    });

    const banner =
      appliedCount && !readyCount && !open
        ? ''
        : '<div class="card card-pad" style="margin:18px 0 6px;display:flex;gap:16px;align-items:center;border-color:#dcd3bd;background:#fffdf8">' +
          '<div class="area-ic" style="background:#f6ecd4;color:#7a5a1c">' + icon('sparkles', 20) + '</div>' +
          '<div style="flex:1"><div class="strong">' + (st.ws.documents.length ? 'Finish setting up your balance sheet' : 'Set up your balance sheet from the documents you already have') + '</div>' +
          '<div class="muted small" style="margin-top:2px">' +
          (st.ws.documents.length
            ? [readyCount ? readyCount + ' changes ready to review' : null, open ? open + ' questions for you' : null, appliedCount ? appliedCount + ' already applied' : null].filter(Boolean).join(' · ') || 'Pick up where you left off.'
            : 'Upload loan statements, a depreciation schedule, or bank statements. We read them, check the dates and math, and draft your opening balances for you to approve.') +
          '</div></div><a class="btn btn-primary" href="#/setup">' + (st.ws.documents.length ? 'Continue setup' : 'Start setup') + '</a></div>';

    const acctRow = (a) => {
      const src = a.source;
      const connected = a.connection && a.connection.status === 'connected';
      let meta = '';
      if (src) meta = '<span class="tag">' + icon('sparkles', 12) + 'Added by setup</span> ' + V.evidence({ evidenceLevel: src.evidenceLevel, basis: src.basis });
      else if (connected) meta = '<span class="tag">' + icon('link', 12) + 'Connected · ' + esc(a.connection.provider) + '</span>' + (a.group === 'liability' ? ' <span class="tag" style="background:var(--amber-bg);color:var(--amber-fg)">Balance not updating</span>' : '');
      return (
        '<div class="bal-row" data-act="open-panel" data-type="account" data-id="' + esc(a.id) + '">' +
        '<span class="acc-ic">' + icon(V.accountIcon(a), 14) + '</span>' +
        '<div><div class="name">' + esc(a.name) + '</div><div class="meta">' + (src && src.assetCount ? U.plural(src.assetCount, 'asset') + ' · ' : '') + (meta || '<span class="muted">' + esc(a.type) + '</span>') + '</div></div>' +
        '<div class="amt">' + U.money(a.startingBalanceCents) + '</div></div>'
      );
    };
    const groupBlock = (sec) => {
      const total = sec.list.reduce((s, a) => s + a.startingBalanceCents, 0);
      return (
        '<div class="bal-group"><div class="bal-group-head">' + icon('chevron-down', 16, 'muted') + esc(sec.s.label || sec.s.key) + '<span class="amt tabnum">' + U.money(total) + '</span></div>' +
        (sec.list.length ? sec.list.map(acctRow).join('') : '<div class="bal-empty">None yet</div>') + '</div>'
      );
    };
    const sheetBlock = (sh) => '<div class="sheet-head">' + esc(sh.x.label) + '<span class="amt tabnum">' + U.money(sh.total) + '</span></div>' + sh.subs.map(groupBlock).join('');
    const group = (g) => sheets.filter((sh) => sh.x.group === g).map(sheetBlock).join('');

    return (
      '<div class="page">' +
      '<div class="page-head"><div><h1 class="page-title">Balances</h1></div><div class="page-actions">' +
      '<button class="btn btn-tips" data-act="menu" data-menu="balance-tips">Tips ' + icon('bulb', 16) + '</button>' +
      '<div class="split-btn"><button class="btn btn-primary" data-act="menu" data-menu="new-account">' + icon('plus', 16) + 'New Account</button><button class="btn btn-primary split-caret" data-act="menu" data-menu="new-account" aria-label="More ways to add accounts">' + icon('chevron-down', 16) + '</button></div></div></div>' +
      '<div class="row"><span class="chip-filter">' + icon('calendar', 15) + 'Opening balances · ' + U.fmtDate(S) + ' ' + icon('chevron-down', 14) + '</span><span class="chip-filter">Accrual ' + icon('chevron-down', 14) + '</span></div>' +
      banner +
      '<div class="stats">' +
      '<div class="stat"><div class="stat-label">Total Assets</div><div class="stat-value tabnum">' + U.moneyShort(t.assets) + '</div><div class="stat-split"><div><div class="k">Current</div><div class="v tabnum">' + U.moneyShort(t.assetsCurrent) + '</div></div><div><div class="k">Long-Term</div><div class="v tabnum">' + U.moneyShort(t.assetsLong) + '</div></div></div></div>' +
      '<div class="stat"><div class="stat-label">Total Liabilities</div><div class="stat-value tabnum">' + U.moneyShort(t.liabilities) + '</div><div class="stat-split"><div><div class="k">Current</div><div class="v tabnum">' + U.moneyShort(t.liabCurrent) + '</div></div><div><div class="k">Long-Term</div><div class="v tabnum">' + U.moneyShort(t.liabLong) + '</div></div></div></div>' +
      '<div class="stat"><div class="stat-label">Equity</div><div class="stat-value tabnum">' + U.moneyShort(t.openingBalanceEquity) + '</div><div class="stat-split"><div><div class="k">Assets − liabilities on ' + U.fmtDate(S, 'short') + '</div><div class="v muted small" style="margin-top:3px">Only as complete as what’s been added</div></div></div></div>' +
      '</div>' +
      '<h2 class="section-title">Assets <span class="muted" style="font-weight:400;font-size:16px;float:right" class="tabnum">' + U.money(t.assets) + '</span></h2>' +
      group('asset') +
      '<h2 class="section-title">Liabilities <span class="muted" style="font-weight:400;font-size:16px;float:right">' + U.money(t.liabilities) + '</span></h2>' +
      group('liability') +
      '<h2 class="section-title">Equities <span class="muted" style="font-weight:400;font-size:16px;float:right">' + U.money(t.openingBalanceEquity) + '</span></h2>' +
      '<div class="bal-group">' +
      [['Opening Balance Equity', t.openingBalanceEquity, 'Balances the opening entries: assets minus liabilities on ' + U.fmtDate(S) + '.'], ['Retained Earnings', 0, 'Profit kept in the business from prior years.'], ['Net Income', 0, 'This year’s profit or loss from tagged transactions.']]
        .map(
          (r) =>
            '<div class="bal-row" style="cursor:default"><span class="acc-ic">' + icon('scale', 14) + '</span><div><div class="name">' + r[0] + ' <span class="sys-tag">System generated</span></div><div class="meta">' + r[2] + '</div></div><div class="amt">' + U.money(r[1]) + '</div></div>'
        )
        .join('') +
      '</div></div>'
    );
  };

  // ------------------------------------------------------------ Setup shell

  function setupHeader(st, ev, tab) {
    const counts = App.counts(ev);
    const tabs = [
      ['overview', 'Overview', null],
      ['documents', 'Documents', counts.docs ? '<span class="count">' + counts.docs + '</span>' : ''],
      ['resolve', 'To resolve', counts.needsYou ? '<span class="count count-amber">' + counts.needsYou + '</span>' : counts.openOther ? '<span class="count">' + counts.openOther + '</span>' : ''],
      ['review', 'Review changes', counts.ready ? '<span class="count count-green">' + counts.ready + '</span>' : ''],
    ];
    const S = st.ws.startDate;
    return (
      '<div class="crumbs"><a href="#/accounts">Accounts</a>' + icon('chevron-right', 13) + '<span>Balance sheet setup</span></div>' +
      '<div class="page-head"><div><h1 class="page-title">Balance sheet setup</h1>' +
      '<div class="page-sub"><span class="biz-chip"><span class="avatar">' + esc(st.business.initials) + '</span>' + esc(st.business.name) + '</span><span class="divider-dot"></span>' +
      '<span>Books start</span><button class="btn btn-secondary btn-xs" data-act="menu" data-menu="start">' + icon('calendar', 13) + U.fmtDate(S, 'long') + icon('chevron-down', 13) + '</button>' +
      (App.state.ui.processing ? '<span class="divider-dot"></span><span class="progress-note">' + icon('reset', 14, 'spin') + 'Reading documents…</span>' : '') +
      '</div></div><div class="page-actions">' +
      '<button class="btn btn-ghost" data-act="toggle-inspector" title="See each step the assistant took">' + icon('code', 16) + 'Inspector</button>' +
      '<button class="btn btn-tips" data-act="menu" data-menu="tips">Tips ' + icon('bulb', 16) + '</button>' +
      '<button class="btn btn-primary" data-act="open-panel" data-type="add">' + icon('upload', 16) + 'Add documents</button>' +
      '</div></div>' +
      '<div class="tabs">' + tabs.map((t) => '<a class="tab' + (tab === t[0] ? ' active' : '') + '" href="#/setup' + (t[0] === 'overview' ? '' : '/' + t[0]) + '">' + t[1] + (t[2] || '') + '</a>').join('') + '</div>'
    );
  }

  V.setupPage = function (st, ev, sub) {
    let body;
    const tab = ['documents', 'resolve', 'review', 'done'].includes(sub) ? sub : sub && sub.startsWith('area') ? 'overview' : 'overview';
    if (sub === 'documents') body = documentsTab(st, ev);
    else if (sub === 'resolve') body = resolveTab(st, ev);
    else if (sub === 'review') body = reviewTab(st, ev);
    else if (sub === 'done') body = doneTab(st, ev);
    else if (sub && sub.startsWith('area-')) body = areaTab(st, ev, sub.slice(5));
    else body = overviewTab(st, ev);
    return '<div class="page' + (sub === 'review' ? ' page-wide' : '') + '">' + setupHeader(st, ev, tab === 'done' ? 'review' : tab) + body + '</div>';
  };

  // --------------------------------------------------------------- Overview

  function overviewTab(st, ev) {
    const hasDocs = st.ws.documents.length > 0;
    const tip = st.ui.dismissed.howItWorks
      ? ''
      : '<div class="callout" style="margin-bottom:20px">' + icon('bulb', 18) + '<div><div><b>How this works.</b> Upload whatever you have: loan statements, your depreciation schedule, bank statements. The assistant reads each one, checks that it’s yours, that the dates line up with ' + U.fmtDate(st.ws.startDate, 'long') + ', and that the math adds up. It drafts your opening balances and shows where every number came from. Nothing changes on your balance sheet until you approve it.</div><div class="callout-actions"><button class="callout-link" data-act="dismiss" data-key="howItWorks">Dismiss</button><a class="callout-link" href="#/about">What’s real in this prototype</a></div></div></div>';

    if (!hasDocs) {
      return (
        tip +
        '<div class="overview-grid"><div class="card">' + areaCards(st, ev) + '</div><div class="stack">' +
        '<div class="card card-pad"><div class="dropzone" data-drop="1"><div>' + icon('upload', 26, 'muted') + '</div><div class="big">Drop statements and schedules here</div><div class="small muted">PDFs of loan statements, depreciation schedules, bank statements, or a balance sheet from your banker</div>' +
        '<div class="row" style="justify-content:center;margin-top:12px;gap:8px"><button class="btn btn-secondary btn-sm" data-act="pick-file">Choose files</button></div></div>' +
        '<div style="margin-top:14px" class="callout plain">' + icon('flask', 18) + '<div><b>Demo:</b> load the seven sample case documents. Four belong to other businesses. The assistant should set those aside.<div class="callout-actions"><button class="btn btn-primary btn-sm" data-act="add-samples">Use the 7 sample documents</button></div></div></div>' +
        '</div></div></div>'
      );
    }

    const docs = ev.docs;
    return (
      tip +
      '<div class="overview-grid"><div class="stack">' +
      '<div class="row"><h2 class="sub-title" style="margin:0">Your balance sheet on ' + U.fmtDate(st.ws.startDate, 'long') + '</h2></div>' +
      '<div class="card">' + areaCards(st, ev) + '</div>' +
      checklistCard(st, ev) +
      '</div><div class="stack">' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Documents</h3><span class="count">' + docs.length + '</span><span class="spacer"></span><button class="btn btn-ghost btn-sm" data-act="open-panel" data-type="add">' + icon('plus', 15) + 'Add</button></div>' +
      docs
        .map(
          (d) =>
            '<div class="doc-mini" data-act="open-doc" data-doc="' + esc(d.id) + '">' + V.docIcon(d) + '<div style="min-width:0;flex:1"><div class="fn">' + esc(d.filename) + '</div><div class="dt">' +
            (d.status === 'processed' ? esc(d.docTypeLabel || '') : '<span class="pulse">' + esc(App.statusText(d.status)) + '</span>') +
            '</div><div style="margin-top:4px">' + (d.status === 'processed' ? V.identityChip(d) : '') + (d.synthetic ? ' <span class="tag tag-synth">Synthetic</span>' : '') + (d.live ? ' <span class="tag tag-live">Live extraction</span>' : '') + '</div></div></div>'
        )
        .join('') +
      '</div>' +
      activityCard(st) +
      '</div></div>'
    );
  }

  function areaCards(st, ev) {
    const A = ev.areas;
    const S = st.ws.startDate;
    const cards = [];

    // Bank accounts & cards
    {
      const b = ev.bank[0];
      const lines = [];
      let next = '';
      if (b) {
        const acc = b.account;
        lines.push(icon('link', 14, 'muted') + '<span>' + esc(acc.name) + ' is connected. Ambrook started it at <b class="tabnum">' + U.money(acc.startingBalanceCents) + '</b>.</span>');
        const p = ev.proposals.find((x) => x.area === 'bank');
        if (p && p.status !== 'applied') {
          lines.push(icon('alert', 14, 'st-warn') + '<span>Your Dec 31 statement shows <b class="tabnum">' + U.money(p.account.startingBalanceCents) + '</b> (' + U.money(p.deltaCents, { sign: true }) + ').</span>');
          next = '<button class="btn btn-secondary btn-sm" data-act="open-panel" data-type="proposal" data-id="' + esc(p.id) + '">Review the correction</button>';
        } else if (p && p.status === 'applied') {
          lines.push(icon('check-circle', 14, 'st-pass') + '<span>Checked against your statement and corrected.</span>');
        } else {
          lines.push(icon('clock', 14, 'st-warn') + '<span>Not checked against a statement yet. Connections don’t always start on the right day.</span>');
          const iss = ev.issues.find((i) => i.area === 'bank' && i.status !== 'resolved');
          if (iss) next = '<button class="btn btn-secondary btn-sm" data-act="open-panel" data-type="issue" data-id="' + esc(iss.id) + '">' + icon('upload', 14) + 'Upload December statement</button>';
        }
        lines.push(icon('card', 14, 'muted') + '<span class="muted">No credit cards connected. Covered in “Anything we might be missing?”</span>');
      }
      cards.push(areaCard('bank', 'Bank accounts & credit cards', A.bank.status, lines, next));
    }

    // Loans
    {
      const props = A.loans.proposals;
      const lines = [];
      let next = '';
      if (!props.length && !A.loans.docs.length) {
        const unconfirmed = ev.docs.filter((d) => d.identity && d.identity.status === 'unknown');
        lines.push('<span class="muted">' + (unconfirmed.length ? 'A loan summary is waiting for you to confirm it’s yours.' : 'Upload a statement for each loan and line of credit. We use the principal balance, never the payoff or amount due.') + '</span>');
        if (unconfirmed.length) next = '<button class="btn btn-primary btn-sm" data-act="open-panel" data-type="issue" data-id="identity:' + esc(unconfirmed[0].id) + '">Confirm the document</button>';
      } else {
        const n = (s) => props.filter((p) => p.status === s).length;
        lines.push('<span>' + props.length + ' account' + (props.length === 1 ? '' : 's') + ' found in ' + A.loans.docs.length + ' document' + (A.loans.docs.length === 1 ? '' : 's') + ', totaling <b class="tabnum">' + U.money(props.filter((p) => p.account.startingBalanceCents != null && p.status !== 'needs_info').reduce((s, p) => s + p.account.startingBalanceCents, 0)) + '</b> in principal where we have a balance.</span>');
        lines.push(
          '<div class="kpis">' +
            (n('ready') ? '<span>' + icon('check-circle', 14, 'st-pass') + n('ready') + ' ready to review</span>' : '') +
            (n('needs_info') ? '<span>' + icon('clock', 14, 'st-warn') + n('needs_info') + ' need info</span>' : '') +
            (n('blocked') ? '<span>' + icon('specialist', 14, 'muted') + n('blocked') + ' with specialist</span>' : '') +
            (n('applied') ? '<span>' + icon('check', 14, 'st-pass') + n('applied') + ' on balance sheet</span>' : '') +
            '</div>'
        );
        const match = ev.candidates.find((c) => c.match && !c.match.appliedFromSetup && c.kind !== 'bank');
        if (match) lines.push(icon('merge', 14, 'muted') + '<span class="muted">' + esc(match.displayName) + ' matches your connected account “' + esc(match.match.account.name) + '”. We’ll update that one instead of adding a duplicate.</span>');
        const q = A.loans.issues.find((i) => i.owner === 'customer' && i.status === 'open' && i.severity !== 'info');
        if (q) next = '<button class="btn btn-primary btn-sm" data-act="open-panel" data-type="issue" data-id="' + esc(q.id) + '">Answer: ' + esc(q.title) + '</button>';
      }
      next += (props.length ? ' <a class="btn btn-ghost btn-sm" href="#/setup/area-loans">See all ' + icon('arrow-right', 14) + '</a>' : '');
      cards.push(areaCard('loans', 'Loans & lines of credit', A.loans.status, lines, next));
    }

    // Fixed assets
    {
      const set = ev.assetSets.find((s) => s.kind === 'depreciation_schedule');
      const lines = [];
      let next = '';
      if (!set) {
        const val = ev.assetSets.find((s) => s.kind === 'property_tax_valuation');
        lines.push('<span class="muted">' + (val ? 'We have a property-tax valuation, which lists equipment but not book values. Your depreciation schedule (from last year’s tax return) is the starting point.' : 'Your depreciation schedule from last year’s tax return is the starting point. Your accountant can send it.') + '</span>');
      } else {
        const disposed = set.rows.filter((r) => r.disposed).length;
        lines.push('<span>' + set.rows.length + ' assets on your ' + set.taxYear + ' depreciation schedule' + (disposed ? ', ' + disposed + ' marked disposed' : '') + '. Cost <b class="tabnum">' + U.money(set.costCents, { noCents: true }) + '</b>, accumulated depreciation <b class="tabnum">' + U.money(set.accumCents, { noCents: true }) + '</b>.</span>');
        if (set.footing.length) {
          const iss = ev.issues.find((i) => i.id === 'footing:' + set.docId);
          lines.push(icon(iss && iss.status === 'resolved' ? 'check-circle' : 'alert', 14, iss && iss.status === 'resolved' ? 'st-pass' : 'st-warn') + '<span>' + (iss && iss.status === 'resolved' ? 'Specialist confirmed the listed assets; section totals were typos.' : 'Section totals don’t match the listed assets, so a specialist is checking with your preparer.') + '</span>');
        }
        if (set.gapDays > 0) lines.push(icon('calendar', 14, 'muted') + '<span class="muted">Schedule ends ' + U.fmtDate(set.periodEnd) + '. We ask about anything bought or sold since.</span>');
        const q = A.assets.issues.find((i) => i.owner === 'customer' && i.status === 'open' && i.severity !== 'info');
        if (q) next = '<button class="btn btn-primary btn-sm" data-act="open-panel" data-type="issue" data-id="' + esc(q.id) + '">Answer: ' + esc(q.title) + '</button>';
        next += ' <a class="btn btn-ghost btn-sm" href="#/setup/area-assets">See assets ' + icon('arrow-right', 14) + '</a>';
      }
      cards.push(areaCard('assets', 'Land, buildings & equipment', A.assets.status, lines, next));
    }

    // Other
    {
      const o = A.other;
      const lines = ['<span>' + (o.answered ? o.answered + ' of ' + o.total + ' answered.' : 'Eight quick questions so nothing gets left off: other loans, cards, inventory, money owed.') + '</span>', '<span class="muted small">Opening balance equity is calculated from everything else, so it’s only as complete as what’s been added.</span>'];
      cards.push(areaCard('other', 'Anything we might be missing?', o.status, lines, '<a class="btn btn-ghost btn-sm" href="#checklist" data-act="scroll" data-target="checklist">Answer below ' + icon('chevron-down', 14) + '</a>'));
    }
    return cards.join('');
  }

  function areaCard(key, title, status, lines, next) {
    const ic = { bank: 'bank', loans: 'loan', assets: 'tractor', other: 'question' }[key];
    return (
      '<div class="area-card"><div class="area-ic">' + icon(ic, 20) + '</div><div style="flex:1;min-width:0"><div class="row"><div class="area-title">' + esc(title) + '</div><span class="spacer"></span>' + V.areaStatus(status) + '</div>' +
      '<div class="area-lines">' + lines.map((l) => '<div class="area-line">' + l + '</div>').join('') + '</div>' +
      (next ? '<div class="area-next">' + next + '</div>' : '') + '</div></div>'
    );
  }

  function checklistCard(st, ev) {
    return (
      '<div class="card" id="checklist"><div class="card-head"><h3 class="card-title">Anything we might be missing?</h3><span class="muted small">Documents can’t show what isn’t in them. Your answers are recorded as your confirmation.</span></div>' +
      '<table class="table table-compact"><tbody>' +
      ev.checklist
        .map(
          (c) =>
            '<tr><td style="width:55%"><div class="strong" style="font-weight:550">' + esc(c.label) + '</div><div class="muted xsmall">' + esc(c.hint) + '</div></td><td class="num"><div class="options" style="justify-content:flex-end">' +
            [['none', 'None'], ['yes', 'Yes'], ['unsure', 'Not sure']].map((o) => '<button class="opt btn-xs' + (c.answer === o[0] ? ' selected' : '') + '" style="padding:4px 10px" data-act="answer" data-issue="check:' + c.id + '" data-value="' + o[0] + '">' + o[1] + '</button>').join('') +
            '</div>' + (c.answer === 'yes' ? '<div class="xsmall" style="margin-top:4px;color:var(--amber-fg)">Added to your to-do list: upload a statement or list it for us.</div>' : c.answer === 'unsure' ? '<div class="xsmall muted" style="margin-top:4px">We’ll flag it for your specialist call.</div>' : '') + '</td></tr>'
        )
        .join('') +
      '</tbody></table></div>'
    );
  }

  function activityCard(st) {
    const log = st.ws.log.slice(-40).reverse();
    return (
      '<div class="card"><div class="card-head"><h3 class="card-title">Assistant activity</h3><span class="spacer"></span><button class="btn btn-ghost btn-xs" data-act="toggle-inspector">' + icon('code', 14) + 'Inspect</button></div>' +
      '<div class="activity">' +
      (log.length
        ? log.map((e) => '<div class="act' + (e.running ? ' running' : '') + '"><div class="t">' + esc(App.clock(e.at)) + '</div><div><div class="tool">' + esc(e.tool) + '</div><div>' + esc(e.summary) + '</div></div></div>').join('')
        : '<div class="empty small">Nothing yet</div>') +
      '</div></div>'
    );
  }

  // -------------------------------------------------------------- Documents

  function documentsTab(st, ev) {
    if (!ev.docs.length) return '<div class="card empty">' + icon('file', 28) + '<div style="margin-top:8px">No documents yet.</div><div style="margin-top:12px"><button class="btn btn-primary" data-act="open-panel" data-type="add">Add documents</button></div></div>';
    return (
      '<div class="card"><table class="table"><thead><tr><th>Document</th><th>What it is</th><th>Business</th><th>Covers</th><th>Found</th><th>Checks</th><th></th></tr></thead><tbody>' +
      ev.docs
        .map((d) => {
          const bad = (d.checks || []).filter((c) => c.status === 'warn' || c.status === 'fail' || c.status === 'needs_info');
          const found = d.status !== 'processed' ? '' : d.accountsFound ? d.accountsFound + ' account' + (d.accountsFound === 1 ? '' : 's') : d.assetsFound ? d.assetsFound + ' assets' : '—';
          return (
            '<tr class="click' + (d.included || d.status !== 'processed' ? '' : ' dim') + '" data-act="open-doc" data-doc="' + esc(d.id) + '">' +
            '<td><div class="row">' + V.docIcon(d) + '<div><div style="font-weight:550">' + esc(d.filename) + '</div><div class="xsmall muted">' + (App.docMeta(d.id).pageCount ? U.plural(App.docMeta(d.id).pageCount, 'page') : 'PDF') + (d.synthetic ? ' · <span class="tag tag-synth">Synthetic</span>' : d.live ? ' · <span class="tag tag-live">Live extraction</span>' : ' · <span class="tag tag-cached">Sample</span>') + '</div></div></div></td>' +
            '<td>' + (d.status === 'processed' ? esc(d.docTypeLabel) + '<div class="xsmall muted">' + esc(d.issuer || '') + '</div>' : d.status === 'needs_key' ? '<span class="muted">Needs an API key to read.</span> <a class="link small" href="#/settings">Add one in Settings</a>' : d.status === 'error' ? '<span class="st-fail small">' + esc(App.statusText(d.status)) + '</span>' + (App.state.ws.documents.find((x) => x.id === d.id).error ? '<div class="xsmall muted">' + esc(App.state.ws.documents.find((x) => x.id === d.id).error) + '</div>' : '') : '<span class="pulse muted">' + esc(App.statusText(d.status)) + '</span>') + '</td>' +
            '<td>' + (d.status === 'processed' ? V.identityChip(d) : '') + '</td>' +
            '<td class="small">' + (d.status === 'processed' ? esc(V.docDates(d)) : '') + '</td>' +
            '<td class="small">' + found + '</td>' +
            '<td class="small">' + (d.status !== 'processed' ? '' : bad.length ? bad.map((c) => '<div class="row" style="gap:5px">' + V.checkIcon(c.status) + esc(c.label) + '</div>').join('') : '<div class="row" style="gap:5px">' + V.checkIcon('pass') + 'All clear</div>') + '</td>' +
            '<td style="width:40px"><button class="btn btn-ghost btn-xs btn-icon" data-act="remove-doc" data-id="' + esc(d.id) + '" title="Remove from this setup" aria-label="Remove ' + esc(d.filename) + '">' + icon('x', 14) + '</button></td></tr>'
          );
        })
        .join('') +
      '</tbody></table></div>' +
      '<p class="small muted" style="margin-top:12px">Sample documents use a cached extraction (tools/extract_samples.py) so the demo runs offline. Checks, questions, and proposals are computed live in the browser. Add an Anthropic API key in <a class="link" href="#/settings">Settings</a> to read your own PDFs with Claude.</p>'
    );
  }

  // --------------------------------------------------------------- Resolve

  function issueCard(i, ev) {
    const affects = (i.affects || []).map((k) => ev.candidates.find((c) => c.key === k)).filter(Boolean);
    const assets = (i.affects || []).some((a) => a.startsWith('assets:'));
    const quick = i.status === 'open' && i.owner === 'customer' && i.options.length && (i.kind === 'question' || i.kind === 'identity') && i.options.length <= 3;
    return (
      '<div class="issue">' + V.issueIcon(i) + '<div style="flex:1;min-width:0">' +
      '<div class="row" style="align-items:flex-start"><div class="issue-title" style="flex:1">' + esc(i.title) + '</div>' + V.issueStateLabel(i) + '</div>' +
      '<div class="issue-body">' + esc(i.body) + '</div>' +
      '<div class="issue-meta">' +
      (affects.length ? '<span>' + icon('loan', 13) + ' Affects ' + (affects.length === 1 ? esc(affects[0].displayName) : affects.length + ' accounts') + '</span>' : '') +
      (assets ? '<span>' + icon('tractor', 13) + ' Affects fixed assets</span>' : '') +
      (i.severity === 'blocking' && i.status !== 'resolved' ? '<span style="color:var(--red-fg)">' + icon('alert', 13) + ' Holds back a balance</span>' : '') +
      (i.severity === 'non_blocking' && i.status !== 'resolved' ? '<span>' + icon('info', 13) + ' Doesn’t hold back your opening balance</span>' : '') +
      '</div>' +
      (i.answer || i.autoResolved ? '<div class="answer-line">' + icon('check', 13, 'st-pass') + esc(V.answerText(i)) + (i.answer ? ' <button class="link-muted" data-act="clear-answer" data-issue="' + esc(i.id) + '">Change</button>' : '') + '</div>' : '') +
      '<div class="issue-actions">' +
      (quick ? i.options.map((o) => '<button class="opt" data-act="answer" data-issue="' + esc(i.id) + '" data-value="' + esc(o.value) + '">' + esc(o.label) + '</button>').join('') : '') +
      '<button class="btn btn-ghost btn-sm" data-act="open-panel" data-type="issue" data-id="' + esc(i.id) + '">' + (quick ? 'Details' : i.status === 'resolved' ? 'View' : 'Open') + icon('chevron-right', 14) + '</button>' +
      '</div></div></div>'
    );
  }

  function resolveTab(st, ev) {
    const all = ev.issues;
    const needsYou = all.filter((i) => i.status === 'open' && i.owner === 'customer' && i.severity !== 'info');
    const specialist = all.filter((i) => i.status !== 'resolved' && i.owner !== 'customer' && i.severity !== 'info');
    const waiting = all.filter((i) => i.status === 'waiting' && i.owner === 'customer');
    const resolved = all.filter((i) => i.status === 'resolved' || i.severity === 'info');
    const seen = Object.keys(st.ws.seenIssues).filter((id) => !all.some((i) => i.id === id) && st.ws.seenIssues[id].startDate === st.ws.startDate && st.ws.documents.length).map((id) => st.ws.seenIssues[id]);
    const group = (title, list, ic, note) =>
      list.length ? '<div class="group-label">' + icon(ic, 15) + title + ' <span class="count">' + list.length + '</span>' + (note ? '<span class="muted" style="font-weight:400">' + note + '</span>' : '') + '</div><div class="card">' + list.map((i) => issueCard(i, ev)).join('') + '</div>' : '';
    if (!all.length) return '<div class="card empty">' + icon('check-circle', 28) + '<div style="margin-top:8px">Nothing to resolve yet. Add documents to get started.</div></div>';
    return (
      (needsYou.length ? '' : '<div class="callout success" style="margin-bottom:8px">' + icon('check-circle', 18) + '<div>Nothing needs you right now.' + (specialist.length ? ' ' + specialist.length + ' item' + (specialist.length === 1 ? ' is' : 's are') + ' with an Ambrook specialist.' : '') + '</div></div>') +
      group('Needs you', needsYou, 'user', 'Only facts the documents can’t tell us') +
      group('With Ambrook specialist', specialist, 'specialist', 'Conflicting lender figures or policy calls. You won’t be asked to pick.') +
      group('Waiting on a document', waiting, 'clock') +
      group('Resolved and notes', resolved, 'check-circle') +
      (seen.length
        ? '<div class="group-label">' + icon('check-circle', 15) + 'Resolved by new documents <span class="count">' + seen.length + '</span></div><div class="card">' +
          seen.map((s) => '<div class="issue"><div class="issue-ic resolved">' + icon('check', 17) + '</div><div><div class="issue-title">' + esc(s.title) + '</div><div class="issue-body">No longer needed after new evidence arrived. The balance is now supported directly.</div></div></div>').join('') + '</div>'
        : '')
    );
  }

  // ---------------------------------------------------------------- Review

  function reviewTab(st, ev) {
    const P = ev.proposals;
    if (!P.length) return '<div class="card empty">' + icon('layers', 28) + '<div style="margin-top:8px">No proposed changes yet.</div></div>';
    const ready = P.filter((p) => p.status === 'ready');
    const approved = ready.filter((p) => p.approved);
    const stale = P.filter((p) => p.approvalStale);
    const notReady = P.filter((p) => p.status === 'needs_info' || p.status === 'blocked');
    const applied = P.filter((p) => p.status === 'applied');

    const row = (p, selectable) => {
      const a = p.account;
      const blocker = (p.blockers || []).map((b) => ev.issues.find((i) => i.id === b)).filter(Boolean)[0];
      return (
        '<div class="review-row clickable" data-act="open-panel" data-type="proposal" data-id="' + esc(p.id) + '">' +
        '<div>' + (selectable ? '<input type="checkbox" class="cbx" data-act="approve" data-id="' + esc(p.id) + '"' + (p.approved ? ' checked' : '') + ' aria-label="Approve">' : p.status === 'applied' ? '<span class="st-pass">' + icon('check', 16) + '</span>' : '<input type="checkbox" class="cbx" disabled>') + '</div>' +
        '<div style="min-width:0"><div style="font-weight:550">' + esc(a.name) + '</div><div class="xsmall muted">' + esc(a.type) + (a.assetCount ? ' · ' + U.plural(a.assetCount, 'asset') : '') + ' · ' + (p.action === 'update' ? 'Update existing account' : 'New account') + (a.stopSync ? ' · Stop Sync' : '') + '</div>' +
        (p.approvalStale ? '<div class="stale">' + icon('alert', 13) + 'Changed since you approved it. Review again.</div>' : '') + '</div>' +
        '<div class="small">' + (blocker && p.status !== 'ready' && p.status !== 'applied' ? '<span class="muted">' + esc(blocker.title) + '</span>' : V.evidence(p)) + '</div>' +
        '<div class="num">' + (a.startingBalanceCents != null ? '<div class="tabnum" style="font-weight:550">' + U.money(a.startingBalanceCents) + '</div>' : '<span class="muted">—</span>') + (p.before && p.status !== 'applied' ? '<div class="was">' + U.money(p.before.startingBalanceCents) + '</div>' : '') + '</div>' +
        '<div style="text-align:right">' + V.proposalStatus(p, ev) + '</div></div>'
      );
    };
    const section = (title, list, selectable, extra) =>
      list.length ? '<div class="review-section-head">' + title + ' <span class="count">' + list.length + '</span>' + (extra || '') + '</div>' + list.map((p) => row(p, selectable)).join('') : '';

    const byArea = (list, area) => list.filter((p) => p.area === area);
    const allChecked = ready.length && approved.length === ready.length;
    const eff = App.effect(ev, approved);
    const lastFail = st.ui.lastApply && st.ui.lastApply.status === 'failed' ? st.ui.lastApply : null;

    return (
      '<div class="callout" style="margin-bottom:16px">' + icon('shield', 18) + '<div>Tick each change you agree with. Approving records <b>that you reviewed this version</b>; if new evidence changes a number later, the approval clears and it comes back here. Items that still need information are listed below and won’t be applied.</div></div>' +
      (lastFail ? '<div class="callout danger" style="margin-bottom:16px">' + icon('x-circle', 18) + '<div><b>Nothing was changed.</b> ' + esc(lastFail.error) + ' All writes in a batch succeed together or not at all, so your balance sheet is exactly as it was. You can try again.</div></div>' : '') +
      (stale.length ? '<div class="callout warn" style="margin-bottom:16px">' + icon('alert', 18) + '<div>' + stale.length + ' approval' + (stale.length === 1 ? '' : 's') + ' cleared because the numbers changed after you approved.</div></div>' : '') +
      '<div class="card">' +
      '<div class="review-row head"><div>' + (ready.length ? '<input type="checkbox" class="cbx" data-act="approve-all"' + (allChecked ? ' checked' : '') + ' aria-label="Approve all">' : '') + '</div><div>Account</div><div>Evidence</div><div style="text-align:right">Opening balance</div><div style="text-align:right">Status</div></div>' +
      section('Liabilities', byArea(ready, 'loans'), true) +
      section('Bank accounts', byArea(ready, 'bank'), true) +
      section('Land, buildings & equipment', byArea(ready, 'assets'), true) +
      section('Not ready yet', notReady, false, '<span class="muted small" style="font-weight:400">Resolve these in To resolve</span>') +
      section('Already on your balance sheet', applied, false) +
      '</div>' +
      '<div class="effect-bar">' +
      '<div><div class="k">Approved</div><div class="v">' + approved.length + ' of ' + ready.length + '</div></div>' +
      '<div><div class="k">Assets</div><div class="v">' + U.money(eff.after.assets) + ' <span class="small ' + (eff.dAssets ? '' : 'muted') + '">(' + U.money(eff.dAssets, { sign: true }) + ')</span></div></div>' +
      '<div><div class="k">Liabilities</div><div class="v">' + U.money(eff.after.liabilities) + ' <span class="small ' + (eff.dLiab ? '' : 'muted') + '">(' + U.money(eff.dLiab, { sign: true }) + ')</span></div></div>' +
      '<div><div class="k">Opening balance equity (system)</div><div class="v">' + U.money(eff.after.openingBalanceEquity) + '</div></div>' +
      '<span class="spacer"></span>' +
      '<button class="btn btn-ghost btn-sm" data-act="export-import" title="Download approved new accounts in the Accounts import template columns (Account Name, Account Type, Opening Date, Opening Balance)"' + (approved.some((p) => p.action === 'create') ? '' : ' disabled') + '>' + icon('download', 14) + 'Export for import</button>' +
      '<button class="btn btn-ghost btn-sm" data-act="apply" data-fail="1" title="Demo: make the 2nd write fail to show all-or-nothing apply"' + (approved.length < 2 ? ' disabled' : '') + '>' + icon('flask', 14) + 'Simulate failure</button>' +
      '<button class="btn btn-green" data-act="apply"' + (approved.length ? '' : ' disabled') + '>Apply ' + approved.length + ' change' + (approved.length === 1 ? '' : 's') + ' ' + icon('arrow-right', 16) + '</button>' +
      '</div>'
    );
  }

  // ------------------------------------------------------------------ Done

  function doneTab(st, ev) {
    const r = st.ui.lastApply;
    if (!r) return '<div class="card empty">No recent changes. <a class="link" href="#/setup/review">Review changes</a></div>';
    if (r.status === 'already_applied') {
      return '<div class="card card-pad"><div class="result-hero"><div class="ok">' + icon('check', 22) + '</div><div><h2 style="margin:0 0 4px">Already applied</h2><div class="muted">These exact approvals were applied ' + App.timeAgo(r.at) + '. Nothing was written twice.</div><div style="margin-top:14px"><a class="btn btn-primary" href="#/accounts">View balances</a></div></div></div></div>';
    }
    const items = r.items || [];
    const remaining = ev.issues.filter((i) => i.status !== 'resolved' && i.severity !== 'info');
    const notReady = ev.proposals.filter((p) => p.status === 'needs_info' || p.status === 'blocked');
    const t = Store.totals(st.store.accounts);
    return (
      '<div class="card card-pad"><div class="result-hero"><div class="ok">' + icon('check', 22) + '</div><div style="flex:1"><h2 style="margin:0 0 4px;font-size:22px">' + items.length + ' change' + (items.length === 1 ? '' : 's') + ' applied to your balance sheet</h2>' +
      '<div class="muted">Opening balances on ' + U.fmtDate(st.ws.startDate, 'long') + '. Each account keeps a link to the documents and answers behind it.</div>' +
      '<div class="row" style="margin-top:14px"><a class="btn btn-primary" href="#/accounts">View balances</a><button class="btn btn-secondary" data-act="undo" data-id="' + esc(r.applyId) + '">' + icon('undo', 15) + 'Undo this apply</button><span class="muted xsmall mono">' + esc(r.applyId) + '</span></div></div></div>' +
      '<table class="table table-compact" style="margin-top:18px"><thead><tr><th>Account</th><th>Change</th><th class="num">Before</th><th class="num">After</th></tr></thead><tbody>' +
      items.map((it) => '<tr><td>' + esc(it.name) + '</td><td>' + (it.action === 'create' ? 'Created' : 'Updated') + '</td><td class="num">' + (it.before ? U.money(it.before.startingBalanceCents) : '—') + '</td><td class="num">' + U.money(it.after.startingBalanceCents) + '</td></tr>').join('') +
      '</tbody></table></div>' +
      '<div class="overview-grid" style="margin-top:22px"><div class="stack">' +
      '<h2 class="sub-title">What’s left</h2><div class="card">' +
      (remaining.length || notReady.length
        ? remaining.map((i) => '<div class="issue">' + V.issueIcon(i) + '<div style="flex:1"><div class="issue-title">' + esc(i.title) + '</div><div class="issue-meta">' + V.issueStateLabel(i) + '</div></div><button class="btn btn-ghost btn-sm" data-act="open-panel" data-type="issue" data-id="' + esc(i.id) + '">Open' + icon('chevron-right', 14) + '</button></div>').join('')
        : '<div class="empty small">Nothing outstanding for the areas covered by your documents.</div>') +
      '</div>' +
      '<h2 class="sub-title" style="margin-top:22px">Next: keep these balances right</h2>' +
      '<div class="card card-pad stack-sm small">' +
      '<div class="row-top">' + icon('ledger', 18, 'muted') + '<div><b>Loan payments from here on.</b> When a payment to one of these lenders clears your bank, it should be split into principal (lowers the loan) and interest (an expense). The next stage matches those payments to each loan and proposes the split from the lender’s statement.' + (ev.discoveries.some((d) => d.linkedTo) ? ' We already spotted one in your December checking statement: ' + esc(ev.discoveries.find((d) => d.linkedTo).descriptions[0]) + ' → ' + esc(ev.discoveries.find((d) => d.linkedTo).linkedTo) + '.' : '') + '</div></div>' +
      '<div class="row-top">' + icon('clock', 18, 'muted') + '<div><b>Not built in this prototype.</b> Reconciliation through today, lender statement retrieval, and posting depreciation each year.</div></div>' +
      '</div></div><div class="stack"><div class="card card-pad"><div class="eyebrow">Balances on ' + U.fmtDate(st.ws.startDate) + '</div>' +
      '<div class="kv" style="margin-top:10px"><div class="k">Assets</div><div class="tabnum">' + U.money(t.assets) + '</div><div class="k">Liabilities</div><div class="tabnum">' + U.money(t.liabilities) + '</div><div class="k">Opening equity</div><div class="tabnum">' + U.money(t.openingBalanceEquity) + '</div></div>' +
      '<div class="small muted" style="margin-top:10px">Balances add up by construction. That doesn’t prove every asset and debt is here, so the checklist and open items stay visible until they’re done.</div></div></div></div>'
    );
  }

  // ---------------------------------------------------------- Area detail

  function areaTab(st, ev, area) {
    const back = '<a class="link-muted" href="#/setup">' + icon('arrow-left', 14) + ' Overview</a>';
    if (area === 'assets') {
      const set = ev.assetSets.find((s) => s.kind === 'depreciation_schedule');
      if (!set) return back + '<div class="card empty" style="margin-top:12px">No depreciation schedule yet.</div>';
      const G = Engine.ASSET_GROUPS;
      const props = ev.proposals.filter((p) => p.area === 'assets');
      const FL = { cost: 'Cost', sec179: 'Section 179', basis: 'Basis', begAccum: 'Beginning accum.', curDeduction: 'Current year', endAccum: 'Ending accum.' };
      const footIssue = ev.issues.find((i) => i.id === 'footing:' + set.docId);
      const groupsHtml = Object.keys(G)
        .filter((g) => set.rows.some((r) => r.group === g))
        .map((g) => {
          const rows = set.rows.filter((r) => r.group === g);
          const p = props.find((x) => x.id === 'asset:' + set.docId + ':' + g);
          const grp = set.groups[g];
          return (
            '<div class="review-section-head">' + icon(G[g].icon, 16) + esc(G[g].name) + '<span class="count">' + rows.filter((r) => !r.excluded).length + '</span>' +
            (grp ? '<span class="muted small" style="font-weight:400">Cost ' + U.money(grp.costCents, { noCents: true }) + ' · accumulated ' + U.money(grp.accumCents, { noCents: true }) + '</span>' : '') +
            '<span class="spacer"></span>' + (p ? '<button class="btn btn-ghost btn-xs" data-act="open-panel" data-type="proposal" data-id="' + esc(p.id) + '">Proposed account' + icon('chevron-right', 13) + '</button>' + V.proposalStatus(p, ev) : '') + '</div>' +
            '<table class="table table-compact"><thead><tr><th style="width:44px">#</th><th>Asset</th><th style="width:130px">Acquired</th><th class="num" style="width:120px">Cost</th><th class="num" style="width:140px">Accum. depr.</th><th class="num" style="width:120px">Book value</th></tr></thead><tbody>' +
            rows
              .map((r) => {
                const acc = (r.endAccum || 0) + (Engine.POLICY.accumulatedDepreciationIncludesSection179 ? r.sec179 || 0 : 0);
                return (
                  '<tr class="click' + (r.excluded ? ' dim' : '') + '" data-act="open-doc" data-doc="' + esc(set.docId) + '" data-page="' + r.ref.page + '" data-bbox="' + r.ref.bbox.join(',') + '"><td class="muted">' + r.assetNo + '</td><td>' + esc(Engine.titleCase(r.description)) + (r.disposed ? ' <span class="tag" style="background:var(--red-bg);color:var(--red-fg)">(D) disposed</span>' : '') + (r.sec179 ? ' <span class="tag">§179 ' + U.money(r.sec179, { noCents: true }) + '</span>' : '') + (r.excluded ? ' <span class="xsmall muted">' + esc(r.excluded) + '</span>' : '') + '</td>' +
                  '<td class="small">' + U.fmtDate(r.dateAcquired) + '</td><td class="num">' + U.money(r.cost, { noCents: true }) + '</td><td class="num">' + (acc ? U.money(acc, { noCents: true }) : '—') + '</td><td class="num">' + U.money(r.cost - acc, { noCents: true }) + '</td></tr>'
                );
              })
              .join('') +
            '</tbody></table>'
          );
        })
        .join('');
      return (
        back +
        '<div class="row" style="margin-top:14px"><h2 class="sub-title" style="margin:0">Land, buildings & equipment</h2><span class="spacer"></span><button class="btn btn-secondary btn-sm" data-act="open-doc" data-doc="' + esc(set.docId) + '">' + icon('file', 14) + 'Open the ' + set.taxYear + ' schedule</button></div>' +
        '<div class="card card-pad" style="margin-top:12px"><div class="sub-title">Checks on your ' + set.taxYear + ' depreciation schedule</div>' + V.checks(set.checks) +
        (set.footing.length
          ? '<div class="row" style="margin:14px 0 8px"><div class="sub-title" style="margin:0">Totals that don’t match their rows</div><span class="spacer"></span>' + (footIssue ? V.issueStateLabel(footIssue) + ' <button class="btn btn-ghost btn-xs" data-act="open-panel" data-type="issue" data-id="' + esc(footIssue.id) + '">Open' + icon('chevron-right', 13) + '</button>' : '') + '</div>' +
            '<table class="table table-compact"><thead><tr><th>Section</th><th>Column</th><th class="num">Printed total</th><th class="num">Assets add to</th><th class="num">Difference</th></tr></thead><tbody>' +
            set.footing.map((f) => '<tr class="click" data-act="open-doc" data-doc="' + esc(set.docId) + '" data-page="' + f.ref.page + '" data-bbox="' + f.ref.bbox.join(',') + '"><td>' + esc(Engine.titleCase(f.section)) + '</td><td class="small">' + esc(FL[f.field]) + '</td><td class="num">' + U.money(f.printed, { noCents: true }) + '</td><td class="num">' + U.money(f.calculated, { noCents: true }) + '</td><td class="num st-fail">' + U.money(f.diff, { noCents: true, sign: true }) + '</td></tr>').join('') +
            '</tbody></table>'
          : '') +
        (set.accumNote ? '<div class="callout plain small" style="margin-top:14px">' + icon('info', 16) + '<div>' + esc(set.accumNote) + '</div></div>' : '') +
        '</div>' +
        '<div class="card" style="margin-top:16px">' + groupsHtml + '</div>' +
        (set.financedNew && set.financedNew.length
          ? '<div class="card" style="margin-top:16px"><div class="review-section-head">' + icon('tractor', 16) + 'Financed with ' + esc(set.financedNew[0].lender) + ' loans, not on the schedule</div><table class="table table-compact"><thead><tr><th>Machine</th><th class="num">Loan balance</th><th class="num">Purchase price</th></tr></thead><tbody>' +
            set.financedNew.map((m) => '<tr><td>' + esc(m.name) + '</td><td class="num">' + U.money(m.loanCents) + '</td><td class="num">' + (m.priceCents != null ? U.money(m.priceCents) : '<span class="muted">not provided yet</span>') + '</td></tr>').join('') +
            '</tbody></table>' + (set.financedNote ? '<div class="callout plain small" style="margin:10px 14px 14px">' + icon('info', 16) + '<div>' + esc(set.financedNote) + '</div></div>' : '') + '</div>'
          : '')
      );
    }
    const list = ev.candidates.filter((c) => (area === 'bank' ? c.kind === 'bank' : c.kind !== 'bank'));
    return (
      back +
      '<h2 class="sub-title" style="margin-top:14px">' + (area === 'bank' ? 'Bank accounts' : 'Loans & lines of credit') + '</h2>' +
      '<div class="card"><table class="table"><thead><tr><th>Account</th><th>Lender</th><th>How we know</th><th class="num">Opening balance</th><th>Status</th></tr></thead><tbody>' +
      list
        .map((c) => {
          const p = ev.proposals.find((x) => x.candidateKey === c.key);
          return (
            '<tr class="click" data-act="open-panel" data-type="proposal" data-id="' + esc(p.id) + '"><td><div style="font-weight:550">' + esc(c.displayName) + '</div><div class="xsmall muted">' + esc(c.ambrook.label) + (c.match && !c.match.appliedFromSetup ? ' · matches existing account' : '') + '</div></td>' +
            '<td class="small">' + esc(c.lender) + '</td><td class="small">' + esc(c.opening.dateDetail) + '</td>' +
            '<td class="num">' + (c.opening.valueCents != null ? U.money(c.opening.valueCents) : '—') + '</td><td>' + V.proposalStatus(p, ev) + '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table></div>' +
      (ev.discoveries.length
        ? '<h2 class="sub-title" style="margin-top:22px">Spotted in your statements</h2><div class="card">' +
          ev.discoveries.map((d) => '<div class="issue"><div class="issue-ic info">' + icon('file-search', 17) + '</div><div><div class="issue-title">' + esc(d.label) + (d.linkedTo ? ' → ' + esc(d.linkedTo) : '') + '</div><div class="issue-body">' + esc(d.why) + ' ' + d.count + ' transaction' + (d.count === 1 ? '' : 's') + ', ' + U.money(d.totalCents) + '.</div>' + V.snippets(d.refs.slice(0, 2)) + '</div></div>').join('') +
          '</div>'
        : '')
    );
  }

  // ------------------------------------------------------------ Test bench

  V.testsPage = function (st) {
    const results = st.ui.testResults;
    const pass = results ? results.filter((r) => r.pass).length : 0;
    return (
      '<div class="page"><div class="page-head"><div><h1 class="page-title">Test bench</h1><div class="page-sub">Planned acceptance cases run against the same engine the prototype uses. Each case gets a fresh workspace.</div></div><div class="page-actions"><button class="btn btn-primary" data-act="run-tests">' + icon('flask', 16) + 'Run all cases</button></div></div>' +
      (results
        ? '<div class="callout ' + (pass === results.length ? 'success' : 'danger') + '" style="margin-bottom:16px">' + icon(pass === results.length ? 'check-circle' : 'x-circle', 18) + '<div><b>' + pass + ' of ' + results.length + ' passing.</b> A small curated suite supports a narrow prototype claim, not production accuracy. The same cases run in Node: <span class="mono">node tests/run.js</span></div></div>' +
          '<div class="card"><table class="table"><thead><tr><th style="width:26%">Case</th><th>Expected</th><th>Actual</th><th style="width:70px">Result</th></tr></thead><tbody>' +
          results
            .map((r) => '<tr><td><div style="font-weight:550">' + esc(r.name) + '</div><div class="xsmall muted">' + esc(r.docs) + '</div></td><td class="small">' + esc(r.expected) + '</td><td class="small">' + r.checks.map((c) => '<div class="row-top" style="gap:6px">' + V.checkIcon(c.ok ? 'pass' : 'fail') + '<span>' + esc(c.label) + (c.ok ? '' : ' — got ' + esc(String(c.actual))) + '</span></div>').join('') + '</td><td class="' + (r.pass ? 'test-pass' : 'test-fail') + '">' + (r.pass ? 'PASS' : 'FAIL') + '</td></tr>')
            .join('') +
          '</tbody></table></div>'
        : '<div class="card empty">' + icon('flask', 28) + '<div style="margin-top:8px">' + (root.TEST_CASES ? root.TEST_CASES.length : 0) + ' cases ready. Run them to see expected vs actual.</div></div>') +
      '</div>'
    );
  };

  // -------------------------------------------------------------- Settings

  V.settingsPage = function (st) {
    const s = st.settings;
    return (
      '<div class="page"><h1 class="page-title">Settings</h1><div class="page-sub">Prototype settings. Stored only in this browser.</div>' +
      '<div class="card card-pad" style="max-width:720px;margin-top:20px"><div class="sub-title">Live extraction with Claude</div>' +
      '<p class="small muted" style="margin-top:0">Without a key, uploads of the seven sample PDFs are recognized by file hash and use the cached extraction. With a key, any PDF you upload is sent from this browser directly to the Anthropic API for extraction into the same schema. The deterministic checks then run as usual. The key never leaves this browser except in that request.</p>' +
      '<div class="form-grid"><div class="field"><label for="api-key">Anthropic API key</label><input id="api-key" class="input" type="password" autocomplete="off" placeholder="sk-ant-…" value="' + esc(s.apiKey || '') + '" data-change="setting" data-key="apiKey"></div>' +
      '<div class="field"><label for="model">Model</label><input id="model" class="input" value="' + esc(s.model || 'claude-opus-5') + '" data-change="setting" data-key="model"><div class="help">Default claude-opus-5 with server-side refusal fallback enabled.</div></div></div></div>' +
      '<div class="card card-pad" style="max-width:720px;margin-top:16px"><div class="sub-title">Demo</div><div class="row" style="flex-wrap:wrap"><button class="btn btn-danger" data-act="reset-demo">' + icon('reset', 15) + 'Reset demo</button><span class="small muted">Clears documents, answers, approvals, and restores the starting accounts.</span></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn btn-secondary" data-act="demo-fastforward">' + icon('sparkles', 15) + 'Fast-forward: answer everything</button><span class="small muted">Loads documents and applies scripted customer and specialist answers (for presenting).</span></div></div></div>'
    );
  };

  // ----------------------------------------------------------------- About

  V.aboutPage = function (st) {
    const box = (cls, title, text) => '<div class="box ' + cls + '"><h5>' + title + '</h5><div class="muted">' + text + '</div></div>';
    const tr = (a, b, c) => '<tr><td style="font-weight:550">' + a + '</td><td class="small">' + b + '</td><td class="small">' + c + '</td></tr>';
    return (
      '<div class="page" style="max-width:1040px"><h1 class="page-title">About this prototype</h1>' +
      '<div class="page-sub">The slice of a balance sheet agent that turns the documents a farmer already has into evidence-backed opening balances, with loans in depth.</div>' +
      '<h2 class="section-title">Why this slice</h2>' +
      '<div class="card card-pad small stack-sm"><p style="margin:0">Customers rarely get stuck typing numbers. They get stuck knowing <b>which</b> number (principal vs payoff vs amount due), <b>which date</b> (a Dec 21 balance for a Jan 1 start), <b>whose</b> document it is, and <b>what to do</b> when figures conflict. Staff time goes to that interpretation and the follow-up after the call. So the prototype starts where a document becomes a proposed balance: extract, check, ask only what’s missing, and show the evidence. Everything later (reconciliation, maintenance) reuses the same facts, checks, and approvals.</p></div>' +
      '<h2 class="section-title">Who does what</h2>' +
      '<div class="diagram">' +
      box('agent', 'Agent (model)', 'Classifies documents, extracts labeled facts with page locations, reads messy layouts. Live mode: Claude.') +
      box('rules', 'Rules (code)', 'Currency math, date cutoffs, identity, running balances, footing, duplicates, when evidence is enough.') +
      box('rules', 'Questions (code)', 'Asks only for facts the documents lack, grouped (one question for six loans).') +
      box('people', 'Customer', 'Confirms what only they know: is it theirs, any payments in the gap, what they paid.') +
      box('people', 'Specialist', 'Settles conflicting lender figures and policy calls. Customer never arbitrates.') +
      '</div>' +
      '<h2 class="section-title">What’s real and what’s simulated</h2>' +
      '<div class="card"><table class="table"><thead><tr><th>Piece</th><th>In this prototype</th><th>In production</th></tr></thead><tbody>' +
      tr('Extraction of the 7 sample PDFs', 'Cached output from tools/extract_samples.py (PyMuPDF), with page + bounding box for every value', 'Model extraction (Claude) or a bought OCR/IDP layer, evaluated on real documents') +
      tr('Extraction of new PDFs', 'Live: browser calls the Claude API with your key, same schema', 'Server-side, with document storage and PII controls') +
      tr('Checks, questions, proposals', 'Real. js/engine.js runs on every render', 'Same logic, owned by product + accounting policy') +
      tr('Accounts, apply, undo', 'Simulated store in localStorage; apply is atomic and idempotent', 'Ambrook accounts API (not available to this prototype)') +
      tr('Follow-up documents', 'Clearly labeled synthetic fixtures', 'Customer uploads or authorized lender retrieval') +
      tr('Specialist decisions', 'Buttons on the issue panel', 'Ops queue with the evidence packet attached') +
      '</tbody></table></div>' +
      '<h2 class="section-title">Draft accounting policy</h2>' +
      '<div class="card">' + Engine.POLICY.items.map((p) => '<div class="check"><div class="lbl">' + esc(p[0]) + '</div><div class="det">' + esc(p[1]) + '</div></div>').join('') + '</div>' +
      '<p class="small muted">' + esc(Engine.POLICY.source) + ' Every other rule needs sign-off from an Ambrook specialist before it runs on customer data.</p>' +
      '<h2 class="section-title">Assumptions</h2>' +
      '<ul class="small" style="line-height:1.7;color:var(--text-2)">' +
      '<li>The sample PDFs come from different businesses. The demo business is Redwood Bend Farm LLC (the line of credit and the 2024 depreciation schedule are addressed to it). The John Deere summary has no name, so it’s used only after the customer confirms it.</li>' +
      '<li>Account setup follows the current help center: Starting Date and Starting Balance rules, $0 for anything opened or bought after the start, the six balance sheet sections, Direction for Accumulated Depreciation, the import template columns, Details edits, and Stop Sync. Deeper posting rules (opening balance equity mechanics, current portion of long-term debt) are approximated from the Jan 2025 webinar and need confirmation.</li>' +
      '<li>Account types, the balances layout, and wording mirror the product as shown in the webinars and screenshots; the current product may differ.</li>' +
      '<li>Purchase prices for the John Deere machines and all follow-up statements are synthetic and labeled as such.</li>' +
      '</ul></div>'
    );
  };
})(typeof window !== 'undefined' ? window : globalThis);
