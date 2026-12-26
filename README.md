<p align="center">
  <img src="docs/assets/banner.svg" alt="thndr-mcp: Thndr market data and your own account, from any AI agent. Read-only for money. A white lightning bolt beside the name on yellow, over a strip of EGX closing prices." width="100%">
</p>

<h1 align="center">thndr-mcp</h1>

<p align="center">
  <a href="https://github.com/armaaar/thndr-mcp/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/armaaar/thndr-mcp/actions/workflows/ci.yml/badge.svg?branch=main&event=push"></a>
  <a href="https://github.com/armaaar/thndr-mcp/releases"><img alt="Release" src="https://img.shields.io/github/v/release/armaaar/thndr-mcp?sort=semver"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
</p>

> **Unofficial and not affiliated with Thndr. Not financial advice. Provided "AS IS", at your own risk — to the maximum
> extent permitted by law, the maintainers accept no responsibility for financial decisions, losses or any other
> liability arising from its use.**
> Read the [Disclaimer](#disclaimer) before using it.

An **unofficial, community** toolkit for [Thndr](https://thndr.app), the broker for the Egyptian Exchange (EGX), US
stocks (NYSE, Nasdaq and ETFs, through Alpaca) and the Abu Dhabi Securities Exchange (ADX), with two
interfaces that offer **exactly the same use cases**:

- **`thndr-mcp`**: a [Model Context Protocol](https://modelcontextprotocol.io) server. Ask your AI agent about
  your portfolio, orders, the market, price history, order books and your trading journal, and manage watchlists and
  price alerts.
- **`thndr`**: a command-line interface for the same use cases, for humans and scripts (`--json` for machine
  output).

Both are generated from the same list of use-case classes and run them through one shared path
([ADR 0012](docs/adr/0012-use-case-classes-shared-by-mcp-and-cli.md)). They share one login session
([ADR 0013](docs/adr/0013-persisted-login-flow-and-shared-session.md)).

> Thndr publishes no API. This project uses the private API of Thndr's own web platform
> [ThndrX](https://x.thndr.app), reverse-engineered from its public JavaScript (see [`docs/api`](docs/api)). It is
> not affiliated with or endorsed by Thndr. It may break when Thndr changes things. See the [Disclaimer](#disclaimer).

**Currently read-only for money ([ADR 0006](docs/adr/0006-trading-safety.md)):** neither interface places, modifies or cancels
orders and never moves funds. Trade in the Thndr app.

## Requirements

- Node.js ≥ 20 (`.nvmrc` pins 22 for development: `nvm use`)
- A Thndr account with the **Thndr mobile app logged in on your phone** (needed to approve logins)
- Access to ThndrX (it currently requires a *Thndr Trader* subscription)

## Install

thndr-mcp installs straight from GitHub (an npm package will follow); you need Node.js ≥ 20. `npx` downloads and
builds it on first use, so there is nothing to clone.

### Claude Code

```bash
claude mcp add thndr -- npx -y github:armaaar/thndr-mcp
```

### Claude Desktop

Add to `claude_desktop_config.json` (Settings → Developer → Edit Config) and restart Claude Desktop:

```json
{
  "mcpServers": {
    "thndr": { "command": "npx", "args": ["-y", "github:armaaar/thndr-mcp"] }
  }
}
```

Any other MCP client that runs local stdio servers works the same way: command `npx`, arguments
`-y github:armaaar/thndr-mcp`.

### Pin a version

`github:armaaar/thndr-mcp` follows the `main` branch. To pin a [release](https://github.com/armaaar/thndr-mcp/releases),
use its tag — e.g. `github:armaaar/thndr-mcp#v0.1.0` — or the prebuilt package attached to every release, which starts
faster because nothing is built:

```bash
claude mcp add thndr -- npx -y https://github.com/armaaar/thndr-mcp/releases/download/v0.1.0/thndr-mcp-0.1.0.tgz
```

The [CHANGELOG](CHANGELOG.md) lists what changed in each version.

### First use

Ask your assistant something like "how is my Thndr portfolio doing?". The first tool call opens a login page in your
browser: enter your email and the code Thndr emails you, then approve the login with the QR code in the Thndr mobile
app. The session is stored on your computer (see [Logging in](#logging-in)).

### From source

```bash
git clone https://github.com/armaaar/thndr-mcp && cd thndr-mcp
npm install && npm run build
npm link   # optional: puts `thndr` and `thndr-mcp` on your PATH
claude mcp add thndr -- node "$PWD/dist/thndr-mcp.js"
```

Inside this repository the bundled [`.mcp.json`](.mcp.json) already registers the server in dev mode.

### CLI

Run it without installing (`npx -y -p github:armaaar/thndr-mcp thndr help`), or install it once with
`npm install -g github:armaaar/thndr-mcp`:

```bash
thndr help                                   # every command, grouped by bounded context
thndr login                                  # guided login (email code + approve on your phone)
thndr get-account-summary
thndr get-price-snapshot COMI HRHO ETEL
thndr get-price-history COMI --resolution 1d --bars 30
thndr screen-market --sector Banks --sort-by value --limit 10
thndr get-account-orders --status open --json  # same JSON the MCP tool returns
thndr create-alert COMI 95.5
thndr get-price-history --help               # arguments of any command
```

Every MCP tool `x_y_z` is the CLI command `thndr x-y-z`. Tool arguments are camelCase (e.g. `sortBy`,
`timeoutSeconds`) and become `--kebab-case` flags on the CLI (`--sort-by`, `--timeout-seconds`); arrays may be
repeated or comma-separated, and a few commands also take positional arguments (`thndr get-price-snapshot COMI HRHO`).
Exit codes: `0` ok, `1` use-case error, `2` invalid usage or input.

## Logging in

Thndr logins need two factors, just like ThndrX:

1. A 6-digit code sent to your Thndr email.
2. Approval of the login request **in the Thndr mobile app**.

You can do it from the terminal:

```bash
thndr login        # or step by step: thndr login-start you@example.com → thndr login-verify-code 123456 → thndr login-complete
```

…or just ask your AI agent for what you want ("how is my portfolio doing?"). If you are not logged in, the MCP server opens
a login page in your browser: enter your email and the emailed code, then scan the QR code with your phone and approve
the login in the Thndr app (Thndr sends no notification for it). The request then completes on its own
([ADR 0016](docs/adr/0016-login-on-demand-via-mcp-elicitation.md), [ADR 0017](docs/adr/0017-browser-login-page.md)).
The page runs on `127.0.0.1` and talks only to the local server, so your code never passes through the AI agent. This works
in any MCP client that runs local servers (Claude Code, Claude Desktop, …). If the client stops waiting, finish the
page and ask again. The session is renewed automatically; when it finally expires you are only asked to approve once
more on your phone (no new email code).

Without a browser on the machine (SSH, containers), use `thndr login` in a terminal, or let the agent call `login_start`
→ `login_verify_code` → (you approve on your phone) → `login_complete`.

Accounts that only use Google/Apple sign-in can use `login_import_session` with the `Cookie` header of a logged-in
`x.thndr.app` browser session.

The session is stored in `~/.config/thndr-mcp/session.json` (mode `0600`). Delete it or call `logout` to end it.

## Use cases (MCP tools = CLI commands)

Most tools take a `market`: `egypt` (EGX, default), `us`, `uae` or `simulator` (Thndr's paper-trading account).
Thndr offers different features per market — for example the order book, financials and whole-market screens exist only
for Egypt, and US/UAE price history is closing prices only — so a tool asked for something a market lacks answers
`FEATURE_DISABLED` and says where it is available. `get_markets` lists your markets and what works in each
([ADR 0021](docs/adr/0021-all-thndr-markets.md)).

<details>
<summary>All 56 tools: what each one returns and the setting that hides it</summary>

| Area | Tool | What it returns | Hidden by |
| --- | --- | --- | --- |
| Session | `auth_status` | Whether the server is logged in, when the session expires and which login step is pending |  |
| Session | `login_start` | Login step 1: sends a 6-digit code to the account's email |  |
| Session | `login_verify_code` | Login step 2: checks the emailed code and creates a login request to approve in the Thndr app |  |
| Session | `login_request_approval` | A new login request for a known user after `SESSION_EXPIRED` (no email code) |  |
| Session | `login_complete` | Login step 3: waits for the approval in the Thndr app, then stores the session |  |
| Session | `login_import_session` | Login from the `Cookie` header of a logged-in `x.thndr.app` browser session (Google/Apple sign-in) |  |
| Session | `logout` | Ends the session and deletes the stored tokens |  |
| Market data | `search_instruments` | Stocks, ETFs, funds and indices by ticker or name (English or Arabic), with tickers and asset ids |  |
| Market data | `get_instrument_details` | Company profile and listing details: sector, board, currency, tradability, suspension, tags; Egypt adds its indices |  |
| Market data | `get_price_snapshot` | Current quotes for up to 50 instruments; Egypt adds volume, value, price limits, 52-week range, P/E, EPS, yield and market cap |  |
| Market data | `get_price_history` | OHLCV candles in Egypt, closing prices elsewhere; the last N bars or a date range, about 5 years deep |  |
| Market data | `get_market_depth` | Egypt order book by price level with order counts, plus the bid/ask spread |  |
| Market data | `get_recent_trades` | Egypt time and sales, paged by cursor; each side is `BUY` or `SELL` |  |
| Market data | `get_market_status` | Whether the market is open, Thndr's session `state`, the next open and close (holidays included), today's regular hours and the main indices |  |
| Market data | `get_market_watch` | Every ThndrX market watch field per instrument, keyed as Thndr names them; filter by symbols and fields |  |
| Market data | `get_listing_flags` | EGX listing status and trading restrictions per instrument (shariah, volatile, illiquid, close-only, delisting, foreign ownership, OTC, rights), with counts |  |
| Market data | `screen_market` | Egypt instruments filtered and ranked from the live snapshot: sector, index, ratios, relative volume, presets or saved screeners |  |
| Market data | `get_screeners` | The account's saved screeners and ThndrX's built-in presets, with their filters in plain words |  |
| Market data | `get_index_constituents` | Egypt indices with level, change and member count, or one index's members |  |
| Market data | `get_peers` | Thndr's similar stocks; Egypt adds the largest same-sector names with value, market cap, P/E and yield |  |
| Market data | `get_price_performance` | Trailing returns from 1W to 5Y, volatility, 52-week range, 1-year maximum drawdown and Thndr's one-year return |  |
| Market data | `get_financials` | Egypt statements and ratios by period, optionally ranked against the sector as ThndrX does |  |
| Market data | `get_news` | News and exchange disclosures, for one instrument or market-wide, 25 per page |  |
| Market data | `get_news_feed` | ThndrX's analysed EGX news: sentiment, confidence, category, scope, EGX-official flag, tickers and summary, with sentiment counts per page |  |
| Market data | `get_economic_indicators` | Egypt macro data: inflation, CBE rates, T-bill yields, unemployment and GDP |  |
| Market data | `get_rumble` | Rumble expert calls, covered sectors or model portfolios; without a linked Rumble subscription it answers access `none` and the link status |  |
| Market data | `get_markets` | The account's markets and which tools work in each |  |
| Market data | `get_market_movers` | Top gainers and losers over 1D to 1Y (Egypt and US) |  |
| Market data | `get_trending` | Instruments trending on Thndr, as the app's Explore tab shows them |  |
| Market data | `get_tags` | Thndr's tags (themes) of a market with their instrument counts |  |
| Market data | `get_tag_instruments` | The instruments of one tag, with price and today's change |  |
| Market data | `get_dividends` | Cash and stock dividends with record and payment dates and status |  |
| Portfolio | `get_account_summary` | Cash, buying power, blocked and unsettled cash, portfolio value and total return | `THNDR_ACCOUNT=off` |
| Portfolio | `get_account_positions` | Holdings with quantity, average cost, value, unrealized P/L and weight | `THNDR_ACCOUNT=off` |
| Portfolio | `get_position` | The holding in one instrument, optionally with sellable shares per settlement cycle | `THNDR_ACCOUNT=off` |
| Portfolio | `get_account_orders` | Order history and status (read only) | `THNDR_ACCOUNT=off` |
| Portfolio | `get_realized_returns` | Thndr's cumulative return and a series of value, net deposits and returns | `THNDR_ACCOUNT=off` |
| Portfolio | `get_closed_trades` | Round trips with entry and exit, net P/L and holding period | `THNDR_ACCOUNT=off` |
| Portfolio | `get_sell_journal` | Each sell with exit price, volume, average entry and net P/L | `THNDR_ACCOUNT=off` |
| Portfolio | `get_trading_metrics` | Win rate, profit factor, expectancy, average win and loss, and per-instrument stats | `THNDR_ACCOUNT=off` |
| Portfolio | `get_account_activity` | Cash ledger: deposits, withdrawals, settlements, dividends, fees and transfers | `THNDR_ACCOUNT=off` |
| Portfolio | `get_portfolio_allocation` | Holdings by asset class, sector and (Egypt) index membership | `THNDR_ACCOUNT=off` |
| Portfolio | `get_portfolio_performance` | Value change, deposits and time-weighted return from 1D to 2Y | `THNDR_ACCOUNT=off` |
| Portfolio | `get_savings` | Thndr savings ("Clouds") with amounts, gains and current yields | `THNDR_ACCOUNT=off` |
| Engagement | `get_watchlists` | All watchlists with their instruments |  |
| Engagement | `get_watchlist` | One watchlist with its instruments |  |
| Engagement | `create_watchlist` | Receipt with the new watchlist id |  |
| Engagement | `edit_watchlist` | Receipt of the rename and the instruments added or removed |  |
| Engagement | `delete_watchlist` | Receipt of the deletion |  |
| Engagement | `get_alerts` | Price alerts, optionally for one instrument, paged |  |
| Engagement | `get_alert` | One price alert |  |
| Engagement | `create_alert` | Receipt with the new alert id |  |
| Engagement | `update_alert` | Receipt with the replacement alert's id and `previousId` |  |
| Engagement | `delete_alert` | Receipt of the deletion |  |
| Engagement | `get_notifications` | In-app notifications (fills, rejections, triggered alerts), newest first | `THNDR_ACCOUNT=off` |
| Engagement | `mark_notifications_read` | Receipt of the notifications marked read | `THNDR_ACCOUNT=off` |

</details>

The CLI command of each tool is its kebab-case form (`get_price_snapshot` is `thndr get-price-snapshot`). The
table's last column names the setting that removes a tool; with no settings, every tool is available.

Tool names follow the [IBKR MCP](docs/adr/0008-ibkr-mcp-as-reference.md) where Thndr has an equivalent. Commands
(create, edit, delete, mark read, login steps) return a short receipt — ids, flags and a message — rather than the
full object; call the matching query to see the new state (e.g. `create_watchlist` → `get_watchlist`,
`update_alert` → `get_alert`). Details are in [`docs/use-cases`](docs/use-cases).

## Privacy mode

Set `THNDR_ACCOUNT=off` to give an agent market data, watchlists and alerts without your cash, holdings, orders or
notifications ([ADR 0024](docs/adr/0024-privacy-mode-and-write-lock.md)). Unset or `on`, every tool is available as
before. Any value it does not recognise also turns privacy mode on, so a typo keeps your account hidden.

- The 12 portfolio tools, `get_notifications` and `mark_notifications_read` are removed. A removed tool is never
  registered: the MCP server does not list it and the CLI has no such command.
- Every HTTP client that carries the session token checks each request before it is sent
  ([`account-guard.ts`](src/data-sources/thndr/account-guard.ts)). A path with an account segment (`orders`,
  `positions`, `portfolio`, `wallet-and-portfolio`, `account-activities`, `savings`, `notifications`,
  `funding-service` and others) is refused with `ACCESS_DENIED`.
- Keys that carry account money (`cash`, `balance`, `buying_power`, `wallet`, `portfolio_value`, `cost_basis`,
  `average_cost` and their variants) are stripped from every response at any depth.

The login clients carry no token and skip these checks: login is a sequence of `POST`s and reads no account data.
`get_rumble` stays available and still says whether the account can read Rumble (plan name and link status); the
Rumble e-mail, id and billing date are never returned.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `THNDR_SESSION_FILE` | `~/.config/thndr-mcp/session.json` | Where credentials are stored |
| `THNDR_LANGUAGE` | `en` | `en` or `ar` for localized fields |
| `THNDR_LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error`, `silent` (logs go to stderr) |
| `THNDR_RUNTIME_VERSION` | bundled | Override the `x-thndrx-runtime-version` header |
| `THNDR_API_BASE_URL` / `THNDR_WEB_BASE_URL` | `https://prod.thndr.app` / `https://x.thndr.app/api` | API endpoints |
| `THNDR_USER_AGENT` | Chrome-like | User agent of HTTP requests to Thndr |
| `THNDR_DEVICE_NAME` | `thndr-mcp` | Device name in the login approval link (shown as a QR code; keep it short) |
| `THNDR_LOGIN_ON_DEMAND` | on | The MCP server opens the browser login page when a call finds no session; `off` makes the call fail with its auth error instead, for unattended callers |
| `THNDR_ACCOUNT` | on | `off` (or any value other than `on`, `true`, `1`, `yes`) turns on [privacy mode](#privacy-mode): no portfolio or notification tools, account paths refused |

## Development

```bash
npm run dev            # MCP server over stdio with tsx
npm run cli -- help    # CLI with tsx
npm run check          # typecheck + lint + tests with coverage gate (> 95%)
npm run sync:api       # re-download ThndrX and regenerate docs/api/endpoints.generated.md
npm run capture:fixtures  # (logged in) capture real response shapes to .cache/fixtures
```

Architecture: Domain-Driven Design in five Clean Architecture layers with Command–Query Separation and an enforced
context map ([ADR 0015](docs/adr/0015-five-layer-clean-architecture-cqs-and-context-map.md)): `src/domain` (entities,
value objects, repository interfaces, shared kernel) ← `src/application` (use-case classes extending `Query` /
`Command`, [ADR 0012](docs/adr/0012-use-case-classes-shared-by-mcp-and-cli.md); application services; ports) ←
`src/repositories` (repository implementations, translators) → `src/data-sources` (Thndr HTTP client and DTOs,
Firebase, session file, logging), and `src/presentation` (presenters, MCP and CLI apps). The rules are checked by
`src/__tests__/architecture.test.ts`. `npm run build` bundles the two binaries with tsup
(`dist/thndr-mcp.js`, `dist/thndr.js`; [ADR 0014](docs/adr/0014-extensionless-imports-and-bundled-build.md)).
See [`docs/`](docs/README.md) for ADRs, domain models, use cases and the API specs, and [`CLAUDE.md`](CLAUDE.md) for
contributor rules.

## Disclaimer

**Unofficial project.** thndr-mcp is an independent, community, open-source project. It is not affiliated with,
endorsed, sponsored or supported by Thndr (Thndr Technology Holding, Thndr Securities Brokerage), Axis Markets, Alpaca
Securities LLC, the Egyptian Exchange (EGX), Egypt's Financial Regulatory Authority (FRA), the Abu Dhabi Securities
Exchange (ADX) or Anthropic. All names and trademarks belong to their owners and are used only to identify the
services this software works with.

**Not financial advice.** Nothing this software produces — data, calculations, or anything an AI assistant generates
from them — is financial, investment, tax or legal advice, or a recommendation to buy, sell or hold any security. The
maintainers and contributors are not licensed brokers or investment advisers. Investing carries risk, including the
loss of capital. Do your own research and consult a licensed professional.

**AI output can be wrong.** AI assistants can misread data, invent figures or draw wrong conclusions. Check everything
in the official Thndr app before you act.

**No warranty; use at your own risk.** The software is provided "AS IS", without warranty of any kind (see
[LICENSE](LICENSE)). It relies on a private, undocumented API that Thndr may change, limit or block at any time. Data
may be incomplete, delayed, wrong or unavailable. To the maximum extent permitted by applicable law, the maintainers
and contributors are not liable for any loss or damage arising from the software or its use, including trading or
investment losses, lost profits, decisions based on its output, data errors, delays, outages, and any restriction,
suspension or closure of your account or other action by Thndr or any third party.

**Your responsibility.** You alone are responsible for how you use this software. You must comply with Thndr's terms
and client agreements and with the securities laws and regulations that apply to you. Using an unofficial client may
breach your broker's terms.

**Interoperability.** The API was learned by observing Thndr's own web and mobile apps, used with the maintainers' own
accounts, solely so that independently written software can work with Thndr. thndr-mcp accesses only your own
account, with your own credentials. This repository contains no copy of Thndr's apps; `docs/api` quotes only short
excerpts of client code where they are needed to describe the interface.

**Privacy.** thndr-mcp runs on your computer and sends nothing to the maintainers. It talks to Thndr and its service
providers. Data you ask an AI assistant to analyse goes to that assistant's provider under the provider's terms. Your
session token is stored locally: protect it like a password.

The same text is in [DISCLAIMER.md](DISCLAIMER.md).

## License

[Apache License 2.0](LICENSE). See also [NOTICE](NOTICE). Contributions are accepted under the same license
([CONTRIBUTING.md](CONTRIBUTING.md)); report vulnerabilities as described in [SECURITY.md](SECURITY.md).
