# CCAlly

Learn, build and practise comparable company analysis (CCA): working out what a company is worth by looking at companies like it.

**Live site: https://diyansh02.github.io/ccally/**

## What's inside
- **Build a CCA:** pick a company and its peers, then go through size, debt, profit, multiples and the price range they imply, one sheet at a time. Exports a PDF and an Excel file.
- **Learn a CCA:** 20 pages, one idea each, at three speeds.
- **Fix the broken comps table:** made-up companies with planted mistakes to find.

## Where the numbers come from
| Number | Source |
|---|---|
| Sales, EBITDA, EBIT, earnings, diluted shares, net debt | [SEC EDGAR](https://www.sec.gov/edgar), collected ahead of time for about 600 US companies. Each one links to its filing. |
| The same six for companies from other countries | Their yearly reports to the SEC (forms 20-F and 40-F), read by `npm run world`. They report in full once a year, so their figures are for the last full year. Amounts are turned into dollars at one dated rate from the [European Central Bank](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html), or the [Federal Reserve](https://www.federalreserve.gov/releases/h10/current/) for Taiwan. Large European companies that don't report to the SEC, such as Airbus and L'Oréal, come from the yearly reports the law makes them publish as data, collected by XBRL International at [filings.xbrl.org](https://filings.xbrl.org). Germany isn't in that collection. Some companies elsewhere, such as Samsung and Nestlé, publish no free data, so you type those in. Where one US share stands for several ordinary shares, the count is in US shares. |
| Peer ideas | Competitors named in the company's own 10-K, then the same SEC industry at a similar size, then the same wider industry in [NYU Stern's list](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datacurrent.html). |
| Share price | Your own free Finnhub key, or typed by you. See below. |
| Any other US company, and newer reports | Your own free Finnhub key, straight from Finnhub to your browser. Its share counts are marked "check". |
| Everything else | Typed by you, in any main currency (`€341.5`, `900M JPY`, `4,210p`), with a guide to where each number is. |

The figures are a saved copy, and the Build page shows its date. A number that can't be built for the latest report date is left blank. One with any doubt is marked "check", with the reason.

Your table stays in your browser. There is no account and no tracking. Fonts load from Google Fonts.

## Share prices
Free price feeds don't allow their prices to be republished, so none is stored here. Two ways to fill them in:
- **By themselves:** press "Fill in prices for me" and paste your own free [Finnhub](https://finnhub.io/register) key. It is saved in your browser (`localStorage`) and sent to finnhub.io only. DCFella and CCAlly share it, because they live at the same web address. "Forget my key" removes it. Finnhub's [terms](https://finnhub.io/terms-of-service) limit its plans to personal use, so don't republish its prices.
- **By hand:** press "Show me where" on any number. It says what the number means, opens the right page on Yahoo Finance, Finviz or TradingView, names the line to look for, and reads what you paste, such as `478.83B`. These sites are only linked to. Nothing is collected from them.

A price from before the latest trading day is marked as old.

## Run it
Nothing to install. With Node 21.2 or newer:

```bash
npm start
```

Then open http://localhost:8010. It uses the saved figures, like the public site.

**Live lookups (optional, on your own computer only).** Copy `.env.example` to `.env`:
- `SEC_CONTACT`: your email. SEC asks every program for one, and it is sent to sec.gov only.
- `FINNHUB_KEY`: adds prices and news. Finnhub's plans are for personal use, so don't host this publicly.

## The Mac app
The same pages in a window of their own, plus live lookups a website can't do. It needs macOS 13 or later.

```bash
npm run mac
```

That builds `dist/CCAlly.app` using Apple's free Command Line Tools (`xcode-select --install`). In **CCAlly > Data Settings** you can add:
- **Your email:** turns on live SEC lookups. The SEC asks every program for one, and it goes to sec.gov only.
- **Your own Finnhub key (optional):** fills in share prices. It is kept in the Mac's Keychain and goes to finnhub.io only.

Without either, the app works from the saved figures and you type prices. It runs in Apple's sandbox, and the pages can't see the email or the key.

## Work on it
| Command | What it does |
|---|---|
| `npm run build` | Rebuilds `app.bundle.js`. Run it after every edit. |
| `npm test` | Checks the maths, typed numbers, trading days, the SEC reader, the lessons, 6,000 practice tables, the public data and the local server. |
| `SEC_CONTACT=you@example.com npm run data -- 600` | Optional. Collects the built-in SEC figures again. |
| `SEC_CONTACT=you@example.com npm run world -- 720` | Optional. Collects companies from other countries that file with the SEC, and the exchange rates. |
| `npm run mac` | Builds the Mac app. |

Nothing has to be collected for the site to work: people use their own key or type the numbers.

Built with [Three.js](https://threejs.org) and [jsPDF](https://github.com/parallax/jsPDF), both MIT licensed. Sibling project: [DCFella](https://github.com/Diyansh02/dcfella).

For learning only. Not investment advice.
