"use strict";
/**
 * 401(k) Loan vs Withdrawal Planner — calculation engine.
 * Sample data only. Illustrative model of common plan features (loan cap,
 * tax + early-withdrawal penalty on a hardship withdrawal, loan offset after
 * job separation). Not a plan document, tax advice, or financial advice.
 * All money math runs in integer cents.
 */
const DEFAULT_PLAN = {
  accountBalance: 120000,      // vested balance, dollars
  cashNeeded: 25000,           // net cash the person needs
  loanRatePct: 8,              // plan loan interest (paid back to self)
  loanTermYears: 5,
  marketReturnPct: 7,          // assumed investment return
  monthlyContribution: 800,
  monthlyMatch: 300,
  taxRatePct: 22,              // marginal tax on a withdrawal
  earlyPenaltyPct: 10,         // sample early-withdrawal penalty (<59.5)
  externalLoanRatePct: 11,     // sample personal-loan rate
  separationMonth: 12,         // job-separation risk checkpoint
  horizonYears: 10,
};
const clamp = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
function normalize(input = {}) {
  const p = { ...DEFAULT_PLAN, ...(input || {}) };
  return {
    accountBalance: clamp(p.accountBalance, 0, 5000000, DEFAULT_PLAN.accountBalance),
    cashNeeded: clamp(p.cashNeeded, 0, 500000, DEFAULT_PLAN.cashNeeded),
    loanRatePct: clamp(p.loanRatePct, 0, 30, DEFAULT_PLAN.loanRatePct),
    loanTermYears: Math.round(clamp(p.loanTermYears, 1, 10, DEFAULT_PLAN.loanTermYears)),
    marketReturnPct: clamp(p.marketReturnPct, -10, 20, DEFAULT_PLAN.marketReturnPct),
    monthlyContribution: clamp(p.monthlyContribution, 0, 10000, DEFAULT_PLAN.monthlyContribution),
    monthlyMatch: clamp(p.monthlyMatch, 0, 10000, DEFAULT_PLAN.monthlyMatch),
    taxRatePct: clamp(p.taxRatePct, 0, 60, DEFAULT_PLAN.taxRatePct),
    earlyPenaltyPct: clamp(p.earlyPenaltyPct, 0, 25, DEFAULT_PLAN.earlyPenaltyPct),
    externalLoanRatePct: clamp(p.externalLoanRatePct, 0, 40, DEFAULT_PLAN.externalLoanRatePct),
    separationMonth: Math.round(clamp(p.separationMonth, 1, 120, DEFAULT_PLAN.separationMonth)),
    horizonYears: Math.round(clamp(p.horizonYears, 1, 30, DEFAULT_PLAN.horizonYears)),
  };
}
const cents = (dollars) => Math.round(dollars * 100);
const dollars = (c) => Math.round(c) / 100;

/** Level monthly payment (cents), rounded up so the loan amortizes in term. */
function levelPaymentCents(principalCents, annualRatePct, months) {
  if (principalCents <= 0 || months <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return Math.ceil(principalCents / months);
  return Math.ceil((principalCents * r) / (1 - Math.pow(1 + r, -months)));
}

/** Amortize a loan; returns payment, total interest, balance after k months. */
function amortize(principalCents, annualRatePct, months) {
  const payment = levelPaymentCents(principalCents, annualRatePct, months);
  const r = annualRatePct / 100 / 12;
  let balance = principalCents, totalPaid = 0, totalInterest = 0;
  const balances = [balance];
  for (let m = 1; m <= months; m++) {
    const interest = Math.round(balance * r);
    const due = balance + interest;
    const pay = Math.min(payment, due);
    balance = due - pay;
    totalPaid += pay; totalInterest += interest;
    balances.push(balance);
  }
  return { payment, totalPaid, totalInterest, balances };
}

/**
 * Simulate the retirement account month by month.
 * startCents invested; each month: growth, then contribution+match,
 * plus any loan repayment that month (repayments are reinvested).
 * Also tracks the future value of out-of-pocket payments (paycheck cash
 * that could otherwise have been invested) for a fair net-position compare.
 */
function simulateAccount({ startCents, months, marketReturnPct, monthlyInCents, repayments }) {
  const r = marketReturnPct / 100 / 12;
  let balance = startCents;
  let fvPayments = 0;
  for (let m = 1; m <= months; m++) {
    balance = Math.round(balance * (1 + r)) + monthlyInCents;
    const repay = repayments && m <= repayments.length ? repayments[m - 1] : 0;
    balance += repay;
    fvPayments = Math.round(fvPayments * (1 + r)) + repay;
  }
  return { balance, fvPayments };
}

function analyze(input = {}) {
  const p = normalize(input);
  const balanceC = cents(p.accountBalance);
  const cashC = cents(p.cashNeeded);
  const termMonths = p.loanTermYears * 12;
  const horizonMonths = Math.max(termMonths, p.horizonYears * 12);
  const monthlyIn = cents(p.monthlyContribution + p.monthlyMatch);

  // Sample plan loan cap: lesser of 50% of vested balance or $50,000.
  const maxLoanC = Math.min(Math.floor(balanceC / 2), cents(50000));
  const loanC = Math.min(cashC, maxLoanC);
  const loanCapped = loanC < cashC;

  // --- Path 1: plan loan (interest paid back to your own account) ---
  const loan = amortize(loanC, p.loanRatePct, termMonths);
  const loanRepayments = [];
  {
    let b = loanC; const r = p.loanRatePct / 100 / 12;
    for (let m = 1; m <= termMonths; m++) {
      const due = b + Math.round(b * r);
      const pay = Math.min(loan.payment, due);
      loanRepayments.push(pay); b = due - pay;
    }
  }
  const loanAcct = simulateAccount({
    startCents: balanceC - loanC, months: horizonMonths,
    marketReturnPct: p.marketReturnPct, monthlyInCents: monthlyIn,
    repayments: loanRepayments,
  });

  // --- Path 2: hardship withdrawal, grossed up for tax + penalty ---
  const dragPct = p.taxRatePct + p.earlyPenaltyPct;
  const grossC = dragPct >= 100 ? cashC : Math.ceil(cashC / (1 - dragPct / 100));
  const taxC = Math.round(grossC * p.taxRatePct / 100);
  const penaltyC = Math.round(grossC * p.earlyPenaltyPct / 100);
  const withdrawalAcct = simulateAccount({
    startCents: Math.max(0, balanceC - grossC), months: horizonMonths,
    marketReturnPct: p.marketReturnPct, monthlyInCents: monthlyIn, repayments: [],
  });

  // --- Path 3: external personal loan, retirement account untouched ---
  const external = amortize(cashC, p.externalLoanRatePct, termMonths);
  const externalPayments = [];
  {
    let b = cashC; const r = p.externalLoanRatePct / 100 / 12;
    for (let m = 1; m <= termMonths; m++) {
      const due = b + Math.round(b * r);
      const pay = Math.min(external.payment, due);
      externalPayments.push(pay); b = due - pay;
    }
  }
  const externalAcct = simulateAccount({
    startCents: balanceC, months: horizonMonths,
    marketReturnPct: p.marketReturnPct, monthlyInCents: monthlyIn, repayments: [],
  });
  // FV of external payments (paycheck cash) at the market return.
  const rM = p.marketReturnPct / 100 / 12;
  let fvExternal = 0;
  for (let m = 1; m <= horizonMonths; m++) {
    fvExternal = Math.round(fvExternal * (1 + rM)) +
      (m <= externalPayments.length ? externalPayments[m - 1] : 0);
  }

  // Fair compare: account balance minus FV of paycheck payments made.
  const paths = [
    {
      id: "plan-loan", label: "401(k) loan (repaid to yourself)",
      cashReceived: dollars(loanC), monthlyPayment: dollars(loan.payment),
      totalOutOfPocket: dollars(loan.totalPaid),
      interestToSelf: dollars(loan.totalInterest), interestToLender: 0,
      taxAndPenalty: 0,
      accountAtHorizon: dollars(loanAcct.balance),
      netPosition: dollars(loanAcct.balance - loanAcct.fvPayments),
    },
    {
      id: "withdrawal", label: "Hardship withdrawal (grossed up)",
      cashReceived: dollars(cashC), monthlyPayment: 0,
      totalOutOfPocket: 0, interestToSelf: 0, interestToLender: 0,
      grossWithdrawal: dollars(grossC),
      taxAndPenalty: dollars(taxC + penaltyC), tax: dollars(taxC), penalty: dollars(penaltyC),
      accountAtHorizon: dollars(withdrawalAcct.balance),
      netPosition: dollars(withdrawalAcct.balance),
    },
    {
      id: "external-loan", label: "External personal loan (account untouched)",
      cashReceived: dollars(cashC), monthlyPayment: dollars(external.payment),
      totalOutOfPocket: dollars(external.totalPaid),
      interestToSelf: 0, interestToLender: dollars(external.totalInterest),
      taxAndPenalty: 0,
      accountAtHorizon: dollars(externalAcct.balance),
      netPosition: dollars(externalAcct.balance - fvExternal),
    },
  ];
  const best = paths.reduce((a, b) => (b.netPosition > a.netPosition ? b : a), paths[0]);

  // Job-separation risk: outstanding loan balance at the checkpoint month,
  // and the tax + penalty if it is offset (treated as a distribution).
  const sepMonth = Math.min(p.separationMonth, termMonths);
  const outstandingC = loan.balances[sepMonth] || 0;
  const offsetTaxC = Math.round(outstandingC * p.taxRatePct / 100);
  const offsetPenaltyC = Math.round(outstandingC * p.earlyPenaltyPct / 100);

  // Pausing contributions during the loan: lost match (and its growth).
  // Contributions resume after the term in this variant:
  let pausedBalance = balanceC - loanC;
  for (let m = 1; m <= horizonMonths; m++) {
    pausedBalance = Math.round(pausedBalance * (1 + rM)) +
      (m > termMonths ? monthlyIn : 0) +
      (m <= loanRepayments.length ? loanRepayments[m - 1] : 0);
  }
  const lostMatchC = cents(p.monthlyMatch) * termMonths;

  const warnings = [];
  if (loanCapped) warnings.push(
    `Requested cash exceeds the sample plan loan cap (lesser of 50% of vested balance or $50,000 = $${dollars(maxLoanC).toLocaleString("en-US")}); the loan path only provides $${dollars(loanC).toLocaleString("en-US")}.`);
  warnings.push(
    "Plan-loan interest is paid back to your own account, but with after-tax paycheck dollars — and the borrowed amount misses market returns while it is out.");
  warnings.push(
    `If you leave the job at month ${sepMonth} with $${dollars(outstandingC).toLocaleString("en-US")} still owed and cannot repay it, a loan offset can be taxed as a distribution (sample tax + penalty $${dollars(offsetTaxC + offsetPenaltyC).toLocaleString("en-US")}).`);
  warnings.push(
    "A hardship withdrawal is generally not repayable: the grossed-up amount, its tax, and its penalty leave the account permanently in this model.");
  if (p.monthlyMatch > 0) warnings.push(
    `Pausing contributions during the loan would forfeit about $${dollars(lostMatchC).toLocaleString("en-US")} of employer match over the term, before lost growth.`);

  return {
    input: p,
    maxLoan: dollars(maxLoanC),
    loanCapped,
    horizonYears: horizonMonths / 12,
    paths,
    bestPathId: best.id,
    separationRisk: {
      month: sepMonth,
      outstanding: dollars(outstandingC),
      offsetTax: dollars(offsetTaxC),
      offsetPenalty: dollars(offsetPenaltyC),
      offsetTotal: dollars(offsetTaxC + offsetPenaltyC),
    },
    contributionPause: {
      lostMatch: dollars(lostMatchC),
      accountAtHorizonIfPaused: dollars(pausedBalance),
      accountAtHorizonIfContinued: dollars(loanAcct.balance),
      costOfPausing: dollars(loanAcct.balance - pausedBalance),
    },
    warnings,
    disclaimer: "Sample data only; illustrative model, not a plan document, tax advice, or financial advice.",
  };
}

function sensitivity(input = {}) {
  const base = normalize(input);
  const byReturn = [0, 4, 7, 10].map((ret) => {
    const a = analyze({ ...base, marketReturnPct: ret });
    return {
      marketReturnPct: ret,
      netPositions: Object.fromEntries(a.paths.map((x) => [x.id, x.netPosition])),
      bestPathId: a.bestPathId,
    };
  });
  const byTax = [12, 22, 32].map((tax) => {
    const a = analyze({ ...base, taxRatePct: tax });
    const w = a.paths.find((x) => x.id === "withdrawal");
    return { taxRatePct: tax, grossWithdrawal: w.grossWithdrawal, taxAndPenalty: w.taxAndPenalty };
  });
  const byCash = [10000, 25000, 40000].map((cash) => {
    const a = analyze({ ...base, cashNeeded: cash });
    return {
      cashNeeded: cash, loanCapped: a.loanCapped,
      netPositions: Object.fromEntries(a.paths.map((x) => [x.id, x.netPosition])),
      bestPathId: a.bestPathId,
    };
  });
  return { byReturn, byTax, byCash };
}

function createStore() {
  let nextId = 1;
  const items = [];
  return {
    list: () => items.slice(),
    add(name, plan) {
      const item = { id: nextId++, name: String(name || "Scenario"), plan: normalize(plan) };
      items.push(item);
      return item;
    },
    remove(id) {
      const i = items.findIndex((x) => x.id === Number(id));
      if (i < 0) return false;
      items.splice(i, 1);
      return true;
    },
  };
}

module.exports = { DEFAULT_PLAN, normalize, levelPaymentCents, amortize, analyze, sensitivity, createStore };
