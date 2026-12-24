// Serve the hosted Open Brief sites at their real public addresses inside headless
// Chromium, without the internet: each https origin is mapped to a local server for its
// folder, and every response gets exactly the headers that folder's vercel.json sets on
// the live site (the local server's own CORS and CSP headers are dropped first). So the
// end-to-end checks run the production configuration: the https network URLs, each
// site's allowed callers and peers, the pages' Content-Security-Policy and the public
// files' CORS headers.
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * The public addresses of the hosted sites (README.md, "Live demo").
 */
export const ORIGINS = {
  zelvoraq: "https://agent.zelvoraq.com",
  northpine: "https://northpine-studio-demo.vercel.app",
  kalam: "https://kalam-copy-demo.vercel.app",
  brief_desk: "https://openbrief-desk.vercel.app",
  zelvoraq_main: "https://www.zelvoraq.com",
  kit: "https://openbrief-kit.vercel.app",
};

/**
 * Maps public origins to local servers and applies each site's vercel.json headers.
 */
export class ProductionRoutes {
  /**
   * Headers the local static server adds that the live host does not send, or that
   * vercel.json decides instead. They are removed before vercel.json's are added.
   */
  static DROPPED = ["access-control-allow-origin", "content-security-policy", "cache-control", "content-length"];

  /**
   * :param root: The repository root.
   * :param sites: A list of {origin, port, folder}, where folder is null for a service
   *   that is not a site (such as the stand-in model), whose own headers are kept, or
   *   {origin, files} for a stand-in site that serves only the given files by path.
   */
  constructor(root, sites) {
    this.root = root;
    this.sites = new Map(sites.map((site) => [site.origin, site]));
    this.rules = new Map();
    this.blocked = [];
    this.violations = [];
  }

  /**
   * Read each site's vercel.json header rules.
   */
  async load() {
    for (const site of this.sites.values()) {
      if (site.folder) {
        const config = JSON.parse(await readFile(path.join(this.root, site.folder, "vercel.json"), "utf8"));
        this.rules.set(site.origin, config.headers || []);
      }
    }
  }

  /**
   * The headers vercel.json sets for one path. Every rule here is an exact path.
   *
   * :param origin: The site's origin.
   * :param pathname: The request path.
   * :return: The headers, as an object with lowercase names.
   */
  headersFor(origin, pathname) {
    const headers = {};
    for (const rule of this.rules.get(origin) || []) {
      if (rule.source === pathname) {
        for (const header of rule.headers) {
          headers[header.key.toLowerCase()] = header.value;
        }
      }
    }
    return headers;
  }

  /**
   * Route every request of a browser context: mapped origins go to their local server,
   * anything else is blocked and recorded. Also records each page's CSP violations.
   *
   * :param context: The browser context.
   */
  async attach(context) {
    await context.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (event) => {
        const seen = (window.top && window.top.__cspViolations) || (window.__cspViolations = window.__cspViolations || []);
        seen.push(`${location.origin} ${event.violatedDirective} ${event.blockedURI}`);
      });
    });
    context.on("console", (message) => {
      if (/Content Security Policy|Refused to/.test(message.text())) {
        this.violations.push(message.text());
      }
    });
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      const site = this.sites.get(url.origin);
      if (!site) {
        this.blocked.push(url.href);
        await route.abort();
        return;
      }
      if (site.files) {
        // A stand-in for a public site that is not in this repository: fixed files only.
        const body = site.files[url.pathname];
        await route.fulfill(body === undefined
          ? {status: 404, body: "Not found"}
          : {status: 200, body: body, headers: {"content-type": "application/json", "access-control-allow-origin": "*"}});
        return;
      }
      const local = `http://127.0.0.1:${site.port}${url.pathname}${url.search}`;
      const response = await route.fetch({url: local});
      let headers = response.headers();
      if (site.folder) {
        headers = Object.fromEntries(Object.entries(headers).filter(([name]) => !ProductionRoutes.DROPPED.includes(name.toLowerCase())));
        Object.assign(headers, this.headersFor(url.origin, url.pathname));
      }
      await route.fulfill({response: response, headers: headers});
    });
  }
}

/**
 * The identity file www.zelvoraq.com publishes (the ZELVORAQ website repository): it names
 * agent.zelvoraq.com back, so Brief Desk can confirm the two sites have one owner.
 */
export const ZELVORAQ_MAIN_IDENTITY = {
  origin: ORIGINS.zelvoraq_main,
  files: {
    "/.well-known/open-brief-identity.json": JSON.stringify({version: 1, name: "ZELVORAQ", demo: false, links: [], sameOwnerSites: [ORIGINS.zelvoraq]}),
  },
};
