"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze, sensitivity, normalize, createStore } = require("../lib/retirementLoan");

const path = (a, id) => a.paths.find((p) => p.id === id);

test("sample defaults: loan payment and interest paid to self", () => {
  const a = analyze({});
  const loan = path(a, "plan-loan");
  assert.equal(loan.cashReceived, 25000);
  assert.ok(Math.abs(loan.monthlyPayment - 506.91) < 0.01);
  assert.ok(Math.abs(loan.interestToSelf - 5414.62) < 0.05);
  assert.equal(loan.interestToLender, 0);
  assert.equal(a.bestPathId, "plan-loan");
});

test("withdrawal is grossed up for tax + penalty to net the cash needed", () => {
  const w = path(analyze({}), "withdrawal");
  assert.ok(Math.abs(w.grossWithdrawal - 36764.71) < 0.01);
  assert.ok(Math.abs(w.taxAndPenalty - 11764.71) < 0.02);
  assert.ok(Math.abs(w.grossWithdrawal - w.taxAndPenalty - 25000) < 0.02);
  assert.equal(w.monthlyPayment, 0);
});

test("external loan interest goes to the lender, account untouched", () => {
  const a = analyze({});
  const ext = path(a, "external-loan");
  assert.ok(Math.abs(ext.monthlyPayment - 543.57) < 0.01);
  assert.ok(ext.interestToLender > 7000);
  assert.ok(ext.accountAtHorizon > path(a, "withdrawal").accountAtHorizon);
});

test("net position ranks loan > external > withdrawal in the sample", () => {
  const a = analyze({});
  assert.ok(path(a, "plan-loan").netPosition > path(a, "external-loan").netPosition);
  assert.ok(path(a, "external-loan").netPosition > path(a, "withdrawal").netPosition);
});

test("sample loan cap is lesser of 50% of balance or $50,000 and caps cash", () => {
  const small = analyze({ accountBalance: 60000, cashNeeded: 40000 });
  assert.equal(small.maxLoan, 30000);
  assert.equal(small.loanCapped, true);
  assert.equal(path(small, "plan-loan").cashReceived, 30000);
  const big = analyze({ accountBalance: 400000, cashNeeded: 60000 });
  assert.equal(big.maxLoan, 50000);
  assert.equal(big.loanCapped, true);
});

test("job-separation risk: outstanding balance and offset tax + penalty", () => {
  const a = analyze({});
  assert.equal(a.separationRisk.month, 12);
  assert.ok(Math.abs(a.separationRisk.outstanding - 20764.01) < 0.05);
  assert.ok(Math.abs(a.separationRisk.offsetTotal - 6644.48) < 0.05);
});

test("pausing contributions forfeits match and lowers the horizon balance", () => {
  const a = analyze({});
  assert.equal(a.contributionPause.lostMatch, 18000);
  assert.ok(a.contributionPause.costOfPausing > a.contributionPause.lostMatch);
  assert.ok(a.contributionPause.accountAtHorizonIfPaused <
            a.contributionPause.accountAtHorizonIfContinued);
});

test("no early penalty (59.5+) makes the withdrawal gross-up smaller", () => {
  const withPenalty = path(analyze({}), "withdrawal").grossWithdrawal;
  const without = path(analyze({ earlyPenaltyPct: 0 }), "withdrawal").grossWithdrawal;
  assert.ok(without < withPenalty);
  assert.ok(Math.abs(without - 25000 / 0.78) < 1);
});

test("zero cash needed means no payments on any path", () => {
  const a = analyze({ cashNeeded: 0 });
  for (const p of a.paths) assert.equal(p.monthlyPayment, 0);
  assert.equal(path(a, "withdrawal").grossWithdrawal, 0);
});

test("zero market return: net positions still rank withdrawal last", () => {
  const a = analyze({ marketReturnPct: 0 });
  assert.ok(path(a, "withdrawal").netPosition < path(a, "external-loan").netPosition);
  assert.equal(path(a, "plan-loan").netPosition, 227000);
});

test("higher tax rate increases gross withdrawal (sensitivity)", () => {
  const s = sensitivity({});
  assert.ok(s.byTax[0].grossWithdrawal < s.byTax[1].grossWithdrawal);
  assert.ok(s.byTax[1].grossWithdrawal < s.byTax[2].grossWithdrawal);
  assert.equal(s.byReturn.length, 4);
  assert.equal(s.byCash.length, 3);
});

test("inputs are clamped to safe ranges", () => {
  const n = normalize({ accountBalance: -5, taxRatePct: 500, loanTermYears: 99 });
  assert.equal(n.accountBalance, 0);
  assert.equal(n.taxRatePct, 60);
  assert.equal(n.loanTermYears, 10);
});

test("scenarios store add/list/remove", () => {
  const store = createStore();
  const item = store.add("Sample", { cashNeeded: 10000 });
  assert.equal(store.list().length, 1);
  assert.equal(item.plan.cashNeeded, 10000);
  assert.equal(store.remove(item.id), true);
  assert.equal(store.list().length, 0);
  assert.equal(store.remove(999), false);
});

test("warnings cover cap, separation offset, and paused match", () => {
  const a = analyze({ accountBalance: 60000, cashNeeded: 40000 });
  const text = a.warnings.join(" ");
  assert.match(text, /loan cap/);
  assert.match(text, /leave the job/);
  assert.match(text, /employer match/);
  assert.match(a.disclaimer, /Sample data only/);
});
