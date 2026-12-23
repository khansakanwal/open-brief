# Brief Desk, agentified (Open Brief client side)

Open Brief's client-side desk: a client writes one project brief, and the assistant asks
each freelancer site in the public directory (`directory.json`) whether it can do the
project, after the client allows that site on a consent card. The comparison is filled
only from each freelancer's own answer. There is no marketplace and no central freelancer
data. It was made from `../brief_desk_source/` with the agentify-website skill. See
`DESIGN_NOTES.md` for the inventory, the design and how to add a freelancer.

Live: **https://openbrief-desk.vercel.app/**. The network URL is
`https://openbrief-desk.vercel.app/brief_desk`. The directory lists three freelancer
sites, each on its own origin:

| Freelancer | Network URL |
| --- | --- |
| ZELVORAQ | `https://agent.zelvoraq.com/zelvoraq` |
| Northpine Studio (demo) | `https://northpine-studio-demo.vercel.app/northpine` |
| Kalam Copy (demo) | `https://kalam-copy-demo.vercel.app/kalam` |

Northpine Studio and Kalam Copy are **demo** nodes made with the Open Brief Kit: fictional
businesses with illustrative prices and no reviews. They are tagged "Demo" in the directory
and the comparison.

To run it on your computer, from the repository root:

```shell
node vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/brief_desk --port 8081 --open-as localhost
```

Then open http://localhost:8081/. It asks the live freelancer sites above, which share
their profile and service match with every site. Their discovery-call windows open only
for the hosted Brief Desk. `node e2e/brief_desk.e2e.mjs` runs the whole flow at the public
addresses without the internet (see the root README).

## What it does

- The page has the brief form (description, optional timeline, optional budget in USD),
  the directory and the comparison. It works without the assistant: the visitor can open
  each freelancer's own page from the directory.
- **Ask the freelancers** saves the brief and sends the chat a fixed request that holds no
  brief text. The assistant reads the brief with `website_get_brief`.
- **Your budget stays on this page.** No action returns it. `check_budget` answers only
  "within budget", "above budget" or "no budget given", and only for a starting price
  already recorded from a freelancer's answer. `site.js` also stops, in code, any partner
  request or shared partner action that holds the budget figure, and hides the figure from
  chat messages before the model gets them.
- **No key needed to try it.** By default the assistant uses Brief Desk's free model,
  paid for by this site: `agent-manifest.json` names `https://openbrief-desk.vercel.app/api/v1`
  as a publisher-funded router, and ⚙ AI model settings says "paid for by this site, no key
  needed". That router (`api/v1/chat/completions.mjs`, a Vercel function) adds the site's
  OpenRouter key from a server secret and serves the declared `alibaba/qwen3.8-flash` with
  OpenRouter's `qwen/qwen4-35b-a3b` (or `OPENROUTER_MODEL`). Its limits: Brief Desk's own
  origin only, the declared model only, a request-size and reply-length cap, a per-visitor
  and daily call count, and a hard credit limit set on the key itself. When a limit is
  reached the chat says so and suggests adding your own key. Your messages and the brief's
  description and timeline go to OpenRouter; the budget never does.
- **Or use your own key.** Add it in ⚙ AI model settings and the chat moves to hosted Otari
  (`alibaba/qwen3.8-flash` by default) or the provider you choose; your key is never sent to
  the free router. The key stays in this browser, for this site only, and is never sent to a
  freelancer site. On `localhost` the runtime also keeps the key in a cookie that other local
  pages on that host name can read, so use a key with a low spending limit there.
  Afterwards, select **Delete setup** under **Advanced settings (optional)** and close the tab.
- The hosted pages send a strict Content-Security-Policy (`vercel.json`): only this site's
  own scripts run, and frames come only from this site and the three freelancer origins.

## Linked sites: ZELVORAQ and the two demos

The two demo nodes behave like ZELVORAQ below, with their own names, prices and windows.

- Network URL: `https://agent.zelvoraq.com/zelvoraq`.
- The consent card shows "Contact ZELVORAQ on your behalf?", the host `agent.zelvoraq.com` and
  the first 140 characters of the request. Its decline button says **Don't send**; then
  nothing is fetched from ZELVORAQ and the row says "Not asked". **Always allow** skips the
  card for that host until the page is reloaded (the budget check still runs).
- A request holds only the project need and the timeline. The assistant is told never to
  put the budget, names, emails or phone numbers in it. The runtime does not filter
  requests, but Brief Desk's guard in `site.js` refuses any request with the budget figure.
  Check other details on the card.
- ZELVORAQ's network runs in this browser on your key, with only the actions ZELVORAQ's
  bridge shares with `https://openbrief-desk.vercel.app`: its profile and service match
  (shared with every site) and its discovery call request. A call costs more than the card's estimate.
- A discovery call request opens in ZELVORAQ's own window, where you type your name and
  email. The chat gets only a reference.
- Sites that call `…/brief_desk` get no site tools (the bridge shares nothing: a brief
  belongs to one visitor). Their visitor would also get a card for ZELVORAQ.

## Tests

```shell
node vendor-agentic-web/skills/agentify-website/scripts/build_network.mjs sites/brief_desk/brief_desk.hocon --manifest sites/brief_desk/agent-manifest.json --check
node --test "sites/brief_desk/tests/*.test.mjs"
node e2e/brief_desk.e2e.mjs
```

The last one is the end-to-end check in headless Chromium with a local scripted model
(`e2e/`); it starts and stops both servers itself.

## Files

- `index.html`, `styles.css`, `favicon.svg`: the page. System fonts, nothing from other servers.
- `script.js`: the page object `App.page` and the rules (`checkBrief`, `getBrief`,
  `checkBudget`, `recordAnswer`, `clearComparison`, the budget figure checks).
- `directory.json`: the public directory: name, network URL, one line, demo flag.
- `site.js`: boots the assistant, the budget guard, and keeps each freelancer's own answer.
- `site-actions.js`: the four actions the assistant can call.
- `brief_desk.hocon`: the network's source. `brief_desk.network.json`, `agent-mcp.json`,
  `.well-known/`, `bridge/action-bridge.html` and `bridge/agent-manifest.json` are
  generated from it. Do not edit them by hand.
- `agent-manifest.json`, `links.json`: the public network description.
- `runtime/`: the browser runtime, copied unchanged from the skill.
- `tests/`: Node tests with a DOM stand-in and a scripted model.

## Before hosting

- Put each freelancer's https network URL in `directory.json`, the `.hocon`'s `tools` and
  `link_labels`, and its origin in `allowed_peers`; rebuild. ZELVORAQ must list Brief
  Desk's https origin in `DiscoveryCallWindow.CALLERS`.
- Serve the public JSON files with `Access-Control-Allow-Origin: *` and
  `runtime/sandbox-worker.js` with its CSP (the skill's `bundle_and_hosting.md`). Use HTTPS.
