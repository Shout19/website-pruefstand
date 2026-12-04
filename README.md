# Website-Prüfstand

A command line tool that visits a website like a first-time visitor and records what the browser sends to third-party servers. It answers two questions that matter under the GDPR and the German TDDDG:

1. **What loads before consent?** A fresh browser opens the start page and up to four subpages (contact, imprint and privacy pages first) without touching the cookie banner. Every request to another domain is recorded and rated: Google Fonts, Maps, YouTube, analytics, ad pixels, public CDNs and unknown hosts.
2. **Does "reject" actually work?** A second fresh browser clicks the reject button of the consent banner and loads the same pages again. Anything that still reaches a tracker is listed separately.

The result is a Markdown report (German for now) plus the raw data as JSON.

```text
$ npm run pruefstand -- dsgvo https://example.com
Checking https://example.com (5 pages per phase) ...
Report: berichte/example.com-2026-12-04-21-57.md
```

## Why this exists

Website owners in Germany have been sent warning letters for loading Google Fonts from Google's servers without consent (LG München I, 20.01.2022, 3 O 17493/20). Consent banners often look fine but load tags anyway after a visitor declines. Both are easy to check by machine and hard to spot by eye. Existing scanners tend to cover one of the two. This tool runs both checks in one pass and is meant as an acceptance test before a site goes live.

## What it detects

| Area | Examples | Rating |
|---|---|---|
| Fonts | Google Fonts, Adobe Fonts | critical |
| Maps and media | Google Maps, YouTube (also youtube-nocookie.com), Vimeo | critical |
| Tracking and ads | Google Analytics, Tag Manager, Google Ads, Meta Pixel, TikTok, LinkedIn, Hotjar, Clarity | critical |
| Public CDNs | jsDelivr, unpkg, cdnjs, Font Awesome | review |
| Bot protection | reCAPTCHA, hCaptcha, Turnstile | review |
| Unknown third parties | any other domain | review |
| Consent tools, site builders | Cookiebot, Usercentrics, Shopify, Wix | info |

It also lists cookies set before consent and new cookies set after "reject", and it reads the Google Consent Mode state (`gcs` parameter) from Google requests, so advanced Consent Mode pings are visible as such.

Reject buttons are found by the selectors of common consent tools (Cookiebot, Usercentrics, OneTrust, Complianz, CookieYes, Klaro, consentmanager, iubenda, Didomi, Shopify) and by button text in German and English ("Alle ablehnen", "Nur notwendige", "Reject all", "Only necessary").

## Limits

- This is a technical check, not legal advice. An empty report does not mean a site is compliant.
- Some consent tools do not show their banner to automated browsers. The report says so when it finds a consent tool without a visible reject button. The tool does not disguise itself as a regular browser.
- A reject option that is only reachable through a settings dialog is not clicked. The report asks for a manual check in that case.
- It sees requests, not what a server does with the data.

## Setup

Requires Node.js 22.18 or newer (TypeScript runs natively) and a Chromium or Chrome installation.

```sh
npm install
npm run pruefstand -- dsgvo https://example.com --pages 5
```

The tool uses a system Chromium (`/usr/bin/chromium`, Chrome on macOS) or the path in `CHROMIUM_PATH`. Without one, run `npx playwright-core install chromium` once.

Options: `--pages <n>` pages per phase including the start page, `--out <dir>` report folder (default `berichte/`, ignored by git), `--chromium <path>`, `--stdout` to print the report. The exit code is 2 when something critical was found, so it can gate a deployment.

## Development

```sh
npm test          # unit tests and browser tests against local fixture pages
npm run typecheck
npm run secrets   # secretlint over the working tree
```

The browser tests serve small HTML fixtures from `test/fixtures` on localhost and answer all third-party requests locally, so they never contact a real tracker.

## Roadmap

- Accessibility module: axe-core plus keyboard checks that axe cannot do (focus traps, invisible focus, 200 % zoom), measured against the GOV.UK accessibility audit page.
- English reports.

## About

Built for the website acceptance checks at [IAN MARKETING](https://ianmarketing.de).

## License

MIT
