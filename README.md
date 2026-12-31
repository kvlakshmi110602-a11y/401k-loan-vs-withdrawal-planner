# 401(k) Loan vs Withdrawal Planner

A full-stack sample project by **Venkata Lakshmi Kothapalli** (United States) — Full Stack Developer.
Contact: vlakshmik1106@gmail.com

> **Sample data only.** This is an illustrative model of common plan features
> (a loan cap, tax plus an early-withdrawal penalty on a hardship withdrawal,
> a loan offset after job separation). It is not a plan document, tax advice,
> or financial advice, and it uses no real customer or company data.

## What it does

When someone needs cash, three paths compete — and the headline numbers lie.
This planner simulates all three month-by-month on identical assumptions:

- **401(k) loan** — borrow up to the sample cap (lesser of 50% of the vested
  balance or $50,000), repay yourself with interest over the term. Interest is
  paid back to your own account, but with after-tax paycheck dollars, and the
  borrowed amount misses market returns while it is out.
- **Hardship withdrawal** — grossed up so the cash left after sample tax
  (22%) plus an early-withdrawal penalty (10%) equals the amount needed.
  Generally not repayable: the money leaves permanently.
- **External personal loan** — the retirement account stays untouched, but
  interest goes to a lender instead of back to you.
- **Fair comparison** — "net position" at the horizon subtracts the future
  value of paycheck payments, so a path with no repayment (withdrawal) is not
  flattered and a path that refills the account (plan loan) is not double-counted.
- **Job-separation risk** — outstanding loan balance at a checkpoint month,
  and the sample tax + penalty if it is offset and not repaid.
- **Contribution-pause cost** — employer match forfeited if contributions stop
  during the loan, plus the horizon balance difference.
- **Sensitivity** — market return (0/4/7/10%), tax rate (12/22/32%), and cash
  needed ($10k/$25k/$40k). Saved scenarios via the REST API (in-memory).

### Sample default result

$120,000 vested balance, $25,000 net cash needed, 7%/yr market return,
$800/mo contribution + $300/mo match, 10-year horizon:

| Path | Monthly | Tax + penalty | Interest to lender | Net position (yr 10) |
|---|---:|---:|---:|---:|
| 401(k) loan (8%, 5-yr) | $507/mo | $0 | $0 ($5,415 interest to self) | **$381,311** |
| External loan (11%, 5-yr) | $544/mo | $0 | $7,613 | $376,386 |
| Hardship withdrawal | — | $11,765 on a $36,765 gross withdrawal | $0 | $357,668 |

Leaving the job at month 12 with $20,764 still owed risks about $6,644 of
sample tax + penalty on a loan offset. Pausing contributions during the loan
forfeits $18,000 of match and leaves the account about $111,641 lower at
year 10 (contributions + match + growth).

## Tech stack

React.js + TypeScript (`src/`, source), Node.js REST API (`server/`, no framework
dependency), shared calculation engine (`lib/retirementLoan.js`, integer-cents
money), Jest-style tests run with the Node test runner (`tests/`), WCAG-conscious
demo page (labels, focus outline, `aria-live` results).

## Architecture

![Architecture](docs/architecture.svg)

```mermaid
flowchart LR
  A[Demo page<br/>public/index.html] -->|POST /api/analyze| B[Node.js REST API<br/>server/server.js :3043]
  C[React + TypeScript UI<br/>src/ source] --> B
  B --> D[Loan engine<br/>lib/retirementLoan.js]
  D --> E[3 path simulations<br/>net position + separation risk]
  E --> A
```

## How to run

No install step is needed — the server uses only Node.js built-ins.

```bash
npm test    # run the test suite
npm start   # serve the demo page
```

Then open <http://localhost:3043> on the same computer. Try raising the cash
needed to 60000: the loan path hits the sample $50,000 cap and warns, while the
withdrawal gross-up keeps climbing. Stop the server with Ctrl+C.

**Which interface runs?** `npm start` serves the **demo page** in
`public/index.html`. The React/TypeScript UI in `src/` mirrors it as source
only — it is not wired to a build tool, so it is not what runs.

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/` | Demo page |
| GET | `/api/defaults` | Default sample assumptions |
| POST | `/api/analyze` | Analysis + sensitivity for a plan body |
| GET | `/api/scenarios` | List saved scenarios (in-memory) |
| POST | `/api/scenarios` | Save `{ name, plan }` |
| DELETE | `/api/scenarios/:id` | Delete a saved scenario |
