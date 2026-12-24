# RetireWise requirements and feature traceability

Last reviewed: 2026-10-03

RetireWise has no written requirements specification. Everything here was derived on 2 Oct 2026 from the code at `c1b0b0a`, the user guide, the in-app help, the legal pages, the CI suite and the backlog, and then checked line by line. Treat every requirement as a proposal for you to confirm, reword or reject; the open questions at the end are the decisions only you can make.

<!--
How to edit
- One "### ID. Title" heading per entry, then its fields as a list, then a description.
- IDs are permanent. Retire a requirement by marking it Deferred, never by reusing its ID.
- Backticked repository paths are checked: `pnpm trace:check` fails if one does not exist.
- Requirement fields: Priority (Must | Should | Could), Status (Verified | Implemented | Partial | Planned | Deferred),
  Source, Features (functional) or Enforced by (non-functional), Verified by, and Backlog or Gap when Partial.
- Feature fields: Group, Status, Requirements, Code, Checks, and Backlog or Gap when Partial.
- Gap fields: Affects, Severity (High | Medium | Low), Evidence, Backlog, Status (Open | Closed YYYY-MM-DD).
- Question fields: Status (Open | Answered YYYY-MM-DD), Decides. An answer is a paragraph starting **Answer**.
- Change log lines: "- YYYY-MM-DD · what changed · who".
-->

## How this document works

Every requirement traces down to the features that deliver it, and every feature traces to the code that builds it and the checks that prove it. A requirement is only as far along as its weakest feature.

- **IDs.** Business objectives are BO-n. Functional requirements are FR-AREA-nn and non-functional ones NFR-AREA-nn. Features are F-nn. Gaps are GAP-nn, and every gap is also a backlog item (#n). Questions are Qn.
- **Statuses** are listed below the trace diagram. "Verified" is a strong claim here: the build fails unless the requirement names a check that CI actually runs.
- **Priority** is MoSCoW (Must, Should, Could) and ranks requirements. The backlog's P1–P3 ranks work items, so the two scales differ on purpose.
- **The code is the source of truth for what exists. This document is the source of truth for what is required.** Where they disagree, the difference is recorded as a gap and a backlog item, never silently fixed in either.

**How it stays true.** `pnpm trace:check` runs in CI on every push. It fails when:
- a file named here does not exist;
- a Verified status names no check that CI runs, or an Implemented status hides one;
- a page or API route belongs to no feature;
- a CI check traces to nothing;
- a gap here and its backlog item disagree about whether it is open.

A pull request that changes app code must also change this file, or say in a commit message why behaviour is unchanged. The page is regenerated from this file after every successful release, so it always describes what is live.

**Keeping it current.**
- A change that alters behaviour: Claude updates the affected rows and adds a change-log line in the same pull request.
- A new or changed requirement from you: it goes in as Planned, and Claude proposes the features, checks and backlog items it needs.
- An answered question: Claude records the answer, changes what it decides, and opens any gap it creates.

## Areas

- FR-ID: Identity and access
- FR-ACC: Accounts and linking
- FR-IMP: Imports
- FR-INV: Holdings and investment data
- FR-NW: Net worth and debts
- FR-PLAN: Planning inputs and projections
- FR-ANA: Analysis and analytics
- FR-GOAL: Goals
- FR-AI: AI assistant and reports
- FR-DATA: Exports and data rights
- FR-HH: Households and sharing
- FR-ONB: Dashboard, onboarding, help and alerts
- FR-BIL: Plans and billing
- NFR-SEC: Security and access control
- NFR-TEN: Tenancy and isolation
- NFR-PRIV: Privacy and data rights
- NFR-INT: Data integrity and honesty
- NFR-OPS: Operations and recovery
- NFR-DEL: Delivery and change control
- NFR-UX: Devices and accessibility
- NFR-PERF: Performance and limits
- NFR-DOC: Truthful documentation

## Business objectives

### BO-1. One place for a household's whole retirement picture

- Stated in: `src/app/(auth)/auth-form.tsx:37` ("Track your household's retirement in one place"); `docs/USER-GUIDE.md:21`
- Served by: FR-ACC, FR-IMP, FR-INV, FR-NW, FR-HH, FR-ONB

Every account, holding, property, cash balance and debt, for both partners, kept current with as little typing as possible.

### BO-2. Know whether retirement is on track, and what would change it

- Stated in: `src/app/page.tsx:60` ("model scenarios"); `docs/USER-GUIDE.md:66`
- Served by: FR-PLAN, FR-ANA, FR-GOAL

Projections, Monte Carlo odds, what-if scenarios and the analytics (RMDs, tax, Social Security, Roth conversions) that change a plan.

### BO-3. Guidance grounded in the household's own numbers

- Stated in: `src/app/page.tsx:60` ("intelligent recommendations"); `docs/USER-GUIDE.md:136`
- Served by: FR-AI, FR-ANA

An AI assistant that reads the household's real data through tools, on the household's own provider key, and is not investment advice (`src/app/page.tsx:148`).

### BO-4. Numbers a household can trust

- Stated in: `.github/workflows/ci.yml` (the comment above each check); `scripts/test-cost-basis.ts`
- Served by: NFR-INT, FR-INV, FR-NW, FR-PLAN

Unknown is shown as unknown, never as a plausible guess, and every figure says how fresh it is. Most of the CI suite exists because a figure once looked right and was not.

### BO-5. Private and safe by design

- Stated in: `src/app/legal/privacy/page.tsx:88` ("Nothing is sold"); `docs/data-retention.md`
- Served by: NFR-SEC, NFR-TEN, NFR-PRIV, FR-DATA

Only the household sees its data, and the household can take all of it away or erase it.

### BO-6. Little effort to keep it current

- Stated in: `docs/USER-GUIDE.md:35`; `docs/USER-GUIDE.md:104`; `docs/USER-GUIDE.md:149`
- Served by: FR-ACC, FR-IMP, FR-ONB, NFR-OPS

Linked accounts refresh themselves, statements import in one step, and alerts surface what changed.

### BO-7. A private, free tool for the owner, family and close friends

- Stated in: `src/app/legal/terms/page.tsx:26` ("no paid tier"); Q6
- Served by: FR-ID, FR-BIL, NFR-SEC, NFR-DEL

RetireWise is for the owner first, and for family and friends the owner lets in (Q6). It is not offered to the public, so nobody can join without the owner's say, and nothing is charged. The billing code stays, switched off; making it work is deferred.

## Functional requirements

### FR-ID-01. A person the owner has let in signs up with email and password, confirms by email, and signs in and out

- Priority: Must
- Status: Partial
- Source: `src/app/(auth)/auth-form.tsx`; `docs/USER-GUIDE.md:6`; Q6
- Features: F-02, F-05
- Gap: GAP-26

The app handles the confirmation step, but Supabase is set to confirm every new account automatically, so an email address is never proved to belong to the person using it. The user guide still promises Clerk and Google sign-in; the app uses Supabase email and password only (GAP-17).

### FR-ID-02. A person who forgets their password can reset it

- Priority: Must
- Status: Planned
- Source: `src/app/auth/callback/route.ts:4` (anticipates reset links that nothing sends)
- Backlog: #48

### FR-ID-03. After signing in, a person lands on the page they asked for

- Priority: Should
- Status: Partial
- Source: `src/proxy.ts:145` (sets `next`)
- Features: F-02
- Gap: GAP-21

### FR-ID-04. A visitor can explore a demo household without an account, and cannot change it

- Priority: Should
- Status: Partial
- Source: `src/app/page.tsx`; `src/lib/auth-helpers.ts`
- Features: F-01, F-04
- Verified by: `scripts/test-analysis-cards.ts`
- Gap: GAP-09

### FR-ID-05. A signed-in person can change their password

- Priority: Should
- Status: Implemented
- Source: `src/app/(dashboard)/account/password-form.tsx`
- Features: F-05

### FR-ACC-01. Add, edit and delete investment accounts by hand, with owner, type and tax treatment

- Priority: Must
- Status: Implemented
- Source: `docs/USER-GUIDE.md:35`
- Features: F-08

Owner is self, spouse or joint. Tax treatment decides which analyses apply (FR-ANA-02).

### FR-ACC-02. Link investment accounts through Plaid so holdings arrive automatically

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:35`; `docs/USER-GUIDE.md:113`
- Features: F-09, F-11
- Backlog: #11, #13, #14
- Gap: GAP-45

### FR-ACC-03. Link banks, cards and loans so balances arrive automatically

- Priority: Must
- Status: Partial
- Source: `src/app/(dashboard)/net-worth/page.tsx:213`
- Features: F-26
- Backlog: #3, #12

### FR-ACC-04. Linked accounts refresh daily, retry failures with backoff, and say when they need reconnecting

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:116`; `src/lib/plaid/backoff.ts`
- Features: F-11
- Verified by: `scripts/test-ops.ts`
- Backlog: #13

Backoff is 15 minutes doubling to a 12-hour cap; eight failures in a row, or an error that needs the user, stops retrying. There is no way to reconnect in place (#13).

### FR-ACC-05. A household can refresh its linked accounts on demand

- Priority: Should
- Status: Partial
- Source: `src/components/plaid/sync-now-button.tsx`
- Features: F-10
- Gap: GAP-05

### FR-ACC-06. Disconnecting stops syncing, and a linked account can be merged with its manual twin

- Priority: Should
- Status: Implemented
- Source: `src/lib/actions/plaid.ts`; `src/lib/accounts/duplicates.ts`
- Features: F-12

### FR-ACC-07. Each account shows its value, gain, period returns and how fresh its data is

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:38`
- Features: F-14
- Verified by: `scripts/test-performance.ts`, `scripts/test-cost-basis.ts`, `scripts/test-freshness.ts`
- Gap: GAP-42, GAP-48

### FR-ACC-08. Each account page shows and manages its own contributions and holdings

- Priority: Should
- Status: Partial
- Source: `src/app/(dashboard)/accounts/[accountId]/page.tsx`
- Features: F-13
- Gap: GAP-04

The contribution form still quotes 2025 IRS limits (`src/app/(dashboard)/accounts/[accountId]/linked-contributions.tsx:441`).

### FR-IMP-01. Import holdings from a brokerage file (CSV, QFX or OFX), with a preview

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:36`
- Features: F-20
- Verified by: `scripts/test-ofx-import.ts`
- Gap: GAP-11

### FR-IMP-02. Re-import Fidelity positions daily without duplicates

- Priority: Should
- Status: Implemented
- Source: `docs/USER-GUIDE.md:104`
- Features: F-21

Positions are updated, added and removed by ticker.

### FR-IMP-03. Import a card, loan or bank statement as a debt or cash balance, new or existing, with the sign of the balance right

- Priority: Should
- Status: Verified
- Source: `scripts/test-ofx-import.ts:1`
- Features: F-22
- Verified by: `scripts/test-ofx-import.ts`, `e2e/statement-import.spec.ts`

The sign of a card balance is read from the card's own purchases, never forced with an absolute value. Only the last four digits of an account number are kept.

### FR-IMP-04. Every import is checked against what is already recorded, and shown for review, before anything is written

- Priority: Must
- Status: Partial
- Source: Q5
- Features: F-20, F-21, F-22
- Gap: GAP-11

A file older than what is recorded is refused. A newer one is merged: positions are matched by ticker, and transactions already recorded are skipped, judged one by one rather than by the file's date. The review shows what will be added, changed and removed. A cost basis entered by hand is kept unless the file supplies one. A file with no date asks for one. Statement balances already work this way (F-22); holdings imports do not.

### FR-INV-01. See every holding across all accounts with its owner and account, and add holdings by hand

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:42`
- Features: F-15
- Gap: GAP-12

### FR-INV-02. Cost basis can be entered, cleared, or derived from transactions only when that is provable

- Priority: Must
- Status: Partial
- Source: `.github/workflows/ci.yml` (cost-basis and investment-transaction checks)
- Features: F-16
- Verified by: `scripts/test-cost-basis.ts`, `scripts/test-investment-transactions.ts`
- Gap: GAP-11

A manually entered basis is never overwritten. Derivation is refused after any sell, transfer or split, or when acquired shares do not match shares held.

### FR-INV-03. Prices refresh on demand and every weekday

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:31`; `vercel.json`
- Features: F-17
- Gap: GAP-09

Each price is stored with the time it was struck and the previous session's close, whether it came from Yahoo, the bank or a person, and a price from an earlier session never replaces a later one.

### FR-INV-04. Investment transactions are listed with totals and the period they cover

- Priority: Should
- Status: Partial
- Source: `docs/USER-GUIDE.md:45`
- Features: F-18
- Verified by: `scripts/test-investment-transactions.ts`
- Gap: GAP-13

### FR-INV-05. Dividend income comes only from recorded distributions, never from a guessed yield

- Priority: Must
- Status: Verified
- Source: `.github/workflows/ci.yml` (dividend check)
- Features: F-19
- Verified by: `scripts/test-dividends.ts`

An account with no reported dividends shows no figure rather than $0, and the total says what share of the portfolio it covers.

### FR-INV-06. Investment returns are time-weighted, exclude contributions, and are refused where history is too short

- Priority: Must
- Status: Verified
- Source: `.github/workflows/ci.yml` (performance check)
- Features: F-14
- Verified by: `scripts/test-performance.ts`

### FR-INV-07. The dashboard's daily change is the market's move since the previous close, at the latest prices, on the day it happened

- Priority: Must
- Status: Verified
- Source: The owner, 6 Oct 2026
- Features: F-28
- Verified by: `scripts/test-performance.ts`, `scripts/test-freshness.ts`

Refreshing prices moves it. It is each position's shares times the change in its price since the close before that price's session, so money paid in or taken out is not counted as gain. Each move is shown on the day it happened: a mutual fund, which posts its price after the close, is shown on the previous day's line until today's posts, not added to today's figure. The card names the day, and says how many positions it could not count.

### FR-NW-01. Net worth is every asset minus every liability, each counted once

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:76`
- Features: F-23
- Verified by: `scripts/test-net-worth.ts`
- Gap: GAP-32

A debt secured against an asset replaces the loan typed onto that asset; it is never added to it. Suspected duplicates are flagged, never merged automatically.

### FR-NW-02. Record real estate, cash, vehicles and debts by hand

- Priority: Must
- Status: Verified
- Source: `docs/USER-GUIDE.md:76`
- Features: F-24
- Verified by: `e2e/debt-security.spec.ts`

### FR-NW-03. A debt can be secured against a property or vehicle, and likely double counts are flagged

- Priority: Should
- Status: Verified
- Source: `src/lib/actions/debt-security.ts`
- Features: F-25
- Verified by: `e2e/debt-security.spec.ts`, `scripts/test-net-worth.ts`

### FR-NW-04. Net worth history is kept daily and charted, in total and per item

- Priority: Should
- Status: Verified
- Source: `src/app/(dashboard)/net-worth/net-worth-history-chart.tsx`
- Features: F-27
- Verified by: `scripts/test-net-worth.ts`, `scripts/test-snapshot-job.ts`

### FR-PLAN-01. Record the household's profile: ages, retirement targets, salaries, filing status, risk, target allocation and spending

- Priority: Must
- Status: Implemented
- Source: `docs/USER-GUIDE.md:89`
- Features: F-31

### FR-PLAN-02. Contributions are line items: a percentage or amount, employer match, vesting, escalation and pauses, capped at IRS limits

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:120`
- Features: F-32
- Verified by: `scripts/test-analytics.ts`
- Gap: GAP-04

### FR-PLAN-03. Record Social Security for both partners, with claiming age and cost-of-living adjustment

- Priority: Must
- Status: Partial
- Source: `src/app/(dashboard)/settings/social-security-form.tsx`
- Features: F-33
- Gap: GAP-38

### FR-PLAN-04. A year-by-year retirement projection with controls that persist

- Priority: Must
- Status: Verified
- Source: `docs/USER-GUIDE.md:66`
- Features: F-34
- Verified by: `scripts/test-analytics.ts`, `scripts/test-projection-tax.ts`, `scripts/test-one-engine.ts`, `scripts/test-projection-controls.ts`, `e2e/projection-controls.spec.ts`

Spending is inflated from today, not from the year retirement starts. Withdrawals never fall below the required minimum distribution. Every screen and the assistant use this one tested engine, including for the odds that savings last (Q9).

Every control changes a figure the page keeps on screen: the balance at retirement, the balance at the end, the share of spending paid for, and the age savings last to. When a yearly withdrawal limit overrides the others, the page says so and offers to remove it. A plan that lasts without paying for the spending entered is never shown as a plain success. Changes made together are saved together, and leaving the page saves the last one.

### FR-PLAN-05. Monte Carlo simulation gives the odds that savings last

- Priority: Should
- Status: Verified
- Source: `docs/USER-GUIDE.md:70` ("500 simulated scenarios")
- Features: F-34
- Verified by: `scripts/test-one-engine.ts`, `scripts/test-projection-controls.ts`

The odds are the tested engine itself run against 500 simulated markets: one return a year around the market scenario's expected return and volatility, or the glide path's as that scenario scales them. The markets come from a fixed seed, so the server and the browser, and the page and the assistant, give the same figure for the same inputs.

### FR-PLAN-06. Compare what-if scenarios side by side

- Priority: Should
- Status: Verified
- Source: `docs/USER-GUIDE.md:73`
- Features: F-35
- Verified by: `scripts/test-one-engine.ts`

The six scenarios are a 30% crash, retiring five years earlier, saving 50% more, a 4% return, 5% inflation, and Social Security cut by 25%.

Each scenario is the page's own engine inputs with one thing changed (`src/lib/projections/what-if.ts`), run against the same 500 markets, so it differs from the base case only by what it changes. `scripts/test-one-engine.ts` checks that each one changes what it says.

### FR-PLAN-07. Required minimum distributions are computed correctly, starting at 73

- Priority: Must
- Status: Partial
- Source: `.github/workflows/ci.yml` (RMD check)
- Features: F-37
- Verified by: `scripts/test-rmd.ts`
- Gap: GAP-41

Headline figures read the first row aged 73 or over, not the retirement-age row. The rule that RMDs start at 75 for people born in 1960 or later is not modelled; see Q9.

### FR-PLAN-08. Tax brackets and contribution limits come from a reference table for the year, which says which year it is using

- Priority: Must
- Status: Partial
- Source: `docs/annual-tax-update.md`
- Features: F-36, F-37
- Verified by: `scripts/test-tax-reference.ts`
- Gap: GAP-04, GAP-29, GAP-33

A half-loaded year is refused and the newest complete year is used; a table a year or more behind says so. The projection engine does not read the limits table (GAP-04).

### FR-PLAN-09. Projections and analytics ask for missing inputs rather than assume them

- Priority: Should
- Status: Verified
- Source: `.github/workflows/ci.yml` (onboarding check: "stop a projection being believed before its inputs exist")
- Features: F-34, F-37
- Verified by: `scripts/test-missing-inputs.ts`

When current age or retirement spending is missing, a figure that depends on it is not shown. In its place, a short note says what is needed and why, with a link straight to the field in Settings; the figure appears as soon as the value is set. A fund whose fee is unknown is left out of the fee total, and the page says how many funds were left out (Q4).

The Projections page, Analytics and both of the assistant's tools ask through one definition of what is missing (`src/lib/planning-inputs.ts`), and the prompt is one component (`src/components/planning/missing-inputs.tsx`). Retirement spending saved on the Projections page counts as given. The check proves the decisions; how the prompt looks on screen is not checked.

### FR-PLAN-10. A projection pays income tax on what it withdraws, and takes each withdrawal from the right account

- Priority: Must
- Status: Verified
- Source: Q9 comparison, 2 Oct
- Features: F-34
- Verified by: `scripts/test-projection-tax.ts`

Withdrawals from tax-deferred accounts are taxed, with the Social Security they make taxable, and the tax comes out of savings. Brackets rise with inflation; the Social Security thresholds, fixed in law, do not. A required minimum distribution comes only from tax-deferred accounts. Any amount beyond what is spent is reinvested, after tax, in a taxable account rather than disappearing.

Not modelled: state tax, capital gains on taxable-account withdrawals (treated as return of principal), and filing statuses other than married filing jointly. The 2025 figures predate the July 2025 law (GAP-29).

### FR-ANA-01. Nine analyses: RMD, tax, Roth conversion ladder, Social Security break-even, catch-up, income replacement, fees, sequence risk, healthcare

- Priority: Must
- Status: Partial
- Source: `src/app/(dashboard)/analytics/analytics-dashboard.tsx`
- Features: F-37
- Verified by: `scripts/test-analytics.ts`, `scripts/test-rmd.ts`
- Gap: GAP-43, GAP-44

### FR-ANA-02. One-click analysis prompts, offered only where they apply

- Priority: Should
- Status: Verified
- Source: `docs/USER-GUIDE.md:48`
- Features: F-38
- Verified by: `scripts/test-analysis-cards.ts`

Tax-loss harvesting is offered only to a household with a taxable account, and no built feature is labelled unbuilt.

### FR-GOAL-01. Goals to build up or pay down, measured over their own linked accounts and debts

- Priority: Must
- Status: Verified
- Source: `.github/workflows/ci.yml` (goals check)
- Features: F-30
- Verified by: `scripts/test-goals.ts`, `e2e/goals.spec.ts`

Progress is not capped at 100%, and a goal closes once when it is met and stays closed.

### FR-AI-01. An AI assistant answers questions about the household's own data, on every page

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:64`
- Features: F-39
- Gap: GAP-06

It has eleven read-only tools and at most ten steps per answer.

### FR-AI-02. The assistant runs on the household's own provider key; the app never spends its own

- Priority: Must
- Status: Verified
- Source: `.env.example` (AI provider section)
- Features: F-40
- Verified by: `e2e/entitlements.spec.ts`

The provider is Claude, Gemini or OpenAI. A missing key is an error, never a silent fallback.

### FR-AI-03. AI reports: per-analysis and dashboard infographics

- Priority: Could
- Status: Verified
- Source: `src/app/api/report/analysis/route.ts`
- Features: F-41
- Verified by: `scripts/test-analysis-cards.ts`

### FR-AI-04. The assistant never states a figure the data does not support, and agrees with the screens

- Priority: Must
- Status: Partial
- Source: `.github/workflows/ci.yml` (dividend check)
- Features: F-39, F-19
- Verified by: `scripts/test-dividends.ts`, `scripts/test-one-engine.ts`
- Gap: GAP-43

The assistant's projection is the Projections page's: it builds its inputs with the same functions from the controls last saved there (`src/lib/projections/household.ts`, `src/lib/projections/settings.ts`), and runs the same engine against the same markets. Its analytics tool starts from the Analytics page's own balances at retirement (`src/lib/projections/at-retirement.ts`). Its withdrawal-order comparison is the one calculation outside the engine (Q10).

### FR-DATA-01. Export a portfolio report and holdings and transactions as CSV

- Priority: Should
- Status: Partial
- Source: `docs/USER-GUIDE.md:170`
- Features: F-42
- Gap: GAP-20

### FR-DATA-02. Download everything held about the household as one file, without secrets

- Priority: Must
- Status: Partial
- Source: `src/app/legal/privacy/page.tsx:118`
- Features: F-42
- Verified by: `scripts/test-account-data.ts`
- Gap: GAP-31

### FR-DATA-03. The household owner can erase all of its data

- Priority: Must
- Status: Partial
- Source: `docs/data-retention.md`; `src/app/legal/privacy/page.tsx:107`
- Features: F-42
- Verified by: `scripts/test-account-data.ts`
- Gap: GAP-31, GAP-34

Erasure requires typing "DELETE MY DATA" and is refused in demo mode. It removes the household's data, not the sign-in itself.

### FR-HH-01. Two partners share one household through single-use, expiring invite codes

- Priority: Must
- Status: Verified
- Source: `src/app/(dashboard)/settings/household-sharing.tsx`
- Features: F-43
- Verified by: `scripts/test-invites.ts`

Only the owner issues and revokes codes. A code expires after seven days and works once.

### FR-HH-02. A member can leave the household, and the owner can remove a member; what that member added is deleted

- Priority: Should
- Status: Planned
- Source: `src/app/api/account/delete/route.ts:57` (tells members they can leave); Q3
- Backlog: #35, #54
- Gap: GAP-08, GAP-27

Leaving, or being removed, deletes every row the member added and disconnects the bank connections they linked, at Plaid as well as here (Q3). Before it happens, the member is shown what will be deleted. Rows from before the app recorded who added what stay with the household.

### FR-HH-03. Household figures split by owner: self, spouse and joint

- Priority: Should
- Status: Implemented
- Source: `docs/USER-GUIDE.md:23`
- Features: F-28

### FR-ONB-01. A new household is guided through setup, and an empty one lands on the checklist

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:8`
- Features: F-06
- Verified by: `scripts/test-onboarding.ts`
- Gap: GAP-14

### FR-ONB-02. In-app help explains the calculations and how to fix common problems

- Priority: Should
- Status: Partial
- Source: `src/app/(dashboard)/help/help-content.tsx`
- Features: F-07
- Gap: GAP-17

### FR-ONB-03. Alerts for allocation drift, large daily moves and concentration, each dismissible

- Priority: Should
- Status: Partial
- Source: `docs/USER-GUIDE.md:149`
- Features: F-29
- Gap: GAP-45

The thresholds are drift above 5%, a daily move above 2% and a holding above 25% of the portfolio.

### FR-ONB-04. The dashboard summarises the household: totals, allocation, performance, goals, accounts and holdings

- Priority: Must
- Status: Partial
- Source: `docs/USER-GUIDE.md:21`
- Features: F-28
- Gap: GAP-45

### FR-ONB-05. The app can be refreshed by pulling down or with a refresh button

- Priority: Must
- Status: Verified
- Source: The owner, 23 Oct 2026
- Features: F-47
- Verified by: `e2e/refresh.spec.ts`, `scripts/test-refresh.ts`

Installed on a home screen, the app runs without browser chrome, so it had no reload button and no native pull-to-refresh. The header has a refresh button on every signed-in page, and pulling down from the top of a page and letting go does the same. Both read the page's data again from the server and reload the alert bell. They do not fetch new market prices; Refresh Prices on the dashboard does that. A short pull, a pull that starts below the top of the page, and a pull while a dialog or sheet is open, on it or on the dimmed page around it, do nothing. The indicator rubber-bands under the finger and springs home on release (NFR-UX-04); how far the finger must travel before letting go refreshes is unchanged.

### FR-ONB-06. The household is told by push notification about important things that happen

- Priority: Should
- Status: Verified
- Source: The owner, 23 Oct 2026; Q11
- Features: F-52
- Verified by: `scripts/test-notifications.ts`, `scripts/test-notification-delivery.ts`

Seven kinds, chosen per device by each person who turns notifications on (Q11): a linked account needing reconnecting; a critical alert; a goal reached; someone joining the household; a withdrawal of $1,000 or more from a linked account; the yearly IRA, 401(k) and required-distribution deadlines; and, for the operator only, a scheduled job that failed. Each event notifies once, and no message carries an amount. On an iPhone, web push reaches only the app added to the Home Screen, on iOS 16.4 or later.

### FR-BIL-01. Every household gets the full product while billing is off, and a paid plan can be switched on by configuration

- Priority: Could
- Status: Deferred
- Source: `src/lib/billing/plans.ts:7`; Q6
- Features: F-44
- Verified by: `e2e/entitlements.spec.ts`

Deferred by Q6: RetireWise is not offered to the public. Every household keeps the full product, which the entitlement check still proves; enforcing paid-plan limits is not pursued.

## Non-functional requirements

### NFR-SEC-01. Every signed-in page and API needs a verified session; signed-out visitors are redirected, never shown an error

- Priority: Must
- Status: Verified
- Enforced by: `src/proxy.ts`, `src/lib/auth.ts`
- Source: `.github/workflows/ci.yml` (protected-routes check)
- Verified by: `scripts/check-protected-routes.ts`, `e2e/signed-out.spec.ts`

### NFR-SEC-02. Secrets at rest are encrypted, and their keys can be rotated

- Priority: Must
- Status: Partial
- Enforced by: `src/lib/plaid/encryption.ts`, `src/lib/utils/encryption.ts`, `src/lib/crypto/keyring.ts`, `scripts/rotate-keys.ts`
- Source: `docs/incident-response.md`
- Verified by: `scripts/test-ops.ts`
- Backlog: #9

Plaid access tokens and AI provider keys are sealed with AES-256-GCM.

### NFR-SEC-03. Demo mode cannot change anything

- Priority: Must
- Status: Partial
- Enforced by: `src/lib/auth-helpers.ts`
- Source: `.github/workflows/ci.yml` (analysis-cards check)
- Verified by: `scripts/test-analysis-cards.ts`
- Gap: GAP-09

### NFR-SEC-04. Machine endpoints authenticate themselves: cron jobs by secret, Plaid and Stripe webhooks by signature

- Priority: Must
- Status: Partial
- Enforced by: `src/app/api/cron/refresh/route.ts`, `src/lib/plaid/webhook-verify.ts`, `src/app/api/billing/webhook/route.ts`
- Source: `src/proxy.ts:33`
- Gap: GAP-10

### NFR-SEC-05. Unreviewed code never holds production credentials

- Priority: Must
- Status: Partial
- Enforced by: Vercel environment-variable targets
- Source: [Delivery review G1](https://claude.ai/artifact/Eo9g6bEnWFi9TBoSPwohPk)
- Backlog: #1

### NFR-SEC-06. Invite codes cannot be guessed or probed

- Priority: Must
- Status: Verified
- Enforced by: `src/lib/invites.ts`, `src/app/api/household/join/route.ts`
- Source: `.github/workflows/ci.yml` (invite check)
- Verified by: `scripts/test-invites.ts`

Codes carry 80 bits of randomness and only their hash is stored. Failed redemptions are limited to ten per account per hour, and every refusal reads the same.

### NFR-SEC-07. Abuse limits on costly actions

- Priority: Could
- Status: Implemented
- Enforced by: `src/lib/redis.ts`, `src/app/api/plaid/sync/route.ts`
- Source: `src/app/api/chat/route.ts`

AI chat is limited to 30 messages a minute per household, and an on-demand sync to once every two minutes per institution. The chat limit applies only when Redis is configured. For a private app (Q6) the defence that matters is who can get in (NFR-SEC-08); each household pays for its own AI use with its own key.

### NFR-SEC-08. Only people the owner has let in can create an account

- Priority: Must
- Status: Planned
- Enforced by: Supabase Auth settings (sign-up and email confirmation), outside the repository
- Source: Q6
- Gap: GAP-26

Anyone who finds the address can sign up today and link real bank accounts. That stores a stranger's financial data in the owner's database and adds connections to the owner's Plaid account. The control has to sit in Supabase, not only in the app: the sign-up endpoint is public, so a check in the sign-up form alone could be bypassed.

### NFR-TEN-01. One household never sees or changes another's data

- Priority: Must
- Status: Verified
- Enforced by: `src/lib/db/tenant.ts`, `src/lib/auth-helpers.ts`, `src/lib/db/migrations/0009_row_level_security.sql`
- Source: `.github/workflows/ci.yml` (RLS check)
- Verified by: `scripts/test-rls.ts`

Household work runs as a database role with no bypass, under row-level security keyed to the household.

### NFR-TEN-02. Every entry point that reads household data runs under that restricted role

- Priority: Must
- Status: Partial
- Enforced by: `scripts/check-tenant-scope.ts`
- Source: `src/app/legal/privacy/page.tsx:99`
- Verified by: `scripts/check-tenant-scope.ts`
- Gap: GAP-06

### NFR-TEN-03. An account belongs to at most one household, and only an invite adds someone to one

- Priority: Must
- Status: Partial
- Enforced by: `src/lib/invites.ts`, `src/lib/household.ts`
- Source: `src/lib/invites.ts`
- Gap: GAP-07

### NFR-PRIV-01. Erasure removes every row about the household, and export includes every row

- Priority: Must
- Status: Partial
- Enforced by: `src/lib/account/delete.ts`, `src/lib/account/export.ts`
- Source: `docs/data-retention.md`; `src/app/legal/privacy/page.tsx:107`
- Verified by: `scripts/test-account-data.ts`
- Gap: GAP-31

### NFR-PRIV-02. Exports never contain secrets

- Priority: Must
- Status: Verified
- Enforced by: `src/lib/account/export.ts`
- Source: `.github/workflows/ci.yml` (account-data check)
- Verified by: `scripts/test-account-data.ts`

### NFR-PRIV-03. The privacy page names every party that receives data and claims only what the code does

- Priority: Must
- Status: Verified
- Enforced by: `src/app/legal/privacy/page.tsx`
- Source: `src/app/legal/privacy/page.tsx`
- Verified by: `scripts/test-privacy-page.ts`

The check reads the dependencies and every request the code makes to another host, and fails when a recipient has no name on the page or a new network library is not classified; it also holds the third-party-script claim to the code. The sentence on which requests run under the restricted database role is kept true by hand, and changes when #33 lands.

### NFR-PRIV-04. Actions that change access or remove data are recorded in an append-only audit log, with who acted

- Priority: Should
- Status: Partial
- Enforced by: `src/lib/audit.ts`
- Source: `docs/incident-response.md`
- Gap: GAP-19

### NFR-INT-01. Unknown is shown as unknown, never as a plausible number

- Priority: Must
- Status: Verified
- Enforced by: `src/lib/utils/cost-basis.ts`, `src/lib/utils/dividends.ts`, `src/lib/performance/twr.ts`
- Source: `.github/workflows/ci.yml` (cost-basis, dividend and performance checks)
- Verified by: `scripts/test-cost-basis.ts`, `scripts/test-dividends.ts`, `scripts/test-performance.ts`

This applies to cost basis, gains, returns and dividend income.

### NFR-INT-02. Every total says how fresh its oldest input is

- Priority: Must
- Status: Verified
- Enforced by: `src/lib/utils/freshness.ts`
- Source: `.github/workflows/ci.yml` (freshness check)
- Verified by: `scripts/test-freshness.ts`

### NFR-INT-03. Identifiers from outside services stay consistent

- Priority: Must
- Status: Partial
- Enforced by: `src/lib/plaid/sync.ts`
- Source: `src/app/api/cron/refresh/route.ts`
- Gap: GAP-05

### NFR-INT-04. An import or sync never destroys data the household entered

- Priority: Must
- Status: Partial
- Enforced by: `src/lib/plaid/sync.ts` (a manual cost basis is never overwritten)
- Source: `.github/workflows/ci.yml` (cost-basis check); Q5
- Gap: GAP-11

### NFR-INT-05. A check proves what its label says

- Priority: Should
- Status: Partial
- Enforced by: `.github/workflows/ci.yml`
- Source: `scripts/test-analytics.ts:235`
- Gap: GAP-24

A check that restates a rule locally, or never triggers the case it names, makes "Verified" claim more than it proves.

### NFR-OPS-01. Scheduled refresh and snapshots run unattended, record each run, and degrade health when stale

- Priority: Must
- Status: Verified
- Enforced by: `src/app/api/cron/refresh/route.ts`, `src/app/api/cron/snapshot/route.ts`, `src/lib/utils/portfolio-snapshot.ts`, `src/app/api/health/freshness/route.ts`, `vercel.json`
- Source: `vercel.json`
- Verified by: `scripts/test-ops.ts`, `scripts/test-snapshot-job.ts`

### NFR-OPS-02. Someone is told within minutes when production breaks

- Priority: Must
- Status: Partial
- Enforced by: `src/app/api/health/route.ts`, `src/lib/db/schema-check.ts`, `scripts/deploy-production.ts`
- Source: [Delivery review G3](https://claude.ai/artifact/Eo9g6bEnWFi9TBoSPwohPk)
- Backlog: #2, #20

The health check also fails when the database lacks a column the code reads, so a release that reaches the database before its migration is reported at once, and the release script says to apply the migration or roll back.

### NFR-OPS-03. Data can be recovered within the stated targets, and recovery has been rehearsed

- Priority: Must
- Status: Partial
- Enforced by: Supabase daily backups
- Source: `docs/disaster-recovery.md`
- Backlog: #17

The stated targets are up to 24 hours of data lost (RPO) and four hours to restore (RTO).

### NFR-OPS-04. Errors reach someone who can act on them

- Priority: Should
- Status: Planned
- Source: [Delivery review G3](https://claude.ai/artifact/Eo9g6bEnWFi9TBoSPwohPk)
- Backlog: #8

### NFR-DEL-01. Production changes only on the owner's command, given each time or as a standing request, from a commit on main with green CI, and can be rolled back in one step

- Priority: Must
- Status: Implemented
- Enforced by: `scripts/deploy-production.ts`, `vercel.json`
- Source: `AGENTS.md`, `docs/ORCHESTRATOR.md`

### NFR-DEL-02. The backlog and this document are checked in CI and published only after a successful release

- Priority: Must
- Status: Verified
- Enforced by: `scripts/build-backlog.ts`, `scripts/build-traceability.ts`, `scripts/deploy-production.ts`
- Source: `AGENTS.md`
- Verified by: `scripts/build-backlog.ts`, `scripts/build-traceability.ts`

### NFR-DEL-03. No change reaches main without review and green CI

- Priority: Should
- Status: Partial
- Enforced by: `.github/workflows/ci.yml`
- Source: [Delivery review G4](https://claude.ai/artifact/Eo9g6bEnWFi9TBoSPwohPk)
- Backlog: #16

### NFR-DEL-04. Schema changes are released with the code that needs them

- Priority: Must
- Status: Verified
- Enforced by: `scripts/release-migrate.ts`, `vercel.json`, `drizzle.config.ts`
- Source: [Delivery review G2](https://claude.ai/artifact/Eo9g6bEnWFi9TBoSPwohPk)
- Verified by: `scripts/release-migrate.ts`

Since 21 Dec the production build applies pending migrations before it builds the app, using the connection Vercel already holds, and a failed migration stops the build, so production keeps the code it had. Preview builds never migrate. CI creates its database through the same step, so every run proves it builds the schema from nothing.

### NFR-DEL-05. Code that nothing uses is removed

- Priority: Could
- Status: Partial
- Enforced by: `eslint.config.mjs`
- Source: `src/components/dashboard/alerts-panel.tsx` (imported nowhere)
- Gap: GAP-25

### NFR-DEL-06. A release survives a passing failure of Vercel or GitHub, and running it again follows the build already under way

- Priority: Should
- Status: Verified
- Enforced by: `scripts/lib/release.ts`, `scripts/deploy-production.ts`
- Source: GAP-23 (two releases stopped on 2 Oct)
- Verified by: `scripts/test-release.ts`

A dropped connection, a 429 or a 5xx on a read is retried four times over about half a minute; a 4xx is not. Starting a build is never retried, because a request that failed on the way back may still have started one. A second run finds a queued, running or finished build of the same commit and follows it rather than starting another. A failure after a build has started says so, and says that running again is safe.

What counts as live is the build the production address actually serves, not the latest finished one. After a build is READY the release waits up to 90 seconds for Vercel to move the address before reporting a failure, so a second run after a real failure cannot report "Already live".

### NFR-UX-01. Every page fits a phone screen without sideways scrolling or inputs small enough to zoom

- Priority: Must
- Status: Verified
- Enforced by: `src/app/layout.tsx`
- Source: `playwright.config.ts`
- Verified by: `e2e/mobile-layout.spec.ts`

The devices tested are iPhone SE and iPhone 13 (WebKit) and Pixel 7 (Chromium).

### NFR-UX-02. Dialogs and sheets fit the screen and keep their action reachable

- Priority: Must
- Status: Verified
- Enforced by: `src/components/ui/dialog.tsx`, `src/components/ui/sheet.tsx`, `src/app/globals.css`
- Source: `playwright.config.ts`
- Verified by: `e2e/mobile-overlays.spec.ts`

On a phone both are sheets on the bottom edge (ADR-038), capped at the visible screen and standing on the keyboard, and they scroll inside when their content is taller. The check measures each where it rests, once it has stopped moving.

### NFR-UX-03. Desktop browsers, keyboard use and screen readers are supported and checked

- Priority: Should
- Status: Planned
- Source: `playwright.config.ts` (phones only)

The scope is Q8.

### NFR-UX-04. On an iPhone, RetireWise looks and moves like an Apple app

- Priority: Should
- Status: Partial
- Source: The owner, 21 Dec 2026, after trying the [prototype](https://claude.ai/artifact/NH1aaUBN731EEXhVP4BGGS)
- Enforced by: `src/app/globals.css`, `src/lib/motion/spring.ts`, `src/lib/motion/sheet.ts`, `src/components/ui/sheet.tsx`, `src/components/ui/dialog.tsx`, `src/components/ui/control-row.tsx`, `src/lib/navigation.ts`, `src/components/app/tab-bar.tsx`, `src/components/app/nav-title.tsx`, `src/components/app/page-transition.tsx`, `src/components/ui/select.tsx`, `src/components/ui/switch.tsx`, `src/components/ui/segmented-control.tsx`, `src/components/app/app-refresh.tsx`, `src/lib/utils/pull-to-refresh.ts`, `eslint.config.mjs`
- Verified by: `scripts/test-spring.ts`, `scripts/test-navigation.ts`, `scripts/test-refresh.ts`, `e2e/app-shell.spec.ts`, `e2e/sheets.spec.ts`, `e2e/select-names.spec.ts`, `e2e/chart-colours.spec.ts`, `e2e/controls.spec.ts`, `e2e/refresh.spec.ts`
- Backlog: #87, #88, #96, #103, #104
- Gap: GAP-54, GAP-55, GAP-62, GAP-63

Phase 1 is in (#84): the system font, sized from the iPhone's text-size setting; figures in it with fixed-width digits; tighter tracking on large headings; grouped grey surfaces with white cards and an indigo tint; Reduce Motion, Reduce Transparency and Increase Contrast honoured app-wide, with spinners still turning; press feedback on touch-down; and the spring module, first used for pull to refresh's release.

Phase 2 is in (#85). Below desktop width a tab bar along the bottom edge holds Dashboard, Accounts, Net Worth, Projections and More, and More lists every other page, so everything the menu button opened is one or two taps away. The navigation bar is the page's own colour, with a line under it once content is beneath; the page's large title moves into it as it scrolls away; and it has a back button on any page beneath a tab. Tabs fade into each other, going deeper slides in and coming back slides out, and Reduce Motion keeps only the fade. A desktop keeps its sidebar.

Phase 3, sheets (#86, ADR-038). Below desktop width every dialog, and each projection setting, opens as a sheet on the bottom edge with a grabber, and the page behind stands back. The sheet follows the finger: pulled down past 40% of its height, or flicked, it goes away; pulled less it springs back; pulled up it resists; and it can be caught while it is still moving. A pull starts from the grabber or the header, and from the body only downward when nothing there has been scrolled, so a long form still scrolls from its body; the header is always a handle, so a swipe up that begins on the title resists and does not scroll. A slider or a field in a sheet is dragged without moving the sheet, and the page takes a tap as soon as a sheet is told to close. A sheet told to close is out of the page within about a second, and one opening is at rest in under a second, whether or not the phone is drawing frames at the time. Escape, the close button and a press outside close it as before, and it holds every field and action the dialog did (NFR-UX-05). With Reduce Motion on it opens and closes in place and the page does not move. A desktop keeps its centred dialog.

Two older defects found on the way are fixed (#90, #91): chart text is readable in both themes, at 4.5:1 or better, and a closed drop-down shows the name of its choice, never the value it stores.

Phase 3, controls, is in (#86). Pull to refresh rubber-bands: the indicator follows the finger at a little over half speed and less the further it goes, never stopping dead, and on release it springs home at the speed it was moving. A switch is the browser's own tick box marked as a switch, which Safari 17.4 and later draws as the system switch, with a haptic tap on iOS 18; other browsers draw the same input from the app's styles (ADR-039). Space and Enter turn it, Enter never submits the form from it, and it keeps its setting when a save fails and the form resets. A choice of two with short names is a segmented control with both in view: whose an account, property, cash account, debt or vehicle is (Mine, Spouse); how a contribution is made (a percentage of salary or a fixed amount), in all three contribution forms; whether an imported statement is a debt or a cash account, and whose; and whether a cost basis is entered as a total or per share. Each posts what the drop-down posted, moves with the arrow keys, and shows every word at 320 points wide. Six drop-downs stay as they are, because their wording does not fit a segment and shortening it would reduce what the app says (NFR-UX-05): File Format, Risk Tolerance, the two Salary growth methods, Tax Filing Status, Tax Treatment and Vesting. The withdrawal methods stay cards, since each carries an explanation. Six icon buttons that had no accessible name have one: a goal's edit and delete, a contribution's retire, edit and delete, and an account's menu. How the sheets, the switch's haptic tap and the keyboard feel on a real iPhone is GAP-55.

The whole of it: Apple's system font, sized by the phone's own text-size setting; solid bars, because the phone blurs a translucent one's own buttons (ADR-036); a tab bar on phones; sheets that follow the finger, can be flicked and grabbed mid-motion; spring motion; Safari's native switches, which carry haptics; an icon badge and, if Supabase supports it, Face ID sign-in. Reduce Motion, Reduce Transparency and Increase Contrast are honoured. A desktop keeps its sidebar.

### NFR-UX-05. The redesign removes or reduces no feature or capability

- Priority: Must
- Status: Verified
- Source: The owner, 21 Dec 2026: "Make sure no features and capabilities are removed, reduced, or removed as a result of the overhaul."
- Enforced by: `e2e/capabilities/baseline.json`, `e2e/capabilities/moved.json`, `e2e/capabilities/unseen.json`
- Verified by: `e2e/capability-parity.spec.ts`

Before the redesign began, every signed-in page's capabilities were recorded: 385 across 14 pages, each link by where it goes, each button, tab and switch by its name, each form field by its label. CI fails when any is missing. A capability may move or be renamed only by recording where it went in `e2e/capabilities/moved.json`, which a reviewer sees, and the new place must exist at the width being checked: a control on a desktop page cannot be recorded as moved into a sheet only a phone has. So far four kinds have, in 37 lines: the menu button on each page became the tab bar and More (#85); the quick import's account picker, recorded by the ID it used to show, now has a name (#91); fifteen drop-downs of two choices became segmented controls and the cost basis dialog's two buttons became the two segments of one, each recorded against the radio group or radio that replaced it in the same dialog, with every choice still recorded under the same name (#86); and the projection page's unlabelled tick box, the hidden half of a switch, is now the named switch itself (#86).

The record also covers what a page holds back and what it opens, taken before any dialog became a sheet (#86). Each page is worked through: its closed disclosures are opened, every switch is turned off and on, and every drop-down is taken through each of its choices, so the controls that appear only for one answer are recorded, with the choices themselves. Each of the 22 dialogs, the two menus (Export, and an account's Edit and Delete), the four sheets a phone uses for the projection settings, and the panel the import page shows once it has read a statement is opened and worked the same way, under its own name, with its empty fields filled in and the buttons that swap one set of fields for another pressed. A drop-down that becomes a segmented control is read as the same choices under the same name. The dialogs, menus and the statement panel are checked at two widths: at desktop width, where they were recorded, and at a phone's (390 points wide), where a dialog that becomes a sheet must still hold every field and action. The four sheets exist only at the phone's width and are recorded there.

Every entry counts only where a person can reach it, on pages and in dialogs alike, whenever it was recorded. A control that is still in the page but hidden, collapsed, inert, faded out with presses passing through it, cut off by something that does not scroll, moved off the screen (downwards, or sideways out of a sheet, a dialog, a menu or the page) or covered is missing, so a sheet that hides a field at a phone's width fails, and so does a page that keeps a button in its markup and hides it. Something scrolled down out of view inside a sheet that scrolls still counts, and so does something along a wide table or a row that scrolls sideways. A dialog or sheet is read once it has stopped moving, however it is moved, for up to two seconds. Fields and switches that share a name are counted, so one of a pair cannot go unnoticed. The exceptions are 22 page entries listed one by one in `e2e/capabilities/unseen.json`, each with its reason: they are in the page at desktop width but were never reachable there (the hidden inputs behind a drop-down, the tab bar's More link, the help page's section picker). They must still be in the page, and recording never adds to the list. There were 26; the four that excused the hidden tick box behind a switch went when the switch became that tick box, which is read where it is (#86). Regenerating the record only adds; an entry leaves the file by hand, in a diff a reviewer reads. On 23 Dec 2026 it held 938 entries: 479 across 15 pages, More being the fifteenth, and 459 across the 29 dialogs, menus, sheets and the statement panel. After the controls of phase 3 it holds 1,026, none removed: 490 across the pages and 536 across the dialogs, menus, sheets and the statement panel. The 88 added are the segmented controls' groups and segments, each switch's tick box, and the names six icon buttons and three switches did not have.

Some things are not in the record. Demo mode, which the check runs in, cannot reach five: the assistant's chat panel, the notification bell and the account menu, which demo mode leaves out; the notification switches in Settings, which appear only in a browser that has granted permission and subscribed; Plaid Link, which is Plaid's own window; Clear in the cost basis dialog, offered only for a basis typed by hand, which the seeded household does not have and demo mode will not save; and Disconnect from institution in an account's menu, offered only for an account linked through Plaid, which the seeded household does not have. And the record does not go six places: into the browser's own confirmation before a net worth row is deleted, which is not part of the page; behind any tab but the one a page opens on, or into a help tip; past a button that acts, since nothing is saved, imported, decoded, deleted or sent; into a page's own fields, which are not typed in as a dialog's are; to a phone's width for the pages themselves, which the layout checks cover (NFR-UX-01); or through every combination of choices, since each drop-down is taken through its choices with the others left where they were. And reach has limits, the same ones the check itself states. These still count: a control faded to nothing that still takes presses; one covered anywhere but at its middle, or covered by a pseudo-element of what holds it; one under 8 points across, which is not tested for cover; one pushed out sideways inside a box that scrolls sideways and not down, which is taken for a wide table; and an empty dialog field pushed out sideways, because the check types into empty fields and typing scrolls the dialog to it. Two err the other way, towards reporting a loss: a control in a box that scrolls both down and sideways (a tall, wide table) is read as out of reach, and a sideways row a pixel taller than its box can be misread the same way. Two more things are true of the record: a choice whose name holds a figure the code owns is recorded with that figure, and a drop-down whose list depends on another's is read again only when it shows a choice not seen in it before.

### NFR-PERF-01. Long jobs are bounded and never overload a provider

- Priority: Should
- Status: Implemented
- Enforced by: `src/app/api/cron/refresh/route.ts`
- Source: `src/app/api/cron/refresh/route.ts`

The refresh job stops within a 230-second budget, three items at a time, at most 300 a run.

### NFR-PERF-02. Prices are cached so repeated views do not refetch them

- Priority: Could
- Status: Implemented
- Enforced by: `src/lib/redis.ts`, `src/lib/utils/price-feed.ts`
- Source: `src/lib/redis.ts`

Prices are cached for 15 minutes, when Redis is configured.

### NFR-DOC-01. What users and maintainers read matches the app

- Priority: Should
- Status: Partial
- Enforced by: `docs/USER-GUIDE.md`, `src/app/(dashboard)/help/help-content.tsx`, `README.md`
- Source: `docs/USER-GUIDE.md`
- Gap: GAP-17

The technical architecture and data model are held to a stricter rule, NFR-DOC-02.

### NFR-DOC-02. The technical architecture and data model match the code, and every change is assessed against them

- Priority: Must
- Status: Verified
- Enforced by: `scripts/build-architecture.ts`, `scripts/build-data-model.ts`, `AGENTS.md`
- Source: The owner, 3 Oct 2026
- Verified by: `scripts/build-architecture.ts`, `scripts/build-data-model.ts`

CI fails when `docs/ARCHITECTURE.md` stops naming a dependency, environment variable, scheduled job, CI job, API group or module the code has, or when `docs/DATA-MODEL.md` leaves a table, column note or enum unexplained, or a household table without row-level security. A pull request that reshapes the system or changes the schema must update the document, or say in a commit message why it does not. Both pages are published only after a successful release, and every reply that reports a change says what was revised in each document, or why nothing was.

### NFR-DOC-03. Every calculation is explained, and the explanation runs the code it explains

- Priority: Must
- Status: Verified
- Enforced by: `scripts/build-how-it-works.ts`, `scripts/how-it-works/engine-entry.ts`, `AGENTS.md`
- Source: The owner, 4 Oct 2026
- Verified by: `scripts/build-how-it-works.ts`

`docs/HOW-IT-WORKS.md` explains the projection and every other calculation, with formulas. Its figures are filled from the code, and its calculators run the production engine, bundled from the released commit. CI fails when a calculation function has no entry in its code map, when it cites a function that is not where it says, or when a pull request changes a calculation without updating it or saying why not.

## Features

### F-01. Public landing page and demo entry

- Group: Access and identity
- Status: Verified
- Requirements: FR-ID-04
- Code: `src/app/page.tsx`, `src/proxy.ts`
- Checks: `scripts/test-analysis-cards.ts`

"Try Demo" appears only when demo mode is switched on, using the same test the proxy uses.

### F-02. Email sign-up and sign-in

- Group: Access and identity
- Status: Partial
- Requirements: FR-ID-01, FR-ID-03
- Code: `src/app/(auth)/sign-in/page.tsx`, `src/app/(auth)/sign-up/page.tsx`, `src/app/(auth)/auth-form.tsx`, `src/lib/actions/auth.ts`, `src/app/auth/callback/route.ts`
- Checks: none
- Gap: GAP-21

### F-03. Protected routes

- Group: Access and identity
- Status: Verified
- Requirements: NFR-SEC-01
- Code: `src/proxy.ts`, `src/lib/auth.ts`, `src/lib/auth-helpers.ts`
- Checks: `scripts/check-protected-routes.ts`, `e2e/signed-out.spec.ts`

### F-04. Read-only demo household

- Group: Access and identity
- Status: Partial
- Requirements: FR-ID-04, NFR-SEC-03
- Code: `src/lib/auth-helpers.ts`, `src/components/dashboard/demo-banner.tsx`, `src/app/(dashboard)/layout.tsx`, `scripts/seed-demo.ts`
- Checks: `scripts/test-analysis-cards.ts`
- Gap: GAP-09

### F-05. Login account page

- Group: Access and identity
- Status: Implemented
- Requirements: FR-ID-01, FR-ID-05
- Code: `src/app/(dashboard)/account/page.tsx`, `src/app/(dashboard)/account/password-form.tsx`, `src/components/dashboard/user-menu.tsx`
- Checks: none

### F-06. Setup checklist

- Group: Dashboard and guidance
- Status: Partial
- Requirements: FR-ONB-01
- Code: `src/lib/onboarding.ts`, `src/app/(dashboard)/onboarding/page.tsx`, `src/app/(dashboard)/dashboard/setup-banner.tsx`
- Checks: `scripts/test-onboarding.ts`
- Gap: GAP-14

### F-07. Help centre

- Group: Dashboard and guidance
- Status: Partial
- Requirements: FR-ONB-02, NFR-DOC-01
- Code: `src/app/(dashboard)/help/page.tsx`, `src/app/(dashboard)/help/help-content.tsx`
- Checks: none
- Gap: GAP-17

### F-08. Manual investment accounts

- Group: Accounts and linking
- Status: Implemented
- Requirements: FR-ACC-01
- Code: `src/app/(dashboard)/accounts/page.tsx`, `src/app/(dashboard)/accounts/add-account-button.tsx`, `src/components/forms/account-form.tsx`, `src/lib/actions/accounts.ts`, `src/lib/queries/accounts.ts`
- Checks: none

### F-09. Plaid investment linking

- Group: Accounts and linking
- Status: Partial
- Requirements: FR-ACC-02, NFR-SEC-02
- Code: `src/components/plaid/plaid-link-button.tsx`, `src/app/api/plaid/create-link-token/route.ts`, `src/app/api/plaid/exchange-token/route.ts`, `src/lib/plaid/sync.ts`, `src/lib/plaid/encryption.ts`
- Checks: none
- Backlog: #11, #13

### F-10. Sync now

- Group: Accounts and linking
- Status: Partial
- Requirements: FR-ACC-05, NFR-INT-03
- Code: `src/components/plaid/sync-now-button.tsx`, `src/app/api/plaid/sync/route.ts`
- Checks: none
- Gap: GAP-05

### F-11. Daily linked-account refresh and webhooks

- Group: Accounts and linking
- Status: Partial
- Requirements: FR-ACC-02, FR-ACC-04, NFR-SEC-04
- Code: `src/app/api/cron/refresh/route.ts`, `src/lib/plaid/backoff.ts`, `src/app/api/plaid/webhook/route.ts`, `src/lib/plaid/webhook-verify.ts`, `src/components/ui/last-updated.tsx`, `vercel.json`
- Checks: `scripts/test-ops.ts`
- Backlog: #13, #14

### F-12. Disconnect and merge duplicate accounts

- Group: Accounts and linking
- Status: Implemented
- Requirements: FR-ACC-06
- Code: `src/lib/actions/plaid.ts`, `src/app/(dashboard)/accounts/duplicate-review.tsx`, `src/lib/accounts/duplicates.ts`, `src/app/(dashboard)/accounts/[accountId]/account-actions.tsx`
- Checks: none

### F-13. Account detail and linked contributions

- Group: Accounts and linking
- Status: Partial
- Requirements: FR-ACC-08
- Code: `src/app/(dashboard)/accounts/[accountId]/page.tsx`, `src/app/(dashboard)/accounts/[accountId]/linked-contributions.tsx`, `src/app/(dashboard)/accounts/[accountId]/add-holding-button.tsx`
- Checks: none
- Gap: GAP-04

### F-14. Account values, returns and freshness

- Group: Holdings and investments
- Status: Partial
- Requirements: FR-ACC-07, FR-INV-06, NFR-INT-01, NFR-INT-02
- Code: `src/components/dashboard/account-card.tsx`, `src/lib/performance/twr.ts`, `src/lib/utils/cost-basis.ts`, `src/lib/utils/freshness.ts`, `src/lib/utils/market-session.ts`, `src/lib/queries/snapshots.ts`
- Checks: `scripts/test-performance.ts`, `scripts/test-cost-basis.ts`, `scripts/test-freshness.ts`
- Gap: GAP-42, GAP-48

### F-15. Holdings list and manual add

- Group: Holdings and investments
- Status: Partial
- Requirements: FR-INV-01
- Code: `src/app/(dashboard)/holdings/page.tsx`, `src/components/dashboard/holdings-table.tsx`, `src/components/forms/holding-form.tsx`, `src/lib/actions/holdings.ts`, `src/lib/queries/holdings.ts`
- Checks: none
- Gap: GAP-12

### F-16. Cost basis

- Group: Holdings and investments
- Status: Verified
- Requirements: FR-INV-02, NFR-INT-01
- Code: `src/components/forms/cost-basis-dialog.tsx`, `src/lib/actions/holdings.ts`, `src/lib/utils/cost-basis.ts`, `src/lib/plaid/investment-transactions.ts`
- Checks: `scripts/test-cost-basis.ts`, `scripts/test-investment-transactions.ts`

### F-17. Price refresh

- Group: Holdings and investments
- Status: Partial
- Requirements: FR-INV-03
- Code: `src/components/dashboard/refresh-prices-button.tsx`, `src/app/api/prices/refresh/route.ts`, `src/lib/utils/price-feed.ts`, `src/lib/utils/market-session.ts`, `src/lib/redis.ts`
- Checks: `scripts/test-freshness.ts`, `scripts/test-cost-basis.ts`
- Gap: GAP-09

### F-18. Transaction history

- Group: Holdings and investments
- Status: Partial
- Requirements: FR-INV-04
- Code: `src/app/(dashboard)/transactions/page.tsx`, `src/lib/plaid/investment-transactions.ts`
- Checks: `scripts/test-investment-transactions.ts`
- Gap: GAP-13

### F-19. Recorded dividend income

- Group: Holdings and investments
- Status: Verified
- Requirements: FR-INV-05, FR-AI-04, NFR-INT-01
- Code: `src/lib/utils/dividends.ts`, `src/lib/queries/dividends.ts`, `src/lib/tools/get-dividend-income.ts`
- Checks: `scripts/test-dividends.ts`

### F-20. Holdings file import

- Group: Imports
- Status: Partial
- Requirements: FR-IMP-01, FR-IMP-04, NFR-INT-04
- Code: `src/app/(dashboard)/import/page.tsx`, `src/app/(dashboard)/import/csv-import-form.tsx`, `src/lib/utils/csv-parser.ts`, `src/lib/actions/import.ts`
- Checks: `scripts/test-ofx-import.ts`
- Gap: GAP-11

### F-21. Fidelity quick import

- Group: Imports
- Status: Partial
- Requirements: FR-IMP-02, FR-IMP-04
- Code: `src/components/forms/fidelity-import.tsx`, `src/lib/actions/import.ts`
- Checks: none
- Gap: GAP-11

Merges by ticker, but with no date check or review: a position missing from the file is removed, and the file's cost basis replaces one entered by hand.

### F-22. Statement balance import

- Group: Imports
- Status: Verified
- Requirements: FR-IMP-03, FR-IMP-04
- Code: `src/app/(dashboard)/import/statement-import.tsx`, `src/lib/import/ofx.ts`, `src/lib/actions/import-statement.ts`
- Checks: `scripts/test-ofx-import.ts`, `e2e/statement-import.spec.ts`

### F-23. Net worth summary

- Group: Net worth and debts
- Status: Partial
- Requirements: FR-NW-01
- Code: `src/app/(dashboard)/net-worth/page.tsx`, `src/lib/net-worth/compose.ts`, `src/lib/net-worth/load.ts`, `src/components/dashboard/net-worth-card.tsx`
- Checks: `scripts/test-net-worth.ts`
- Gap: GAP-32

### F-24. Manual assets and debts

- Group: Net worth and debts
- Status: Verified
- Requirements: FR-NW-02
- Code: `src/app/(dashboard)/net-worth/net-worth-forms.tsx`, `src/lib/actions/net-worth.ts`, `src/lib/actions/vehicles.ts`, `src/lib/constants-net-worth.ts`
- Checks: `e2e/debt-security.spec.ts`

### F-25. Secured debts and duplicate review

- Group: Net worth and debts
- Status: Partial
- Requirements: FR-NW-03
- Code: `src/lib/actions/debt-security.ts`, `src/app/(dashboard)/net-worth/secured-debt-review.tsx`, `src/app/(dashboard)/net-worth/duplicate-cash-review.tsx`
- Checks: `e2e/debt-security.spec.ts`, `scripts/test-net-worth.ts`
- Gap: GAP-32

### F-26. Bank, card and loan linking

- Group: Net worth and debts
- Status: Partial
- Requirements: FR-ACC-03
- Code: `src/components/plaid/plaid-link-button.tsx`, `src/app/api/plaid/create-link-token/route.ts`, `src/lib/plaid/sync.ts`
- Checks: none
- Backlog: #3, #12

### F-27. Net worth history

- Group: Net worth and debts
- Status: Verified
- Requirements: FR-NW-04
- Code: `src/lib/utils/net-worth-snapshot.ts`, `src/lib/utils/record-item-history.ts`, `src/app/(dashboard)/net-worth/net-worth-history-chart.tsx`, `src/app/(dashboard)/net-worth/item-history-chart.tsx`
- Checks: `scripts/test-net-worth.ts`, `scripts/test-snapshot-job.ts`

### F-28. Portfolio dashboard

- Group: Dashboard and guidance
- Status: Implemented
- Requirements: FR-ONB-04, FR-HH-03, FR-INV-07
- Code: `src/app/(dashboard)/dashboard/page.tsx`, `src/components/dashboard/portfolio-summary-card.tsx`, `src/components/dashboard/allocation-chart.tsx`, `src/components/dashboard/performance-chart.tsx`, `src/lib/utils/calculations.ts`, `src/lib/performance/daily-change.ts`, `src/lib/utils/market-session.ts`
- Checks: none

### F-29. Alerts

- Group: Dashboard and guidance
- Status: Implemented
- Requirements: FR-ONB-03
- Code: `src/lib/utils/alert-generator.ts`, `src/components/dashboard/notification-bell.tsx`, `src/app/api/alerts/route.ts`, `src/app/api/alerts/dismiss/route.ts`, `src/app/api/alerts/dismiss-all/route.ts`
- Checks: none

### F-30. Linked goals

- Group: Planning
- Status: Verified
- Requirements: FR-GOAL-01
- Code: `src/lib/goals/progress.ts`, `src/components/dashboard/goals-panel.tsx`, `src/lib/actions/goals.ts`, `src/lib/queries/goals.ts`
- Checks: `scripts/test-goals.ts`, `e2e/goals.spec.ts`

### F-31. Household profile and settings

- Group: Planning
- Status: Implemented
- Requirements: FR-PLAN-01
- Code: `src/app/(dashboard)/settings/page.tsx`, `src/app/(dashboard)/settings/preferences-form.tsx`, `src/lib/actions/preferences.ts`, `src/lib/utils/salary-growth.ts`
- Checks: none

### F-32. Contribution line items

- Group: Planning
- Status: Partial
- Requirements: FR-PLAN-02
- Code: `src/app/(dashboard)/settings/contributions-section.tsx`, `src/lib/actions/contributions.ts`, `src/lib/utils/contributions.ts`
- Checks: `scripts/test-analytics.ts`
- Gap: GAP-04

### F-33. Social Security estimates

- Group: Planning
- Status: Partial
- Requirements: FR-PLAN-03
- Code: `src/app/(dashboard)/settings/social-security-form.tsx`, `src/lib/actions/social-security.ts`
- Checks: none
- Gap: GAP-38

### F-34. Interactive retirement projection and Monte Carlo

- Group: Planning
- Status: Partial
- Requirements: FR-PLAN-04, FR-PLAN-05, FR-PLAN-09, FR-PLAN-10
- Code: `src/app/(dashboard)/projections/page.tsx`, `src/app/(dashboard)/projections/interactive-controls.tsx`, `src/lib/utils/projection-scenarios.ts`, `src/lib/utils/glide-path.ts`, `src/lib/projections/build-accounts.ts`, `src/app/api/settings/projection-controls/route.ts`, `src/lib/projections/monte-carlo.ts`, `src/lib/projections/settings.ts`, `src/lib/projections/coverage.ts`, `src/lib/projections/save-controls.ts`, `src/lib/projections/household.ts`, `src/lib/planning-inputs.ts`, `src/components/planning/missing-inputs.tsx`
- Checks: `scripts/test-analytics.ts`, `scripts/test-projection-tax.ts`, `scripts/test-one-engine.ts`, `scripts/test-missing-inputs.ts`, `scripts/test-projection-controls.ts`, `e2e/projection-controls.spec.ts`
- Gap: GAP-33

### F-35. What-if scenarios

- Group: Planning
- Status: Verified
- Requirements: FR-PLAN-06
- Code: `src/app/(dashboard)/projections/interactive-controls.tsx`, `src/lib/projections/what-if.ts`, `src/lib/utils/projection-scenarios.ts`, `src/lib/projections/monte-carlo.ts`
- Checks: `scripts/test-one-engine.ts`

### F-36. IRS limits and tax reference

- Group: Planning
- Status: Partial
- Requirements: FR-PLAN-08
- Code: `src/app/api/irs-limits/refresh/route.ts`, `src/app/(dashboard)/settings/irs-limits-section.tsx`, `src/lib/tax/seed.ts`, `src/lib/tax/table.ts`, `src/components/ui/tax-year-badge.tsx`
- Checks: `scripts/test-tax-reference.ts`
- Gap: GAP-04, GAP-09

### F-37. Financial analytics

- Group: Analysis
- Status: Partial
- Requirements: FR-PLAN-07, FR-PLAN-08, FR-PLAN-09, FR-ANA-01
- Code: `src/app/(dashboard)/analytics/page.tsx`, `src/app/(dashboard)/analytics/analytics-dashboard.tsx`, `src/lib/projections/at-retirement.ts`, `src/lib/utils/financial-analytics.ts`, `src/lib/tax/load.ts`
- Checks: `scripts/test-analytics.ts`, `scripts/test-rmd.ts`, `scripts/test-tax-reference.ts`, `scripts/test-missing-inputs.ts`
- Gap: GAP-41, GAP-43, GAP-44

### F-38. AI analysis cards

- Group: Analysis
- Status: Verified
- Requirements: FR-ANA-02
- Code: `src/app/(dashboard)/analysis/page.tsx`, `src/app/(dashboard)/analysis/analysis-cards.tsx`, `src/lib/utils/taxability.ts`, `src/lib/utils/chat-events.ts`
- Checks: `scripts/test-analysis-cards.ts`

### F-39. AI chat assistant

- Group: AI assistant
- Status: Partial
- Requirements: FR-AI-01, FR-AI-04, NFR-TEN-02
- Code: `src/app/api/chat/route.ts`, `src/components/ai/chat-panel.tsx`, `src/lib/ai/user-model.ts`, `src/lib/tools/get-net-worth.ts`, `src/lib/tools/run-financial-analytics.ts`, `src/lib/tools/run-retirement-projection.ts`, `src/lib/utils/withdrawal-strategies.ts`
- Checks: `scripts/test-dividends.ts`, `scripts/test-net-worth.ts`
- Gap: GAP-06

### F-40. AI provider and model settings

- Group: AI assistant
- Status: Partial
- Requirements: FR-AI-02, NFR-SEC-02
- Code: `src/app/api/settings/ai-provider/route.ts`, `src/app/(dashboard)/settings/ai-provider-section.tsx`, `src/lib/ai/models.ts`, `src/lib/utils/encryption.ts`, `src/lib/crypto/keyring.ts`
- Checks: `e2e/entitlements.spec.ts`, `scripts/test-ops.ts`
- Backlog: #9

### F-41. AI reports

- Group: AI assistant
- Status: Verified
- Requirements: FR-AI-03
- Code: `src/app/api/report/analysis/route.ts`, `src/app/api/report/infographic/route.ts`, `src/components/dashboard/export-buttons.tsx`
- Checks: `scripts/test-analysis-cards.ts`

### F-42. Exports and erasure

- Group: Data and sharing
- Status: Partial
- Requirements: FR-DATA-01, FR-DATA-02, FR-DATA-03, NFR-PRIV-01, NFR-PRIV-02
- Code: `src/app/api/export/report/route.ts`, `src/app/api/export/holdings/route.ts`, `src/app/api/export/transactions/route.ts`, `src/app/api/account/export/route.ts`, `src/app/api/account/delete/route.ts`, `src/lib/account/export.ts`, `src/lib/account/delete.ts`, `src/app/(dashboard)/settings/your-data-section.tsx`
- Checks: `scripts/test-account-data.ts`
- Gap: GAP-20, GAP-31, GAP-34

### F-43. Household sharing

- Group: Data and sharing
- Status: Partial
- Requirements: FR-HH-01, NFR-SEC-06, NFR-TEN-03
- Code: `src/lib/invites.ts`, `src/lib/household.ts`, `src/app/(dashboard)/settings/household-sharing.tsx`, `src/app/api/household/invites/route.ts`, `src/app/api/household/join/route.ts`, `src/app/api/household/create/route.ts`
- Checks: `scripts/test-invites.ts`
- Gap: GAP-07, GAP-08, GAP-27, GAP-35

### F-44. Plans and billing

- Group: Data and sharing
- Status: Deferred
- Requirements: FR-BIL-01
- Code: `src/lib/billing/plans.ts`, `src/lib/billing/entitlements.ts`, `src/lib/billing/stripe.ts`, `src/app/(dashboard)/settings/plan-section.tsx`, `src/app/api/billing/status/route.ts`, `src/app/api/billing/checkout/route.ts`, `src/app/api/billing/portal/route.ts`, `src/app/api/billing/webhook/route.ts`
- Checks: `e2e/entitlements.spec.ts`

Built and switched off. Deferred by Q6.

### F-45. Scheduled snapshots and health probes

- Group: Platform
- Status: Partial
- Requirements: NFR-OPS-01, NFR-OPS-02
- Code: `src/app/api/cron/snapshot/route.ts`, `src/lib/utils/portfolio-snapshot.ts`, `src/app/api/health/route.ts`, `src/lib/db/schema-check.ts`, `src/app/api/health/freshness/route.ts`, `vercel.json`
- Checks: `scripts/test-snapshot-job.ts`, `scripts/test-account-data.ts`
- Backlog: #2, #20

### F-46. Legal pages

- Group: Platform
- Status: Implemented
- Requirements: NFR-PRIV-03
- Code: `src/app/legal/privacy/page.tsx`, `src/app/legal/terms/page.tsx`, `src/app/legal/layout.tsx`
- Checks: none

Both pages are marked as drafts that no lawyer has reviewed.

### F-47. App shell and navigation

- Group: Platform
- Status: Verified
- Requirements: NFR-UX-01, NFR-UX-02, FR-ONB-05
- Code: `src/lib/navigation.ts`, `src/components/app/tab-bar.tsx`, `src/components/app/nav-title.tsx`, `src/components/app/nav-icons.ts`, `src/components/app/page-transition.tsx`, `src/app/(dashboard)/more/page.tsx`, `src/app/(dashboard)/loading.tsx`, `src/components/theme-provider.tsx`, `src/components/dashboard/sidebar-nav.tsx`, `src/components/dashboard/header.tsx`, `src/app/layout.tsx`, `src/app/manifest.ts`, `src/components/app/app-refresh.tsx`, `src/lib/utils/pull-to-refresh.ts`, `src/components/ui/dialog.tsx`, `src/components/ui/sheet.tsx`, `src/lib/motion/sheet.ts`
- Checks: `e2e/app-shell.spec.ts`, `scripts/test-navigation.ts`, `e2e/mobile-overlays.spec.ts`, `e2e/sheets.spec.ts`, `e2e/refresh.spec.ts`, `scripts/test-refresh.ts`

### F-52. Push notifications

- Group: Dashboard and guidance
- Status: Verified
- Requirements: FR-ONB-06
- Code: `src/lib/notifications/kinds.ts`, `src/lib/notifications/send.ts`, `src/lib/notifications/devices.ts`, `src/lib/notifications/deadline-job.ts`, `src/app/api/notifications/route.ts`, `src/app/api/notifications/test/route.ts`, `src/app/(dashboard)/settings/notifications-section.tsx`, `public/sw.js`
- Checks: `scripts/test-notifications.ts`, `scripts/test-notification-delivery.ts`

### F-48. Release on command

- Group: Delivery
- Status: Implemented
- Requirements: NFR-DEL-01, NFR-DEL-06
- Code: `scripts/deploy-production.ts`, `scripts/lib/release.ts`, `vercel.json`
- Checks: none

### F-49. Backlog and traceability pages

- Group: Delivery
- Status: Verified
- Requirements: NFR-DEL-02
- Code: `scripts/backlog/render.ts`, `scripts/traceability/model.ts`, `scripts/traceability/render.ts`, `docs/BACKLOG.md`, `docs/REQUIREMENTS.md`
- Checks: `scripts/build-backlog.ts`, `scripts/build-traceability.ts`

### F-50. Technical architecture and data model pages

- Group: Delivery
- Status: Verified
- Requirements: NFR-DOC-02
- Code: `docs/ARCHITECTURE.md`, `docs/DATA-MODEL.md`, `scripts/architecture/model.ts`, `scripts/architecture/render.ts`, `scripts/data-model/model.ts`, `scripts/data-model/render.ts`, `scripts/pages/snapshot.ts`
- Checks: `scripts/build-architecture.ts`, `scripts/build-data-model.ts`

### F-51. How RetireWise works

- Group: Delivery
- Status: Verified
- Requirements: NFR-DOC-03
- Code: `docs/HOW-IT-WORKS.md`, `scripts/how-it-works/engine-entry.ts`, `scripts/how-it-works/bundle.ts`, `scripts/how-it-works/model.ts`, `scripts/how-it-works/render.ts`
- Checks: `scripts/build-how-it-works.ts`

## Gaps

### GAP-01. Erasure leaves holding snapshots behind, and the export omits them

- Affects: FR-DATA-02, FR-DATA-03, NFR-PRIV-01, F-42
- Severity: High
- Evidence: `src/lib/account/delete.ts`, `src/lib/account/export.ts`, `src/app/legal/privacy/page.tsx:107`
- Backlog: #28
- Status: Closed 2026-10-02

Neither file mentions `holding_snapshots`, and the export also omits `goal_links`. The privacy page promises that erasure removes the historical snapshots and that the export holds every row. The deletion check cannot see the omission, because it measures what is left through the export itself.

Closed by #28: erasure deletes holding snapshots and names goal links, the export includes both, and the check now reads every household-keyed table in the database directly instead of through the export.

### GAP-02. Four retirement calculations disagree, and the shipped odds are too optimistic

- Affects: FR-PLAN-04, FR-PLAN-05, FR-PLAN-06, FR-AI-04, F-34, F-35, F-39
- Severity: High
- Evidence: `src/app/(dashboard)/projections/interactive-controls.tsx`, `src/lib/tools/run-retirement-projection.ts`, `src/app/api/chat/route.ts` (the older engine, lib/utils/projections.ts, was deleted when this closed)
- Backlog: #29
- Status: Closed 2026-10-03

Only `runDetailedProjection` is tested, and it drives the Projections chart and verdict and the Analytics balances. The Projections page's Monte Carlo, the scenario Monte Carlo and the AI assistant's tool each compute their own answer.

A comparison on 2 Oct ran each one on the same household. The household: age 55, retiring at 65, $1.2M saved, $7,000 a month of spending in today's dollars, and $3,000 a month of Social Security claimed at 67. The Projections page reported a 94% chance that savings last; the same simulation under the tested engine's rules gives about 80%. Claiming at 62, the figures are 89% and 72%. The causes:
- **Spending is inflated from retirement, not from today**, in both Monte Carlos and the assistant's engine. First-year spending is $84,000 instead of $116,276, 28% low.
- **Social Security is paid from the first day of retirement**, whatever the claiming age, in the page's Monte Carlo.
- **Catch-up contributions are added on top of what was recorded**, so contributions run past the IRS limit, adding about $117,000 by retirement in the sample.
- **The assistant uses the Social Security amount at full retirement age from day one**, always plans 30 years of retirement (to 95 here) rather than the household's own horizon, never inflates spending in its Monte Carlo (97%), and uses 2024 tax brackets. Its other tool uses the 2025 tables and the tiered rule, so the assistant disagrees with itself.
- The scenario Monte Carlo ignores required minimum distributions. That changed nothing for this household.
- The page's Monte Carlo draws its random numbers while the page renders, so the server and the browser compute different odds and React reports a hydration error on every load (found 2 Oct, `src/app/(dashboard)/projections/interactive-controls.tsx:343`).

The assistant's system prompt still asks it to "estimate dividend income".

Closed by #29 on 3 Oct. The Projections page's odds, its scenarios and the AI assistant now all run `runDetailedProjection`. The odds come from 500 seeded markets; the page and the assistant build their inputs with shared functions from the same saved controls. The older engine and the two dead components that used it are deleted. The demo household's odds went from 100% to 76% under the tested rules, and the hydration error is gone.

### GAP-03. The Social Security claiming rule differs between pages

- Affects: FR-PLAN-03, F-33
- Severity: Medium
- Evidence: `src/lib/utils/projection-scenarios.ts`, `src/lib/utils/financial-analytics.ts`
- Backlog: #30
- Status: Closed 2026-10-03

Projections cut the benefit a flat 6.67% per early year, so claiming at 62 gives 66.65%. Analytics uses the tiered SSA rule, which gives 70%. Only the tiered rule is tested.

Closed by #30 on 3 Oct: both pages call one function, `ssBenefitAtClaimingAge`, with the tiered rule, and a check proves they agree at every claiming age.

### GAP-04. Contribution limits are hard-coded, out of date, and disagree with each other

- Affects: FR-PLAN-02, FR-PLAN-08, FR-ACC-08, F-32, F-36, F-13
- Severity: Medium
- Evidence: `src/lib/constants.ts:106`, `src/app/(dashboard)/accounts/[accountId]/linked-contributions.tsx:441`, `scripts/test-analytics.ts:235`
- Backlog: #31
- Status: Open

The projection engine caps contributions from three hard-coded 2025 copies of the limits, and never reads the IRS limits table that Settings shows and refreshes. The HSA catch-up applies from 50 instead of 55. The check meant to prove the cap uses a deferral under the cap, so it would pass even if capping were broken.

### GAP-05. "Sync now" stores the wrong Plaid item ID

- Affects: FR-ACC-05, NFR-INT-03, F-10
- Severity: Medium
- Evidence: `src/app/api/plaid/sync/route.ts:92`
- Backlog: #32
- Status: Open

The manual sync passes the database's own ID where the daily refresh passes Plaid's, and writes it onto the synced accounts. Disconnecting before the next daily refresh would leave the connection's stored credentials in place. On 2 Oct no linked record carried a wrong ID (0 of 24).

### GAP-06. Some entry points read household data without the restricted database role

- Affects: NFR-TEN-02, FR-AI-01, F-39
- Severity: Medium
- Evidence: `src/app/api/chat/route.ts:62`, `src/lib/db/tenant.ts:39`, `scripts/check-tenant-scope.ts:55`, `src/app/legal/privacy/page.tsx:99`
- Backlog: #33
- Status: Open

The AI chat and its tools, the price refresh, billing status and the household routes query as the table owner. They are isolated only by their own household filters. The tenant-scope check cannot see them, and the privacy page says every request runs under a restricted role.

### GAP-07. The membership rule lets an account join any household, and one account can hold two

- Affects: NFR-TEN-03, F-43
- Severity: Medium
- Evidence: `src/lib/db/migrations/0009_row_level_security.sql:120`, `src/lib/db/schema.ts:244`
- Backlog: #34
- Status: Open

The row-level policy on memberships allows an account to insert itself into any household. Nothing makes an account's membership unique, so a second membership would make which household loads unpredictable. No code path does either today.

### GAP-08. There is no way to leave a household or remove a member

- Affects: FR-HH-02, F-43
- Severity: Medium
- Evidence: `src/app/api/account/delete/route.ts:57`, `src/app/(dashboard)/settings/your-data-section.tsx:140`
- Backlog: #35
- Status: Open

The app tells a member they "can leave the household instead". There is no such action; the only way to revoke a member is to erase all data.

### GAP-09. Demo visitors and any signed-in user can trigger writes beyond their own household

- Affects: NFR-SEC-03, FR-ID-04, FR-INV-03, F-04, F-17, F-36
- Severity: Low
- Evidence: `src/app/api/prices/refresh/route.ts:30`, `src/app/api/irs-limits/refresh/route.ts:26`
- Backlog: #36
- Status: Open

The price refresh rewrites the demo household's prices, and returns a stack trace when it fails. Any signed-in user can rewrite the shared tax and limits tables, though only to values fixed in code.

### GAP-10. Cron routes would accept anyone if their secret were unset

- Affects: NFR-SEC-04
- Severity: Low
- Evidence: `src/app/api/cron/refresh/route.ts:48`, `src/app/api/cron/snapshot/route.ts:22`
- Backlog: #37
- Status: Open

The expected header becomes `Bearer undefined`, and the comparison is not constant-time. The secret is set in production today.

### GAP-11. Holdings imports write without checking the file's date or showing a review

- Affects: FR-IMP-01, FR-IMP-04, NFR-INT-04, FR-INV-02, F-20, F-21
- Severity: Medium
- Evidence: `src/lib/actions/import.ts:56`, `src/lib/actions/import.ts:71`, `src/lib/actions/import-statement.ts:144`, `src/lib/utils/csv-parser.ts:66`
- Backlog: #38
- Status: Open

The file import deletes every holding in the account and inserts the file, so a cost basis entered by hand is lost. Fidelity quick import merges by ticker, but removes any position missing from the file and replaces a hand-entered cost basis. A file with no cost-basis column records a basis of zero rather than none, which shows the whole value as gain; found while writing the data model on 3 Oct. Neither import looks at the file's date. The statement balance import already refuses a statement older than what is recorded; Q5 asks for the same rule here, plus a merge.

### GAP-12. Holdings cannot be edited or deleted in the app

- Affects: FR-INV-01, F-15
- Severity: Medium
- Evidence: `src/lib/actions/holdings.ts:79`
- Backlog: #39
- Status: Open

The update and delete actions exist, but no screen calls them.

### GAP-13. The transactions page shows only the latest 500 and totals over them

- Affects: FR-INV-04, F-18
- Severity: Low
- Evidence: `src/app/(dashboard)/transactions/page.tsx:61`
- Backlog: #40
- Status: Open

### GAP-14. The setup checklist counts retired contributions as done

- Affects: FR-ONB-01, F-06
- Severity: Low
- Evidence: `src/lib/onboarding.ts:69`
- Backlog: #41
- Status: Open

It counts contributions whose `is_active` is not null; the column is never null.

### GAP-15. Analytics and projections assume inputs instead of asking

- Affects: FR-PLAN-09, F-34, F-37
- Severity: Medium
- Evidence: `src/app/(dashboard)/analytics/page.tsx`, `src/app/(dashboard)/projections/page.tsx`, `src/lib/utils/financial-analytics.ts`, `src/lib/tools/run-financial-analytics.ts`
- Backlog: #42
- Status: Closed 2026-10-03

The assumed values are age 42, $7,000 a month of spending, and a 0.15% fee on any fund whose fee is unknown. This is the guessed-figure pattern the dividend work removed. Q4 decided: refuse, and ask gracefully.

Closed by #42 on 3 Oct. A missing age, retirement age or spending figure is now asked for in place of what needs it, with a link to the field, on Projections, on Analytics (the Sequence tab alone needs spending) and by the assistant. An unknown fund fee is left out of the fee figures and counted. The assistant's analytics tool had the same three defaults and is fixed too.

### GAP-16. Plan limits are mostly unenforced

- Affects: FR-BIL-01, NFR-SEC-07, F-44
- Severity: Low
- Evidence: `src/lib/billing/plans.ts:8`, `src/lib/redis.ts`
- Backlog: #43
- Status: Closed 2026-10-02

Closed by the answer to Q6: billing is deferred, so unenforced plan limits no longer fall short of a requirement. The facts below stay true and matter again only if billing is ever switched on.

The shortfalls:
- Only three of the eight plan features are checked anywhere.
- The daily AI message limit is never applied.
- The chat rate limit works only when Redis is configured.
- Only households created through "Create household" are comped.

None of this matters while every plan is free; all of it would on the day billing is switched on.

### GAP-17. What users and maintainers read contradicts the app

- Affects: NFR-DOC-01, FR-ONB-02, F-07
- Severity: Medium
- Evidence: `README.md`, `docs/USER-GUIDE.md:6`, `src/app/(dashboard)/help/help-content.tsx:143`
- Backlog: #44
- Status: Open

- **README:** still the create-next-app template.
- **User guide:** promises Clerk and Google sign-in, 11 analysis cards and 10 AI tools, and alerts on the dashboard.
- **Help:** gives the wrong price-update time and a reconnect button that does not exist.
- **Architecture and data-flow docs:** replaced on 3 Oct by `docs/ARCHITECTURE.md` and `docs/DATA-MODEL.md`, which CI checks against the code (NFR-DOC-02). The README, user guide and help remain.

### GAP-18. The privacy page misses who receives data, and overstates two protections

- Affects: NFR-PRIV-03, F-46
- Severity: Medium
- Evidence: `src/app/legal/privacy/page.tsx`, `src/lib/actions/vehicles.ts`, `src/lib/utils/price-feed.ts`
- Backlog: #45
- Status: Closed 2026-10-03

It does not name Yahoo Finance (tickers) or the NHTSA (vehicle VINs). It says there are no third-party scripts, yet Plaid's Link window loads from Plaid. It also claims restricted access on every request (GAP-06). Its claim of complete erasure became true on 2 Oct (GAP-01 closed).

Closed by #45 on 3 Oct. The page names Yahoo Finance, the NHTSA and Stripe (dormant), says Plaid's is the one third-party script and why, and says which parts do not yet run under the restricted role. A check now fails when the code sends data somewhere the page does not name.

### GAP-19. The audit log misses actions it declares, and loses who acted

- Affects: NFR-PRIV-04
- Severity: Low
- Evidence: `src/lib/audit.ts:20`
- Backlog: #46
- Status: Open

Account deletion and billing changes are declared but never recorded. Plaid and AI-key events carry no actor, so which partner acted is lost. Revoked invites are filed under the wrong key.

### GAP-20. The holdings CSV breaks on a name containing a quote

- Affects: FR-DATA-01, F-42
- Severity: Low
- Evidence: `src/app/api/export/holdings/route.ts:26`
- Backlog: #47
- Status: Open

### GAP-21. No password reset, and sign-in ignores where you were going

- Affects: FR-ID-02, FR-ID-03, F-02
- Severity: Medium
- Evidence: `src/lib/actions/auth.ts:26`, `src/proxy.ts:145`
- Backlog: #48
- Status: Open

A person who forgets their password cannot get back in. When a signed-out visitor opens a deep link, the redirect to sign-in carries the page in `next`, but sign-in ignores it and always lands on the dashboard. The email-link callback does honour `next`.

### GAP-22. The weekday snapshot skips some households and can double-count a day

- Affects: NFR-OPS-01, FR-NW-04, F-27, F-45
- Severity: Low
- Evidence: `src/app/api/cron/snapshot/route.ts:72`
- Backlog: #49
- Status: Closed 2026-10-06

The shortfalls:
- A household with no investments gets no net-worth snapshot.
- A second run on the same day inserts duplicate rows.
- A run is recorded as ok whatever happened.

Closed by #49: each household's snapshot replaces that day's records and is measured from the last snapshot on an earlier day; one household's error stops only that household and is counted in the run's record; a household with no investments gets its net-worth snapshot. `scripts/test-snapshot-job.ts` runs the job against a database in CI.

### GAP-23. A release stops on a passing Vercel error before confirming itself

- Affects: NFR-DEL-01, F-48
- Severity: Low
- Evidence: `scripts/deploy-production.ts`
- Backlog: #50
- Status: Closed 2026-10-02

On 2 Oct a single 502 from Vercel's API stopped the script after a successful release, so the backlog page had to be built by hand.

It happened again on the 2 Oct evening release: a dropped connection while polling the build. Closed by #50: reads are retried, and a second run follows a build already under way (NFR-DEL-06). The first dry run after the change met a dropped connection and recovered from it.

### GAP-24. Some checks prove less than their labels say

- Affects: NFR-INT-05
- Severity: Medium
- Evidence: `scripts/test-analytics.ts:235`, `scripts/test-cost-basis.ts:157`, `scripts/test-net-worth.ts:195`
- Backlog: #51
- Status: Open

Examples:
- An IRS cap check that never triggers the cap.
- A coverage rule restated locally instead of imported.
- An "underwater" case that asserts positive equity.

Several checks read source text rather than running code. The requirements that cite these checks are marked accordingly.

### GAP-25. Code that nothing uses

- Affects: NFR-DEL-05
- Severity: Low
- Evidence: `src/components/dashboard/alerts-panel.tsx`
- Backlog: #52
- Status: Open

The alerts panel is imported nowhere, and several actions have no caller. The scenario runner and projection charts went with the older engine on 3 Oct (#29).

### GAP-26. Anyone can create an account, and no email address is ever confirmed

- Affects: NFR-SEC-08, FR-ID-01, BO-7, F-02
- Severity: Medium
- Evidence: `src/lib/actions/auth.ts:40`, Supabase Auth settings on 2 Oct (sign-up allowed; new accounts confirmed automatically)
- Backlog: #53
- Status: Open

Found while applying the answer to Q6. Households cannot see each other, so this exposes no one's data to a stranger. It does let a stranger store bank data in the owner's database and add connections to the owner's Plaid account. Because confirmation is automatic, an account can also be opened in someone else's name.

### GAP-27. Nothing records which member added a row

- Affects: FR-HH-02, F-43
- Severity: Low
- Evidence: `src/lib/db/schema.ts:255`, `src/lib/db/schema.ts:402`
- Backlog: #54
- Status: Open

Rows are keyed by household, not by the person who added them, and Plaid connections do not record who linked them. Until that is recorded, the answer to Q3 (a leaving member's additions are deleted) cannot be carried out. Rows added before then cannot be attributed.

### GAP-28. The tested engine charges no tax, and takes required distributions from Roth accounts

- Affects: FR-PLAN-10, FR-PLAN-04, F-34
- Severity: High
- Evidence: `src/lib/utils/projection-scenarios.ts:369`, `src/lib/utils/projection-scenarios.ts:378`
- Backlog: #55
- Status: Closed 2026-10-02

Found in the Q9 comparison. `runDetailedProjection` withdraws exactly the spending, with no income tax on tax-deferred withdrawals. In the comparison household the first year would owe about $5,000. When a required minimum distribution is larger than spending, the engine takes it from every account in proportion, Roth included, and the excess is never reinvested. That removed $1.1M from the balance at 90 in the comparison. The assistant's engine works out tax but never subtracts it either. This has to be fixed before this engine becomes the only one.

Closed by #55: the engine now taxes withdrawals, takes RMDs only from tax-deferred accounts and reinvests the unspent part (FR-PLAN-10).

### GAP-29. The built-in 2025 tax figures predate the July 2025 tax law

- Affects: FR-PLAN-08, F-36
- Severity: Low
- Evidence: `src/lib/tax/table.ts:132`
- Backlog: #56
- Status: Open

The table's standard deduction for married couples is $30,000. The One Big Beautiful Bill Act raised it to $31,500 for 2025, and added a deduction of $6,000 for each person aged 65 or over, for 2025 to 2028, phasing out at higher incomes. Neither is modelled; for retirees the senior deduction is the larger change. These figures come from Claude's knowledge, not the repository, so check them against the IRS before changing the table. Married filing jointly is the only filing status the app models.

### GAP-30. A release could report success for a build production never served

- Affects: NFR-DEL-06, F-48
- Severity: Medium
- Evidence: `scripts/deploy-production.ts`
- Backlog: #57
- Status: Closed 2026-10-03

Found in the 3 Oct release. The release checked the production address once, seconds after the build was READY and before Vercel had moved it, and reported a failure for a release that had gone live. Worse, it took "live" to be the latest finished production build, so a second run after a real failure would have said "Already live" while production still served the old build. Closed by #57 in the same pull request: live is read from the address itself, and the release waits up to 90 seconds for the address to move.

### GAP-31. Erasure and export miss snapshots of accounts deleted earlier

- Affects: NFR-PRIV-01, FR-DATA-02, FR-DATA-03, F-42
- Severity: High
- Evidence: `src/lib/account/delete.ts:54`, `src/lib/account/export.ts:116`, `src/lib/actions/accounts.ts:97`
- Backlog: #58
- Status: Open

Found while writing the data model on 3 Oct. Erasure and export find account snapshots through the household's current accounts. Deleting or merging an account leaves its snapshots, still under the household's id, so they survive erasure and are left out of the export. The account-data check seeds no account snapshots, so it could not see this.

### GAP-32. A debt secured against a deleted property or vehicle drops out of net worth

- Affects: FR-NW-01, F-23, F-25
- Severity: Medium
- Evidence: `src/lib/net-worth/compose.ts:268`, `src/lib/actions/vehicles.ts:148`, `src/lib/actions/net-worth.ts:115`
- Backlog: #59
- Status: Open

Found while writing the data model on 3 Oct. A secured debt is left out of the unsecured total and attached to its asset. When the asset has been deleted it is attached to nothing, so net worth leaves the debt out and reads too high. Deleting an asset does not clear the link.

### GAP-33. Projections ignore the yearly tax table

- Affects: FR-PLAN-08, F-34
- Severity: Medium
- Evidence: `src/lib/projections/settings.ts`, `src/lib/utils/projection-scenarios.ts:214`
- Backlog: #61
- Status: Open

Found while writing the technical architecture on 3 Oct. The Projections page and the assistant's projection never pass the database's tax table to the engine, which then uses the figures built into the code. Analytics reads the table, so after a yearly update the two disagree.

### GAP-34. Disconnecting or erasing leaves the connection open at Plaid

- Affects: FR-ACC-06, FR-DATA-03, F-42
- Severity: Medium
- Evidence: `src/lib/actions/plaid.ts:141`, `src/lib/account/delete.ts:96`
- Backlog: #62
- Status: Open

Found while writing the technical architecture on 3 Oct. No code calls Plaid's item removal. RetireWise deletes its copy of the access token, but Plaid keeps the person's consent and the connection, and bills for it.

### GAP-35. Joining a household strands the joiner's own data

- Affects: FR-HH-01, F-43
- Severity: Low
- Evidence: `src/lib/invites.ts:256`, `src/lib/auth-helpers.ts:27`
- Backlog: #63
- Status: Open

Found while writing the technical architecture on 3 Oct. Redemption checks only for an existing membership. Anything the person entered before joining stays under their own id, which no request reaches once they belong to a household.

### GAP-36. A couple's Social Security starts when the first partner claims

- Affects: FR-PLAN-04, F-34
- Severity: Medium
- Evidence: `src/lib/projections/settings.ts:133`, `src/lib/projections/settings.ts:138`, `src/lib/utils/projection-scenarios.ts:298`
- Backlog: #65
- Status: Closed 2026-10-04

Found while writing How RetireWise works on 4 Oct. Both benefits are added into one figure that starts in the year of the earlier claim, so a partner who waits to 70 is paid the larger benefit from the other's claiming year. Projections with staggered claims overstate income and the odds.

Closed by #65: the engine takes each partner's benefit with its own start year. `scripts/test-one-engine.ts` checks a couple claiming at 62 and 70.

### GAP-37. The Projections page mixes today's dollars with future dollars

- Affects: FR-PLAN-04, F-34
- Severity: Low
- Evidence: `src/app/(dashboard)/projections/interactive-controls.tsx:1110`, `src/lib/utils/projection-scenarios.ts:303`
- Backlog: #66
- Status: Closed 2026-10-06

The engine records Social Security in today's dollars; the page's drawdown table shows it beside withdrawals and balances in each year's dollars, and its spending-versus-income card mixes the two outside the engine. The engine's own calculation is right: it inflates Social Security before using it.

Closed by #66: the engine records Social Security and spending in each year's own dollars, with the price level; the drawdown table uses them, and the first-year card reads the engine in today's dollars.

### GAP-38. Settings records Social Security details no calculation reads

- Affects: FR-PLAN-03, F-33
- Severity: Low
- Evidence: `src/app/(dashboard)/settings/social-security-form.tsx:206`, `src/lib/projections/household.ts:64`
- Backlog: #67
- Status: Open

The cost-of-living assumption, planned claiming age and spousal fields are saved and never used. The projection uses the market scenario's inflation and the Projections page's claiming ages instead.

### GAP-39. Some contribution records are counted wrongly in the projection

- Affects: FR-PLAN-02, F-32, F-34
- Severity: Medium
- Evidence: `src/lib/projections/build-accounts.ts:66`, `src/lib/projections/build-accounts.ts:77`, `src/lib/utils/projection-scenarios.ts:349`
- Backlog: #68
- Status: Closed 2026-10-04

Found by running the engine while writing How RetireWise works. Fixed-amount contributions count employer money twice and cap it with the employee's deferral; one paused today never resumes; an inactive record can zero an account's contributions.

Closed by #68: the engine is given each account's own deferral from records in force, unpaused and before the cap, and works out the employer's money itself. `scripts/test-analytics.ts` checks each case.

### GAP-40. Three what-if scenarios do not do what they say

- Affects: FR-PLAN-06, F-35
- Severity: Medium
- Evidence: `src/app/(dashboard)/projections/interactive-controls.tsx:1345`
- Backlog: #69
- Status: Closed 2026-10-06

"Boost Savings" misses percentage contributions, "Retire Earlier" keeps contributing and leaves Social Security alone, and "Lower Returns" is ignored when the glide path is on.

Closed by #69: the what-ifs change the engine's inputs in `src/lib/projections/what-if.ts`, and `scripts/test-one-engine.ts` checks each one.

### GAP-41. Required distributions past 95, and not per person

- Affects: FR-PLAN-07, F-37
- Severity: Low
- Evidence: `src/lib/utils/financial-analytics.ts:37`
- Backlog: #70
- Status: Open

Past 95 the divisor comes from a formula that falls faster than the IRS table, overstating distributions and their tax late in a long horizon. One distribution is taken on both partners' combined balance at the primary person's age, from 73 for everyone.

### GAP-42. Account returns misread splits, reinvested dividends and renamed tickers

- Affects: FR-ACC-07, F-14
- Severity: Medium
- Evidence: `src/lib/performance/twr.ts:67`, `src/components/dashboard/account-card.tsx:25`
- Backlog: #71
- Status: Open

Found while writing How RetireWise works on 4 Oct. Money in and out is inferred from changes in share counts, so a reinvested dividend counts as a deposit, a split as a large one, and a re-spelled ticker loses a day. Long-period returns are cumulative and not labelled so.

### GAP-43. Analytics mixes today's and future dollars, and taxes Social Security its own way

- Affects: FR-ANA-01, FR-AI-04, F-37
- Severity: Medium
- Evidence: `src/app/(dashboard)/analytics/analytics-dashboard.tsx:87`, `src/lib/tools/run-financial-analytics.ts`, `src/lib/utils/financial-analytics.ts:130`
- Backlog: #72
- Status: Open

Balances at retirement are in future dollars and nearly everything set beside them is in today's. Analytics and the assistant's analytics tool tax a flat 85% of Social Security where the projection uses the IRS worksheet, so the assistant's own tools disagree. The tax tab taxes the whole withdrawal even when part of it is Roth or taxable money, and healthcare is costed for a couple whether or not there is a partner.

### GAP-44. The Roth ladder, sequence and withdrawal-order comparisons are not like for like

- Affects: FR-ANA-01, F-37
- Severity: Medium
- Evidence: `src/lib/utils/financial-analytics.ts:273`, `src/lib/utils/financial-analytics.ts:639`, `src/lib/utils/withdrawal-strategies.ts`
- Backlog: #73
- Status: Open

The ladder leaves the standard deduction unused below it; the sequence scenarios have different average returns; two of the four withdrawal orders behind the answer to Q10 always give the same result.

### GAP-45. Linked funds are all classed as US stocks

- Affects: FR-ACC-02, FR-ONB-03, FR-ONB-04
- Severity: Medium
- Evidence: `src/lib/plaid/sync.ts:537`, `src/lib/plaid/sync.ts:502`
- Backlog: #75
- Status: Open

ETFs and mutual funds from Plaid become US stock whatever they hold, which skews the allocation, the drift alerts and rebalancing, and a Roth 401(k) is mapped to a Roth IRA.

### GAP-46. A linked price is stamped as current whatever its date

- Affects: FR-ACC-07, F-14
- Severity: Medium
- Evidence: `src/lib/plaid/sync.ts`
- Backlog: #77
- Status: Closed 2026-10-06

Found on 6 Oct while checking the daily change. The bank sync recorded the time it ran as each holding's price time, not the date of the price the institution reported, so an old price was shown as fresh. Closed by #77: the bank's price keeps the institution's date, Yahoo's keeps the quote's own time, and a price ages by market days.

### GAP-47. The daily change mixes days

- Affects: FR-INV-03, F-17
- Severity: Low
- Evidence: `src/lib/utils/price-feed.ts`, `src/lib/performance/daily-change.ts`
- Backlog: #78
- Status: Closed 2026-10-06

The daily change measured today's prices against each position's price in the evening snapshot. That snapshot runs before most mutual funds post their price, and employer-plan funds take the bank's morning price, so a fund's move showed a day late while a stock's showed the same day. Closed by #78: each holding keeps its previous session's close, and each position's move is credited to its own session.

### GAP-48. The weekday snapshot records mutual funds a day behind

- Affects: FR-ACC-07, F-14
- Severity: Low
- Evidence: `vercel.json`, `src/lib/utils/portfolio-snapshot.ts`
- Backlog: #80
- Status: Open

Found on 6 Oct while fixing #78. The snapshot runs at 22:00 UTC, before most mutual funds post, so it records each fund at the day before's price under today's date. The daily change no longer reads it, but the value chart, the account returns and the large-move alert do, so there a fund's move lands a day late.

### GAP-49. Push notifications have not yet reached a real device

- Affects: FR-ONB-06, F-52
- Severity: Medium
- Evidence: `src/lib/notifications/send.ts`
- Backlog: #83
- Status: Closed 2026-12-22

Built and checked against a database with the push service replaced by a recorder, but no real device had received one. Closed by #83: with the key pair live, the owner sent the test from the installed iPhone app on 22 Dec and confirmed it.

### GAP-50. Chart labels are nearly invisible in dark mode

- Affects: NFR-UX-04
- Severity: Medium
- Evidence: `src/app/(dashboard)/projections/interactive-controls.tsx`, `src/app/(dashboard)/analytics/analytics-dashboard.tsx`, `src/components/dashboard/performance-chart.tsx`
- Backlog: #90
- Status: Closed 2026-12-22

Found on 22 Dec while checking the app shell. The charts write their colours as `hsl(var(--…))`, in 58 places over six files, but the theme's colours are whole `oklch()` values, so the browser discards them and draws axis labels and markers in black. Dark is the default theme. Closed by #90: they use the variables directly, contrast is measured in both themes, and a lint rule refuses the broken form.

### GAP-51. Drop-downs show a stored value instead of its name

- Affects: NFR-UX-04
- Severity: Medium
- Evidence: `src/components/forms/fidelity-import.tsx`, `src/components/ui/select.tsx`
- Backlog: #91
- Status: Closed 2026-12-22

Found on 22 Dec while checking the app shell. A closed drop-down prints the value it holds: on Accounts the quick import shows an account's database ID, so nobody can tell which account a file is about to replace, and Settings shows `married_filing_jointly`. The names appear only while the list is open. Closed by #91: the shared control reads each name from its own list, and a check opens every form.

### GAP-52. Projection controls that change nothing

- Affects: FR-PLAN-04, FR-PLAN-05, F-34
- Severity: High
- Evidence: `src/lib/utils/glide-path.ts`, `src/lib/projections/settings.ts`, `src/app/(dashboard)/projections/interactive-controls.tsx`
- Backlog: #93
- Status: Closed 2026-12-22

Reported by the owner. With a glide path on, the market scenario's return was ignored. With a yearly withdrawal limit set, every method, spending level and claiming age led to the same withdrawal. Together they left nothing for a control to move, and the page showed neither. Worse, it said "Lasts to 100" in green about a plan paying for part of the spending. Closed by #93.

### GAP-53. The bars on a phone were the wrong size and see-through

- Affects: NFR-UX-04, F-47
- Severity: Medium
- Evidence: `src/app/globals.css`, `src/components/dashboard/header.tsx`, `src/components/app/tab-bar.tsx`
- Backlog: #94
- Status: Closed 2026-12-22

Reported by the owner. The top bar counted the space under the clock as part of its height, so its buttons were pushed against the clock and the page showed through a gap beneath it; the floating tab bar let the page show around and below it. No check pretended to have a notch, so none caught it. Closed by #94.

### GAP-54. The iPhone's own blur over the top bar is not confirmed gone

- Affects: NFR-UX-04
- Severity: Medium
- Evidence: `src/app/layout.tsx`, `src/app/globals.css`
- Backlog: #95
- Status: Open

Since iOS 26 the phone blurs the top edge of an installed web app, over the app's own bar, unless a solid full-width bar is there and the app does not ask to sit under the clock. Both are now so, and a check holds them, but no browser in CI draws that blur. Only a real iPhone can confirm it.

### GAP-55. How phase 3 feels on a real iPhone is not confirmed

- Affects: NFR-UX-04
- Severity: Medium
- Evidence: `src/components/ui/switch.tsx`, `src/components/ui/segmented-control.tsx`, `src/components/app/app-refresh.tsx`
- Backlog: #96
- Status: Open

CI drives the new controls in WebKit and Chromium, which proves what they do and not how they feel. No browser in CI gives a haptic tap, shows the iOS keyboard over a sheet, or has a finger. Whether Safari draws the system switch and taps on iOS 18, whether a sheet follows and flicks as it should and keeps its fields above the keyboard, and whether the pull to refresh feels right can only be seen on the owner's iPhone.

### GAP-56. A goal or a contribution is deleted at one tap, with no confirmation

- Affects: FR-GOAL-01, FR-ACC-08, F-30, F-32
- Severity: Medium
- Evidence: `src/components/dashboard/goals-panel.tsx`, `src/app/(dashboard)/settings/contributions-section.tsx`, `src/app/(dashboard)/accounts/[accountId]/linked-contributions.tsx`
- Backlog: #97
- Status: Open

The trash button beside a goal, and beside a contribution in Settings and on an account's page, deletes at once. A net worth row asks first, and so does an account. The buttons are small and sit beside the edit button, so a slip of the thumb removes a goal or a contribution with nothing to undo it. Found while naming the buttons (#86).

### GAP-57. Many form fields have a label beside them that is not tied to them

- Affects: NFR-UX-03
- Severity: Medium
- Evidence: `src/app/(dashboard)/net-worth/net-worth-forms.tsx`, `src/app/(dashboard)/settings/contributions-section.tsx`, `src/app/(dashboard)/accounts/[accountId]/linked-contributions.tsx`, `src/app/(dashboard)/projections/interactive-controls.tsx`
- Backlog: #98
- Status: Open

In the net worth forms, the contribution forms and the projection sliders, most fields have a label written above them with nothing joining the two, so the field has no accessible name: a screen reader announces "edit text", and tapping the label does not focus the field. The capability record names such a field by the label beside it, which is why it never noticed. Found while converting controls in these forms (#86).

### GAP-58. An account's contribution form shows stored values for Frequency

- Affects: FR-ACC-08, F-32
- Severity: Low
- Evidence: `src/app/(dashboard)/accounts/[accountId]/linked-contributions.tsx`, `src/app/(dashboard)/settings/contributions-section.tsx`
- Backlog: #99
- Status: Open

Adding a contribution from an account's own page offers the frequencies as "biweekly", "semi-monthly" and so on, the values the database stores. The same form in Settings says "Per paycheck (biweekly, 26x/yr)". The two forms keep separate lists of names, so they drifted. Found while converting the method beside it (#86).

### GAP-59. The capability check has stated limits, and does not look behind a second tab

- Affects: NFR-UX-05
- Severity: Medium
- Evidence: `e2e/capability-parity.spec.ts`
- Backlog: #100
- Status: Open

NFR-UX-05 lists what the record leaves out and where reach is misjudged. Two matter most: the record reads only the tab a page opens on, so a control behind another tab could go and not be missed, and a page's own fields are never typed in, so what appears only once one is filled is not read. Phase 4 (#87) changes every page, which is where those could bite; the owner decided on 23 Dec 2026 that this does not gate it.

### GAP-60. A save refused in demo mode shows a generic error, not that the demo is read-only

- Affects: FR-ID-04, F-04
- Severity: Low
- Evidence: `src/lib/auth-helpers.ts`, `src/app/(dashboard)/settings/contributions-section.tsx`
- Backlog: #101
- Status: Open

A demo visitor who presses Save in a form is refused, as they should be (NFR-SEC-03), but the form shows "An error occurred in the Server Components render" and nothing about the demo. The refusal is thrown with the words "Demo mode is read-only.", and a production build hides a thrown error's message from the browser, so the form prints the placeholder it is given. The refusal is as old as demo mode; the sheets tester saw it (#86).

### GAP-61. Add Goal's form is wider than a phone's sheet

- Affects: NFR-UX-02, F-30
- Severity: Medium
- Evidence: `src/components/dashboard/goals-panel.tsx`
- Backlog: #102
- Status: Open

In a sheet 390 points wide the Add Goal form is 447 points wide. It opens scrolled sideways, and its name field is cut off on the right until the sheet is scrolled back. The sheets tester measured it on main (#86); the form's own width is the cause, not the sheet. The capability check reads a field in a sheet that scrolls sideways as out of reach only where it is pushed fully out, so it does not catch this.

### GAP-62. On CI's WebKit a tap on an account sometimes does not open it

- Affects: NFR-UX-04, F-47
- Severity: Medium
- Evidence: `e2e/mobile-layout.spec.ts`, `src/components/app/page-transition.tsx`
- Backlog: #103
- Status: Open

In CI, on the iPhone 13 project, a click on the first account in /accounts twice did not change the address within 20 seconds, in one run, and passed when run again and on the other two phones. It was first seen in the runs after the sheets were merged (#86). No sheet is open in that test, and nothing of the sheet runs on a page without one: its listeners, timers and the page's scale exist only while a dialog is mounted. The cause is not known. Moving between pages goes through a view transition, which needs the browser to draw, and the same runs showed that browser drawing slowly; that is a guess, not a finding. It has not been seen on a real iPhone.

### GAP-63. In a projection setting's sheet, Escape does not close it on every other opening

- Affects: NFR-UX-04, F-47
- Severity: Medium
- Evidence: `src/components/ui/control-row.tsx`, `src/components/ui/sheet.tsx`, `e2e/projection-controls.spec.ts`
- Backlog: #104
- Status: Open

Found by the independent tester on 24 Dec. On /projections, in the Market scenario sheet, focus lands on a tooltip's trigger inside the sheet on alternate openings, and the first Escape is taken by the tooltip, so the sheet stays open: 4 of 8 openings, and the same on main before the close was given its timer. It needs a keyboard; a phone has no Escape key. This is the likely cause of `e2e/projection-controls.spec.ts` failing now and then in CI with the sheet still in the page ten seconds after Escape, more likely than a browser that had stopped drawing, which was the first reading of it.

### GAP-64. The pull-to-refresh arrow jumps after a long pull

- Affects: FR-ONB-05, F-47
- Severity: Low
- Evidence: `src/components/app/app-refresh.tsx`, `src/lib/utils/pull-to-refresh.ts`
- Backlog: #105
- Status: Open

Found by the independent tester on 24 Dec. Let go after a long pull and the arrow snaps from about 70 px to the 24 px place it holds while refreshing, then steps about 13 px when the refresh ends. The refresh itself happens.

### GAP-65. A desktop's dialog does not close while the browser is not drawing

- Affects: NFR-UX-02, F-47
- Severity: Low
- Evidence: `src/components/ui/dialog.tsx`, `src/components/ui/sheet.tsx`
- Backlog: #107
- Status: Open

Found by the reviewer on 24 Dec. The library unmounts a closed dialog only after an animation frame. A phone's sheet has a timer behind that (ADR-038); a desktop's centred dialog does not, so with frames stopped it stays in the page after it is closed. Not seen outside a test that stops the frames.

## Open questions

### Q1. What would show each objective is met?

- Status: Open
- Decides: BO-1, BO-2, BO-3, BO-4, BO-5, BO-6, BO-7

No objective has a measure. For BO-2, for example: "a household can tell within a minute whether retirement is on track".

### Q2. Should a partner be able to view without changing anything?

- Status: Open
- Decides: FR-HH-01, NFR-TEN-03

Today every member can change everything; only invites and erasure are reserved for the owner.

### Q3. When a member leaves, what happens to what they added?

- Status: Answered 2026-10-02
- Decides: FR-HH-02

Accounts and contributions are owned by the household, not the person who typed them.

**Answer** (owner, 2 Oct): "It gets deleted." Applied as: leaving or being removed deletes what that member added and disconnects the bank connections they linked (FR-HH-02). The app does not yet record who added what (GAP-27), so that comes first. A joint account a partner typed in goes with them, which is why the member sees the list before confirming.

### Q4. When an input is missing, refuse or show a visible default?

- Status: Answered 2026-10-02
- Decides: FR-PLAN-09

Three inputs are filled in silently today (GAP-15):
- **Current age** (Settings → Preferences). When blank, Analytics assumes 42. Age drives years to retirement, catch-up limits and required minimum distributions.
- **Monthly spending in retirement** (Settings → Preferences). When blank, Analytics and Projections assume $7,000. It is the largest single driver of "on track".
- **A fund's annual fee.** The app knows the fee for a few dozen common tickers; any other fund is assumed to cost 0.15%. It feeds the fee-drag figure.

Claude's recommendation: refuse for age and spending, with a link to the field; for an unknown fund fee, leave it out of the fee total and say how many funds were left out.

**Answer** (owner, 2 Oct): agreed, and "display the requirement to set values gracefully in the app". Applied as FR-PLAN-09: a missing age or spending figure is asked for in place of the result, politely and with a direct link, never an error or an empty chart.

### Q5. Should a holdings file import replace an account's holdings or merge into them?

- Status: Answered 2026-10-02
- Decides: FR-IMP-01, FR-IMP-04, NFR-INT-04

Replacing loses any cost basis entered by hand (GAP-11).

**Answer** (owner, 2 Oct): neither, blindly. "It should be reviewed and determined if it's mergeable or not. If the data is older than what's in the database already, don't import. If it's newer data or transactions, figure out the merge." Applied as FR-IMP-04. One refinement: a statement always contains older transactions, so for transactions "older" is judged one transaction at a time (skip those already recorded) rather than by the file's date.

### Q6. Who is RetireWise for: friends and family, or a paying public?

- Status: Answered 2026-10-02
- Decides: FR-BIL-01, NFR-PRIV-03, NFR-SEC-07, NFR-SEC-08, BO-7

The terms say there is no paid tier, while billing is built and dormant. The answer sets how much legal review, support and plan enforcement (GAP-16) are worth.

**Answer** (owner, 2 Oct): "Friends and family (mainly me)." Applied as:
- BO-7 is restated.
- Billing (FR-BIL-01) is deferred, and GAP-16 closes.
- Abuse limits drop to Could.
- A new Must, NFR-SEC-08, requires that only people the owner lets in can create an account. Today anyone can (GAP-26).
- The privacy page still has to be accurate (NFR-PRIV-03), but it does not need the review a public product would.

### Q7. Are the recovery targets right?

- Status: Open
- Decides: NFR-OPS-03

The stated targets are up to 24 hours of data lost and four hours to restore. Neither has been tested.

### Q8. Which devices and assistive technology must be supported beyond phones?

- Status: Open
- Decides: NFR-UX-03

Only phone layouts are checked today.

### Q9. Should every surface use one tested projection engine and the tiered Social Security rule?

- Status: Answered 2026-10-02
- Decides: FR-PLAN-04, FR-AI-04, FR-PLAN-07

Answering yes closes GAP-02 and GAP-03, and the assistant's figures may change. It would also be the moment to model RMDs per person and from age 75 for people born in 1960 or later.

The owner asked for more context on 2 Oct. It is in GAP-02 and GAP-28, and in short:
- Four calculations answer "will the money last?", and only one is tested.
- On a sample household, the Projections page shows a 94% chance where the tested rules give about 80%, before any tax.
- The tested engine is not ready to be the only one: it charges no tax and draws required distributions from Roth accounts (GAP-28).
- Yes would mean four steps: fix that engine, build the odds simulation on it, route the Projections page, scenarios and the assistant through it, then delete the rest.
- The assistant's withdrawal-strategy comparison lives only in the old engine, so yes also means rebuilding it or dropping the landing-page claim (Q10).
- Flat versus tiered Social Security matters only when claiming at 62 or 63: $100 a month at 62 on a $3,000 benefit.
- The 2024 versus 2025 tax tables differ by about $109 a year.

Claude's recommendation: yes, in that order.

**Answer** (owner, 2 Oct): "Yes. Recommended approach to route everything through one tested projection engine." Applied as FR-PLAN-04. The order of work:
1. Fix the tested engine (#55).
2. Build the odds on it, and route the Projections page, scenarios and the assistant through it (#29).
3. Adopt the tiered Social Security rule (#30).

Q10, answered 3 Oct: the landing-page claim stays, and the withdrawal-order comparison stays outside the engine.

Done on 3 Oct: #29 and #30.

### Q10. Should the landing page's "optimize withdrawal strategies" claim stand?

- Status: Answered 2026-10-03
- Decides: FR-PLAN-04

Only the assistant compares withdrawal orders. Since 3 Oct it does so with the current tax table, the IRS RMD table and today's dollars, but it is still a separate calculation from the engine, which draws from every account in proportion. Rebuilding it on the engine, or dropping the claim, is this decision.

**Answer** (owner, 3 Oct): "Leave the claim." The landing page keeps it, and the assistant's comparison of four draw orders (`src/lib/utils/withdrawal-strategies.ts`) stays as what backs it, outside the engine. Claude had recommended dropping the word "optimize", since the comparison ranks four fixed orders rather than searching for the best plan; recorded here so the choice is visible if the claim is ever questioned.

### Q11. Which events should send a push notification, and to whom?

- Status: Answered 2026-10-23
- Decides: FR-ONB-06

Proposed: each person who turns notifications on, per device, chooses from four kinds. (1) A linked account needs reconnecting, which today shows only on the Accounts page. (2) A critical alert from the weekday snapshot: a large daily move or drift past the critical threshold. (3) A goal reached. (4) For the owner only, a scheduled job that failed, which is the one outside signal left after the uptime monitor was dropped (#2). Each is sent at most once per event, and none carries an amount, since a lock screen is not private.

**Answer** (owner, 23 Oct): the four as proposed, plus three Claude suggested: (5) someone joined the household or used an invite; (6) money left a linked account, at $1,000 or more; (7) the yearly deadlines: IRA contributions by mid-April, 401(k) deferrals by 31 December, and required minimum distributions by 31 December once someone is 73. Claude advised against a daily summary, every market move, changes in the plan's odds and stale balances, as noise that teaches people to ignore notifications.

## Change log

- 2026-10-02 · First version, derived from the code at `c1b0b0a`, the user guide, help, legal pages, CI and the backlog. 25 gaps found and opened as backlog #28–#52. · Claude
- 2026-10-02 · Answers to Q3, Q5 and Q6 recorded. Added FR-IMP-04 (imports are dated and reviewed) and NFR-SEC-08 (only people the owner lets in can sign up). FR-HH-02 now deletes a leaving member's additions. BO-7 restated, billing (FR-BIL-01, F-44) deferred, and GAP-16 closed. New gaps GAP-26 (open sign-up, no email confirmation) as #53 and GAP-27 (no record of who added what) as #54. GAP-21's evidence corrected: the email-link callback honours `next`, sign-in does not. Q4 spelled out. · Claude
- 2026-10-02 · Q9 context from a side-by-side run of every projection path on one household. GAP-02 restated with the results. Added FR-PLAN-10 (projections pay tax and draw from the right accounts). New gaps GAP-28 (the tested engine charges no tax and draws RMDs from Roth) as #55, and GAP-29 (2025 tax figures predate the July 2025 law) as #56. · Claude
- 2026-10-02 · Answers to Q4 and Q9 recorded. FR-PLAN-09 now says how a missing input is asked for, and FR-PLAN-04 makes the tested engine the only one. #42 and #29 unblocked; #29 now follows #55. · Claude
- 2026-10-02 · #55 done: the tested engine pays federal tax on withdrawals and taxable Social Security, takes RMDs only from tax-deferred accounts, and reinvests the unspent part. FR-PLAN-10 Verified by the new `scripts/test-projection-tax.ts`; GAP-28 closed. · Claude
- 2026-10-03 · #29 and #30 done: one tested engine everywhere. The page's odds, its scenarios and the assistant run `runDetailedProjection`, the odds against 500 seeded markets, with inputs built by shared functions; one Social Security rule. The older engine and two dead components deleted. FR-PLAN-04, FR-PLAN-05 and FR-AI-04 Verified by the new `scripts/test-one-engine.ts`; FR-PLAN-03, FR-PLAN-06, F-33 and F-35 Implemented; GAP-02 and GAP-03 closed; GAP-25 narrowed. · Claude
- 2026-10-03 · #42 done: a missing age, retirement age or spending figure is asked for, never assumed, on Projections, Analytics and by the assistant; unknown fund fees are left out and counted. FR-PLAN-09, F-34 and F-37 Verified by the new `scripts/test-missing-inputs.ts`; GAP-15 closed. · Claude
- 2026-10-03 · Found while doing #42: the assistant's analytics tool still projected balances at retirement with a flat annuity the Analytics page had dropped. Both now call one function on the tested engine; part of #29, checked in `scripts/test-one-engine.ts`. · Claude
- 2026-10-03 · #45 done: the privacy page names every recipient (adding Yahoo Finance, the NHTSA and Stripe), states the one third-party script, and limits the restricted-role claim to what is true. NFR-PRIV-03 Verified by the new `scripts/test-privacy-page.ts`; F-46 Implemented; GAP-18 closed. · Claude
- 2026-10-03 · Answer to Q10 recorded: the landing page keeps its "optimize withdrawal strategies" claim, backed by the assistant's comparison of four draw orders. · Claude
- 2026-10-03 · GAP-30 found in the 3 Oct release and closed by #57: a release now reads what is live from the production address and waits for Vercel to move it, so it can no longer report success for a build production does not serve. NFR-DEL-06 says so; `scripts/test-release.ts` checks the wait. · Claude
- 2026-10-02 · #28 done: erasure deletes holding snapshots and the export includes them, goal links and join attempts. The account-data check now reads every household-keyed table from the database. FR-DATA-02, FR-DATA-03 and NFR-PRIV-01 Verified; GAP-01 closed. · Claude
- 2026-10-02 · #50 done: releases retry passing Vercel and GitHub failures and a second run resumes the first run's build. Added NFR-DEL-06, Verified by the new `scripts/test-release.ts`; NFR-DEL-01 and F-48 now Implemented; GAP-23 closed. · Claude
- 2026-10-03 · The technical architecture and data model rewritten as living documents (NFR-DOC-02, F-50): half generated from the code, checked in CI, published after each release. `docs/DATA-FLOW.md` folded into the architecture's key flows; GAP-17 narrowed to the README, user guide and help. Writing them found GAP-31 to GAP-35 (#58, #59, #61–#63) and #60 and #64. NFR-PRIV-01, FR-DATA-02, FR-DATA-03, FR-NW-01, FR-INV-02, F-23, F-25 and F-34 moved from Verified to Partial on that evidence; GAP-11 now also covers the zero basis a file import invents. · Claude
- 2026-10-04 · How RetireWise works added as a living document (NFR-DOC-03, F-51): every calculation explained, its figures read from the code, its calculators running the production engine from the released commit. Writing it found GAP-36 to GAP-45 (#65–#73, #75) and the small fixes in #74, and added five calculations with no check to #51. FR-PLAN-04, FR-PLAN-07, FR-ACC-07, FR-ANA-01 and FR-AI-04 moved from Verified, and FR-PLAN-03, FR-PLAN-06, FR-ONB-03 and FR-ONB-04 from Implemented, to Partial on that evidence. · Claude
- 2026-10-04 · GAP-36 and GAP-39 closed by #65 and #68: a couple's Social Security is paid per partner from each one's claim, and contribution records are counted once, from those in force, with pauses that resume. FR-PLAN-02, FR-PLAN-04, F-32 and F-34 stay Partial on their other gaps (GAP-04, GAP-33, GAP-37). The release now checks this page against the released commit, not the working tree (#76). · Claude
- 2026-10-06 · GAP-22, GAP-37 and GAP-40 closed by #49, #66 and #69. The snapshot job is checked against a database (`scripts/test-snapshot-job.ts`), and the what-ifs and the year's-own-dollars figures in `scripts/test-one-engine.ts`. NFR-OPS-01, FR-NW-04, FR-PLAN-04, FR-PLAN-06, F-27 and F-35 moved to Verified. Checking the daily change opened GAP-46 (#77) and GAP-47 (#78). · Claude
- 2026-10-06 · FR-INV-07 added from the owner: the dashboard's daily change is the market's move since the previous close at the latest prices, so Refresh Prices moves it (#79). Verified by `scripts/test-performance.ts` and `scripts/test-snapshot-job.ts`. GAP-47 restated for the live figure. · Claude

## Sources

- `.github/workflows/ci.yml` and every check it runs
- `src/` at `c1b0b0a`: pages, API routes, server actions, library code and migrations
- `docs/USER-GUIDE.md`, `src/app/(dashboard)/help/help-content.tsx`, `src/app/legal/privacy/page.tsx`, `src/app/legal/terms/page.tsx`
- `docs/ARCHITECTURE.md`, `docs/DATA-MODEL.md`, `docs/data-retention.md`, `docs/disaster-recovery.md`, `docs/incident-response.md`, `docs/annual-tax-update.md`
- `docs/BACKLOG.md` and the [delivery review](https://claude.ai/artifact/Eo9g6bEnWFi9TBoSPwohPk)
- The production database (read-only), 2 Oct 2026: migrations applied, linked-record identifiers
- 2026-10-06 · GAP-46 and GAP-47 closed by #77 and #78: each price keeps the time it was struck and the previous session's close, freshness counts market days, and the daily change credits each move to its own day. FR-INV-07 restated to say so, verified by `scripts/test-performance.ts` and `scripts/test-freshness.ts`; F-17 now checked by `scripts/test-freshness.ts` and `scripts/test-cost-basis.ts`. The health check fails when the database lacks a column the code reads (NFR-OPS-02, F-45, checked by `scripts/test-account-data.ts`). Fixing #78 opened GAP-48 (#80): the evening snapshot still records funds a day behind. · Claude
- 2026-10-23 · From the owner: FR-ONB-05 (refresh by pulling down or with a button), delivered as Verified by `e2e/refresh.spec.ts` and `scripts/test-refresh.ts` and added to F-47; FR-ONB-06 (push notifications) added as Planned, with Q11 for which events and who, and backlog #82 · Claude
- 2026-10-23 · Q11 answered: seven kinds of push notification. FR-ONB-06 built as F-52, Partial, checked by `scripts/test-notifications.ts` and `scripts/test-notification-delivery.ts`; GAP-49 (#83) holds it until the key pair is set and a real device receives one · Claude
- 2026-12-21 · From the owner: NFR-UX-04 (the Apple-style redesign) as Planned with backlog #84–#88, and NFR-UX-05 (the redesign removes nothing) as Verified by `e2e/capability-parity.spec.ts` against a baseline of 385 capabilities taken before any screen changed · Claude
- 2026-12-21 · NFR-UX-04 to Partial: phase 1 of the redesign (#84) is in, verified by `scripts/test-spring.ts` and by the capability check passing (NFR-UX-05) · Claude
- 2026-12-21 · NFR-DEL-04 Verified: the production build applies migrations (#6 closed, ADR-034), and CI creates its database through the same step. It applies migration 0021, missing in production since 23 Oct, on the next release · Claude
- 2026-12-22 · Phase 2 of the redesign (#85): NFR-UX-04 gains the tab bar, More, the navigation bar and page transitions, verified by `e2e/app-shell.spec.ts` and `scripts/test-navigation.ts`; F-47 covers them. GAP-50 and GAP-51 opened for two older defects found on the way (#90, #91) · Claude
- 2026-12-22 · GAP-49: the notification key pair and the operator's email are set in production; what remains is a release and a test on a real device (#83) · Claude
- 2026-12-22 · GAP-49 closed (#83): the owner confirmed the test notification on an iPhone, so FR-ONB-06 and F-52 move to Verified. GAP-50 and GAP-51 closed (#90, #91), verified by `e2e/chart-colours.spec.ts` and `e2e/select-names.spec.ts`, added to NFR-UX-04. NFR-UX-02's overlay check now also fails when a dialog's right side is cut off, as Add an Account's was · Claude
- 2026-12-22 · From the owner: projection controls that change nothing, and bars that look wrong on an iPhone. GAP-52 closed (#93): FR-PLAN-04 now requires every control to move a figure on screen, a limit that overrides the others to say so, and a plan that lasts without paying for the spending not to look like a success, verified by `scripts/test-projection-controls.ts` and `e2e/projection-controls.spec.ts`. GAP-53 closed (#94), verified by `e2e/app-shell.spec.ts`, which now pretends to have a notch. GAP-54 opened (#95): the phone's own blur needs a real iPhone to confirm · Claude
- 2026-12-23 · From the owner: NFR-DEL-01 now allows the owner's command to be a standing request, held in `docs/ORCHESTRATOR.md`, under which the orchestrator merges and releases the owner's work without asking each time (ADR-037). The release itself is unchanged, so the status stays Implemented · Claude
- 2026-12-23 · NFR-UX-05: the capability record now covers what each page holds back and every dialog, sheet and menu it opens (#86, first step), 938 entries from 385, taken while every dialog was still a centred panel and checked at desktop and phone widths. Every entry counts only where a person can reach it, but for 26 listed in `e2e/capabilities/unseen.json`; a move must be to a place that exists at the width checked; and regenerating the record only adds. What demo mode cannot reach, and where the record does not go, are listed · Claude
- 2026-12-23 · Phase 3 of the redesign, sheets (#86): NFR-UX-04 gains dialogs as bottom sheets on phones that follow the finger, can be flicked away and caught mid-motion, with the page standing back, verified by `e2e/sheets.spec.ts` and `scripts/test-spring.ts`; NFR-UX-02 says what a sheet is capped at and that it is measured at rest; F-47 covers the sheet. NFR-UX-04 stays Partial · Claude
- 2026-12-23 · Phase 3 of the redesign, controls (#86): NFR-UX-04 gains rubber-banded pull to refresh, the browser's own switch and segmented controls for choices of two, verified by `e2e/controls.spec.ts`, `e2e/select-names.spec.ts`, `e2e/refresh.spec.ts` and `scripts/test-refresh.ts`; it stays Partial on #87, #88 and the new GAP-55 (#96), which only the owner's iPhone can close. NFR-UX-05: 22 moves recorded, four exceptions no longer needed, the record at 1,026 entries with none removed. FR-ONB-05 says how the pull now moves. New gaps found on the way: GAP-56 (#97), GAP-57 (#98), GAP-58 (#99), GAP-59 (#100) · Claude
- 2026-12-23 · After review of phase 3's controls: FR-ONB-05 now holds a pull off while any dialog or sheet is open, the dimmed page around it included (`e2e/refresh.spec.ts`); NFR-UX-04 says Enter turns a switch and never submits from it, and that a switch keeps its setting when a save fails (`e2e/controls.spec.ts`). From the owner: hardening the capability check (GAP-59, #100) does not gate phase 4 · Claude
- 2026-12-23 · Two defects the sheets tester saw on main, neither from the controls work: GAP-60 (#101), a save refused in demo mode shows a generic error, and GAP-61 (#102), Add Goal's form is wider than a phone's sheet. The controls' decision record is ADR-039 now that sheets holds ADR-038 · Claude
- 2026-12-24 · NFR-UX-04: a sheet closes within about a second and rises on time whether or not the phone is drawing frames, verified by two new tests in `e2e/sheets.spec.ts` and by `scripts/test-spring.ts`. GAP-62 opened (#103): on CI's WebKit a tap on an account sometimes does not open it within 20 seconds, cause unknown. From the independent tester and the reviewer: GAP-63 (#104), Escape taken by a tooltip in a projection setting's sheet, the likelier cause of the sheet CI saw still open; GAP-64 (#105), the pull-to-refresh arrow jumps after a long pull; GAP-65 (#107), a desktop's dialog has no timer behind its close · Claude
