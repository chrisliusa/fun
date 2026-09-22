/*
 * Simulated Ambrook account store. Stands in for the real accounts API, which this
 * prototype does not have access to. Applying proposals is all-or-nothing and idempotent:
 * the apply key is a hash of the approved proposal versions, so a double click or a retry
 * of the same approval set cannot write twice.
 */
(function (root) {
  'use strict';
  const U = root.U || require('./util.js');

  function create(seedAccounts) {
    return { accounts: U.clone(seedAccounts), applyLog: [] };
  }

  function applyKey(proposals) {
    return 'apl_' + U.hash(proposals.map((p) => p.id + '@' + p.version).sort().join('|'));
  }

  function validate(p, accounts) {
    const a = p.account;
    if (!Number.isInteger(a.startingBalanceCents)) throw new Error('"' + a.name + '" has no usable starting balance.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.startingDate)) throw new Error('"' + a.name + '" has no valid starting date.');
    if (p.action === 'update' && !accounts.some((x) => x.id === p.target.id)) throw new Error('Account to update ("' + p.target.name + '") no longer exists.');
  }

  /**
   * @param store current store (not mutated)
   * @param proposals proposals from Engine.evaluate()
   * @param opts { now, failAt } failAt = index of the write that should fail (demo of atomicity)
   * @returns { status, applyId, store, items, error }
   */
  function apply(store, proposals, opts) {
    const o = opts || {};
    const selected = proposals.filter((p) => p.approved && p.status === 'ready');
    if (!selected.length) return { status: 'nothing', store };
    const applyId = applyKey(selected);
    const prior = store.applyLog.find((l) => l.applyId === applyId && l.status === 'applied');
    if (prior) return { status: 'already_applied', applyId, store, items: prior.items };

    const next = U.clone(store.accounts);
    const items = [];
    const at = o.now || new Date().toISOString();
    try {
      selected.forEach((p, idx) => {
        validate(p, next);
        if (o.failAt === idx) throw new Error('Simulated failure while writing "' + p.account.name + '" (write ' + (idx + 1) + ' of ' + selected.length + ').');
        const source = {
          proposalId: p.id,
          version: p.version,
          applyId,
          appliedAt: at,
          candidateKey: p.candidateKey || null,
          basis: p.basis,
          evidenceLevel: p.evidenceLevel,
          docIds: p.docIds,
          evidence: p.evidence.map((e) => e.text),
          assetCount: p.account.assetCount || null,
        };
        if (p.action === 'create') {
          const acc = Object.assign({}, p.account, { id: 'acc_' + U.hash(p.id), origin: 'balance_sheet_setup', source });
          delete acc.direction;
          delete acc.disconnect;
          next.push(acc);
          items.push({ proposalId: p.id, version: p.version, action: 'create', accountId: acc.id, name: acc.name, before: null, after: { startingBalanceCents: acc.startingBalanceCents, startingDate: acc.startingDate } });
        } else {
          const acc = next.find((x) => x.id === p.target.id);
          const before = { name: acc.name, startingBalanceCents: acc.startingBalanceCents, startingDate: acc.startingDate, connection: U.clone(acc.connection || null), source: U.clone(acc.source || null), type: acc.type, section: acc.section, term: acc.term };
          acc.name = p.account.name;
          acc.startingBalanceCents = p.account.startingBalanceCents;
          acc.startingDate = p.account.startingDate;
          acc.type = p.account.type;
          acc.section = p.account.section;
          acc.term = p.account.term;
          if (p.account.disconnect && acc.connection) acc.connection = Object.assign({}, acc.connection, { status: 'disconnected', note: 'Disconnected during setup; balance is now maintained from tagged payments.' });
          acc.source = source;
          items.push({ proposalId: p.id, version: p.version, action: 'update', accountId: acc.id, name: acc.name, before, after: { startingBalanceCents: acc.startingBalanceCents, startingDate: acc.startingDate } });
        }
      });
    } catch (err) {
      const log = store.applyLog.concat([{ applyId, at, status: 'failed', error: err.message, attempted: selected.length }]);
      return { status: 'failed', applyId, error: err.message, store: { accounts: store.accounts, applyLog: log } };
    }
    const log = store.applyLog.concat([{ applyId, at, status: 'applied', items }]);
    return { status: 'applied', applyId, items, store: { accounts: next, applyLog: log } };
  }

  function undo(store, applyId) {
    const entry = store.applyLog.find((l) => l.applyId === applyId && l.status === 'applied');
    if (!entry) return { status: 'not_found', store };
    let accounts = U.clone(store.accounts);
    for (const it of entry.items.slice().reverse()) {
      if (it.action === 'create') accounts = accounts.filter((a) => a.id !== it.accountId);
      else {
        const acc = accounts.find((a) => a.id === it.accountId);
        if (!acc) continue;
        Object.assign(acc, { name: it.before.name, startingBalanceCents: it.before.startingBalanceCents, startingDate: it.before.startingDate, type: it.before.type, section: it.before.section, term: it.before.term });
        if (it.before.connection) acc.connection = it.before.connection;
        if (it.before.source) acc.source = it.before.source;
        else delete acc.source;
      }
    }
    const log = store.applyLog.map((l) => (l.applyId === applyId && l.status === 'applied' ? Object.assign({}, l, { status: 'undone', undoneAt: new Date().toISOString() }) : l));
    return { status: 'undone', store: { accounts, applyLog: log } };
  }

  // Totals the way the Accounts page shows them. Opening balance equity is system-generated:
  // whatever makes assets = liabilities + equity at the start date.
  function totals(accounts) {
    const t = { assetsCurrent: 0, assetsLong: 0, liabCurrent: 0, liabLong: 0 };
    for (const a of accounts) {
      const v = a.startingBalanceCents || 0;
      if (a.group === 'asset') t[a.term === 'long_term' ? 'assetsLong' : 'assetsCurrent'] += v;
      if (a.group === 'liability') t[a.term === 'long_term' ? 'liabLong' : 'liabCurrent'] += v;
    }
    t.assets = t.assetsCurrent + t.assetsLong;
    t.liabilities = t.liabCurrent + t.liabLong;
    t.openingBalanceEquity = t.assets - t.liabilities;
    return t;
  }

  const Store = { create, apply, undo, totals, applyKey };
  root.Store = Store;
  if (typeof module !== 'undefined') module.exports = Store;
})(typeof window !== 'undefined' ? window : globalThis);
