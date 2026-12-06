# ZELVORAQ, agentified (Open Brief node 1)

ZELVORAQ's website with an AI "front door" built into the page. Other agent sites can
also call it. It was made from `../zelvoraq_source/` with the agentify-website skill.
See `DESIGN_NOTES.md` for the inventory and design.

Live: **https://agent.zelvoraq.com/**. The network URL is
`https://agent.zelvoraq.com/zelvoraq` (the folder that holds `agent-manifest.json`, then the
network name). `vercel.json` sets the hosting headers: CORS on the public files, the
sandbox worker's policy, and a strict Content-Security-Policy on the pages.

To run it on your computer, from the repository root:

```shell
node vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/zelvoraq --port 8080
```

Then open http://127.0.0.1:8080/. Use this server, not `file://`: modules need HTTP, and
the server sends the CORS header on the public files.

## What it does

- The page lists the services with their tier prices, how we work, what is not included
  and the scope rule. It has a discovery call request form. The page works fully
  without the assistant.
- **Ask our AI front door**: describe a project and the assistant says Good fit, Partial
  fit or Not a fit, with the matching tiers and listed prices. It can also make the
  discovery call request, which you confirm in a dialog first.
- This demo build has no server. A request is kept in this browser only and nothing is
  emailed or sent. Refreshing the page clears it.
- The assistant runs in your browser with your own LLM key (hosted Otari and
  `alibaba/qwen3.8-flash` by default). It sends your messages, and the page data it reads,
  to the LLM provider you choose. On `127.0.0.1` the runtime also keeps the key in a
  cookie that other local pages can read, so use a key with a low spending limit.
  Afterwards, select **Delete setup** under **Advanced settings (optional)** and close the
  tab.

## Other agent sites

Sites that call `…/zelvoraq` run this network in their own visitor's browser. They get
no page tools. They get only what `bridge/bridge-actions.js` shares:

- `get_agency_profile` and `match_services`, with every site (`"*"`): public facts only;
- `request_discovery_call`, only with the origins in `DiscoveryCallWindow.CALLERS`
  (`bridge/discovery-call-window.js`). It opens ZELVORAQ's own window, where the visitor
  types their details. The caller gets only a reference.

## Tests

```shell
node vendor-agentic-web/skills/agentify-website/scripts/build_network.mjs sites/zelvoraq/zelvoraq.hocon --manifest sites/zelvoraq/agent-manifest.json --check
node --test "sites/zelvoraq/tests/*.test.mjs"
```

## Files

- `index.html`, `styles.css`, `favicon.svg`: the page. It uses system fonts and loads
  nothing from other servers.
- `script.js`: `App.AGENCY` (all content), the rules (`profile`, `matchServices`,
  `checkRequest`) and the page object `App.page`.
- `site.js`: boots the assistant and shows its confirmation dialog.
- `site-actions.js`: the three actions the assistant can call.
- `zelvoraq.hocon`: the network's source. `zelvoraq.network.json`, `agent-mcp.json`,
  `.well-known/`, `bridge/action-bridge.html` and `bridge/agent-manifest.json` are
  generated from it. Do not edit them by hand.
- `bridge/bridge-actions.js`, `bridge/discovery-call-window.js`: what other agent sites
  get.
- `agent-manifest.json`, `links.json`: the public network description.
- `runtime/`: the browser runtime, copied unchanged from the skill.
- `tests/`: Node tests with a DOM stand-in and a scripted model.

## Before hosting

- Serve the public JSON files with `Access-Control-Allow-Origin: *`, and
  `runtime/sandbox-worker.js` with its CSP. See the skill's `bundle_and_hosting.md`, and
  use HTTPS.
- Put real https origins in `DiscoveryCallWindow.CALLERS`.
- Add a backend before accepting real requests.
