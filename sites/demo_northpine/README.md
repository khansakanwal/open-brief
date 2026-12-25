# Northpine Studio: agentic front door

Made with the Open Brief Kit 1.0.0 from one profile (`kit-profile.json`).

**Demo profile — not a real business. Prices are illustrative.** Every page and every agent answer says so.

A static website with an AI "front door" built in. Visitors, and other sites'
assistants (such as an Open Brief "Brief Desk"), can ask it whether a project fits,
get the listed tiers and prices, and prepare a discovery call request. Nothing here
needs a server.

- Agent network: `northpine` (front agent `northpine_front_door`). Its URL is your site's
  address followed by `/northpine`, such as `https://example.com/northpine`.
- Listed prices:
- Logo Design: Essential $250, Signature $450
- Brand Identity: Starter Kit $700, Full Identity $1,200

## Publish it for free

Upload this whole folder, including the hidden `.well-known` folder and the
`.nojekyll` file. Any static host works:

- **Netlify Drop**: open app.netlify.com/drop and drag this folder onto the page.
  The `_headers` file sets the headers below for you.
- **Vercel**: create a project from this folder (or a Git repository holding it), with
  no build command and this folder as the output. `vercel.json` sets the headers.
- **GitHub Pages**: put the files at the root of a repository, then Settings → Pages →
  deploy from the branch. GitHub Pages already sends `Access-Control-Allow-Origin: *`
  on every file, but it cannot set the sandbox worker's Content-Security-Policy; the
  site still works without it.
- **Cloudflare Pages**: upload the folder; it reads `_headers` like Netlify.

### The CORS header other sites need

Other agent sites read your public files from their own pages, so serve these with
`Access-Control-Allow-Origin: *`: `agent-manifest.json`, `northpine.network.json`, `links.json`, `agent-mcp.json`, `.well-known/nsdeploy.json`, `.well-known/nsdeploy-agent.json`, `.well-known/open-brief-identity.json`. Do not add that header to anything
else. Serve `runtime/sandbox-worker.js` with
`Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'`.
Do not block framing for `bridge/`: callers load `bridge/action-bridge.html` in a
hidden frame. Use HTTPS.

The pages (`/`, `index.html` and `bridge/action-bridge.html`) also get a strict
Content-Security-Policy, because your visitors' keys live on this site: only this site's
own scripts run, model calls may go to any https router (or one on the visitor's own
computer), and plugins are blocked. `_headers` and `vercel.json` already set it. If you
add a script or a font from another site, add that site to the policy.

## Who may open your call-request window

Reads (your profile and the service match) are shared with every site. The
discovery call request is shared only with these exact origins (`allowedWriteCallers`
in `kit-profile.json`): `https://openbrief-desk.vercel.app`. Never `*`. To change them, edit
`kit-profile.json` and generate the site again.

## What the assistant will and will not do

- It answers only from your profile: Good fit, Partial fit or Not a fit, the matching
  tiers with listed prices, what is not included and the ways to work.
- It never invents facts, never offers or agrees to price changes, never asks for or
  passes on a budget, and never suggests that a client who came through a platform
  (such as Fiverr or Upwork) work with you outside that platform.
- It says final scope, price and timeline are confirmed by the Northpine Studio team on a call.
- This site has no server: a discovery call request stays in the visitor's browser and
  **nothing is sent to you**. Visitors reach you through the ways to work and links on
  the page. Add a form backend before relying on the request form.
- The assistant runs in the visitor's browser on their own LLM key.

## Check it locally

With Node 22 or later, from a folder that holds `vendor-agentic-web` (the
agentify-website skill) and this site as `my-site`:

```shell
node vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs my-site --port 8080
node vendor-agentic-web/skills/agentify-website/scripts/build_network.mjs my-site/northpine.hocon --manifest my-site/agent-manifest.json --check
node --test "my-site/tests/*.test.mjs"
```

## Files

- `kit-profile.json`: the profile, the one file to edit. Generate the site again after a change.
- `index.html`, `styles.css`, `favicon.svg`, `script.js` (the profile and page rules),
  `site.js` (boots the assistant), `site-actions.js` (its three actions).
- `northpine.hocon`: the network's source. `northpine.network.json`, `agent-mcp.json`,
  `.well-known/`, `bridge/action-bridge.html` and `bridge/agent-manifest.json` are
  generated from it and `agent-manifest.json`.
- `bridge/`: what other agent sites get. `runtime/`: the browser runtime, unchanged
  from the agentify-website skill (Apache-2.0, see `runtime/LICENSE.txt`).
- `_headers`, `vercel.json`, `.nojekyll`: hosting settings. `tests/`: Node tests.
