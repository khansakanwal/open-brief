# ZELVORAQ website (source)

A small static site for ZELVORAQ: services with tier prices, how we work, what is not
included, and a discovery call request form. Plain HTML, CSS and one JavaScript module,
with no build step, no frameworks and no third-party scripts or fonts.

All page content comes from `App.AGENCY` in `script.js`. There is no server: a discovery
call request stays in page memory, and refreshing the page clears it. Nothing is sent.

Serve the folder over HTTP (modules do not run from `file://`), for example with the
agentify-website skill's `scripts/serve_site.mjs`.

The agentified copy, with the assistant and the public agent network, is in
`../zelvoraq/`.
