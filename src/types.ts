export interface RetirementLoanInput {
  accountBalance: number;
  cashNeeded: number;
  loanRatePct: number;
  loanTermYears: number;
  marketReturnPct: number;
  monthlyContribution: number;
  monthlyMatch: number;
  taxRatePct: number;
  earlyPenaltyPct: number;
  externalLoanRatePct: number;
  separationMonth: number;
  horizonYears: number;
}

export interface LoanPath {
  id: "plan-loan" | "withdrawal" | "external-loan";
  label: string;
  cashReceived: number;
  monthlyPayment: number;
  totalOutOfPocket: number;
  interestToSelf: number;
  interestToLender: number;
  taxAndPenalty: number;
  grossWithdrawal?: number;
  accountAtHorizon: number;
  netPosition: number;
}

export interface RetirementLoanAnalysis {
  input: RetirementLoanInput;
  maxLoan: number;
  loanCapped: boolean;
  horizonYears: number;
  paths: LoanPath[];
  bestPathId: LoanPath["id"];
  separationRisk: {
    month: number;
    outstanding: number;
    offsetTax: number;
    offsetPenalty: number;
    offsetTotal: number;
  };
  contributionPause: {
    lostMatch: number;
    accountAtHorizonIfPaused: number;
    accountAtHorizonIfContinued: number;
    costOfPausing: number;
  };
  warnings: string[];
  disclaimer: string;
}
