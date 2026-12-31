import React, { useEffect, useState } from "react";
import type { RetirementLoanAnalysis, RetirementLoanInput } from "../types";

const DEFAULTS: RetirementLoanInput = {
  accountBalance: 120000,
  cashNeeded: 25000,
  loanRatePct: 8,
  loanTermYears: 5,
  marketReturnPct: 7,
  monthlyContribution: 800,
  monthlyMatch: 300,
  taxRatePct: 22,
  earlyPenaltyPct: 10,
  externalLoanRatePct: 11,
  separationMonth: 12,
  horizonYears: 10,
};

const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/**
 * React/TypeScript mirror of the demo page. Source only — `npm start`
 * serves public/index.html; this component is not wired to a build tool.
 */
export function RetirementLoanPlanner() {
  const [input, setInput] = useState<RetirementLoanInput>(DEFAULTS);
  const [analysis, setAnalysis] = useState<RetirementLoanAnalysis | null>(null);

  useEffect(() => {
    fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    })
      .then((r) => r.json())
      .then((d) => setAnalysis(d.analysis))
      .catch(() => setAnalysis(null));
  }, [input]);

  const field = (key: keyof RetirementLoanInput, label: string) => (
    <label key={key}>
      {label}
      <input
        type="number"
        value={input[key]}
        onChange={(e) => setInput({ ...input, [key]: Number(e.target.value) })}
      />
    </label>
  );

  return (
    <section aria-labelledby="planner-heading">
      <h2 id="planner-heading">401(k) Loan vs Withdrawal Planner</h2>
      <p>Sample data only — illustrative model, not a plan document or advice.</p>
      <form onSubmit={(e) => e.preventDefault()}>
        {field("accountBalance", "Vested balance ($)")}
        {field("cashNeeded", "Net cash needed ($)")}
        {field("loanRatePct", "Plan loan rate (%/yr)")}
        {field("marketReturnPct", "Market return (%/yr)")}
        {field("taxRatePct", "Tax rate on withdrawal (%)")}
        {field("earlyPenaltyPct", "Early-withdrawal penalty (%)")}
      </form>
      <div aria-live="polite">
        {analysis && (
          <>
            <table>
              <caption>
                Net position at year {analysis.horizonYears} subtracts the future
                value of paycheck payments, so no-repayment paths are not flattered.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Path</th>
                  <th scope="col">Monthly</th>
                  <th scope="col">Tax + penalty</th>
                  <th scope="col">Net position</th>
                </tr>
              </thead>
              <tbody>
                {analysis.paths.map((p) => (
                  <tr key={p.id} aria-current={p.id === analysis.bestPathId || undefined}>
                    <td>{p.label}</td>
                    <td>{p.monthlyPayment ? `${money(p.monthlyPayment)}/mo` : "—"}</td>
                    <td>{money(p.taxAndPenalty)}</td>
                    <td>{money(p.netPosition)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Job-separation risk: leaving at month {analysis.separationRisk.month}{" "}
              with {money(analysis.separationRisk.outstanding)} owed could mean{" "}
              {money(analysis.separationRisk.offsetTotal)} of sample tax + penalty
              if the loan is offset.
            </p>
            <ul>
              {analysis.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
