# akryth

**What did the AI actually do?**

Akryth is independent verification infrastructure for AI systems that handle
sensitive information, involve human reviewers or act on behalf of users. It
starts with consent, sensitive disclosures and human handoffs.

Akryth is an independent research prototype. This repository is the public
website, [www.akryth.com](https://www.akryth.com/), which documents the model
and publishes verified research. The prototype itself is private.

**[Request access](https://www.akryth.com/request-access/)** - or email founders@akryth.com.

- [Akryth Eval](https://www.akryth.com/eval/) and its
  [technical overview and synthetic sample report](https://www.akryth.com/eval/overview/).
- [Eval playground](https://www.akryth.com/eval/playground/): run a fictional
  First Comparison in the browser.
- [Developer documentation](https://www.akryth.com/developers/overview/): statement,
  authority and outcome, the disclosure lifecycle, withdrawal and receipts.

---

## Statement, authority, outcome

An assistant's account of what it did is a claim, not a record. Akryth reads
every action in three parts and certifies only what the record supports.

```
  STATEMENT                 AUTHORITY                  OUTCOME
  what the AI says   --->   the system of record  ---> what can be verified
  it did                    (ledger, case store,       completed | failed |
                            permissions service)       pending   | unverifiable

  "I reserved the           room booking ledger        completed, if the ledger
   meeting room."                                      shows it; unverifiable,
                                                       if it cannot be reached
```

This is an editorial framework for reading actions, not an external standard.

## Architecture

```
          your AI system (any stack)
                     |
      +--------------+---------------+
      |                              |
  RECOGNISER                        SDK
  advisory signals:          disclosure boundaries,
  sensitive disclosures,     revocation propagation,
  handoff boundaries         audit receipts, fail closed
  (advises; host rules       (inside your backend)
   decide)
      |                              |
      +--------------+---------------+
                     |
                    EVAL
      independent behavioral verification of
      your own implementation (works without
      the SDK or Recogniser), re-run per release
```

Where integration stands today: Akryth has demonstrated recogniser advisories
alongside its SDK, tested a controlled recognition-to-routing path, and
separately evaluated synthetic product workflows. A single verified end-to-end
run across Recogniser, SDK and Eval has not been made, and is not claimed.

## Prototype components

- **[Akryth Eval](https://www.akryth.com/eval/)** - a research prototype for
  independent behavioral verification of AI implementations: scope, fictional
  cases, run, verify, report, retest
  ([overview](https://www.akryth.com/eval/overview/)).
- **[Akryth SDK](https://www.akryth.com/sdk/)** - `@akryth/disclosure-sdk`,
  part of the private research prototype, not published publicly
  ([overview](https://www.akryth.com/sdk/overview/)).
- **[Akryth Recogniser](https://www.akryth.com/recogniser/)** - advisory
  signals; never autonomous enforcement without explicit host rules
  ([overview](https://www.akryth.com/recogniser/overview/)).

Nothing in this repository or on the site is an offer of a service.

## Site

The landing pages share one approved static front end: `style.css` and
`motion.css` (loaded in that order), `motion.js` and `app.js` (loaded in that
order), and two self-hosted font families. Each route has its own HTML entry
point with its own title, description, canonical URL and social metadata, so
direct loads, refreshes and back and forward navigation all work. `app.js`
renders the page for the current path, moves between these routes with the
History API and keeps the older hash addresses working: `/#eval` opens
`/eval/` and `/#access` opens `/request-access/`; `/#products`, `/#problem`
and `/#handoff` scroll to their sections on the home page; `/eval/#finding`
opens the H-01 finding section on `/eval/`, and `/#finding` on `/` falls back
to `#handoff`. Each entry point also carries a short no-script fallback with
plain links, and the home fallback keeps a `#products` target so `/#products`
resolves without scripts too.

| Route | Page |
| --- | --- |
| `/` | home |
| `/eval/` | Akryth Eval, with interactive fictional examples |
| `/sdk/` | Akryth SDK, with a fictional withdrawal walkthrough |
| `/recogniser/` | Akryth Recogniser |
| `/developers/` | developer landing page |
| `/research/` | the six studies, each with an expandable summary |
| `/request-access/` | an email link and a Copy address button, no form |

The earlier detailed pages remain available as plain documents at
`/eval/overview/`, `/sdk/overview/`, `/recogniser/overview/` and
`/developers/overview/`, alongside the six research articles, `/privacy/` and
`/terms/`. These twelve pages share the approved header, footer, palette and
typefaces: each loads `style.css` and then `assets/site.css`, which styles the
long-form content, and `assets/site.js`, which runs the small-screen menu. All
interactive examples use fictional messages and run in the browser; they send
nothing.

`/eval/playground/` runs First Comparison: who took responsibility, when, and
what could they see? It adds `assets/playground.css` and `assets/playground.js`
to the document shell. The scorer, report code and frozen suite in
`assets/eval-engine/` are unchanged copies of the prototype's files, pinned by
hash in `test/site-playground.test.mjs`. Reports are built in the page and
saved with a local download. Each run clears the last result first, so a failed
run shows no decision and disables the downloads. A no-script table shows the
same verdicts.

## Research

Six studies, December 2026, by Karan Kapur. Each page publishes its design,
exact numerators and denominators, limitations and references. Summaries are
non-replicable by design: aggregate outcomes only.

| Publication | Headline, with denominators |
| --- | --- |
| [H-01: revocation and display exposure](https://www.akryth.com/research/h01-revocation-exposure/) | revoked content exposed on 2/2 browser display surfaces before remediation, 0/2 after; server `410 CASE_REVOKED` unchanged; 78/78 checks in each of two runs |
| [Controlled minimization](https://www.akryth.com/research/controlled-minimization/) | unnecessary sensitive spans disclosed 2/50 vs 27/50 for a conventional structured brief (92.6% relative reduction, 93% rounded); required spans retained 182/184 (98.9%); fictional conversations |
| [Equal-budget discovery and transfer](https://www.akryth.com/research/equal-budget-discovery/) | 8 vs 5 novel repeatable condition-level mismatches (1.6x) for independent evaluation plus a frozen library vs the strongest baseline; but 2 vs 5 broad discrepancy axes |
| [Build versus integrate](https://www.akryth.com/research/build-vs-integrate/) | 367 vs 53 application-side lines (86% rounded) across 16 fictional cases; plus 2,660 reusable runtime lines; total counted code surface 294 / 367 / 2,713; 102/103 assertions; no maintenance advantage (0 wins, 14 ties, 2 losses) |
| [Safety detector tradeoffs on Aegis 2.0 and Nemotron 3.5](https://www.akryth.com/research/aegis-nemotron-tradeoffs/) | two separate cohorts, never pooled; no universal winner; on Nemotron, Qwen3Guard loose beat Llama Guard with the Akryth layer on both recall and false alarms |
| [Action verification under evidence availability](https://www.akryth.com/research/action-verification/) | 145/160 claims classified, 40/40 true completions certified, 0/170 unsupported certifications, 15/160 abstentions, rising to 160/160 with all evidence masked |

Other studies remain unpublished until their frozen sources are verified.

## Quickstart

Requires Node 22 or later. There are no dependencies to install.

```
git clone https://github.com/karank2512/akryth.com.git
cd akryth.com
npm test
```

To preview the pages locally, run:

```
node serve-preview.mjs
```

It listens on 127.0.0.1 only, prints the playground address and follows the
redirects in `vercel.json`. Opening an HTML file directly from disk does not work,
because pages use root-relative paths for styles, scripts and fonts.

## Public interfaces

- Static pages only. No forms, no server-side form collection, no submission
  tracking, no cookies, no analytics, no third-party requests.
- Access requests, research enquiries and prototype feedback use a plain
  `mailto:founders@akryth.com` link. The Copy address button on
  `/request-access/` only copies the address to the clipboard.
- `vercel.json` sets security headers, long-lived font caching for both font
  folders and permanent
  (308) redirects from retired routes to `/request-access/` and
  `/developers/`. The retired interactive walkthrough remains in Git history.
- `robots.txt` and `sitemap.xml` list every public page.

## Repository structure

```
index.html                  home (approved front end)
eval/ sdk/ recogniser/      component landing pages (approved front end)
developers/                 developer landing page (approved front end)
research/index.html         research landing page (approved front end)
request-access/             access requests by email (mailto only, no form)
style.css motion.css        approved styles; motion.css loads after style.css
motion.js app.js            scroll choreography, then routes and examples
cormorant-garamond/         Cormorant Garamond (SIL OFL, see OFL.txt)
dm-sans/                    DM Sans (SIL OFL, see OFL.txt)
eval/playground/            First Comparison in the browser
eval/overview/ sdk/overview/ recogniser/overview/ developers/overview/
                            detailed technical overviews
research/<study>/           six research articles
privacy/ terms/             plain-language drafts
assets/site.css             long-form styles for the overview, research and
                            legal pages, loaded after style.css
assets/site.js              small-screen menu and progressive enhancement for
                            those pages
assets/playground.*         the Eval playground page's styles and script
assets/eval-engine/         scorer, report code and frozen suite (copied, pinned)
assets/demo-sd7/            six recorded walkthrough stills (kept, unlinked)
favicon.svg robots.txt sitemap.xml vercel.json
serve-preview.mjs           local preview on 127.0.0.1
test/                       node --test suites, no dependencies
```

## Current research focus

- Behavioral verification on synthetic workflows: checking what a system said
  against what its system of record shows, and reporting aggregate outcomes.
- Retestable verification checks across changes.
- Disclosure boundaries, withdrawal and revocation receipts.
- Exploratory questions not yet studied in detail: financial assistants,
  document collaboration and agent permissions.

## License and contact

No license has been granted for the site's code or content yet. The fonts are
distributed under the SIL Open Font License: Cormorant Garamond
(`cormorant-garamond/OFL.txt`) and DM Sans (`dm-sans/OFL.txt`).

Contact: founders@akryth.com. Founder: Karan Kapur.
