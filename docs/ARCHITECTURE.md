# RetireWise technical architecture

Last reviewed: 2026-10-04

RetireWise is a retirement planner for one household at a time, used by its owner, family and friends. It is one Next.js application on Vercel, backed by one Supabase project for its Postgres database and its sign-in. Plaid brings in bank and brokerage data, Yahoo Finance supplies prices, and each household's own Anthropic, Google or OpenAI key answers questions about its plan.

This document is half generated. The inventory at the end is read from the code each time the page is built. The rest is written here, and `pnpm arch:check` fails CI when it stops covering the code: a dependency, environment variable, scheduled job, CI job, API group or module it does not name, a file it names that has gone, or a risk tied to a backlog item that is closed. The database is described in `docs/DATA-MODEL.md`.

<!--
How to edit
- Sections are "## Name". Principles, key flows, quality attributes, risks and decision records are "### Entry" headings.
- A key flow has numbered steps and a ```mermaid sequence diagram.
- A risk starts with "- Backlog: #N" (open items only) and "- Severity: High | Medium | Low".
- A decision record is "### ADR-NNN. Title" with Status (Accepted | Proposed | Superseded by ADR-NNN | Deprecated),
  Decided, Context, Decision, Consequences and Evidence (at least one file). Numbers are permanent; supersede, never delete.
- Name every runtime dependency and environment variable in backticks, every scheduled job by path, every CI job
  by name, every API group as /api/<group>, and every module under src/lib by path. `pnpm arch:check` lists what is missing.
- Add a change-log line ("- YYYY-MM-DD · what changed · who") with every change.
-->

## Principles

### The database keeps households apart, not the person writing the query

- Evidence: `src/lib/db/tenant.ts`, `src/lib/auth-helpers.ts`, `scripts/test-rls.ts`, `scripts/check-tenant-scope.ts`

Household work runs inside `withTenant`, as a role that owns nothing and cannot bypass row-level security, with the household's id set for that transaction only. A query that forgets its filter returns nothing rather than someone else's money. Escalating is explicit and names its reason: `withSystemRole(reason, fn)`. Some routes still run without it (#33).

### Unknown is shown as unknown, never as a plausible number

- Evidence: `src/lib/plaid/sync.ts`, `src/lib/utils/cost-basis.ts`, `src/lib/performance/twr.ts`, `src/lib/utils/freshness.ts`, `src/lib/tax/table.ts`

A missing cost basis stays empty instead of becoming the market value. Dividends come only from recorded payments. A return is refused when the history is too short. The tax table says which year it holds and whether it came from the database or the code, and every total says how old its oldest input is.

### Ask rather than assume a missing input

- Evidence: `src/lib/planning-inputs.ts`, `src/components/planning/missing-inputs.tsx`, `scripts/test-missing-inputs.ts`

No projection runs until the household has given its age, retirement age and retirement spending. Each missing field is asked for where the figure would appear, with a link to it in Settings, and the assistant asks in the same words. A fund whose fee is unknown is left out of the fee figures and counted on screen.

### One tested implementation per figure

- Evidence: `src/lib/utils/projection-scenarios.ts`, `src/lib/projections/monte-carlo.ts`, `src/lib/net-worth/compose.ts`, `scripts/test-one-engine.ts`, `scripts/test-net-worth.ts`

"Will the money last?" has one answer, from one engine; the odds are that engine run against 500 seeded markets, and the page and the assistant build its inputs with the same functions. Net worth is composed by one function wherever it appears.

### The household brings its own AI key

- Evidence: `src/lib/ai/model.ts`, `src/lib/ai/user-model.ts`, `src/app/api/settings/ai-provider/route.ts`

Every AI call uses the household's own key and fails with a pointer to Settings when there is none. There is no fallback to a key the operator pays for.

### Secrets are sealed at rest and can be rotated

- Evidence: `src/lib/crypto/keyring.ts`, `src/lib/utils/encryption.ts`, `src/lib/plaid/encryption.ts`, `scripts/rotate-keys.ts`, `scripts/test-ops.ts`

Bank access tokens and AI keys are encrypted with AES-256-GCM under a versioned format. Decryption also tries the previous key, so a rotation is a window rather than a cliff. Exports strip secrets, and the public health checks return only yes, no and ages.

### Fail soft, visibly, and never with a confident wrong figure

- Evidence: `src/lib/auth.ts`, `src/proxy.ts`, `src/lib/plaid/backoff.ts`, `src/app/api/health/freshness/route.ts`

If sign-in is unreachable, visitors are treated as signed out rather than shown an error. A failing bank connection is retried with a growing wait and set aside only when a person must act. Every scheduled run is recorded, and the freshness check fails when a job has stopped.

### Never silently destroy what a person entered

- Evidence: `src/lib/plaid/sync.ts`, `src/lib/actions/import-statement.ts`, `src/app/api/account/delete/route.ts`

A cost basis typed by hand is never overwritten by a sync. Positions a sync removes are copied in full to the audit log first. A statement older than the recorded balance is refused, and erasure needs a typed phrase. The holdings file import still breaks this (#38).

### Production changes only on command

- Evidence: `vercel.json`, `scripts/deploy-production.ts`, `AGENTS.md`, `docs/ORCHESTRATOR.md`

Merging does not deploy. Production moves only on the owner's word, given each time or as the standing request in `docs/ORCHESTRATOR.md` (ADR-037), and only when `pnpm deploy:prod` runs, which ships only a commit on main with green CI and confirms production serves it and is healthy.

### Documents that make claims are checked in CI

- Evidence: `scripts/build-backlog.ts`, `scripts/build-traceability.ts`, `scripts/build-architecture.ts`, `scripts/build-data-model.ts`, `scripts/build-how-it-works.ts`, `scripts/test-privacy-page.ts`

The backlog, the requirements trace, this document, the data model, the explanation of every calculation and the privacy page are all checked against the code in CI. A pull request that changes what they describe has to change them too, or say in a commit message why it does not. Their pages are published only after a release, so they describe what is live.

## System context

RetireWise has one deployment, one database and one operator. Everything a person sees is served by the Next.js app on Vercel; everything it remembers is in Supabase.

```mermaid
flowchart LR
  subgraph People
    O[Household members]
    D[Demo visitor]
  end
  subgraph Vercel
    PX[proxy.ts]
    APP[Pages, server actions and API routes]
    CRON[Vercel Cron]
  end
  O --> PX
  D --> PX
  PX --> APP
  CRON -->|Bearer CRON_SECRET| APP
  APP <-->|SQL through the pooler| PG[(Supabase Postgres)]
  APP <-->|sessions| SA[Supabase Auth]
  O -->|bank sign-in in Plaid Link| PL[Plaid]
  APP <-->|tokens, holdings, balances| PL
  APP -->|questions and figures, household key| AI[Anthropic, Google or OpenAI]
  APP -->|tickers| YF[Yahoo Finance]
  APP -->|VIN| NH[NHTSA vPIC]
  APP -.->|cache and rate limit, optional| UP[Upstash Redis]
  APP -.->|dormant| ST[Stripe]
  GH[GitHub Actions] -.->|CI results gate a release| APP
```

| Who | How they reach RetireWise | What they may do |
| --- | --- | --- |
| Owner and operator | Holds the Vercel, Supabase, Plaid and GitHub accounts; approves merges and releases, or delegates both to the orchestrator (ADR-037) | Everything; usually also the primary member of a household |
| Household primary | Signs in; their id is the key every household row is stored under | All reads and writes; alone may invite, revoke and erase |
| Household member | A partner who joined by invite; their sign-in maps to the primary's id | All reads and writes except inviting and erasing; cannot leave yet (#35) |
| Demo visitor | Anonymous, with a demo cookie, only when demo mode is switched on | Reads a seeded household; every write is refused |
| Claude | Works as the orchestrator in `docs/ORCHESTRATOR.md`: plans, briefs sub-agents, opens and merges pull requests, and runs `pnpm deploy:prod` under the owner's standing request | Publishes the generated pages after a release |
| Machines | Vercel Cron, the Plaid and Stripe webhooks, health checks | Authenticated by a secret or a signature, never a session |

| System | Direction | What crosses | Code |
| --- | --- | --- | --- |
| Supabase Postgres | Both ways | Every table; the app connects as the table owner and drops to the restricted role per request. The Supabase Data API sees nothing, because no policy admits its roles | `src/lib/db/index.ts` |
| Supabase Auth | Both ways | Email and password sign-in; the session lives in cookies, and the token is verified on every request | `src/lib/auth.ts`, `src/lib/supabase/server.ts` |
| Vercel | Hosts the app | Pages, routes, the proxy and two scheduled jobs on the Node.js runtime; environment variables; short-lived logs | `vercel.json` |
| Plaid | Browser to Plaid, app to Plaid | Bank credentials go only to Plaid's window. The app exchanges tokens and reads holdings, balances, liabilities and investment transactions. Plaid's webhooks are not registered (#14), and nothing removes a connection at Plaid (#62) | `src/lib/plaid/sync.ts` |
| Anthropic, Google, OpenAI | App to provider | The question, the conversation and tool results with household figures, under the household's own key | `src/lib/ai/model.ts` |
| Vercel AI Gateway | App to gateway | Only when the operator enables it; Settings does not offer it | `src/lib/ai/model.ts` |
| Yahoo Finance | App to Yahoo | Ticker symbols out, prices back | `src/lib/utils/price-feed.ts` |
| NHTSA vPIC | App to NHTSA | A VIN out, make, model and year back | `src/lib/actions/vehicles.ts` |
| Upstash Redis | Both ways, optional | Price cache and the chat rate limit | `src/lib/redis.ts` |
| Push services (Apple, Google, Mozilla) | App to the device's push service | A notification's short message, encrypted to the device, only for people who turned notifications on; never an amount. Signed with the app's key pair through `web-push` | `src/lib/notifications/send.ts` |
| Stripe | Both ways, dormant | Checkout, the customer portal and a signed webhook, inert until both keys are set | `src/lib/billing/stripe.ts` |
| GitHub | Source and CI | CI on pull requests and on main; the release reads a commit's check results | `.github/workflows/ci.yml` |

Links to Zillow, Kelley Blue Book, Fidelity, the SSA and the IRS open in the person's own browser; the server sends those sites nothing.

## Frontend

- **App Router.** Pages live under `src/app`: a public landing page, sign-in and sign-up, the signed-in pages under `src/app/(dashboard)`, and the privacy and terms pages. Next 16 renamed middleware to proxy, so session checks live in `src/proxy.ts`.
- **Server first.** Pages are async server components that wrap their work in `withHousehold`, read through `src/lib/queries` and pass plain data to client components beside them. Mutations are server actions in `src/lib/actions`, or a fetch to an API route for Plaid, settings, alerts, chat, invites and account data.
- **The heavy maths runs in the browser.** The projection engine and its 500-run Monte Carlo run in the browser as controls change, and on the server for the first render. They are seeded, so both agree.
- **Components.** `src/components/ui` holds shadcn components (`shadcn`, `@base-ui/react`, `class-variance-authority`, `clsx`, `tailwind-merge`) and app primitives for money, freshness and the tax year. Charts use `recharts`; icons `lucide-react`; themes `next-themes`; animation helpers `tw-animate-css`. Type is the device's system font, with no web font loaded, sized on Apple devices from the person's text-size setting; motion that follows a finger uses `src/lib/motion`, a small spring module in Apple's terms (ADR-033). Below 1024px every dialog, and each projection setting, is a sheet on the bottom edge that follows the finger: `src/components/ui/dialog.tsx` and `src/components/ui/sheet.tsx` share one surface, still the library's Dialog, moved by that spring (ADR-038); a desktop keeps the centred dialog. Two controls are the app's own, not the component library's: a switch (`src/components/ui/switch.tsx`) is the browser's tick box marked as a switch, which Safari draws itself, and a choice of two (`src/components/ui/segmented-control.tsx`) is a radio group with a hidden input for the form (ADR-039). Small hooks live in `src/lib/hooks`, and the `cn()` class helper in `src/lib/utils.ts`.
- **Chat.** The assistant panel uses `@ai-sdk/react` and streams from `/api/chat`. `src/lib/agents` holds only its message type; the agent itself is configured in the route.
- **Phones first.** Layouts use the dynamic viewport height and safe-area insets, inputs are 16px so iOS does not zoom, and pinch zoom stays on. CI checks the layout on two iPhones and a Pixel.
- **App shell.** `src/lib/navigation.ts` lists every signed-in destination once. A desktop's sidebar reads all of it; below 1024px `src/components/app/tab-bar.tsx` shows four and a More page lists the rest. The header reads the page's own `h1` to know when its large title has scrolled away. Both bars are solid and take their height from one variable each in `globals.css`, which counts the space the phone reserves (ADR-036). `src/app/(dashboard)/loading.tsx` shows a placeholder as soon as a page is asked for. Moving between pages goes through React's `ViewTransition`, and each link says which way it goes (ADR-035).
- **Notifications.** `public/sw.js` is a service worker that only shows pushes and opens the app when one is tapped; it caches nothing. Settings turns notifications on per device from a tap, which iOS requires, and on iPhone only for the app added to the Home Screen (ADR-032).
- **Refresh.** Installed on a home screen the app has no browser chrome, so `src/components/app/app-refresh.tsx` adds a refresh button to the header and pull-to-refresh on touch screens. Both call `router.refresh()`, which reads the page's server data again, and send an event the alert bell listens for, since it loads its own data (ADR-031). The pull rubber-bands under the finger and springs home at the speed it was released, with the spring module's own curve (`src/lib/utils/pull-to-refresh.ts`). No pull starts while a dialog or sheet is open.
- **Unused.** `nuqs`, `react-rnd`, `re-resizable` and `cmdk` are installed but nothing reaches them (#52).

## Identity, households and authority

- **Sign-in.** `src/lib/actions/auth.ts` signs people in and up with Supabase Auth through `@supabase/ssr`; `@supabase/supabase-js` is its client. There is no password reset, and sign-in ignores where the person was going (#48). Sign-up is open and accounts are confirmed automatically (#53).
- **Every request.** `src/proxy.ts` verifies the session token on every path except static files and the machine routes, forwards refreshed cookies, and sends a signed-out visitor to sign-in (or a 401 for an API). If Supabase Auth fails, the visitor is treated as signed out.
- **Which household.** `src/lib/auth-helpers.ts` maps the signed-in person to their household through `household_members`, and every row is filed under the primary member's id. `src/lib/household.ts` creates households; `src/lib/invites.ts` issues and redeems invites. The column is still called `clerk_id`, from the previous sign-in provider (ADR-003).
- **Owner powers.** Only the primary may issue or revoke invites and erase the household's data. Every other write is open to any member. Leaving or removing a member is not built (#35), and a person who joins a household loses sight of anything they entered before (#63).
- **Demo mode.** Switched on only when `NEXT_PUBLIC_DEMO_ENABLED` is "true". A cookie then lets a visitor read a seeded household through the same restricted role, and every write wrapper refuses.

| Wrapper | Used by | In demo mode | Signed out | Runs as |
| --- | --- | --- | --- | --- |
| `withHousehold` | pages | reads the demo household | error | `app_user`, row-level security |
| `withWriteHousehold` | server actions | refused | error | `app_user`, row-level security |
| `withApiHousehold` | API routes that read | reads the demo household | 401 | `app_user`, row-level security |
| `withApiWriteHousehold` | API routes that write | 403 | 401 | `app_user`, row-level security |
| `withSystemRole` | scheduled jobs, webhooks, health, manual bank sync, the tax refresh, part of erasure | not applicable | not applicable | table owner, no row-level security |
| none | `/api/chat`, `/api/prices/refresh`, `/api/billing/status`, `/api/household/*` | varies | varies | table owner; only the route's own filters (#33) |

`scripts/check-protected-routes.ts` fails CI when a signed-in page is missing from the proxy's protected list; `scripts/check-tenant-scope.ts` fails it when a new entry point reaches the database without a wrapper.

## Server-side logic

| Module | What it does |
| --- | --- |
| `src/lib/db` | Drizzle schema, migrations, the connection and the tenant wrappers |
| `src/lib/auth.ts`, `src/lib/auth-helpers.ts`, `src/lib/supabase` | Sessions, household resolution and the scoping wrappers |
| `src/lib/household.ts`, `src/lib/invites.ts` | Households and invitations |
| `src/lib/actions` | Server actions: every form in the app |
| `src/lib/queries` | Read queries shared by pages |
| `src/lib/accounts` | Pairing a linked account with its hand-entered twin |
| `src/lib/plaid` | Plaid client, sync, investment transactions, retry policy, token sealing and webhook verification |
| `src/lib/projections` | Inputs to the engine: households, accounts, saved settings, Monte Carlo, balances at retirement |
| `src/lib/planning-inputs.ts` | The three inputs a projection cannot run without |
| `src/lib/tax` | The tax table: shape, figures built into the code, seed rows and the loader |
| `src/lib/navigation.ts` | Every signed-in destination once, which tab each belongs to and where back goes |
| `src/lib/motion` | Springs in Apple's terms (response and damping ratio), flick projection and rubber-banding; and a bottom sheet's gesture as numbers: when a touch is a pull, and whether letting go dismisses |
| `src/lib/net-worth` | Loading and composing net worth, each liability once |
| `src/lib/notifications` | Push notifications: the seven kinds and their rules, a person's devices, and sending each event once |
| `src/lib/goals` | Goal progress over linked items |
| `src/lib/performance` | Time-weighted return from daily share counts |
| `src/lib/import` | OFX and QFX statements |
| `src/lib/utils` | The engine (`src/lib/utils/projection-scenarios.ts`), analytics, withdrawal orders, cost basis, prices, alerts, snapshots, CSV, encryption and formatting |
| `src/lib/ai`, `src/lib/agents`, `src/lib/tools` | Model resolution, the chat message type, and the assistant's eleven tools |
| `src/lib/billing` | Plans, entitlements and Stripe, dormant |
| `src/lib/account` | Export and erasure |
| `src/lib/audit.ts` | The audit trail, which never throws |
| `src/lib/crypto` | The versioned key ring behind both kinds of sealed secret |
| `src/lib/redis.ts` | Optional Upstash client for the price cache and the chat limit |
| `src/lib/onboarding.ts` | The setup checklist |
| `src/lib/constants.ts`, `src/lib/constants-net-worth.ts`, `src/lib/types.ts` | Labels, contribution limits for 2025 (#31), and shared types |

- **API groups.** `/api/account` exports and erases; `/api/alerts` lists and dismisses; `/api/billing` is dormant checkout, portal, status and webhook; `/api/chat` is the assistant; `/api/cron` holds the two scheduled jobs; `/api/export` writes the CSVs and the portfolio report; `/api/health` holds the liveness and freshness checks; `/api/household` creates, invites and joins; `/api/irs-limits` refreshes the shared tax and limit tables; `/api/notifications` turns push notifications on or off for a device and sends it a test; `/api/plaid` links, syncs and receives webhooks; `/api/prices` refreshes prices; `/api/report` writes the AI report and infographic; `/api/settings` saves the AI provider and projection controls.
- **The engine.** `runDetailedProjection` in `src/lib/utils/projection-scenarios.ts` projects each account year by year: contributions, employer money, pauses, catch-up, Social Security, federal tax on withdrawals, and required minimum distributions from tax-deferred accounts only. The Projections page and the assistant never pass it the tax table from the database, so they use the figures built into the code (#61).
- **Analytics.** `src/lib/utils/financial-analytics.ts` covers distributions, Roth conversions, Social Security claiming, catch-up, income replacement, fees, sequence risk and healthcare costs, and reads the tax table from the database. Withdrawal orders are compared outside the engine (ADR-025).
- **The assistant.** `/api/chat` resolves the household's model, applies the rate limit when Redis is configured, and streams an answer with `ai` and `@ai-sdk/anthropic`, `@ai-sdk/google` or `@ai-sdk/openai`, calling up to ten tools that read the household's data. The tools use the same engine and net-worth composition as the pages.
- **Plaid.** `plaid` is the server client and `react-plaid-link` the browser's Link window. Connections are scoped by type: investments for brokerages, transactions with consented liabilities for banks and cards.
- **Prices.** `yahoo-finance2` in batches of 20, each quote kept with its own time and the previous close, cached for 15 minutes in Redis through `@upstash/redis`; `@upstash/ratelimit` limits the assistant. `src/lib/utils/market-session.ts` places each price in its market session and decides which price a holding keeps (ADR-029).
- **Imports.** `papaparse` reads holdings CSVs; `src/lib/import` reads bank statements.
- **Validation and data.** `zod` validates every form and request body; `drizzle-orm` over `postgres` talks to the database.
- **Billing.** `stripe`, inert until both keys are set; every household is complimentary today.
- **Framework.** `next`, `react` and `react-dom`.

## Key flows

### Sign-in

1. A signed-out request for a signed-in page reaches the proxy, which finds no valid session and redirects to sign-in.
2. The sign-in form posts to a server action, which signs in with Supabase Auth and sets the session cookies.
3. The action redirects to the dashboard; where the person was going is ignored (#48).
4. On the next request the proxy verifies the token and forwards refreshed cookies.
5. The page resolves the household as the owner, then opens a transaction as the restricted role for its own queries.

```mermaid
sequenceDiagram
  autonumber
  actor U as Person
  participant B as Browser
  participant P as proxy.ts
  participant A as signIn action
  participant S as Supabase Auth
  participant R as Page
  participant DB as Postgres
  B->>P: GET /dashboard
  P->>P: No valid session
  P-->>B: Redirect to /sign-in
  U->>B: Email and password
  B->>A: Submit
  A->>S: signInWithPassword
  S-->>A: Session
  A-->>B: Session cookies, redirect to /dashboard
  B->>P: GET /dashboard with cookies
  P->>P: Verify the token, refresh it if due
  P-->>R: Continue
  R->>DB: Find the household, as the owner
  R->>DB: BEGIN, set the household, SET LOCAL ROLE app_user
  R->>DB: The page's queries, under row-level security
  R-->>B: Page
```

### Connecting a bank or brokerage

1. The Link button asks `/api/plaid/create-link-token` for a token, naming investments or banking. Demo mode is refused.
2. Plaid's Link window opens in the browser and the person signs in to their institution there; RetireWise never sees the credentials.
3. Plaid hands back a public token, which `/api/plaid/exchange-token` swaps for an access token. The token is sealed and stored, and the link is audited.
4. Holdings and balances are synced at once, each settling on its own, and the pages refresh.

```mermaid
sequenceDiagram
  autonumber
  actor U as Person
  participant B as Browser
  participant LT as create-link-token
  participant EX as exchange-token
  participant PL as Plaid
  participant DB as Postgres
  B->>LT: POST investments or banking
  LT->>PL: linkTokenCreate for this household
  PL-->>LT: link_token
  LT-->>B: link_token
  B->>PL: Open Link
  U->>PL: Choose the institution and sign in
  PL-->>B: public_token
  B->>EX: POST public_token
  EX->>PL: itemPublicTokenExchange
  PL-->>EX: access_token and item_id
  EX->>DB: Store the sealed token, audit the link
  par Settled independently
    EX->>PL: Holdings
  and
    EX->>PL: Balances, and liabilities for a mortgage
  end
  EX->>DB: Accounts, holdings, cash and debts
  EX-->>B: What was imported
```

### Daily bank refresh and Sync now

1. At 10:00 UTC Vercel Cron calls `/api/cron/refresh` with the cron secret; the route records a run in `cron_runs`.
2. It takes up to 300 connections that are due, oldest first, three at a time, and stops starting new ones after 230 seconds.
3. Each connection syncs holdings, balances and investment transactions. Each price keeps the institution's date, and one from an earlier market session never replaces a later one already stored (ADR-029). Any success resets its failures; three failures in one run count as one failed attempt, which sets the next try further out, until eight failures or an error only the owner can fix sets it aside.
4. Cost basis is derived where transactions prove it, and the run's counts are recorded.
5. Sync now, from `/api/plaid/sync`, does the same for one household after resolving it from the session, with a two-minute cooldown per connection.

```mermaid
sequenceDiagram
  autonumber
  participant C as Vercel Cron
  participant R as /api/cron/refresh
  participant DB as Postgres, owner role
  participant PL as Plaid
  C->>R: GET with the cron secret
  R->>DB: Record the run in cron_runs
  R->>DB: Connections due, oldest first, at most 300
  loop Three at a time, new ones until 230 seconds
    R->>R: Unseal the token
    par
      R->>PL: Holdings
    and
      R->>PL: Balances
    and
      R->>PL: Investment transactions
    end
    alt At least one succeeded
      R->>DB: Save, reset failures
    else All failed
      R->>DB: Count the failure, set the next try or ask for reconnection
    end
  end
  R->>DB: Derive cost basis where provable
  R->>DB: Finish the run record
```

### Weekday snapshot

1. At 22:00 UTC on weekdays Vercel Cron calls `/api/cron/snapshot`, which records a run.
2. For each household with accounts, `src/lib/utils/portfolio-snapshot.ts` refreshes prices, each with the time it was struck and the previous close, then replaces that day's portfolio, account and holding snapshots, so a second run on one day restates the day instead of adding to it. The snapshot's change is the day's total less the total of the last snapshot from an earlier day, which alerts and reports read; the dashboard's daily change does not (ADR-029). Mutual funds have not posted by 22:00 UTC, so the snapshot holds them at the day before's price (#80).
3. It writes the day's net worth, generates alerts and marks goals that have been reached. A household with no investments gets its net worth and nothing else.
4. Each household runs on its own: an error stops only that household. The run is recorded as ok only when every household was snapshotted, with the number that failed.

```mermaid
sequenceDiagram
  autonumber
  participant C as Vercel Cron
  participant S as /api/cron/snapshot
  participant RD as Redis, optional
  participant YF as Yahoo Finance
  participant DB as Postgres, owner role
  C->>S: GET with the cron secret
  S->>DB: Record the run
  loop Each household, an error stopping only that household
    S->>RD: Cached prices
    S->>YF: Prices not cached
    S->>DB: Update holdings: price, when it was struck, previous close
    alt Investments worth nothing
      S->>DB: Net worth only
    else
      S->>DB: The last snapshot from an earlier day
      S->>DB: Replace the day's portfolio, account and holding snapshots
      S->>DB: Net worth, alerts, goals reached
    end
  end
  S->>DB: Finish the run record, with households that failed
```

### A projection

1. The Projections page reads the household's settings, Social Security, contributions and holdings in one transaction as the restricted role.
2. If the age, retirement age or spending is missing, it asks for them instead of projecting.
3. Otherwise the browser builds the engine's inputs, runs the year-by-year projection, and runs the same engine against 500 seeded markets for the odds.
4. Changing a control recomputes in the browser and saves the controls, which the assistant also reads.

```mermaid
sequenceDiagram
  autonumber
  actor U as Person
  participant PG as Projections page, server
  participant DB as Postgres, app_user
  participant IC as Controls, browser
  participant API as /api/settings/projection-controls
  PG->>DB: Settings, Social Security, contributions, holdings
  alt An input is missing
    PG-->>U: Ask for it, with a link to Settings
  else
    PG-->>IC: Household and saved controls
    IC->>IC: Build inputs, run the engine
    IC->>IC: Run it against 500 seeded markets
    U->>IC: Change a control
    IC->>IC: Recompute
    IC->>API: Save the controls, debounced
    API->>DB: Update the saved controls
  end
```

### Asking the assistant

1. The chat panel posts the conversation to `/api/chat`; the proxy requires a session.
2. The route resolves the household, applies the rate limit when Redis is configured, and loads the household's own model, or answers that a key is needed.
3. The model answers in up to ten steps, calling tools that read the household's data and run the engine. These reads run as the table owner (#33).
4. The answer streams back to the panel.

```mermaid
sequenceDiagram
  autonumber
  actor U as Person
  participant CP as Chat panel
  participant CR as /api/chat
  participant DB as Postgres, owner role
  participant AI as Household's AI provider
  U->>CP: A question
  CP->>CR: POST the conversation
  CR->>DB: The household's model and sealed key
  alt No key
    CR-->>CP: Add a key in Settings
  else
    CR->>AI: Stream with tools
    loop Up to ten steps
      AI-->>CR: Tool call
      CR->>DB: Household data
      CR->>AI: Tool result
    end
    AI-->>CR: Answer
    CR-->>CP: Streamed answer
  end
```

### Export and erasure

1. Any member can download everything as one JSON file from `/api/account/export`, without secrets; the export is audited.
2. The primary can see what erasure would remove, then confirm by typing DELETE MY DATA.
3. Erasure deletes every household table in the request's transaction, then the audit log and join attempts through the system role on a separate connection. It does not remove the connection at Plaid (#62), and it misses snapshots of accounts deleted earlier (#58).

```mermaid
sequenceDiagram
  autonumber
  actor U as Household primary
  participant EX as /api/account/export
  participant DL as /api/account/delete
  participant DB as Postgres
  U->>EX: Download everything
  EX->>DB: Every household table, as app_user
  EX->>EX: Strip keys and tokens
  EX-->>U: One JSON file
  U->>DL: Confirm with DELETE MY DATA
  DL->>DL: Primary only, refused in demo mode
  DL->>DB: Delete every household table, in one transaction
  DL->>DB: Delete audit log and join attempts, as the system role
  DL-->>U: What was deleted
```

### Inviting a partner

1. The primary creates a household if there is none, then issues an invite; the code is shown once and only its hash is stored.
2. The partner signs up and enters the code. Redemption checks the rate limit, the code, the partner's existing membership, and claims the invite so only one person can.
3. From then on the partner's sign-in resolves to the primary's household.

```mermaid
sequenceDiagram
  autonumber
  actor O as Primary
  actor M as Partner
  participant HI as /api/household/invites
  participant HJ as /api/household/join
  participant DB as Postgres, owner role
  O->>HI: Issue an invite
  HI->>DB: Store the hash, a hint and the expiry
  HI-->>O: The code, once
  O-->>M: Shares the code
  M->>HJ: Redeem the code
  HJ->>DB: Failed attempts in the last hour
  HJ->>DB: Find the invite by hash, check it
  HJ->>DB: Claim it, only if still unused
  HJ->>DB: Add the member, record the attempt, audit
  HJ-->>M: Joined
```

### A notification

1. An event is found where it happens: the bank refresh (a connection needing a person, nothing refreshing at all, the yearly deadlines), the transaction sync (a withdrawal of $1,000 or more in the last week), the weekday snapshot (a critical alert, a goal reached, a household failing), and redeeming an invite (someone joined).
2. `notify()` logs it under a unique key. If the key is already there it stops: each event notifies once.
3. It reads the household's devices that chose that kind (for a failed job, the operator's devices anywhere) and sends each the message, encrypted and signed with the app's key pair, through the device's push service.
4. A device the service reports gone is deleted. A failed delivery is not retried. Nothing about a notification can fail the job that found the event.

```mermaid
sequenceDiagram
  autonumber
  participant J as A job or an invite
  participant N as notify()
  participant DB as Postgres, owner role
  participant PS as Push service
  participant D as Device
  J->>N: Event, kind, key, message
  N->>DB: Log the event, unless already logged
  N->>DB: Devices in the household that chose this kind
  N->>PS: Encrypted message, signed
  PS->>D: Notification
  D->>D: Tapped: open the page it names
  N->>DB: Remove devices reported gone
```

### A release

1. The owner says deploy, or the orchestrator has merged work the owner gave it (ADR-037). `pnpm deploy:prod` refuses any commit not on main, or whose CI is not entirely green.
2. It reads which commit production actually serves, and stops if it is already live.
3. It builds that commit through the Vercel API, or follows a build of it already under way, and waits up to 15 minutes.
4. It waits up to 90 seconds for production to serve the new build, then requires the health check to pass. The health check fails when the database lacks a column the code reads, and the release then says to apply the migration or roll back.
5. Only then does it build the published pages, which describe what is now live. Pending migrations are applied by the production build itself, before the app is built: a failed migration fails the build, so the address never moves (ADR-034).

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant CL as Claude
  participant G as GitHub
  participant V as Vercel
  participant PR as Production
  O->>CL: Deploy
  CL->>G: Is the commit on main, is every check green
  CL->>V: Which build does production serve
  alt Already live
    CL-->>O: Nothing to do
  else
    CL->>V: Build the commit, or follow its build
    loop Every 5 seconds, up to 15 minutes
      CL->>V: Build state
    end
    loop Up to 90 seconds
      CL->>V: Does production serve it yet
    end
    CL->>PR: Health check
    CL->>CL: Build the pages
    CL-->>O: Live, healthy, how to roll back
  end
```

## Environments and configuration

- **Production.** The Vercel project serves `retirewise-iota.vercel.app` and is built only by `pnpm deploy:prod`; `vercel.json` turns off deploys from main. One Supabase project provides the database and sign-in. Two scheduled jobs run: `/api/cron/snapshot` and `/api/cron/refresh`.
- **Preview.** Every other branch gets a Preview build behind Vercel sign-in. Previews hold production database variables (#1) and lack Supabase's public settings, so nobody can sign in to one (#7).
- **Local.** `.env.local` feeds `pnpm dev` and the database scripts.
- **CI.** A throwaway Postgres 17, placeholder Supabase settings, demo mode on, and fixed test secrets; the browser tests never contact Supabase.

Environment variables, by name only. Values live in Vercel and in each developer's `.env.local`; `.env.example` lists them.

| Purpose | Names | Notes |
| --- | --- | --- |
| Database | `SUPABASE_DATABASE_URL`, `DATABASE_URL` | The second is a fallback that still points at the old Neon database in production (#10) |
| Sign-in, public | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The anon key is the older alternative to the publishable key |
| Demo, public | `NEXT_PUBLIC_DEMO_ENABLED` | Must be exactly "true" |
| Scheduled jobs | `CRON_SECRET` | Also the fallback secret for sealing AI keys (#9) |
| Sealing secrets | `ENCRYPTION_KEY`, `ENCRYPTION_KEY_PREVIOUS`, `PLAID_TOKEN_ENCRYPTION_KEY`, `PLAID_TOKEN_ENCRYPTION_KEY_PREVIOUS` | The previous keys are set only during a rotation |
| Plaid | `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV` | The environment defaults to sandbox |
| AI | `AI_GATEWAY_ENABLED`, `AI_GATEWAY_API_KEY` | Off; households bring their own keys, which are stored sealed in the database |
| Redis | `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Either pair; optional |
| Billing, dormant | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PLUS_MONTHLY`, `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL` | Billing switches on only when both Stripe keys are set; the last is set by Vercel |
| Push notifications | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `OPERATOR_EMAIL` | The key pair that signs every push; without both keys notifications are off. The email names the one person told when a scheduled job fails |
| Release | `VERCEL_TOKEN`, `GITHUB_TOKEN`, `GH_TOKEN` | Read by `pnpm deploy:prod` |
| Migrations | `VERCEL_ENV`, `RELEASE_MIGRATE` | The build applies migrations only when Vercel says it is a production build, or when CI sets the second to build its test database |
| Tests | `CI`, `PORT`, `E2E_BASE_URL` | Read by `playwright.config.ts` |

## Delivery, quality and operations

- **CI.** `.github/workflows/ci.yml` runs on pull requests and on pushes to main, in two jobs (ADR-030). Pushes to other branches run nothing until they have a pull request. "Lint and types" runs lint, the type check, the static guards (tenant scope, protected routes), the document checks (backlog, requirements, architecture, data model, how it works, each with a rule that a pull request updates them) and every check of pure logic. "Mobile layout", pinned to Ubuntu 24.04 until Playwright is upgraded (#89), starts Postgres, migrates and seeds it, runs the database checks (isolation, invites, export and erasure, onboarding), builds the app and runs the browser tests on three phones. The Playwright browsers and Next's build cache are cached between runs.
- **Branch protection.** None on main, so a direct push skips CI (#16). A release still refuses a commit whose CI is not green.
- **Release.** `scripts/deploy-production.ts` and `scripts/lib/release.ts`, as in the release flow above. Rolling back is a release of an older commit, which rebuilds it (#5), and nothing shows which commit is live (#4).
- **Published pages.** After a successful release, `pnpm deploy:prod` builds the backlog, requirements trace, technical architecture, data model and How RetireWise Works pages from the released commit, and Claude publishes them to their fixed addresses. The last of these bundles the projection engine with esbuild, a development dependency, so its calculators run the released code in the reader's browser.
- **Health.** `/api/health` checks the database, that it has every column the code reads (`src/lib/db/schema-check.ts`), and whether sign-in is configured; `/api/health/freshness` fails when a scheduled job has stopped or data has gone stale. Nothing outside calls either (#2), and errors go only to Vercel's short-lived logs (#8).
- **Runbooks.** `docs/disaster-recovery.md` (daily backups, a four-hour recovery target, never rehearsed: #17), `docs/incident-response.md`, `docs/data-retention.md` and `docs/annual-tax-update.md`.

## Quality attributes

### Security

- Checked by: `scripts/check-protected-routes.ts`, `e2e/signed-out.spec.ts`, `scripts/test-invites.ts`, `scripts/test-ops.ts`

Every signed-in page and API needs a verified session; machine routes authenticate by secret or signature. Secrets are sealed and rotatable. Invite codes carry 80 bits, are stored hashed and are rate-limited. Weak: previews hold production credentials (#1), anyone can sign up (#53), AI keys can be sealed under the cron secret (#9), the cron check is not constant-time (#37), main is unprotected (#16), and the app sets no security headers or Content-Security-Policy (#64).

### Tenancy isolation

- Checked by: `scripts/test-rls.ts`, `scripts/check-tenant-scope.ts`

The restricted role and row-level security on every household table, proved against a real Postgres in CI. Weak: six routes run as the owner (#33), and the membership policy allows a person to add themselves to any household (#34).

### Privacy

- Checked by: `scripts/test-account-data.ts`, `scripts/test-privacy-page.ts`

One complete export without secrets, a hard delete on erasure, and a privacy page checked against every service the code sends data to. Weak: erasure misses snapshots of accounts deleted earlier (#58) and leaves connections live at Plaid (#62), and the audit trail misses some actions (#46).

### Correct figures

- Checked by: `scripts/test-one-engine.ts`, `scripts/test-projection-tax.ts`, `scripts/test-rmd.ts`, `scripts/test-analytics.ts`, `scripts/test-net-worth.ts`, `scripts/test-cost-basis.ts`, `scripts/test-performance.ts`, `scripts/test-freshness.ts`

One engine, seeded odds, tax on withdrawals, distributions from the right accounts, each liability counted once, time-weighted returns, and each price dated by the market rather than by the fetch. Weak: contribution limits are fixed for 2025 (#31), the tax figures predate the July 2025 law (#56), projections ignore the database's tax table (#61), and a debt secured against a deleted asset drops out of net worth (#59).

### Availability

- Checked by: `scripts/test-release.ts`, `scripts/test-freshness.ts`

Sign-in failures degrade to signed out, bank failures back off, jobs are bounded and recorded, and a release survives passing failures. Weak: one region and one provider each for the database and sign-in, nothing watching (#2), and recovery never rehearsed (#17).

### Performance

- Checked by: `e2e/mobile-layout.spec.ts`

Prices are batched and cached, the bank refresh runs three at a time within a time budget, and the heavy maths runs in the browser. Each signed-in request holds one pooled connection for its whole render, from a pool of ten. The transactions page stops at 500 rows (#40).

### Phones and accessibility

- Checked by: `e2e/mobile-layout.spec.ts`, `e2e/mobile-overlays.spec.ts`, `e2e/sheets.spec.ts`, `e2e/select-names.spec.ts`, `e2e/chart-colours.spec.ts`, `e2e/controls.spec.ts`

Layouts and overlays are checked on two iPhones and a Pixel in CI. Desktop, keyboard and screen readers are not checked (Q8). Every signed-in page's capabilities are recorded, with those of every dialog, sheet and menu it opens, and CI fails when one goes missing (`e2e/capability-parity.spec.ts`, ADR-033). Two rules live in shared code, so a new screen gets them without knowing: a drop-down (`src/components/ui/select.tsx`) names its choice from its own list, and a list whose items come from a component of its own must pass `items`; a switch and a segmented control are each one real form control that posts what the form always posted, driven by pointer and keyboard in `e2e/controls.spec.ts`; and the theme's variables are whole colours, written `var(--name)`, which a lint rule in `eslint.config.mjs` enforces.

### Cost

- Checked by: `scripts/test-privacy-page.ts`

Households pay for their own AI, liabilities are requested only for a mortgage, and billing is dormant. Weak: a reconnection creates a second billable Plaid connection (#13), and disconnected connections stay billable at Plaid (#62).

## Risks and technical debt

Each risk is tied to the open backlog items that would retire it. The check fails when one of them is closed, so this list cannot outlive its fixes.

### Unreviewed code holds production database credentials

- Backlog: #1
- Severity: High

Every branch push builds code with the credentials for real households' data. The fix is a setting in Vercel.

### Anyone can create an account

- Backlog: #53
- Severity: High

A stranger can sign up, store data in the owner's database and link banks to the owner's Plaid account.

### Nothing outside the app notices when production breaks

- Backlog: #2, #8, #20
- Severity: High

No uptime monitor, no error reporting, and a health check that passes on keys that do not work: the conditions of the 92-day outage before this repository existed.

### Erasure leaves account snapshots behind

- Backlog: #58
- Severity: High

Snapshots of an account deleted before the household asks for erasure survive it, and are missing from the export.

### Some routes skip the restricted role

- Backlog: #33, #34
- Severity: Medium

The assistant, the price refresh, billing status and the household routes are isolated only by their own filters, and the membership policy is looser than it should be.

### AI keys can be sealed with the cron secret

- Backlog: #9
- Severity: Medium

With no encryption key set, rotating or leaking the cron secret breaks or exposes every stored AI key.

### The migration generator is out of step

- Backlog: #60
- Severity: Medium

Releases apply their own migrations (ADR-034), but generating the next one today would repeat five that were written by hand. A migration must still work with the code already live, since the build applies it before the new code takes traffic; nothing checks that rule but review.

### A missing database variable would move production to the old database

- Backlog: #10
- Severity: Medium

The code falls back to a variable that still points at Neon, without an error.

### Recovery has never been rehearsed

- Backlog: #17
- Severity: Medium

The recovery targets are untested, and the encryption keys live only in Vercel.

### Releases and the repository rest on one session's access

- Backlog: #15, #16, #18
- Severity: Medium

Releases run from a Claude session with a broad token, and main has no branch protection.

### Planning figures can be out of date or inconsistent

- Backlog: #31, #56, #61, #70
- Severity: Medium

Contribution limits are fixed for 2025, the tax figures predate the July 2025 law, the projection ignores the yearly tax table the analytics read, and required distributions past 95 follow a formula steeper than the IRS table.

### The evening snapshot holds mutual funds a day behind

- Backlog: #80
- Severity: Low

Each price now carries the time it was struck, and the dashboard's daily change credits each move to its own day (ADR-029). The weekday-evening snapshot still runs before most mutual funds post, so it records a fund at the day before's price: the value chart, account returns and the large-move alert see a fund's move a day late. Market sessions are weekdays; an exchange holiday counts as one in which nothing moved. The projection, the odds and the analytics use today's balances and are unaffected.

### Imports and bank connections can lose, duplicate or strand data

- Backlog: #38, #13, #14, #59, #62
- Severity: Medium

A holdings re-import wipes a hand-entered basis, a reconnection duplicates a connection, webhooks never arrive, a secured debt can vanish from net worth, and disconnected connections stay open at Plaid.

### No security headers

- Backlog: #64
- Severity: Low

Nothing sets a Content-Security-Policy, framing rules or the other standard headers.

## Decision records

Choices that shaped the system, newest last. A record is never deleted; a later one supersedes it.

### ADR-001. Neon and Clerk as the original platform

- Status: Superseded by ADR-002
- Decided: before 2026-09-17
- Context: The first version was built on Vercel Marketplace integrations.
- Decision: Clerk for sign-in and Neon Postgres for data.
- Consequences: Its names survive in the `clerk_id` columns and the `DATABASE_URL` fallback.
- Evidence: `src/lib/db/index.ts`

### ADR-002. One Supabase project for the database and sign-in

- Status: Accepted
- Decided: about 2026-09-17, from the migration journal
- Context: The app ran on Neon and Clerk, and an expired sign-in credential kept it down for 92 days without anyone noticing.
- Decision: Supabase Postgres through its pooler, and Supabase Auth for email and password sign-in through cookies.
- Consequences: Sign-in failures now degrade to signed out. Supabase's public API had to be closed with row-level security. Old settings linger in Vercel (#10).
- Evidence: `src/lib/auth.ts`, `src/lib/supabase/server.ts`, `src/lib/db/migrations/0002_enable_rls.sql`

### ADR-003. Keep the clerk_id keys and the auth() shape after leaving Clerk

- Status: Accepted
- Decided: about 2026-09-17
- Context: About sixty call sites used Clerk's `auth()`, and every row was keyed by `clerk_id`.
- Decision: Keep the column names and reimplement `auth()` over Supabase with the same shape.
- Consequences: A cheap migration and a misleading name: `clerk_id` holds a Supabase user id, usually the household primary's.
- Evidence: `src/lib/auth.ts`, `src/lib/auth-helpers.ts`, `src/lib/db/schema.ts`

### ADR-004. Drizzle over postgres-js through the transaction pooler

- Status: Accepted
- Decided: before 2026-09-19
- Context: Serverless functions need pooled connections; the pooler cannot hold prepared statements; and a Marketplace integration owned `DATABASE_URL` and silently ignored edits.
- Decision: Drizzle with postgres-js, prepared statements off, a pool of ten, reading `SUPABASE_DATABASE_URL` first.
- Consequences: Typed queries and a database the code controls. A signed-in request holds a connection for its whole render, so the pool limits concurrency. The fallback can move production silently (#10).
- Evidence: `src/lib/db/index.ts`, `drizzle.config.ts`

### ADR-005. Households keyed to the primary member's id

- Status: Accepted
- Decided: before 2026-09-19
- Context: Two partners sign in separately but plan as one household.
- Decision: Every row is stored under the primary's id, and a member's sign-in resolves to it on each request.
- Consequences: Sharing is simple. Nothing records who added a row (#54), so leaving a household is unbuilt (#35), and a joiner's earlier data is stranded (#63).
- Evidence: `src/lib/auth-helpers.ts`, `src/lib/household.ts`

### ADR-006. Phones first, checked on real browser engines

- Status: Accepted
- Decided: 2026-09-19
- Context: Layout bugs appeared on iOS, and the household uses the app on phones.
- Decision: Playwright on two iPhones and a Pixel, against a production build and a real Postgres, on every push (narrowed to pull requests and main by ADR-030).
- Consequences: Phone regressions fail CI. Desktop and assistive technology are not covered.
- Evidence: `playwright.config.ts`, `e2e/mobile-layout.spec.ts`, `e2e/mobile-overlays.spec.ts`

### ADR-007. Plaid products chosen by connection type

- Status: Accepted
- Decided: 2026-09-19, revised 2026-09-29
- Context: Requesting every product hid institutions, and a required liabilities read failed store-card links.
- Decision: Investments for brokerages; transactions with liabilities as an optional consent for banks and cards; read liabilities only for a mortgage.
- Consequences: More institutions connect. Servicers that offer only liabilities still cannot (#12).
- Evidence: `src/app/api/plaid/create-link-token/route.ts`, `src/lib/plaid/sync.ts`

### ADR-008. Row-level security through a restricted role and transaction-local settings

- Status: Accepted
- Decided: 2026-09-20
- Context: Row-level security was on but never applied, because the app connects as the owner. Twenty-four files had once missed a household filter.
- Decision: Run household work as `app_user` inside a transaction carrying the household's id, found by `getDb()` without changing call sites. Escalate only through `withSystemRole` with a reason.
- Consequences: A forgotten filter returns nothing. Every entry point must use a wrapper (#33).
- Evidence: `src/lib/db/tenant.ts`, `src/lib/db/migrations/0009_row_level_security.sql`, `scripts/test-rls.ts`

### ADR-009. Invitations replace a guessable household code

- Status: Accepted
- Decided: 2026-09-20
- Context: The old code came from `Math.random()`, never expired and could be reused.
- Decision: 80-bit random codes stored only as hashes, valid for seven days, single use, revocable, issued only by the primary, rate-limited in the database, with every refusal worded alike.
- Consequences: Codes cannot be guessed or probed. The membership policy still needs tightening (#34).
- Evidence: `src/lib/invites.ts`, `src/lib/db/migrations/0008_invites.sql`, `scripts/test-invites.ts`

### ADR-010. Each household brings its own AI key

- Status: Accepted
- Decided: 2026-09-20
- Context: A fallback to the server's key quietly billed every household's questions to the operator.
- Decision: Remove the fallback; every AI path resolves the household's own model, and the operator's gateway is opt-in.
- Consequences: No AI cost for the operator. A household without a key is pointed at Settings.
- Evidence: `src/lib/ai/model.ts`, `src/lib/ai/user-model.ts`

### ADR-011. Billing built but dormant

- Status: Accepted
- Decided: 2026-09-20, confirmed by the answer to Q6 on 2026-10-02
- Context: A paid tier might come later; today the app serves the owner, family and friends.
- Decision: Ship plans, entitlements, checkout, portal and webhook, inert until both Stripe keys are set, with every household complimentary.
- Consequences: Switching billing on cannot downgrade anyone. The guards are exercised in CI.
- Evidence: `src/lib/billing/entitlements.ts`, `src/lib/billing/plans.ts`, `e2e/entitlements.spec.ts`

### ADR-012. Versioned secrets with a rotation window

- Status: Accepted
- Decided: 2026-09-20
- Context: Rotating either key would have made every stored secret unreadable.
- Decision: Prefix ciphertext with a version, try the current key then the previous one, and re-seal with a script.
- Consequences: Rotation is a routine. AI keys still fall back to the cron secret (#9).
- Evidence: `src/lib/crypto/keyring.ts`, `scripts/rotate-keys.ts`

### ADR-013. Bank refresh retries with backoff, records its runs and exposes freshness

- Status: Accepted
- Decided: 2026-09-20
- Context: One failure took a connection out of rotation for good, and a stopped job looked like a quiet one.
- Decision: Count failures, wait longer after each, set a connection aside only when a person must act, bound the job, record every run, and report freshness.
- Consequences: Staleness is measurable. Nothing watches it yet (#2). The job runs once a day, so the shorter waits take effect only at the next run.
- Evidence: `src/lib/plaid/backoff.ts`, `src/app/api/cron/refresh/route.ts`, `src/app/api/health/freshness/route.ts`

### ADR-014. Never invent or overwrite a cost basis, and keep what a sync removes

- Status: Accepted
- Decided: 2026-09-20, with provenance added 2026-09-21
- Context: Syncs had replaced real bases with market value, and one first sync deleted $56k of hand-entered basis.
- Decision: An empty basis means unknown, a manual basis is never overwritten, a derived one must be provable, and positions are copied to the audit log before a sync removes them.
- Consequences: Gains show as unknown instead of wrong. The holdings file import does not follow this yet (#38).
- Evidence: `src/lib/plaid/sync.ts`, `src/lib/plaid/investment-transactions.ts`, `scripts/test-cost-basis.ts`

### ADR-015. Tax figures live in a table that names its year

- Status: Accepted
- Decided: 2026-09-20
- Context: Brackets labelled 2025 carried 2024 figures, and nothing showed which year was in use.
- Decision: Store them in `tax_reference` with strict validation, fall back to the figures in the code, show the year, and follow a yearly runbook.
- Consequences: Analytics shows its tax year. The projection still uses the figures in the code (#61).
- Evidence: `src/lib/tax/load.ts`, `src/lib/db/migrations/0011_tax_reference.sql`, `docs/annual-tax-update.md`

### ADR-016. Demo mode is opt-in and read-only

- Status: Accepted
- Decided: 2026-09-20, write refusal hardened 2026-09-21
- Context: Demo mode bypasses the session check, and several handlers could have written to the shared demo household.
- Decision: Enable it only by setting a variable, read through the restricted role as a seeded household, and refuse every write.
- Consequences: CI runs the browser tests in demo mode without Supabase. Two shared-write leaks remain (#36).
- Evidence: `src/proxy.ts`, `src/lib/auth-helpers.ts`, `scripts/seed-demo.ts`

### ADR-017. Protected paths listed in the proxy, enforced by a check

- Status: Accepted
- Decided: 2026-09-20
- Context: A page missing from the list answered signed-out visitors with an error in production.
- Decision: Keep the protected and machine path lists in the proxy, and fail CI when a signed-in page is missing.
- Consequences: Signed-out visitors are redirected. API routes outside the list check the session themselves.
- Evidence: `src/proxy.ts`, `scripts/check-protected-routes.ts`

### ADR-018. Erasure is a hard delete, and the export is one complete file

- Status: Accepted
- Decided: 2026-09-20, completeness proved from the database 2026-10-02
- Context: A deactivation flag would leave data readable, and separate CSVs did not answer "what do you hold on me".
- Decision: Only the primary can erase, by typing a phrase; every household table goes, the audit log included. The export is one file without secrets, and a check asks the database which tables to cover.
- Consequences: The privacy page's promise holds, apart from #58. The sign-in itself and the connections at Plaid remain (#62).
- Evidence: `src/lib/account/delete.ts`, `src/lib/account/export.ts`, `scripts/test-account-data.ts`

### ADR-019. Returns are time-weighted, from daily share counts

- Status: Accepted
- Decided: 2026-09-21
- Context: Account cards called a change in balance a return, counting money paid in as gains.
- Decision: Compute a daily time-weighted return from holding snapshots, and refuse when the history is too short.
- Consequences: Returns exclude contributions. The weekday job must record positions.
- Evidence: `src/lib/performance/twr.ts`, `scripts/test-performance.ts`

### ADR-020. Net worth counts each liability once, in one function

- Status: Accepted
- Decided: 2026-09-22
- Context: A car loan typed onto a vehicle and synced as a debt was subtracted twice, taking $81k off net worth.
- Decision: A debt secured against an asset replaces the loan typed onto it, and one function composes net worth everywhere.
- Consequences: Totals agree everywhere, and likely double counts are flagged for review. A debt secured against a deleted asset is counted nowhere (#59).
- Evidence: `src/lib/net-worth/compose.ts`, `scripts/test-net-worth.ts`

### ADR-021. Production deploys on command, not on merge

- Status: Accepted
- Decided: 2026-09-29, with retries 2026-10-02 and production read from its own address 2026-10-03
- Context: Every merge went straight to production, and a broken link to GitHub went unnoticed for a week.
- Decision: Turn off deploys from main; `pnpm deploy:prod` ships a commit on main with green CI, waits for production to serve it and checks its health.
- Consequences: Releasing is a separate decision for the owner. Rollback rebuilds (#5), migrations are separate (#6), and releases run from a Claude session (#15).
- Evidence: `vercel.json`, `scripts/deploy-production.ts`, `scripts/test-release.ts`

### ADR-022. Living backlog and requirements, checked in CI and published after a release

- Status: Accepted
- Decided: 2026-10-02
- Context: The documentation had drifted from the code, and published pages need to describe what is live.
- Decision: Parse and check both documents in CI, require a pull request that changes the app to update the trace, and publish their pages only after a release.
- Consequences: Statuses need evidence that CI runs, and drift fails the build.
- Evidence: `scripts/build-backlog.ts`, `scripts/build-traceability.ts`

### ADR-023. One tested projection engine, with seeded odds

- Status: Accepted
- Decided: 2026-10-03, after the answer to Q9
- Context: Four calculations gave four answers to "will the money last?"; the page showed 94% where the tested rules gave about 80%.
- Decision: The page, its scenarios, the assistant and Analytics all use one engine; the odds are 500 runs of it on seeded markets.
- Consequences: The server and the browser agree, and the older engine was deleted.
- Evidence: `src/lib/utils/projection-scenarios.ts`, `src/lib/projections/monte-carlo.ts`, `scripts/test-one-engine.ts`

### ADR-024. Ask for missing planning inputs

- Status: Accepted
- Decided: 2026-10-03, after the answer to Q4
- Context: A household with no age set was shown a plan for a 42-year-old.
- Decision: Show what is missing where the figure would be, with a link to the field; leave unknown fund fees out and count them.
- Consequences: Nothing is projected on a guess. A new household sees questions before charts.
- Evidence: `src/lib/planning-inputs.ts`, `scripts/test-missing-inputs.ts`

### ADR-025. Withdrawal orders are compared outside the engine

- Status: Accepted
- Decided: 2026-10-03, the answer to Q10
- Context: The landing page claims to optimise withdrawal strategies, and only the assistant compares withdrawal orders.
- Decision: Keep the claim, backed by the assistant's comparison of four fixed orders using the current tax and distribution rules.
- Consequences: A second calculation remains, by choice.
- Evidence: `src/lib/utils/withdrawal-strategies.ts`, `src/lib/tools/run-retirement-projection.ts`

### ADR-026. A living architecture and data model, half generated

- Status: Accepted
- Decided: 2026-10-03
- Context: The architecture and data-flow documents described Neon, Clerk and 14 tables long after all three had changed (#44), because nothing checked them.
- Decision: Write this document and `docs/DATA-MODEL.md` by hand, generate their inventories from the code, fail CI when the two disagree or when a pull request reshapes the system without updating them, and publish both pages only after a release.
- Consequences: A new dependency, route group, module, table or index has to be explained before it merges. The old data-flow document was folded into the key flows here.
- Evidence: `scripts/build-architecture.ts`, `scripts/build-data-model.ts`, `scripts/architecture/model.ts`, `scripts/data-model/model.ts`

### ADR-027. Explain the calculations by running them

- Status: Accepted
- Decided: 2026-10-04
- Context: The owner asked for a full account of how every figure is calculated, kept current. A written explanation of an engine drifts from it the first time the engine changes, and nobody notices until a figure disagrees.
- Decision: `docs/HOW-IT-WORKS.md` explains each calculation; its quoted figures are filled from the code; its calculators run the production engine, bundled with esbuild from the released commit into the page. CI fails when a calculation function is missing from its code map or a pull request changes a calculation without it. It is published after each release; it may go out ahead of one only at the owner's request, and only when the app code is identical to production's (`pnpm how:build --live`), so its calculators never run code that is not live.
- Consequences: The explanation and the app cannot quote different numbers. Figures that live in page code rather than a function, such as the alert thresholds and the Analytics page's assumptions, are read from the source text, and one written in more than one place is quoted only while every copy agrees, so a half-made change fails the check. Writing it found eleven defects (#65 to #75). The page carries about 36 KB of production code, the engine and the calculators beside it, and esbuild is now a development dependency.
- Evidence: `scripts/how-it-works/engine-entry.ts`, `scripts/how-it-works/bundle.ts`, `scripts/build-how-it-works.ts`

### ADR-028. The daily change is the market's move since the previous close, worked out on the page

- Status: Superseded by ADR-029
- Decided: 2026-10-06
- Context: The owner expects the dashboard's daily change to follow Refresh Prices. It was the weekday-evening snapshot's total less the one before: it held all day, and money paid in counted as gain.
- Decision: The dashboard works it out at the prices it has just loaded: each position's shares times the change in its price since the previous close, from `src/lib/performance/daily-change.ts`. The previous close is the price each position was recorded at in the last weekday-evening snapshot before the market day, the date in New York with weekends taken back to Friday. Keeping Yahoo's own previous close on each holding was the alternative: exact for priced tickers, but it needs a new column and still leaves employer-plan funds, which Yahoo cannot price, without one.
- Consequences: Refresh Prices moves the figure and a deposit does not. A position bought since the close adds nothing and is counted on the card. A fund's move shows a day late, because the snapshot is taken before most funds post their price (#78). The evening snapshot still stores a balance change, which alerts and reports read (#71).
- Evidence: `src/lib/performance/daily-change.ts`, `src/lib/queries/snapshots.ts`, `src/app/(dashboard)/dashboard/page.tsx`, `scripts/test-performance.ts`

### ADR-029. Each price carries its market session, and each move is shown on its own day

- Status: Accepted
- Decided: 2026-10-06
- Context: ADR-028 measured every position against the evening snapshot's price. Mutual funds post one price a day, after the close, so the snapshot held a fund at the day before's price and the fund's move was added to the next day (#78). Every price was also dated when it was written, so a bank price days old, or a fund's from the day before, read as current (#77).
- Decision: A holding stores the time its price was struck (`last_price_update`: the quote's own time from Yahoo, the institution's date from the bank) and the close of the session before it (`previous_close`, a new column: Yahoo reports it; the bank's is carried from the stored price across exactly one session). `src/lib/utils/market-session.ts` places a price in the latest weekday session whose New York open came before it, keeps a price from a later session over one from an earlier (unless the stored one has no previous close, as every row written before this change has, and the new quote brings one), and counts a price's age in sessions. The dashboard credits each position's move to its price's session: the newest session's move is the figure, and the session before, from positions a day behind, is shown beside it. Running the snapshot after funds post was the alternative: it would move the whole snapshot to the next morning, after the bank sync, and still could not date a bank price.
- Consequences: A fund's move appears on its own day; a stale price reads as stale. The migration adds a column every holdings query names, so it must be applied before the release; the health check now fails when the database lacks a column the code reads, and the release says so. A position bought today counts its whole day's move, as the market's move in what is held now. The evening snapshot still holds funds a day behind (#80), and exchange holidays count as sessions.
- Evidence: `src/lib/utils/market-session.ts`, `src/lib/performance/daily-change.ts`, `src/lib/utils/price-feed.ts`, `src/lib/plaid/sync.ts`, `src/lib/db/schema-check.ts`, `src/lib/db/migrations/0020_holding_previous_close.sql`, `scripts/test-performance.ts`, `scripts/test-freshness.ts`

### ADR-030. CI runs on pull requests and main, not on every branch push

- Status: Accepted
- Decided: 2026-10-09
- Context: The owner was running out of GitHub Actions minutes. From 1 September to 9 October RetireWise used about 1,121 billed minutes, on pace for about 1,700 in October, against 2,000 a month on GitHub Free shared by every private repository. The browser job was 78% of it. CI ran on every push to every branch, so one change was checked on its branch, again on its pull request and again on main, and resetting the working branch to main after a merge re-checked a commit main had already passed (21 runs).
- Decision: Run CI on pull requests and on pushes to main only. Cache the Playwright browsers by Playwright's version and Next's build cache by lockfile. Keep the browser suite on every pull request and on main; skipping it for documentation-only changes was not done, because the release requires every check to pass on the main commit.
- Consequences: Work on a branch is not checked by CI until its pull request opens, so Claude runs the checks locally before opening one, as it already does. The release gate is unchanged. Expected saving is roughly half the minutes; the cache's effect is measured on the first runs.
- Evidence: `.github/workflows/ci.yml`

### ADR-031. Refreshing re-reads the page's data; it does not reload the app or fetch prices

- Status: Accepted
- Decided: 2026-10-23
- Context: The owner asked for pull-to-refresh and a refresh button. The installed app runs standalone, with no browser reload and no native pull-to-refresh.
- Decision: Both call `router.refresh()`, which re-renders the page's server components with fresh data and keeps what is on screen (scroll, open panels, typed input) instead of reloading the whole app. Components that load their own data listen for one window event. Market prices are not fetched: that costs Yahoo calls and has its own button. The pull is written by hand on touch events rather than with a library: it is about 60 lines, and it ignores pulls that start below the top of the page or inside a dialog or sheet.
- Consequences: A refresh is quick and loses nothing on screen. A new release reaches the open app only on its next full load. The browser's own pull-to-refresh is held off while pulling, so a browser tab does not refresh twice.
- Evidence: `src/components/app/app-refresh.tsx`, `src/lib/utils/pull-to-refresh.ts`, `e2e/refresh.spec.ts`, `scripts/test-refresh.ts`

### ADR-032. Push notifications by web push, each event once, never an amount

- Status: Accepted
- Decided: 2026-10-23
- Context: The owner asked to be told of important events (FR-ONB-06) and chose seven kinds (Q11). RetireWise is a web app installed to the home screen, not a store app.
- Decision: Standard web push: a service worker that only shows pushes, the `web-push` library, and a key pair in environment variables, so Apple, Google and Mozilla deliver with no store or developer account. Each person turns it on per device and chooses the kinds. Events are found where they already happen rather than by a new job, logged under a unique key before sending, and never retried. Messages name what happened and where to look, never an amount, because a lock screen is not private. A failed scheduled job goes to one operator named by email.
- Consequences: On iPhone, notifications reach only the app added to the Home Screen, iOS 16.4 or later. Nothing is sent until the key pair is set (#83). A withdrawal is known only after the morning bank refresh. A job that never starts cannot report itself; with no outside monitor (#2), that remains unwatched.
- Evidence: `src/lib/notifications/kinds.ts`, `src/lib/notifications/send.ts`, `src/lib/notifications/devices.ts`, `public/sw.js`, `scripts/test-notifications.ts`, `scripts/test-notification-delivery.ts`

### ADR-033. An Apple-style redesign in five phases, behind a capability guard

- Status: Accepted
- Decided: 2026-12-21
- Context: The owner tried a [prototype](https://claude.ai/artifact/NH1aaUBN731EEXhVP4BGGS) and approved a redesign that makes RetireWise look and move like an Apple app on an iPhone (NFR-UX-04), on the condition that nothing it can do is removed or reduced (NFR-UX-05).
- Decision: Five phases, each its own pull requests: foundations, the app shell, sheets and springs, every screen, iPhone features (#84–#88). Before any screen changed, every page's links, buttons, tabs, switches and fields were recorded, and CI fails when one goes missing; a move or rename must be recorded where a reviewer sees it. Motion uses a small spring module written for this, as in the prototype, rather than a motion library: about thirty lines in Apple's own terms (response and damping ratio), from the current value and velocity so every motion can be interrupted. Phones get a tab bar; a desktop keeps its sidebar.
- Consequences: A redesign that would have quietly dropped a control fails CI instead. The record at first covered what a page shows without opening anything. Since 23 Dec 2026 it also covers what a page holds back and every dialog, sheet and menu it opens, read with each switch both ways and each drop-down or segmented control at every choice, taken before any dialog became a sheet and checked at desktop and phone widths (#86). Every entry counts only where a person can reach it, so a control kept in the page and hidden at one width is a control lost; the exceptions are a short fixed list, each with its reason (`e2e/capabilities/unseen.json`), of entries that were in the page and never reachable at desktop width. A move must name a place that exists at the width being checked. It leaves out what demo mode cannot reach and a few places it does not go, which NFR-UX-05 lists. Regenerating the record only adds to it. Renaming a control costs a line in a file, on purpose. The phone layout suites still apply to every phase.
- Evidence: `e2e/capability-parity.spec.ts`, `e2e/capabilities/baseline.json`, `e2e/capabilities/moved.json`, `e2e/capabilities/unseen.json`

### ADR-034. The production build applies migrations

- Status: Accepted
- Decided: 2026-12-21
- Context: Migrations were applied by hand, outside the release (#6). Migration 0021 reached production two months after its code, and export and erasure were broken meanwhile. The fix waited on where the database credential should live (#15). The owner asked for the migration to be made without them.
- Decision: `pnpm run vercel-build`, named as the build command in `vercel.json`, runs `scripts/release-migrate.ts` before `next build`. In a production build it applies pending migrations with drizzle's migrator, in one transaction, using the connection Vercel already holds; in any other build it does nothing, because previews can reach the production database (#1). It uses the same record as `pnpm db:migrate`, so a migration already applied by hand is skipped, and migrations from 0020 on are written to be safe to run twice. CI creates its database through the same step. Applying it from this session with the password read out of Vercel was the alternative, and was refused: it would have put the production credential in a transcript.
- Consequences: The credential stays where it was, read only by the production build. A failed migration fails the build, and production keeps the code it had. A migration runs before its code takes traffic, so it must work with the code already live. Rolling back code does not roll back a migration.
- Evidence: `scripts/release-migrate.ts`, `vercel.json`, `package.json`, `.github/workflows/ci.yml`

### ADR-035. A tab bar and a More page on phones, from one navigation list

- Status: Accepted
- Decided: 2026-12-22
- Context: Phase 2 of the redesign (ADR-033). On a phone every page was behind a menu button, and the menu, its icons and the sidebar were one component. The owner's condition is that nothing it reached is lost.
- Decision: Below 1024px, five tabs: Dashboard, Accounts, Net Worth, Projections and More. More is a page, not a sheet, so it scrolls, can be linked to and returned to, and cannot sit over a page while that page is changing. The sidebar, the tabs and More are built from one list, so a page added to it appears in all three. Page transitions use React's `ViewTransition` behind Next's experimental `viewTransition` flag rather than a motion library or hand-written snapshots: tabs fade, going deeper slides, and links carry the direction. A navigation without one, such as the phone's own swipe back, is not animated twice.
- Consequences: The four tabs are a judgement, since nothing measures which pages are used; changing one is one word in the list. The flag is experimental, so an upgrade of Next could change it: without it pages simply change, and `e2e/app-shell.spec.ts` fails so that it is noticed. The browser takes no taps during a transition, so none lasts longer than 260 ms. An element named for a transition hides the page from anything inside it, so each bar's blur sat on the bar itself, until ADR-036 made the bars solid.
- Evidence: `src/lib/navigation.ts`, `src/components/app/tab-bar.tsx`, `src/components/app/nav-title.tsx`, `src/components/app/page-transition.tsx`, `src/app/(dashboard)/more/page.tsx`, `next.config.ts`, `e2e/app-shell.spec.ts`, `scripts/test-navigation.ts`

### ADR-036. Solid bars, and the page below the clock

- Status: Accepted
- Decided: 2026-12-22
- Context: Phase 2's bars were translucent and the installed app asked for `black-translucent`, which draws the page under the clock. Since iOS 26 the phone lays its own blur over the top edge of an installed app, on top of the app's title and buttons. No CSS turns it off. Developers who have read WebKit's source and tested phones report that it leaves the edge alone only for a fixed or sticky bar, as wide as the screen, in a solid colour with no backdrop filter, and that `black-translucent` keeps the blur whatever the bar.
- Decision: Both bars are solid, full width and flush with their edge. The status-bar style is `default`, so the page starts below the clock and the phone colours the space from a `theme-color` that follows the theme chosen in the app. The bars' heights come from `--nav-bar-height` and `--tab-bar-space`, and anything that sits against a bar uses the same variable. Sheets and dialogs dim the page rather than blur it.
- Consequences: The bars look less like iOS 26's own glass. iOS reads the status-bar style when the app is added to the Home Screen, so an app added earlier keeps the old one until it is added again; until then the bar's correct height keeps its buttons further from the blur. No browser in CI draws the blur, so `e2e/app-shell.spec.ts` checks the conditions for it and a real iPhone has to confirm the result (#95).
- Evidence: `src/app/layout.tsx`, `src/app/globals.css`, `src/components/dashboard/header.tsx`, `src/components/app/tab-bar.tsx`, `src/components/theme-provider.tsx`, `e2e/app-shell.spec.ts`

### ADR-037. A standing orchestrator that merges and releases the owner's work

- Status: Accepted
- Decided: 2026-12-23
- Context: Each change needed the owner to say "merge" and then "deploy", and each session had to be told again how to plan, build and check the work. The owner asked for a planner that hands work to sub-agents and controls the pull request, merge and release itself, and that persists without being pasted in.
- Decision: `docs/ORCHESTRATOR.md` holds standing instructions that `AGENTS.md` loads into every session. The session plans the owner's goal or batch, gives each work package to a builder sub-agent on its own branch, has a tester and a reviewer check it without the builder's reasoning, opens the pull request, merges on green CI, and runs `pnpm deploy:prod` without asking. The roles are in `.claude/agents`. The mechanism of ADR-021 is unchanged: merging still does not deploy, and the release still refuses a commit off main or with red CI. What changes is who decides: the owner's word is given once, in that file, until its Status line stops saying Active. The owner chose this over merge-on-green with a question before each release.
- Consequences: A change can reach production, and its migration the production database, with no person reading it first. A rollback returns the code and not the database, and a restore has never been rehearsed (#17), so the orchestrator stops rather than ship a migration that is not purely additive, a fix that failed twice, or anything waiting on the owner, and rolls back and stops if production is unhealthy after a release. Review before merge is by a sub-agent, not a second person (#16). Anyone who can change `AGENTS.md` or `docs/ORCHESTRATOR.md` on main changes what every session will do, so both are edited only by pull request. Retiring the orchestrator is a pull request and a superseding record.
- Evidence: `docs/ORCHESTRATOR.md`, `AGENTS.md`, `.claude/agents/rw-builder.md`, `.claude/agents/rw-tester.md`, `.claude/agents/rw-reviewer.md`, `scripts/deploy-production.ts`, `vercel.json`

### ADR-038. On phones a dialog is a sheet, on the Dialog primitive and the repo's own spring

- Status: Accepted
- Decided: 2026-12-23
- Context: Phase 3 of the redesign (ADR-033, #86). On a phone every dialog was a panel centred on the screen, and the four projection settings slid up on a CSS transition; none could be pulled away. The owner's condition stands: every field and action stays (NFR-UX-05), and the capability record was extended to every dialog, at both widths, before any of them changed.
- Decision: Below 1024px, the line the tab bar uses, a dialog's content is drawn as a sheet on the bottom edge: a grabber, rounded top corners, as wide as the screen until the dialog's own width limit applies, capped at the visible screen and standing on the keyboard. It is one surface in `src/components/ui/sheet.tsx`, used by `dialog.tsx` and by the projection settings, so no place that opens a dialog changed. It stays the library's Dialog (`@base-ui/react/dialog`), which keeps `role="dialog"`, Escape, the close button, a press on the dimmed page, the focus trap and the return of focus. The library's Drawer was not used: ADR-033 chose the repo's spring so that any motion can be caught mid-flight, and a second gesture system would have had its own. The sheet is moved by `transform` on animation frames by `animateSpring`, so its layout box stays where it rests. A pull starts from the grabber or header always, and from the body only downward with nothing under the finger scrolled; letting go projects the flick and dismisses past 40% of the sheet's height; upward it rubber-bands. The arithmetic is in `src/lib/motion/sheet.ts`, away from the DOM. The page behind is scaled to 94% about the middle of the screen, cut to the screen like a card, and only while a sheet is open. Delete Account, a confirmation, is a sheet like the rest. A desktop keeps the centred dialog and its CSS animation.
- Consequences: The library unmounts a closed dialog when the browser reports no animation on it, and cannot see a spring run on frames, so a leaving sheet holds an animation that changes nothing until it is off the screen, and lets presses through to the page from the moment it is told to go. A close does not depend on the browser drawing: the library waits for an animation frame before it looks at a closed dialog again, and with none it never unmounts one, which a test shows by taking the frames away, so a timer stands behind it. Whether CI's WebKit ever withheld frames that long is not known: the sheet it left mounted ten seconds after Escape is more likely Escape being taken by a tooltip inside the sheet (#104). Shortly after the sheet is off the screen, and a second after it was told to go at the latest, a dialog still mounted is unmounted through the library's own `unmount`, which puts back the page's scale and clip. Scrolling is released and focus returned when the dialog closes, before any of this, not by `unmount`. A desktop's dialog has no such timer (#107). The spring keeps to the clock as well: each step is as long as the time that passed, taken on a timer when no frame comes within 100 ms, so on a device drawing a few frames a second a sheet is at rest when it should be, in fewer steps, where it used to move in slow motion. An upgrade of the library that decides unmounting another way would cut the slide short, and `e2e/sheets.spec.ts` would not notice, since the sheet still closes. A transform re-anchors anything fixed inside it, so the layout marks the column that scales (`data-slot="app-page"`) and the tab bar and the assistant's button stay outside it. One fixed element is inside that column, pull to refresh's indicator (`src/components/app/app-refresh.tsx`): it is drawn only while a refresh is pending, so it is out of place only if a sheet is opened during one. Any other fixed element added there would jump while a sheet is open. A pull never starts on a slider or in a field, which are dragged themselves. Tests that measure a dialog now wait for it to stop moving (`atRest` in `e2e/helpers.ts`), because the browser cannot say when a spring has finished. Reduce Motion is checked in script as well as CSS: the sheet opens and closes in place, still follows a pull, and the page does not scale. The gesture is driven in CI by Pointer Events sent to the page, and by a real touch only in Chromium, which is where a browser taking the gesture for a scroll would show. So on an iPhone how a finger feels, the keyboard's inset and a touch that begins as a scroll are checked only by hand.
- Evidence: `src/components/ui/sheet.tsx`, `src/components/ui/dialog.tsx`, `src/components/ui/control-row.tsx`, `src/lib/motion/sheet.ts`, `src/lib/motion/spring.ts`, `src/app/globals.css`, `src/app/(dashboard)/layout.tsx`, `e2e/sheets.spec.ts`, `e2e/mobile-overlays.spec.ts`, `scripts/test-spring.ts`

### ADR-039. Switches are the browser's own, and a choice of two is a radio group

- Status: Accepted
- Decided: 2026-12-23
- Context: Phase 3 of the redesign (#86, ADR-033) asks for Safari's native switch, which gives a haptic tap on iOS 18, and for segmented controls. The switch was the component library's: a span with a hidden tick box beside it. Safari draws its own only for `<input type="checkbox" switch>`, and only while the input keeps its native appearance; no other browser knows the attribute.
- Decision: The switch is one `<input type="checkbox" switch role="switch">`. The component asks the browser whether it knows the attribute (`"switch" in HTMLInputElement.prototype`), not what it is called: where it does, the input is left to the browser to draw; where it does not, the same input is drawn as a switch by its own classes. The role is said outright, because a bare tick box is a "checkbox" to tests and assistive technology. A segmented control is a `radiogroup` of buttons with the role `radio` and a hidden input of the form's name, written for this in about a hundred lines, not taken from the library. It replaces a drop-down only where every choice's full wording fits a segment at 320 points wide; wording is never shortened to fit (NFR-UX-05).
- Consequences: A switch is a single real form control: it posts "on" or nothing, its label turns it, and there is no hidden copy to keep in step, so the capability record reads the switch and its tick box as one element. Two things a bare tick box does differently are put right in the component: Enter turns it and does not submit the form, and after a form resets, which React does when an action returns, a failed save included, a switch whose state the app holds is put back to that state, so it cannot post as off while the fields it brought up are still on screen. On the server and during hydration the app's own drawing is used, and a browser that draws its own is handed over before the first paint. How the system switch looks and feels cannot be checked in CI, only that the attribute and role are there (#96). Six drop-downs stay drop-downs because their wording is long.
- Evidence: `src/components/ui/switch.tsx`, `src/components/ui/segmented-control.tsx`, `e2e/controls.spec.ts`, `e2e/select-names.spec.ts`

## Change log

- 2026-10-03 · Rewritten from the code: principles, system context, frontend, identity and households, server logic, nine key flows, environments, delivery, quality attributes, thirteen risks and twenty-six decision records. The inventory is generated, `pnpm arch:check` keeps the two in step, and the stale data-flow document is replaced by the key flows · Claude
- 2026-10-04 · ADR-027: the calculations are explained in a living page that runs the production engine; a fourteenth risk for the projection defects that page found (#65, #68, #69), and #70 added to the planning-figures risk · Claude
- 2026-10-04 · #65 and #68 closed: the engine takes each partner's Social Security with its own start year, and each account's own deferral from records in force; the projection-inputs risk narrowed to the what-ifs (#69); the release builds the trace page from a copy of the released commit, like the pages that read the code (#76) · Claude
- 2026-10-06 · Weekday snapshot flow: one snapshot per household per day, measured from the previous day, each household on its own, and the run's failures recorded (#49), in `src/lib/utils/portfolio-snapshot.ts`; the what-ifs moved to `src/lib/projections/what-if.ts` (#69); the what-if risk retired and replaced by the risk that prices are older than they say (#77, #78) · Claude
- 2026-10-06 · ADR-028: the dashboard's daily change is the market's move since the previous close, worked out at the latest prices so Refresh Prices moves it (#79); the pricing risk restated for it · Claude
- 2026-10-06 · ADR-029 supersedes ADR-028: each price carries the time it was struck and the previous close, and the daily change credits each move to its own session (#77, #78); the health check fails on a missing column and the release says to migrate; the pricing risk narrowed to the evening snapshot (#80) · Claude
- 2026-10-09 · ADR-030: CI runs on pull requests and main only, with the browsers and Next's build cache cached, to cut GitHub Actions minutes · Claude
- 2026-10-23 · ADR-031: refresh by button or pull re-reads the page's data; `src/components/app` added for the app-wide controls · Claude
- 2026-10-23 · ADR-032: push notifications by web push, each event once, never an amount; a notification flow, the push services, `web-push`, three environment variables, `/api/notifications` and `src/lib/notifications` added · Claude
- 2026-12-21 · ADR-033: the Apple-style redesign in five phases, behind a CI check that no capability goes missing · Claude
- 2026-12-21 · CI: the browser job pinned to Ubuntu 24.04, since Playwright 1.56 cannot install WebKit on 26.04 (#89) · Claude
- 2026-12-21 · Phase 1 of the redesign (#84): the system font, Apple's grouped colours, accessibility settings honoured app-wide, and `src/lib/motion` · Claude
- 2026-12-21 · ADR-034: the production build applies migrations (#6 closed); the manual-migration risk narrowed to the generator (#60) · Claude
- 2026-12-22 · ADR-035: phase 2 of the redesign (#85), a tab bar and More page on phones, a navigation bar that takes the page's title, and view transitions, from one navigation list · Claude
- 2026-12-22 · Phones and accessibility: the shared drop-down names its own choice, and a lint rule keeps theme colours valid, each with a browser check (#90, #91) · Claude
- 2026-12-22 · ADR-036: solid bars and the page below the clock, after iOS 26 blurred the top bar's own buttons (#94, #95); a loading placeholder for every signed-in page; CI checks that every projection control changes the answer (#93) · Claude
- 2026-12-23 · ADR-037: a standing orchestrator, loaded by `AGENTS.md`, plans the owner's work, briefs builder, tester and reviewer sub-agents, and merges and releases under the owner's standing request; the release flow, the roles table and the deploy principle say so · Claude
- 2026-12-23 · ADR-033's consequences and Phones and accessibility: the capability record now covers what a page holds back and every dialog, sheet and menu, at desktop and phone widths; every entry counts only where it can be reached, but for a short listed set, and the record only grows when regenerated (#86, first step) · Claude
- 2026-12-23 · ADR-038: phase 3 of the redesign, sheets (#86). On phones every dialog and projection setting is a sheet on the bottom edge that follows the finger, on the library's Dialog and the repo's spring; the page behind stands back; a desktop is unchanged · Claude
- 2026-12-23 · ADR-039: phase 3's controls (#86). The switch is the browser's own tick box, drawn by Safari where it can and by the app elsewhere; a choice of two is a radio group with a hidden input; pull to refresh rubber-bands and springs home with the release speed. Frontend and Phones and accessibility say so · Claude
- 2026-12-23 · ADR-039's consequences: Enter on a switch turns it and never submits, and a controlled switch is restored after a form reset; Refresh: no pull starts while a dialog or sheet is open · Claude
- 2026-12-24 · ADR-038's consequences: a sheet's close no longer depends on the browser drawing. A timer unmounts a closed sheet within a second, and the spring keeps to the clock when frames are slow or absent, after CI's WebKit took over two seconds to bring a sheet to rest. The sheet it left mounted ten seconds after Escape is more likely a tooltip taking the key (#104) than missing frames; scrolling and focus come back when a dialog closes, not when it is unmounted; a desktop's dialog has no timer (#107) · Claude
