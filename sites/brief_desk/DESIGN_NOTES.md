# Brief Desk: inventory and design

The client side of Open Brief. It was made with the agentify-website skill (the same
vendored copy as the ZELVORAQ node) from the static source site in `../brief_desk_source/`.
The site owner approved the design ahead of time, so the skill's interactive checkpoint
was skipped. This file records what it would have shown.

## Inventory (source site)

| Kind | What | Where |
| --- | --- | --- |
| Data | The public directory: each freelancer's name, network URL, one line and demo flag. Nothing else about freelancers. | `directory.json`, imported by `script.js` (`App.DIRECTORY`) |
| State | The brief (description, timeline, budget in USD), the comparison rows, in page memory only. Refreshing clears them. | `App.page.brief`, `App.page.rows` in `script.js` |
| Operations | Save a brief (page form only); record a freelancer's answer as a row (undo: clear and ask again, so **write**); clear the comparison (**write**); compare a starting price with the budget (**read**). Nothing is irreversible. | `App.page.saveBrief`, `recordAnswer`, `clearComparison`, `checkBudget` |
| Not supported | Payment, contracts, verifying, vetting or ranking freelancers, promising a price, timeline or result, telling anyone the budget, being a marketplace | Grounding rules in `brief_desk.hocon` |
| External | Each directory freelancer's own agent network (partner sites). No server, no third-party scripts or fonts. | `directory.json`, `.hocon` `tools` |

## Network

- Network `brief_desk`, one front agent `brief_desk`, plain delegation, no specialists, no
  `demo_mode`, no AAOSA. Model `alibaba/qwen3.8-flash` on hosted Otari (BYOK).
- Tools: three partner networks: `https://agent.zelvoraq.com/zelvoraq` (tool `zelvoraq`,
  consent label "ZELVORAQ"), and the two kit-made demo nodes
  `https://northpine-studio-demo.vercel.app/northpine` (tool `northpine`, "Northpine Studio
  (demo)") and `https://kalam-copy-demo.vercel.app/kalam` (tool `kalam`, "Kalam Copy
  (demo)"); plus the four
  `website_*` actions. A fourth partner is not a freelancer: Agent Customs
  (`https://montbaga.github.io/agent-customs/agent_customs`, tool
  `agent_customs_agent_customs`, "Agent Customs (site inspection)"), another team's
  inspection desk in the challenge. Brief Desk offers it only when the visitor asks whether
  a freelancer's site is safe, sends it only that freelancer's network URL, and gives its
  verdict as Agent Customs' own, not a guarantee. It is not in `directory.json`, so it is
  never asked for a quote. `allowed_peers` lists the four origins, closed peer policy.
- Instructions: read the brief; ask each directory freelancer once with a neutral request
  (project need + timeline, asking for verdict, matching service, listed starting price,
  ways to work; never the budget or personal details); record each answer in the
  freelancer's own words, or Not asked / Couldn't reach; check each recorded starting price
  against the budget; summarize as given, never rank by invented criteria, never call one
  verified or trusted, say final scope and price come from each freelancer; offer a
  discovery call through the freelancer's partner tool only once the visitor agrees (the
  visitor confirms and types details in ZELVORAQ's own window). Template grounding,
  partner and CRUSE rules unchanged. Just under the 5,000 instruction-character budget with four partners (the site's own
  lines were shortened to make room for the Agent Customs line).
- Limits from the runtime: at most 4 partner calls per message and 1 per partner, so up
  to 4 directory entries can be asked in one message. Three are listed now.
- **Origins.** Brief Desk and each freelancer site are on their own https origin
  (Brief Desk `openbrief-desk.vercel.app`, ZELVORAQ `agent.zelvoraq.com`, the demos
  `northpine-studio-demo.vercel.app` and `kalam-copy-demo.vercel.app`), so the visitor's
  key never reaches a partner, and **Always allow** covers only the one host on its card.
  `e2e/brief_desk.e2e.mjs` runs at these addresses through `e2e/production_routes.mjs`,
  which maps each origin to a local server with that site's `vercel.json` headers.
- **Hosting headers** (`vercel.json`): the public files get
  `Access-Control-Allow-Origin: *`, the sandbox worker gets its own policy, and the pages
  get a strict Content-Security-Policy whose `frame-src` lists the three freelancer
  origins and Agent Customs' `montbaga.github.io` (their bridges load in hidden frames).
  A new freelancer's origin goes there too.
- **Demo tag.** Entries with `demo: true` show a "Demo" tag in the directory and in the
  comparison's name cell (`renderComparison`). Their names end in "(demo)" in the data, so
  the consent card, the agent names and the agent's summary say so too. Next to the tag,
  the page shows the name without that suffix (`App.displayName`, display only), so a card
  reads "Northpine Studio DEMO", not "Northpine Studio (demo) DEMO".

## Actions

| Action | Effect | Wraps | Notes |
| --- | --- | --- | --- |
| `get_brief` | read | `App.page.getBrief()` | Description and timeline (a number equal to the budget is hidden), `budgetGiven` only, the directory with tool names and page links, the rows without budget fit. |
| `check_budget` | read | `App.page.checkBudget(price)` | Returns only "within budget", "above budget" or "no budget given". Refuses a price that no recorded row has, so the budget cannot be probed. |
| `record_freelancer_answer` | write | `App.page.recordAnswer(args)` | `networkUrl` is an enum of the directory and checked again in code; `verdict` an enum of the five. An answered verdict (Good/Partial/Not a fit) and every service, price and way to work must appear in that freelancer's own answer for this brief (see "Grounding"). Not asked / Couldn't reach take no other fields and are refused once an answer arrived. Replaces an earlier row. |
| `clear_comparison` | write | `App.page.clearComparison()` | The brief stays. |

No `DIALOGS`: Brief Desk has no irreversible action. The bridge shares nothing (a brief
belongs to one visitor), so no `bridge/bridge-actions.js`.

**Grounding.** `site.js` listens to the runtime's trace and keeps the text of each
`agent_result` whose origin and network match a directory entry (the partner network's
own final answer, which the runtime also hands to the Brief Desk agent). `recordAnswer`
compares case-, quote- and space-insensitively against that text. A new brief forgets
earlier answers.

## Budget privacy: what is enforced where

Code-level (tested):

1. The budget lives only in `App.page.brief.budgetUsd`. No action result contains it;
   `get_brief` gives `budgetGiven`, and hides any number equal to the budget in the
   description and timeline (also `$800`, `800.00`, `0.8k`).
2. `check_budget` answers only three phrases and only for recorded prices.
3. `site.js` `guard(engine)` wraps three engine entry points without editing `runtime/`:
   - `engine.requestConsent`: a partner request holding the budget figure is refused
     before its consent card and before anything is fetched. This also holds after
     "Always allow", because the runtime calls `requestConsent` for every partner call.
     The agent gets "Error from tool ...: Brief Desk did not send this ...", which names no
     number.
   - `engine.actions.execute`: an action from another origin (a partner bridge's read or
     its discovery call write) whose arguments hold the figure is refused before it runs.
   - `engine.streamTurn`: a chat message the visitor types has the figure hidden before
     the model gets it (the visitor's own bubble still shows what they typed).
4. Partners get no `sly_data` (runtime: no chat history and no `sly_data` to a partner;
   the tests assert `{}`), and the budget is never put in `sly_data` anyway.

Instruction-level only: the agent is told never to put the budget or personal details in a
request. Words such as "eight hundred", or a rounded or derived figure, are not caught by
the number check. Description and timeline text do reach the model and the partner; the
form asks for no names or contact details, but the runtime does not filter them.

## Adding a freelancer node

For each new node, with network URL `<URL>` (such as
`https://kalam-copy-demo.vercel.app/kalam`), origin `<ORIGIN>` and name `<Name>`:

1. `directory.json`: add `{"name": "<Name>", "networkUrl": "<URL>", "description": "<one line>", "demo": true}`.
2. `brief_desk.hocon`:
   - `link_labels`: add `"<URL>": "<Name>"`;
   - the front agent's `tools`: add `"<URL>"`;
   - the "Partner tools:" line: add `, <tool> (<Name>)`, where `<tool>` is the URL's path
     with `_` between parts (`App.toolName`; the build prints it).
3. `agent-manifest.json`: add `"<ORIGIN>"` to `allowed_peers`; `vercel.json`: add it to
   the pages' `frame-src`.
4. Rebuild with `build_network.mjs`, then update the test `testDirectory`'s expected list.
   `record_freelancer_answer`'s enum follows `directory.json` by itself.
5. Run `check_partner.mjs <URL> --origin https://openbrief-desk.vercel.app`.

The site code, actions and page need no change. The Northpine and Kalam demo nodes were
added this way; they were generated with the Open Brief Kit (`kit/`) from
`kit/examples/northpine.json` and `kit/examples/kalam.json`. Three nodes stay within the
runtime's limit of 4 partner calls per message; a fifth entry would need a second message.

## Deviations from the skill/template, and why

- **One runtime backport, in `runtime/kernel.js` only (1 Jan 2027).** Partner networks
  built with the agentic-web kit from December 2026 (such as Agent Customs) list their site
  actions as `website_<action>` toolbox agents. The vendored runtime (26 Nov) then listed
  each action twice and stopped with "Duplicate website tool". `AgentNetwork.classifyTool`
  now leaves such entries out, and the runner gives the partner the actions its bridge
  shares, once each, as it always did. Tested in `tests/agent_customs.test.mjs` and in a
  local run of the whole chain (Brief Desk → Agent Customs → inspection of ZELVORAQ:
  "Cleared for entry"). The other sites' runtimes are unchanged.
- **`site.js` wraps engine methods** (`requestConsent`, `actions.execute`, `streamTurn`)
  and listens to the trace. Apart from the backport above, the runtime files are unchanged; this is the site's own glue,
  like replacing `onActionConfirm`. It is what makes the budget rule code-level.
- **The consent card's decline button says "Don't send"** (set in `focusConsentCard`).
- **The consent card quotes the whole request.** The runtime cuts the quoted request at
  140 characters (`runtime/ui.js`: `info.requestText.slice(0, 140)`), so a normal request
  ("Can you do this? <description> Timeline: within 6 weeks. Verdict, ...") showed as
  "... Timeline: withi". The request sent was always whole; only the card's preview was cut.
  `showFullRequest` (in `focusConsentCard`) puts the whole request back in the card with
  `textContent`. It runs after `guardedConsent`, which refuses any request holding the budget
  figure, so the full preview cannot show the budget (e2e asserts both). `consent()` also
  sets `data-decision="allowed"|"declined"` on the card, so the CSS shows the two answers
  differently (the runtime writes both with one class).
- **Assistant look.** Consent cards are restyled in Brief Desk's teal (light teal surface,
  pine left edge, white request box, teal buttons, green "Allowed" / red "Declined" pill);
  the focus ring is pine teal (`--focus`, 7.6:1 on white; `#7cc7bf` in the dark theme);
  the agents panel is 280 px and agent names wrap to two lines; on phones the assistant's
  title takes its own line with the two header badges below it. All of it is in
  `styles.css` under `#agent-app`; `runtime/` is unchanged.
- **The page's form starts the assistant** through `App.onBriefSaved`, with a fixed chat
  message that holds no brief text; without the assistant the page still saves the brief.
- **`directory.json` is loaded with a JSON module import**, so the schema's URL enum is
  built when actions register (Chrome 123+, Firefox 138+, Safari 17.2+, Node 22).
- **No irreversible action and no dialog**, so the template's irreversible-action tests
  are replaced by tests of the writes, the guard and the consent card.
- **The assistant is a light card in both themes**, as on the ZELVORAQ node, because the
  runtime draws its surfaces in white. Site form rules are scoped with
  `:where(:not(#agent-app *))`.
- **ZELVORAQ's write callers** list `https://openbrief-desk.vercel.app`, so its
  discovery-call window opens only for the hosted Brief Desk.
