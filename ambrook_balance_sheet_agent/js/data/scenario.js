/*
 * Demo scenario: the business being set up, what already exists in its Ambrook account,
 * and the SYNTHETIC follow-up evidence used to show how an open issue gets resolved.
 *
 * Everything in `followUps` is invented for the demo and is labeled as synthetic in the UI.
 * None of it is presented as a supplied or verified lender document.
 */
(function (root) {
  'use strict';

  const business = {
    id: 'redwood',
    name: 'Redwood Bend Farm LLC',
    aliases: ['Redwood Bend Farm', 'Redwood Bend'],
    people: ['Nathan T Coleman'],
    location: 'Nappanee, IN',
    initials: 'RB',
    operation: 'Row crops and cattle',
  };

  // What the Ambrook account looks like before guided setup starts.
  const seedAccounts = [
    {
      id: 'acc_checking_4412',
      name: 'Redwood Bend Checking ••4412',
      group: 'asset',
      type: 'Bank Account',
      section: 'Banks & Cash',
      sheet: 'current_assets',
      term: 'current',
      lender: 'First State Bank of Middlebury',
      last4: '4412',
      startingBalanceCents: 6128410,
      startingDate: '2026-01-01',
      origin: 'bank_connection',
      connection: { provider: 'Plaid', status: 'connected', lastSynced: '2026-09-21', note: 'Starting balance was pulled automatically when the account was connected.' },
    },
    {
      id: 'acc_cash',
      name: 'Cash on Hand',
      group: 'asset',
      type: 'Cash',
      section: 'Banks & Cash',
      sheet: 'current_assets',
      term: 'current',
      startingBalanceCents: 0,
      startingDate: '2026-01-01',
      origin: 'default',
    },
    {
      id: 'acc_jd_connected_1782',
      name: 'JOHN DEERE FINANCIAL - 1782',
      group: 'liability',
      type: 'Loan',
      section: 'Loans',
      sheet: 'long_term_liabilities',
      term: 'long_term',
      lender: 'John Deere Financial',
      last4: '1782',
      startingBalanceCents: 20111840,
      startingDate: '2026-01-01',
      origin: 'bank_connection',
      connection: { provider: 'Plaid', status: 'connected', lastSynced: '2025-06-30', note: 'Loan connections do not send payments, so this balance has not changed since Jun 30, 2025.' },
    },
  ];

  // Synthetic follow-up documents. Same extraction contract as the sample documents.
  const followUps = {
    fu_jd_multiuse_dec2025: {
      id: 'fu_jd_multiuse_dec2025',
      filename: 'JD Multi-Use Account - Dec 2025 statement (SYNTHETIC).pdf',
      synthetic: true,
      forIssuePrefix: 'evidence:jd_1235458264',
      pageCount: 1,
      pageImages: [],
      summaryLines: [
        'John Deere Financial · Multi-Use Account 12354-58264',
        'Account holder: REDWOOD BEND FARM LLC',
        'Statement period 12/01/2025 – 12/31/2025',
        'Previous balance $19,017.16 · Payment −$1,275.00 · Purchases +$1,000.00',
        'New balance on 12/31/2025: $18,742.16 · Minimum due 01/28/2026: $1,275.00',
      ],
      extraction: {
        extractor: 'synthetic fixture (js/data/scenario.js)',
        docType: 'revolving_statement',
        docTypeLabel: 'Revolving account statement',
        issuer: { value: 'John Deere Financial', ref: null },
        parties: [{ name: 'Redwood Bend Farm LLC', role: 'account holder', ref: null }],
        documentDate: '2026-01-02',
        notes: ['Synthetic document created for the demo.'],
        pages: { supplied: [1], declaredTotal: 1 },
        accounts: [
          {
            key: 'jd_1235458264',
            lender: 'John Deere Financial',
            name: { value: 'Multi-Use Account', ref: null },
            accountNumber: { value: '12354-58264', ref: null },
            productHint: 'revolving',
            amounts: [
              { field: 'balance', label: 'New Balance', valueCents: 1874216, asOf: '2025-12-31', dateSource: 'statement_closing_date', ref: null },
              { field: 'minimum_payment', label: 'Minimum Payment Due', valueCents: 127500, dueDate: '2026-01-28', ref: null },
            ],
            schedule: [{ field: 'next_payment', label: 'Minimum Payment Due', dueDate: '2026-01-28', amountCents: 127500, ref: null }],
            history: {
              coverageStart: '2025-12-01',
              coverageEnd: '2025-12-31',
              openingBalanceCents: 1901716,
              rows: [
                { date: '2025-12-05', description: 'Payment - thank you', amountKind: 'money', amountCents: -127500, balanceCents: 1774216, breakdown: [], ref: null },
                { date: '2025-12-16', description: 'Parts purchase - Kropf Equipment', amountKind: 'money', amountCents: 100000, balanceCents: 1874216, breakdown: [], ref: null },
              ],
            },
          },
        ],
      },
    },
    fu_jd_loans_dec31: {
      id: 'fu_jd_loans_dec31',
      filename: 'John Deere Financial - balances at 12-31-2025 (SYNTHETIC).pdf',
      synthetic: true,
      forIssuePrefix: 'bridge:john-deere-financial',
      pageCount: 1,
      pageImages: [],
      summaryLines: [
        'John Deere Financial · Account summary printed 01/02/2026',
        'Account holder: REDWOOD BEND FARM LLC',
        'Principal balances as of 12/31/2025 for six equipment loans',
        'No payments or advances posted 12/22/2025 – 12/31/2025',
      ],
      extraction: {
        extractor: 'synthetic fixture (js/data/scenario.js)',
        docType: 'lender_portal_summary',
        docTypeLabel: 'Lender account summary (online portal printout)',
        issuer: { value: 'John Deere Financial', ref: null },
        parties: [{ name: 'Redwood Bend Farm LLC', role: 'account holder', ref: null }],
        documentDate: '2026-01-02',
        notes: ['Synthetic document created for the demo.'],
        pages: { supplied: [1], declaredTotal: 1 },
        accounts: [
          ['5100029341782', 'John Deere S670 Combine', 18743055],
          ['5100029558104', 'John Deere R4023 Sprayer', 9621500],
          ['5100029672931', 'John Deere 6R 130 Row-Crop Tractor', 13288040],
          ['5100029487205', 'John Deere 5130 Utility Tractor', 4190528],
          ['5100029903416', 'John Deere 85G Excavator', 7356090],
          ['5100029215689', 'John Deere W260 Windrower/Swather', 5834012],
        ].map(([num, name, bal]) => ({
          key: 'jd_' + num,
          lender: 'John Deere Financial',
          name: { value: name, ref: null },
          accountNumber: { value: num, ref: null },
          productHint: 'installment_loan',
          collateralHint: name.replace('John Deere ', ''),
          amounts: [{ field: 'principal_balance', label: 'Principal Balance', valueCents: bal, asOf: '2025-12-31', dateSource: 'printed_with_amount', ref: null }],
          schedule: [],
        })),
      },
    },
    fu_checking_dec2025: {
      id: 'fu_checking_dec2025',
      filename: 'Redwood Bend Checking - Dec 2025 statement (SYNTHETIC).pdf',
      synthetic: true,
      forIssuePrefix: 'evidence:acc_checking_4412',
      pageCount: 1,
      pageImages: [],
      summaryLines: [
        'First State Bank of Middlebury · Business checking ••4412',
        'REDWOOD BEND FARM LLC',
        'Statement period 12/01/2025 – 12/31/2025',
        'Beginning balance $49,210.55 · Deposits $44,570.00 · Withdrawals $34,846.45',
        'Ending balance on 12/31/2025: $58,934.10',
      ],
      extraction: {
        extractor: 'synthetic fixture (js/data/scenario.js)',
        docType: 'bank_statement',
        docTypeLabel: 'Checking account statement',
        issuer: { value: 'First State Bank of Middlebury', ref: null },
        parties: [{ name: 'Redwood Bend Farm LLC', role: 'account holder', ref: null }],
        documentDate: '2025-12-31',
        notes: ['Synthetic document created for the demo.'],
        pages: { supplied: [1, 2], declaredTotal: 2 },
        accounts: [
          {
            key: 'fsb_checking_4412',
            lender: 'First State Bank of Middlebury',
            name: { value: 'Business checking', ref: null },
            accountNumber: { value: 'XXXXXX4412', ref: null },
            productHint: 'deposit',
            amounts: [
              { field: 'beginning_balance', label: 'Beginning Balance', valueCents: 4921055, asOf: '2025-12-01', dateSource: 'printed_with_amount', ref: null },
              { field: 'ending_balance', label: 'Ending Balance', valueCents: 5893410, asOf: '2025-12-31', dateSource: 'printed_with_amount', ref: null },
            ],
            summary: { depositsCount: 2, depositsCents: 4457000, withdrawalsCount: 4, withdrawalsCents: 3484645 },
            deposits: [
              { date: '2025-12-08', amountCents: 3842000, description: 'ADM GRAIN SETTLEMENT', ref: null },
              { date: '2025-12-19', amountCents: 615000, description: 'DEPOSIT', ref: null },
            ],
            checks: [{ date: '2025-12-30', checkNo: '2231', gapBefore: false, amountCents: 190000, ref: null }],
            debits: [
              { date: '2025-12-10', amountCents: 1420000, description: 'CO-ALLIANCE FERTILIZER ACH', ref: null },
              { date: '2025-12-22', amountCents: 310235, description: 'LOAN PMT 7318 INTEREST', ref: null },
              { date: '2025-12-29', amountCents: 1564410, description: 'LAND RENT - SCHROCK', ref: null },
            ],
            dailyBalances: [],
            period: { start: '2025-12-01', end: '2025-12-31' },
          },
        ],
      },
    },
  };

  // Used only when the customer asks the demo to fill in purchase prices for them.
  const samplePurchasePrices = {
    jd_5100029341782: 46850000,
    jd_5100029558104: 21200000,
    jd_5100029672931: 26890000,
    jd_5100029487205: 8675000,
    jd_5100029903416: 15840000,
    jd_5100029215689: 13980000,
  };

  const checklist = [
    { id: 'real_estate_loans', label: 'Mortgages or land loans', hint: 'Farm Credit, a bank, or a seller-financed land contract' },
    { id: 'fsa_loans', label: 'Farm Service Agency or CCC loans', hint: 'Operating, ownership, or marketing assistance loans' },
    { id: 'vehicle_loans', label: 'Truck or vehicle loans', hint: 'Dealer financing, credit unions' },
    { id: 'credit_cards', label: 'Credit cards used for the farm', hint: 'Including cards not yet connected to Ambrook' },
    { id: 'inventory', label: 'Grain, feed, or livestock on hand', hint: 'Only if you track inventory on your balance sheet' },
    { id: 'receivables', label: 'Money owed to you on Jan 1', hint: 'Grain contracts or custom work not yet paid' },
    { id: 'payables', label: 'Bills you owed on Jan 1', hint: 'Unpaid input bills, cash rent due' },
    { id: 'personal_funds', label: 'Farm assets you paid for personally', hint: 'Recorded as money you put into the business' },
  ];

  const SCENARIO = {
    business,
    defaultStartDate: '2026-01-01',
    startDateOptions: ['2026-01-01', '2025-01-01'],
    today: '2026-09-22',
    seedAccounts,
    followUps,
    samplePurchasePrices,
    checklist,
  };

  root.SCENARIO = SCENARIO;
  if (typeof module !== 'undefined') module.exports = SCENARIO;
})(typeof window !== 'undefined' ? window : globalThis);
