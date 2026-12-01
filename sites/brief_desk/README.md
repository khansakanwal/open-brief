# Brief Desk, agentified (Open Brief client side)

Open Brief's client-side desk: a client writes one project brief, and the assistant asks
each freelancer site in the public directory (`directory.json`) whether it can do the
project, after the client allows that site on a consent card. The comparison is filled
only from each freelancer's own answer. There is no marketplace and no central freelancer
data. It was made from `../brief_desk_source/` with the agentify-website skill. See
`DESIGN_NOTES.md` for the inventory, the design and how to add a freelancer.

From the repository root, run Brief Desk and the freelancer sites on different host
names (on one host name the runtime's key cookie would reach the other site):

```shell
node vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/zelvoraq --port 8080 --open-as 127.0.0.1
node vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/demo_northpine --port 8082 --open-as 127.0.0.1
node vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/demo_kalam --port 8083 --open-as 127.0.0.1
node vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/brief_desk --port 8081 --open-as localhost
```

Northpine Studio and Kalam Copy are **demo** nodes made with the Open Brief Kit: fictional
businesses with illustrative prices and no reviews. They are tagged "Demo" in the directory
and the comparison. The three freelancer sites share the `127.0.0.1` host name because this
machine has no IPv6 (see `DESIGN_NOTES.md`), so **Always allow** on one covers all three.

Then open http://localhost:8081/. The network URL is `http://localhost:8081/brief_desk`.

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
- The assistant runs in your browser with your own LLM key (hosted Otari and
  `alibaba/qwen3.8-flash` by default). Your messages and the brief's description and
  timeline go to the LLM provider you choose. On `localhost` the runtime also keeps the key
  in a cookie that other local pages on that host name can read, so use a key with a low
  spending limit. Afterwards, select **Delete setup** under **Advanced settings
  (optional)** and close the tab.

## Linked sites: ZELVORAQ and the two demos

The two demo nodes behave like ZELVORAQ below, with their own names, prices and windows.

- Network URL: `http://127.0.0.1:8080/zelvoraq` (served with the first command above).
- The consent card shows "Contact ZELVORAQ on your behalf?", the host `127.0.0.1:8080` and
  the first 140 characters of the request. Its decline button says **Don't send**; then
  nothing is fetched from ZELVORAQ and the row says "Not asked". **Always allow** skips the
  card for every partner on that host until the page is reloaded (the budget check still
  runs).
- A request holds only the project need and the timeline. The assistant is told never to
  put the budget, names, emails or phone numbers in it. The runtime does not filter
  requests, but Brief Desk's guard in `site.js` refuses any request with the budget figure.
  Check other details on the card.
- ZELVORAQ's network runs in this browser on your key, with only the actions ZELVORAQ's
  bridge shares with `http://localhost:8081`: its profile and service match (shared with
  every site) and its discovery call request. A call costs more than the card's estimate.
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
