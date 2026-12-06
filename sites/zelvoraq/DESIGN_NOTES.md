# ZELVORAQ node: inventory and design

The first node of Open Brief: ZELVORAQ's own "front door". It was made with the
agentify-website skill (vendor-agentic-web at commit 90d561d) from the static source
site in `../zelvoraq_source/`. The site owner approved the design ahead of time, so
the skill's interactive checkpoint was skipped. This file records what it would have shown.

## Inventory (source site)

| Kind | What | Where |
| --- | --- | --- |
| Data | Positioning, 4 services with tiers and approved prices (inclusions only for AI Agent Development), how we work, not-included list, scope rule, the direct way to work, and one platform option (Fiverr, AI Agent Development only) | `App.AGENCY` in `script.js`. The page renders all of it from this object, so the read action gives exactly what the page shows. |
| State | Discovery call requests, in page memory only (`App.page.requests`). Refreshing clears them. | `script.js` |
| Operations | Request a discovery call (name, email, project summary, preferred contact: email, or WhatsApp with a number). The visitor cannot undo it on the page, so it is **irreversible**. | `#discovery-form` → `App.page.requestDiscoveryCall` |
| Not supported | Payment, price changes, final quotes, timelines or delivery times, booking a call time, sending email or messages (no backend), testimonials, client names, case studies, results or statistics (none exist), any service not listed | Grounding rules in `zelvoraq.hocon` |
| External | None. No server, no partner sites, no third-party scripts or fonts (system font stack). | |

## Network

- Network `zelvoraq`, one front agent `zelvoraq_front_door`, plain delegation, no
  specialists (no separate knowledge, system or workflow). No `demo_mode`, no AAOSA.
- Facts only from `website_*` results. The instructions hold rules, not catalog facts:
  they contain no price (a test checks this).
- Behavior: verdict **Good fit / Partial fit / Not a fit**, the matching service and
  tiers with listed prices, what is not included, final scope/price/timeline confirmed by
  the ZELVORAQ team on a call, and only the ways to work the profile lists. It ignores and
  mentions the Fiverr option only for AI Agent Development, never quotes Fiverr prices and
  never suggests moving a Fiverr client off Fiverr; never asks for a budget, does not offer or agree to price changes (pricing questions
  beyond the listed tiers go to the ZELVORAQ team directly, for example on the discovery
  call), never names a person.
- Model: `alibaba/qwen3.8-flash` on hosted Otari (BYOK), as in the template. `publisher_funded` is off.
- Calls no partner sites: `allowed_peers: []`, closed peer policy, no `link_labels`.

## Ways to work

`App.waysToWork()` lists the direct agreement (all services) and each entry of
`App.AGENCY.platformOptions`. The one approved option is Fiverr: "Hire us on Fiverr
(platform-protected payment)", linking to the AI agent gig, `appliesTo` AI Agent
Development only, with the note that Fiverr packages and prices are set on Fiverr and can
differ from the listed tiers. The site holds no Fiverr price, and tests check this.

## Actions

| Action | Effect | Wraps | Notes |
| --- | --- | --- | --- |
| `get_agency_profile` | read | `App.profile()` | Public page facts only. Never returns a request. |
| `match_services` | read | `App.matchServices(text)` | Deterministic keyword map to candidate services, plus flags: not-listed work (logo, branding…), a request for a different price, budget mentioned (figure never echoed), maybe larger than Pro. |
| `request_discovery_call` | irreversible | `App.page.requestDiscoveryCall(details)` | Same method as the page form. Validates through `App.checkRequest` and refuses with `{ok:false, reason, field}`. The receipt has only a reference and `sent:false`, no personal data. |

**Why `match_services`.** A small flash model judges fit more reliably and the same way
each time when the site does the keyword mapping. The function never decides the fit, it
only proposes candidates and flags. It also makes the "not a listed service", "price
questions go to the team" and "ignore the budget" paths deterministic and testable. It adds about 600
characters of tool definition per call. A test checks the call budget: about 6,200
characters of system prompt plus 3,250 of tools, under the 16,000 limit.

**Dialog** (`site.js` `DIALOGS`): "Send this discovery call request?". It shows the name,
email, preferred contact, summary and "Kept in this browser only. Nothing is sent yet."
The buttons are **Send my request** and **Not now**. A request the site would refuse
opens no dialog.

## Bridge (calls from other agent sites)

| Shared action | Effect | callerOrigins |
| --- | --- | --- |
| `get_agency_profile` | read | `["*"]`: public page facts, approved by the owner |
| `match_services` | read | `["*"]`: a keyword match over public facts |
| `request_discovery_call` | irreversible, `confirmsInWindow` | `DiscoveryCallWindow.CALLERS` |

**The write caller list (single config point):** `DiscoveryCallWindow.CALLERS` in
`bridge/discovery-call-window.js`, currently `["http://localhost:8081"]`, the planned
local Brief Desk. It is never `"*"`, and a test enforces this. Before hosting, replace it
with the callers' https origins.

The shared write takes only `projectSummary` and an optional `preferredContact`. The
visitor types their name, email and WhatsApp number in ZELVORAQ's own window, checked by
the same `App.checkRequest`. The caller gets back only the reference and `sent:false`.

## Deviations from the skill/template, and why

- **The shared write has the same name as the page action** (`request_discovery_call`).
  The template suggests a name the page has no action for. The brief asked for this
  name, and the runtime keeps the two apart: the page registers it as `local-only`, the
  bridge as `bridge`, and `websiteToolRefusal` picks one by context. Its input differs
  from the page's (no personal fields), as linking.md requires.
- **No page-HTML facts or `DOMParser` in the bridge.** All content lives in
  `App.AGENCY`, so the bridge reads it directly and returns the same profile as the page
  (tested).
- **No `write` action.** The site has no reversible operation, so the template's write
  tests were replaced by read and form tests.
- **The assistant sits on a light card.** The runtime draws many surfaces in white, so
  the chat is a light panel on the dark page. The site's form and button rules are scoped
  with `:where(:not(#agent-app *))`. The agents panel is 280 px with names on up to two
  lines; the consent card (shown only if this node ever calls a partner) uses a faint
  gold surface, gold edge and navy buttons in place of the runtime's amber, with one
  neutral pill for its answer.
- **The scope rule has no figure.** A need larger than Pro gets a custom quote after the
  ZELVORAQ team reviews the scope, with no number, and the page makes no statement about
  price changes. A test checks the published files for both. `PRICE_CHANGE_TERMS` in
  `script.js` lists words a visitor may use to ask for a lower price, so that
  `match_services` can recognise them.
- **Tiers other than AI Agent Development list no inclusions.** None were approved. The
  page and profile say the team confirms what each tier covers on the call.
