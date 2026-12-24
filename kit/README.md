# Open Brief Kit

One JSON profile in, one agentified "AI front door" site out: a static page with the
freelancer's services and prices, an in-browser assistant (the agentify-website runtime,
on the visitor's own LLM key), three page actions, and a bridge that lets other sites'
assistants (such as Brief Desk) ask it about a project and open its discovery-call window.
No server, no account, no backend.

There are two ways to use it, and both make byte-identical sites:

- **Command line:** `node kit/create-front-door.mjs profile.json --out sites/<slug>`
- **Browser:** the kit page in `sites/kit/`, live at https://openbrief-kit.vercel.app/
  (fill a form or load an example, check, preview, download a `.zip`). It runs fully in
  the browser; nothing is uploaded.

## Command line

From the repository root (Node 22 or later):

```shell
node kit/create-front-door.mjs kit/examples/northpine.json --out sites/demo_northpine
node --test "sites/demo_northpine/tests/*.test.mjs"
node vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/demo_northpine --port 8082 --open-as 127.0.0.1
```

Options: `--force` writes into a non-empty folder the kit did not make; `--skill DIR` uses
another copy of the agentify-website skill (default: `vendor-agentic-web/skills/agentify-website`).

The command checks the profile first. If anything is wrong it prints every fix needed, one
per line with the field's path, writes nothing and exits 1:

```text
The profile kit/examples/bad.json needs 2 fixes:
  - services.0.tiers.0.price_usd: Service 1, tier 1's price_usd must be a whole number of US dollars, such as 450 (no $ sign or quotes).
  - allowedWriteCallers.0: allowedWriteCallers can never be "*": only the sites you list may open your call-request window. Use exact origins such as "https://brief-desk.example".
Nothing was written.
```

Otherwise it writes the site, runs `build_network.mjs` to generate the network files, then
`build_network.mjs --check`, and exits 0 only if both pass. Rerunning on a folder the kit
made replaces it cleanly.

## Kit page

```shell
node vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/kit --port 8090
```

Open http://127.0.0.1:8090/. **Load example** fills the form; the JSON panel shows the
profile as you type; **Check** lists fixes next to each field; **Preview** shows the
generated page in a sandboxed frame; **Download .zip** builds the whole site in the
browser. The page also explains publishing on GitHub Pages, Netlify and Vercel.

`sites/kit/` holds copies of `kit/lib/`, `kit/templates/`, `kit/examples/` and the skill's
runtime. After changing any of those, run `node kit/sync-kit-page.mjs` (and
`--check` to verify; the kit tests do).

## The profile

Plain JSON. Unknown fields are refused with a "Did you mean" suggestion. Text fields must
not contain template text (`TODO`, `{{`, `<...>`, "lorem ipsum") or price-change wording
(discounts, "negotiable", "N% off", coupons): the sites never offer price changes.

| Field | Required | What |
| --- | --- | --- |
| `name` | yes | Business or freelance name (no `{ } " \ < >` or backticks). |
| `tagline` | yes | One line, the page headline (10 to 140 characters). |
| `about` | yes | A short paragraph (20 to 600 characters). |
| `services` | yes | 1 to 8 services: `id` (lowercase-dashes, unique), `name`, `summary`, `tiers` (1 to 5 of `name`, `price_usd` as a whole number, optional `includes` list), optional `examples`, `flagship`, `keywords` (lowercase words, `*` as a word-end wildcard). |
| `notIncluded` | yes | Costs or work prices do not include (may be empty). |
| `waysToWork` | yes | How to hire: `label`, optional `url` (https), `appliesTo` (service ids), optional `note`. |
| `cannotDo` | yes | At least one honest "not a fit" item. |
| `links` | yes | Profiles elsewhere: `label`, `url` (https). May be empty. |
| `theme` | yes | `primary`, `accent`, `background` as `#rrggbb`; `mode` `light` (dark text) or `dark` (light text). Text must reach 7:1 contrast on the background, accent 4.5:1. |
| `demo` | yes | `true` for a fictional profile: the page shows a banner and every agent answer starts with "Demo profile — not a real business. Prices are illustrative." |
| `allowedWriteCallers` | yes | Exact origins (`https://host[:port]`, no path) whose assistants may open the discovery-call window. Never `*`. `http` only for `localhost`, `127.0.0.1`, `[::1]`. |
| `networkName` | no | Network name, lowercase letters, digits, `_`. Default: from `name`. |
| `team` | no | How the agent refers to you. Default: "the `<name>` team". |
| `howWeWork`, `goodToKnow` | no | Short lines shown on the page and given to the agent. |
| `scopeNote`, `scaleKeywords` | no | What happens when a need is bigger than the top tier, and the words that suggest it (`scaleKeywords` needs `scopeNote`). |
| `notListedKeywords` | no | Words for work you do not do, so the agent spots it. |
| `sampleQueries` | no | Up to 5 example questions (no prices). |
| `freeModelRouter` | no | The https address (ending in `/v1`) of an OpenAI-compatible model router that pays for your visitors' chats, so they need no AI key. Use only a router you run or may use. Without it, visitors add their own key. |

Examples: `kit/examples/northpine.json`, `kit/examples/kalam.json` (both demos), and
`kit/tests/fixtures/zelvoraq.json` (the ZELVORAQ node's facts, used to prove equivalence).

## What a generated site contains

`index.html`, `styles.css`, `script.js` (the profile is embedded as `App.PROFILE`),
`site.js`, `site-actions.js` (`get_agency_profile`, `match_services`,
`request_discovery_call`), `<network>.hocon` and its generated `.network.json`,
`agent-manifest.json`, `agent-mcp.json`, `.well-known/`, `bridge/` (shares the two reads
with every site and the discovery-call request only with `allowedWriteCallers`, confirmed
in the site's own window), `runtime/` (the skill's runtime, unchanged), `tests/`
(27 tests: `node --test "tests/*.test.mjs"`), `kit-profile.json` (the input), `README.md`,
`favicon.svg`, and hosting files `_headers` (Netlify), `vercel.json` (Vercel) and
`.nojekyll` (GitHub Pages).

## Publishing

The site is static: upload the folder as it is.

- **GitHub Pages:** push the folder to a repository, then Settings, Pages, deploy from the
  branch. Pages cannot set headers, so the CSP and CORS headers in `_headers` do not apply.
- **Netlify:** drag the folder onto the Netlify drop page, or connect the repository;
  `_headers` is applied.
- **Vercel:** import the repository or run `vercel` in the folder; `vercel.json` is applied.

**CORS:** other sites' assistants read `agent-manifest.json`, `agent-mcp.json`,
`.well-known/*.json` and the `.network.json` file across origins, so those need
`Access-Control-Allow-Origin: *` (set by `_headers` and `vercel.json`; GitHub Pages sends
it for all files by default). After publishing, put your https origin in the callers'
configuration and their origins in your `allowedWriteCallers`, regenerate, and check with
`check_partner.mjs <network URL> --origin <caller origin>`.

## Tests

```shell
node --test "kit/tests/*.test.mjs"
node e2e/kit_page.e2e.mjs
```

The first covers good and bad profiles, the generator's output, the CLI, the zip writer,
the kit page's copies, the demo nodes in `sites/`, and that the ZELVORAQ fixture rebuilds a
node with the same services, prices, actions, bridge shares and rules as `sites/zelvoraq`.
The second drives the kit page in headless Chromium, downloads the zip, unzips it, runs its
build check and tests, and compares it with the CLI's output.
