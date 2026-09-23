/* App controller: state, persistence, routing, rendering, and user actions. */
(function (root) {
  'use strict';
  const U = root.U;
  const V = root.V;
  const KEY = 'ambrook-bs-proto-v1';

  function initialState() {
    return {
      business: root.SCENARIO.business,
      ws: { startDate: root.SCENARIO.defaultStartDate, documents: [], answers: {}, approvals: {}, log: [], seenIssues: {}, liveDocs: {} },
      store: Store.create(root.SCENARIO.seedAccounts),
      settings: { apiKey: '', model: Agent.DEFAULT_MODEL },
      ui: { route: '/accounts', panel: null, inspector: false, inspectorTab: 'activity', menu: null, toast: null, dismissed: {}, processing: false, lastApply: null, testResults: null, addSelection: null },
    };
  }

  const App = {
    state: initialState(),
    lastEval: null,

    // ---------------------------------------------------------- persistence
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);
        const s = initialState();
        Object.assign(s.ws, saved.ws || {});
        if (saved.store) s.store = saved.store;
        Object.assign(s.settings, saved.settings || {});
        s.ui.dismissed = (saved.ui && saved.ui.dismissed) || {};
        s.ui.lastApply = (saved.ui && saved.ui.lastApply) || null;
        s.ws.documents.forEach((d) => {
          if (['reading', 'extracting', 'checking', 'queued'].includes(d.status)) d.status = s.ws.liveDocs[d.id] && !s.ws.liveDocs[d.id].extraction ? 'error' : 'processed';
        });
        this.state = s;
      } catch (e) {
        /* storage unavailable or corrupt: run with defaults */
      }
    },
    persist() {
      try {
        const st = this.state;
        const liveDocs = {};
        Object.entries(st.ws.liveDocs).forEach(([k, v]) => (liveDocs[k] = Object.assign({}, v, { base64: undefined, objectUrl: undefined })));
        localStorage.setItem(KEY, JSON.stringify({ ws: Object.assign({}, st.ws, { liveDocs }), store: st.store, settings: st.settings, ui: { dismissed: st.ui.dismissed, lastApply: st.ui.lastApply } }));
      } catch (e) {
        /* ignore */
      }
    },

    // -------------------------------------------------------------- model
    docMeta(id) {
      const base = String(id).split('#')[0];
      const m = root.SAMPLE_EXTRACTIONS[base] || root.SCENARIO.followUps[base] || this.state.ws.liveDocs[base];
      if (!m) return null;
      if (base !== id) return Object.assign({}, m, { id, filename: m.filename + ' (again)' });
      return m;
    },
    workspace(state) {
      const st = state || this.state;
      return {
        business: st.business,
        startDate: st.ws.startDate,
        documents: st.ws.documents.map((d) => {
          const m = this.docMeta(d.id) || {};
          return { id: d.id, filename: m.filename, sha256: m.sha256, extraction: m.extraction || { accounts: [] }, status: m.extraction ? d.status : d.status === 'processed' ? 'error' : d.status, synthetic: !!m.synthetic, live: !!m.live };
        }),
        answers: st.ws.answers,
        approvals: st.ws.approvals,
        accounts: st.store.accounts,
        checklist: root.SCENARIO.checklist,
      };
    },
    evaluate() {
      this.lastEval = Engine.evaluate(this.workspace());
      return this.lastEval;
    },
    counts(ev) {
      const needsYou = ev.issues.filter((i) => i.status === 'open' && i.owner === 'customer' && i.severity !== 'info').length;
      const specialist = ev.issues.filter((i) => i.status !== 'resolved' && i.owner !== 'customer' && i.severity !== 'info').length;
      return {
        docs: ev.docs.length,
        needsYou,
        specialist,
        openOther: specialist + ev.issues.filter((i) => i.status === 'waiting' && i.owner === 'customer').length,
        ready: ev.proposals.filter((p) => p.status === 'ready').length,
      };
    },
    effect(ev, approved) {
      const accounts = U.clone(this.state.store.accounts);
      for (const p of approved) {
        if (p.action === 'create') accounts.push(Object.assign({}, p.account));
        else {
          const a = accounts.find((x) => x.id === p.target.id);
          if (a) Object.assign(a, { startingBalanceCents: p.account.startingBalanceCents, group: p.account.group, term: p.account.term });
        }
      }
      const before = Store.totals(this.state.store.accounts);
      const after = Store.totals(accounts);
      return { before, after, dAssets: after.assets - before.assets, dLiab: after.liabilities - before.liabilities };
    },
    log(tool, summary, input, output) {
      this.state.ws.log.push({ at: new Date().toISOString(), tool, summary, input: input || undefined, output: output || undefined });
      if (this.state.ws.log.length > 300) this.state.ws.log.splice(0, this.state.ws.log.length - 300);
    },

    // ------------------------------------------------------------ helpers
    statusText(s) {
      return { queued: 'Queued', reading: 'Reading…', extracting: 'Extracting…', checking: 'Checking…', needs_key: 'Needs an API key to read', error: 'Couldn’t read this file' }[s] || s;
    },
    clock(iso) {
      const d = new Date(iso);
      return d.toTimeString().slice(0, 8);
    },
    timeAgo(iso) {
      if (!iso) return '';
      const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
      if (s < 45) return 'just now';
      if (s < 3600) return Math.round(s / 60) + ' min ago';
      if (s < 86400) return Math.round(s / 3600) + ' h ago';
      return new Date(iso).toLocaleDateString();
    },
    toast(msg) {
      this.state.ui.toast = { msg, at: Date.now() };
      const at = this.state.ui.toast.at;
      setTimeout(() => {
        if (this.state.ui.toast && this.state.ui.toast.at === at) {
          this.state.ui.toast = null;
          this.render();
        }
      }, 3600);
    },

    // ------------------------------------------------------------- render
    refresh() {
      const ev = this.evaluate();
      // remember issues so ones that disappear can be shown as resolved by new evidence
      const seen = this.state.ws.seenIssues;
      ev.issues.forEach((i) => {
        if (!seen[i.id] && i.severity !== 'info') seen[i.id] = { title: i.title, area: i.area, startDate: this.state.ws.startDate };
      });
      this.persist();
      this.render(ev);
    },
    render(evIn) {
      const st = this.state;
      const ev = evIn || this.lastEval || this.evaluate();
      const route = st.ui.route;
      const parts = route.split('/').filter(Boolean);
      let main;
      if (parts[0] === 'accounts' || !parts.length) main = V.accountsPage(st, ev);
      else if (parts[0] === 'setup') main = V.setupPage(st, ev, parts[1]);
      else if (parts[0] === 'tests') main = V.testsPage(st);
      else if (parts[0] === 'about') main = V.aboutPage(st);
      else if (parts[0] === 'settings') main = V.settingsPage(st);
      else main = V.placeholder(route);

      const keep = {};
      ['.main', '.panel-body', '.viewer-pages', '.viewer-facts', '.inspector-body'].forEach((sel) => {
        const el = document.querySelector(sel);
        if (el) keep[sel] = el.scrollTop;
      });
      const panelKey = st.ui.panel ? st.ui.panel.type + ':' + st.ui.panel.id : null;
      const samePanel = panelKey === this._panelKey;
      const sameRoute = route === this._route;

      document.getElementById('app').innerHTML =
        '<div class="shell">' + V.sidebar('/' + (parts[0] || 'accounts')) + '<main class="main">' + main + '</main></div>' +
        V.panel(st, ev) +
        V.inspector(st, ev) +
        (st.ui.menu ? '<div style="position:fixed;inset:0;z-index:49" data-act="close-menu"></div>' + V.menu(st) : '') +
        (st.ui.toast ? '<div class="toast">' + icon('check-circle', 17) + U.esc(st.ui.toast.msg) + '</div>' : '') +
        '<input type="file" id="file-input" accept="application/pdf,.pdf" multiple hidden>';

      if (sameRoute && keep['.main'] != null) document.querySelector('.main').scrollTop = keep['.main'];
      if (samePanel) {
        ['.panel-body', '.viewer-pages', '.viewer-facts'].forEach((sel) => {
          const el = document.querySelector(sel);
          if (el && keep[sel] != null) el.scrollTop = keep[sel];
        });
      }
      const ib = document.querySelector('.inspector-body');
      if (ib && keep['.inspector-body'] != null) ib.scrollTop = keep['.inspector-body'];
      if (st.ui.panel && st.ui.panel.type === 'doc' && st.ui.panel.scrollTo) {
        const f = document.querySelector('.viewer-pages [data-focus]');
        if (f) f.scrollIntoView({ block: 'center' });
        const ff = document.querySelector('.viewer-facts .fact.focus');
        if (ff) ff.scrollIntoView({ block: 'nearest' });
        st.ui.panel.scrollTo = false;
      }
      this._panelKey = panelKey;
      this._route = route;
    },

    // ------------------------------------------------------------ actions
    openPanel(type, id, extra) {
      this.state.ui.panel = Object.assign({ type, id }, extra || {});
      if (type === 'add') this.state.ui.addSelection = null;
      this.state.ui.menu = null;
      this.render();
    },
    closePanel() {
      this.state.ui.panel = null;
      this.render();
    },
    addDocs(ids, opts) {
      const st = this.state;
      const fresh = [];
      ids.forEach((id) => {
        if (st.ws.documents.some((d) => d.id === id)) return;
        st.ws.documents.push({ id, status: 'queued', addedAt: new Date().toISOString() });
        fresh.push(id);
      });
      if (!fresh.length) return;
      if (st.ui.panel && st.ui.panel.type === 'add') st.ui.panel = null;
      if (!st.ui.route.startsWith('/setup')) location.hash = '#/setup';
      return Agent.process(this, fresh, opts);
    },
    answer(issueId, value, by) {
      const before = this.lastEval || this.evaluate();
      const st = this.state;
      st.ws.answers[issueId] = { value, at: new Date().toISOString(), by: by || 'customer' };
      const issue = before.issues.find((i) => i.id === issueId);
      if (issueId.startsWith('check:')) this.log('record_answer', 'Checklist: ' + issueId.slice(6) + ' → ' + value, { issue: issueId }, { value, evidence: 'customer confirmation' });
      else if (value === 'send_specialist') this.log('handoff_to_specialist', 'Sent “' + (issue ? issue.title : issueId) + '” to an Ambrook specialist with its documents, checks, and question attached', { issue: issueId }, { packet: issue ? { refs: (issue.refs || []).length, affects: issue.affects, lenderMessage: !!issue.lenderMessage } : null });
      else this.log(by === 'specialist' ? 'specialist_decision' : 'record_answer', (by === 'specialist' ? 'Specialist: ' : 'You: ') + ((issue && (issue.options || []).find((o) => o.value === value)) || { label: value }).label + ' — ' + (issue ? issue.title : issueId), { issue: issueId }, { value, by: by || 'customer' });
      const after = this.evaluate();
      const prev = new Map(before.proposals.map((p) => [p.id, p.status]));
      const newlyReady = after.proposals.filter((p) => p.status === 'ready' && prev.get(p.id) !== 'ready').length;
      if (newlyReady) {
        this.log('update_proposals', U.plural(newlyReady, 'change') + ' became ready after that answer', null, { ready: newlyReady });
        this.toast(U.plural(newlyReady, 'change') + ' now ready to review');
      } else if (!issueId.startsWith('check:')) this.toast('Saved');
      this.refresh();
    },
    clearAnswer(issueId) {
      delete this.state.ws.answers[issueId];
      this.log('record_answer', 'Cleared answer for ' + issueId, { issue: issueId }, null);
      this.refresh();
    },
    toggleApprove(pid) {
      const ev = this.lastEval || this.evaluate();
      const p = ev.proposals.find((x) => x.id === pid);
      if (!p || p.status !== 'ready') return;
      const ap = this.state.ws.approvals;
      if (p.approved) delete ap[pid];
      else ap[pid] = { version: p.version, at: new Date().toISOString() };
      this.refresh();
    },
    approveAll() {
      const ev = this.lastEval || this.evaluate();
      const ready = ev.proposals.filter((p) => p.status === 'ready');
      const all = ready.every((p) => p.approved);
      ready.forEach((p) => {
        if (all) delete this.state.ws.approvals[p.id];
        else this.state.ws.approvals[p.id] = { version: p.version, at: new Date().toISOString() };
      });
      this.refresh();
    },
    apply(fail) {
      const st = this.state;
      const ev = this.evaluate();
      const res = Store.apply(st.store, ev.proposals, { failAt: fail ? 1 : undefined });
      st.ui.lastApply = { status: res.status, applyId: res.applyId, items: res.items, error: res.error, at: new Date().toISOString() };
      if (res.status === 'applied') {
        st.store = res.store;
        this.log('apply_changes', 'Applied ' + U.plural(res.items.length, 'change') + ' in one batch', { applyId: res.applyId, proposals: res.items.map((i) => i.proposalId + '@' + i.version) }, { created: res.items.filter((i) => i.action === 'create').length, updated: res.items.filter((i) => i.action === 'update').length });
        location.hash = '#/setup/done';
      } else if (res.status === 'failed') {
        st.store = res.store;
        this.log('apply_changes', 'Apply failed; no changes written. ' + res.error, { applyId: res.applyId }, { status: 'failed' });
      } else if (res.status === 'already_applied') {
        this.log('apply_changes', 'Same approvals were already applied; nothing written twice', { applyId: res.applyId }, { status: 'already_applied' });
        location.hash = '#/setup/done';
      }
      this.refresh();
    },
    exportImport() {
      const ev = this.evaluate();
      const approved = ev.proposals.filter((p) => p.status === 'ready' && p.approved);
      const out = Store.importTemplateCsv(approved);
      if (!out.creates.length) {
        this.toast('Approve at least one new account to export.');
        return this.render();
      }
      try {
        const url = URL.createObjectURL(new Blob([out.csv], { type: 'text/csv' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'accounts-import-' + this.state.ws.startDate + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (err) {
        this.toast('Couldn’t create the file: ' + err.message);
        return this.render();
      }
      this.log('export_import_template', 'Exported ' + U.plural(out.creates.length, 'new account') + ' in the Accounts import template columns', { proposals: out.creates.map((p) => p.id + '@' + p.version) }, { rows: out.creates.length, updatesNotExported: out.updates.map((p) => p.account.name) });
      this.toast('Exported ' + U.plural(out.creates.length, 'new account') + '.' + (out.updates.length ? ' ' + U.plural(out.updates.length, 'update') + ' to existing accounts aren’t in the file: edit those under the account’s Details.' : ''));
      this.render();
    },
    undo(applyId) {
      const res = Store.undo(this.state.store, applyId);
      if (res.status === 'undone') {
        this.state.store = res.store;
        this.log('undo_apply', 'Undid ' + applyId + '; accounts restored to how they were', { applyId }, null);
        this.state.ui.lastApply = null;
        this.toast('Undone. Your approvals are kept, so you can apply again.');
        location.hash = '#/setup/review';
      }
      this.refresh();
    },
    setStart(date) {
      const st = this.state;
      if (st.ws.startDate === date) return;
      st.ws.startDate = date;
      st.ui.menu = null;
      this.log('set_start_date', 'Books start ' + U.fmtDate(date, 'long') + '. Re-ran every check for the new cutoff.', { startDate: date }, null);
      this.toast('Re-checked everything for ' + U.fmtDate(date, 'long'));
      this.refresh();
    },
    async handleFiles(files) {
      const st = this.state;
      const ids = [];
      for (const f of Array.from(files)) {
        if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) {
          this.toast(f.name + ' is not a PDF');
          continue;
        }
        const buf = await f.arrayBuffer();
        const sha = await Agent.sha256Hex(buf);
        const sample = Object.values(root.SAMPLE_EXTRACTIONS).find((s) => (sha && s.sha256 === sha) || (!sha && s.filename === f.name));
        if (sample) {
          let id = sample.id;
          if (st.ws.documents.some((d) => d.id === id)) id = sample.id + '#' + (st.ws.documents.filter((d) => d.id.split('#')[0] === sample.id).length + 1);
          this.log('recognize_upload', f.name + ' matches sample document ' + sample.filename + ' by SHA-256; using cached extraction', { file: f.name }, { sha256: sha && sha.slice(0, 16) + '…' });
          st.ws.documents.push({ id, status: 'queued', addedAt: new Date().toISOString() });
          ids.push(id);
          continue;
        }
        const id = 'live_' + U.hash((sha || f.name) + f.size);
        if (st.ws.documents.some((d) => d.id === id)) {
          this.toast(f.name + ' was already added');
          continue;
        }
        st.ws.liveDocs[id] = { id, filename: f.name, sha256: sha, live: true, pageCount: null, pageImages: [], base64: Agent.toBase64(buf), objectUrl: URL.createObjectURL(f), extraction: null };
        st.ws.documents.push({ id, status: st.settings.apiKey ? 'queued' : 'needs_key', addedAt: new Date().toISOString() });
        if (st.settings.apiKey) ids.push(id);
        else this.toast('Add an API key in Settings to read ' + f.name + ' with Claude');
      }
      st.ui.panel = null;
      if (!st.ui.route.startsWith('/setup')) location.hash = '#/setup';
      this.refresh();
      if (ids.length) await Agent.process(this, ids);
    },
    reset() {
      try {
        localStorage.removeItem(KEY);
      } catch (e) {
        /* ignore */
      }
      const keepSettings = this.state.settings;
      this.state = initialState();
      this.state.settings = keepSettings;
      location.hash = '#/accounts';
      this.toast('Demo reset');
      this.refresh();
    },
    async fastForward() {
      const st = this.state;
      const ids = Object.keys(root.SAMPLE_EXTRACTIONS).concat(['fu_jd_multiuse_dec2025', 'fu_checking_dec2025']);
      st.ws.startDate = '2026-01-01';
      await this.addDocs(ids, { fast: true });
      const now = new Date().toISOString();
      const A = st.ws.answers;
      const set = (k, v, by) => (A[k] = { value: v, at: now, by: by || 'customer' });
      set('identity:loan_statement_1', 'ours');
      set('bridge:john-deere-financial:2025-12-21', 'none');
      set('conflict:fsb_7318:2025-11-14', 'lender_balance_correct', 'specialist');
      set('footing:depreciation_schedule_2', 'use_line_items', 'specialist');
      set('disposed:depreciation_schedule_2', 'gone');
      set('financed_new:depreciation_schedule_2', 'bought_after');
      set('prices:depreciation_schedule_2', U.clone(root.SCENARIO.samplePurchasePrices), 'demo');
      set('asset_changes:depreciation_schedule_2', 'none');
      root.SCENARIO.checklist.forEach((c) => set('check:' + c.id, 'none'));
      this.log('fast_forward', 'Applied scripted customer and specialist answers for the demo', null, { answers: Object.keys(A).length });
      location.hash = '#/setup/review';
      this.toast('Fast-forwarded: everything answered, nothing applied yet');
      this.refresh();
    },
    runTests() {
      const results = TestCases.runAll();
      this.state.ui.testResults = results;
      this.render();
    },
  };

  // ---------------------------------------------------------------- events

  function onClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el) {
      if (App.state.ui.menu && !e.target.closest('.menu')) {
        App.state.ui.menu = null;
        App.render();
      }
      return;
    }
    const act = el.dataset.act;
    const d = el.dataset;
    const st = App.state;
    if (act !== 'toggle-add' && act !== 'approve' && act !== 'approve-all') e.preventDefault();
    switch (act) {
      case 'noop':
        return;
      case 'open-panel':
        e.stopPropagation();
        return App.openPanel(d.type, d.id);
      case 'close-panel':
        return App.closePanel();
      case 'open-doc': {
        e.stopPropagation();
        const focus = d.bbox ? { page: Number(d.page || 1), bbox: d.bbox.split(',').map(Number) } : null;
        return App.openPanel('doc', d.doc, { focus, scrollTo: !!focus });
      }
      case 'focus-fact':
        if (st.ui.panel) {
          st.ui.panel.focus = { n: Number(d.n) };
          st.ui.panel.scrollTo = true;
        }
        return App.render();
      case 'add-samples':
        return App.addDocs(Object.keys(root.SAMPLE_EXTRACTIONS));
      case 'toggle-add': {
        const all = Object.values(root.SAMPLE_EXTRACTIONS);
        const added = new Set(st.ws.documents.map((x) => x.id));
        const sel = new Set(st.ui.addSelection || all.filter((s) => !added.has(s.id)).map((s) => s.id));
        if (sel.has(d.id)) sel.delete(d.id);
        else sel.add(d.id);
        st.ui.addSelection = Array.from(sel);
        return setTimeout(() => App.render(), 0);
      }
      case 'add-selected': {
        const all = Object.values(root.SAMPLE_EXTRACTIONS);
        const added = new Set(st.ws.documents.map((x) => x.id));
        const sel = st.ui.addSelection || all.filter((s) => !added.has(s.id)).map((s) => s.id);
        return App.addDocs(sel.filter((id) => !added.has(id)));
      }
      case 'add-followup':
        st.ui.panel = null;
        App.log('request_evidence', 'Received follow-up: ' + root.SCENARIO.followUps[d.id].filename, { doc: d.id }, { synthetic: true });
        return App.addDocs([d.id]);
      case 'pick-file':
        return document.getElementById('file-input').click();
      case 'answer':
        e.stopPropagation();
        return App.answer(d.issue, d.value, d.by);
      case 'clear-answer':
        return App.clearAnswer(d.issue);
      case 'approve':
        e.stopPropagation();
        e.preventDefault();
        return App.toggleApprove(d.id);
      case 'approve-all':
        e.preventDefault();
        return App.approveAll();
      case 'apply':
        return App.apply(d.fail === '1');
      case 'undo':
        return App.undo(d.id);
      case 'export-import':
        return App.exportImport();
      case 'menu': {
        const r = el.getBoundingClientRect();
        st.ui.menu = { id: d.menu, x: Math.min(r.left, window.innerWidth - 380), y: r.bottom + 6 };
        return App.render();
      }
      case 'close-menu':
        st.ui.menu = null;
        return App.render();
      case 'set-start':
        return App.setStart(d.date);
      case 'toggle-inspector':
        st.ui.inspector = !st.ui.inspector;
        return App.render();
      case 'inspector-tab':
        st.ui.inspectorTab = d.tab;
        return App.render();
      case 'dismiss':
        st.ui.dismissed[d.key] = true;
        return App.refresh();
      case 'toast':
        st.ui.menu = null;
        App.toast(d.msg);
        return App.render();
      case 'scroll': {
        const t = document.getElementById(d.target);
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      case 'copy': {
        const i = (App.lastEval || App.evaluate()).issues.find((x) => x.id === d.issue);
        if (i && navigator.clipboard) navigator.clipboard.writeText(i.lenderMessage).then(() => (App.toast('Copied'), App.render()));
        return;
      }
      case 'fill-prices': {
        const docId = d.issue.split(':')[1];
        App.log('record_answer', 'Filled sample purchase prices (synthetic)', { issue: d.issue }, null);
        st.ws.answers['prices:' + docId] = { value: U.clone(root.SCENARIO.samplePurchasePrices), at: new Date().toISOString(), by: 'demo' };
        App.toast('Sample prices filled (synthetic)');
        return App.refresh();
      }
      case 'remove-doc': {
        e.stopPropagation();
        const docMeta = App.docMeta(d.id);
        st.ws.documents = st.ws.documents.filter((x) => x.id !== d.id);
        delete st.ws.liveDocs[d.id];
        App.log('remove_document', 'Removed ' + (docMeta ? docMeta.filename : d.id) + ' from this setup; checks re-ran without it', { doc: d.id }, null);
        App.toast('Removed. Anything that depended on it went back to needing information.');
        return App.refresh();
      }
      case 'run-tests':
        return App.runTests();
      case 'reset-demo':
        if (confirm('Reset the demo? This clears documents, answers, approvals, and applied changes.')) App.reset();
        return;
      case 'demo-fastforward':
        return App.fastForward();
      default:
        return;
    }
  }

  function onChange(e) {
    const el = e.target;
    if (el.id === 'file-input' && el.files && el.files.length) return App.handleFiles(el.files);
    const kind = el.dataset && el.dataset.change;
    if (!kind) return;
    const st = App.state;
    if (kind === 'setting') {
      st.settings[el.dataset.key] = el.value.trim();
      App.persist();
      App.toast(el.dataset.key === 'apiKey' ? (el.value ? 'API key saved in this browser' : 'API key removed') : 'Saved');
      return App.render();
    }
    if (kind === 'price') {
      const docId = el.dataset.issue.split(':')[1];
      const cents = U.parseMoney(el.value);
      const cur = (st.ws.answers['prices:' + docId] && st.ws.answers['prices:' + docId].value) || {};
      const next = Object.assign({}, cur);
      if (cents == null) delete next[el.dataset.key];
      else next[el.dataset.key] = cents;
      st.ws.answers['prices:' + docId] = { value: next, at: new Date().toISOString(), by: 'customer' };
      App.log('record_answer', 'Purchase price entered for ' + el.dataset.key, { issue: el.dataset.issue }, { cents });
      return App.refresh();
    }
  }

  function onDrag(e) {
    const dz = e.target.closest && e.target.closest('[data-drop]');
    if (!dz) return;
    e.preventDefault();
    if (e.type === 'dragover') dz.classList.add('drag');
    if (e.type === 'dragleave') dz.classList.remove('drag');
    if (e.type === 'drop') {
      dz.classList.remove('drag');
      if (e.dataTransfer && e.dataTransfer.files.length) App.handleFiles(e.dataTransfer.files);
    }
  }

  function route() {
    const r = (location.hash || '#/accounts').slice(1) || '/accounts';
    App.state.ui.route = r;
    App.state.ui.panel = null;
    App.state.ui.menu = null;
    App.refresh();
    const m = document.querySelector('.main');
    if (m) m.scrollTop = 0;
  }

  App.init = function () {
    App.load();
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    ['dragover', 'dragleave', 'drop'].forEach((t) => document.addEventListener(t, onDrag));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (App.state.ui.menu) App.state.ui.menu = null;
        else if (App.state.ui.panel) App.state.ui.panel = null;
        else if (App.state.ui.inspector) App.state.ui.inspector = false;
        App.render();
      }
    });
    window.addEventListener('hashchange', route);
    route();
  };

  root.App = App;
})(window);
