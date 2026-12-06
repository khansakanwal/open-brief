# Brief Desk (source)

The client side of Open Brief: a static page where a client writes one project brief,
sees the public directory of freelancer sites (`directory.json`) and a comparison panel.
Plain HTML, CSS and one JavaScript module, with no build step, no frameworks and no
third-party scripts or fonts.

There is no server. The brief, and its optional budget, stay in page memory, and
refreshing the page clears them. This version cannot ask anyone by itself: the visitor
opens each freelancer's own page from the directory.

Serve the folder over HTTP (modules and the JSON import do not run from `file://`), for
example with the agentify-website skill's `scripts/serve_site.mjs`.

The agentified copy, whose assistant asks each freelancer's own agent network with the
visitor's consent, is in `../brief_desk/`.
