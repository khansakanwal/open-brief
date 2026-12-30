// Brief Desk's page: the visitor's brief, the public directory of freelancer sites and
// the comparison of their answers. The directory comes from directory.json, so the page
// holds no other freelancer data. There is no server: the brief, and its budget, stay in
// page memory, and refreshing the page clears them. The assistant (site-actions.js and
// site.js) uses the same page object, so the page and the assistant share one set of
// rules. The budget never leaves this module: the assistant only learns whether a
// recorded starting price is within it.
import DIRECTORY from "./directory.json" with { type: "json" };

/**
 * Runs the Brief Desk page.
 *
 * One instance, App.page, exists per page. Its operations check their whole input first,
 * refuse by returning {ok: false, reason, field} and change nothing then. Focus moves and
 * form resets stay in the page's own handlers, so the assistant never moves focus or
 * erases what the visitor typed. The static parts touch no page.
 */
export class App {
  /**
   * The public directory: each freelancer's name, network URL, one line and demo flag.
   */
  static DIRECTORY = DIRECTORY;

  /**
   * The verdicts a comparison row can show. The first three need a freelancer's answer.
   */
  static VERDICTS = ["Good fit", "Partial fit", "Not a fit", "Not asked", "Couldn't reach"];

  /**
   * The verdicts that only a freelancer's own answer can give.
   */
  static ANSWERED = ["Good fit", "Partial fit", "Not a fit"];

  /**
   * The limits the site checks, in characters, and the largest budget in US dollars.
   */
  static LIMITS = {
    descriptionMin: 20,
    descriptionMax: 1500,
    timeline: 120,
    budgetMax: 10000000,
    service: 120,
    price: 40,
    ways: 4,
    way: 160,
  };

  /**
   * What the page and the assistant say in place of a number that matches the budget.
   */
  static HIDDEN = "[number hidden: it matches your budget]";

  /**
   * A number as people write it: 800, 1,200, 1200.50, with an optional "k".
   */
  static NUMBER = /\d+(?:,\d{3})*(?:\.\d+)?(?:\s?k\b)?/gi;

  /**
   * The page object that the page, site-actions.js and site.js share. Set once below.
   */
  static page = null;

  /**
   * Called after the page's own form saves a brief. site.js sets it to start the
   * assistant; with no assistant it stays null and the page works on its own.
   */
  static onBriefSaved = null;

  /**
   * Find the page's elements and start with no brief and no answers.
   */
  constructor() {
    // The saved brief: {description, timeline, budgetUsd}, in page memory only.
    this.brief = null;
    // One comparison row per freelancer asked, in the order they were recorded.
    this.rows = [];
    // The latest answer text each freelancer's own agent gave for this brief.
    this.replies = new Map();
    // What each freelancer site says about itself, by network URL (see checkIdentity).
    this.identities = new Map();
    // Reads a public JSON file; tests replace it.
    this.fetchJson = App.fetchJson;
    this.form = document.querySelector("#brief-form");
    this.descriptionField = document.querySelector("#brief-description");
    this.timelineField = document.querySelector("#brief-timeline");
    this.budgetField = document.querySelector("#brief-budget");
    this.status = document.querySelector("#brief-status");
  }

  /**
   * The name to show next to a "Demo" tag: a demo entry's trailing " (demo)" is left out,
   * so the page does not say "Northpine Studio (demo) DEMO". Display only: the data, the
   * agent's tool labels and the consent card keep "(demo)".
   *
   * :param name: The freelancer's name as in the directory.
   * :param demo: Whether the entry is a demo, which shows the tag.
   * :return: The name to show.
   */
  static displayName(name, demo) {
    const text = String(name);
    return demo ? text.replace(/\s*\(demo\)\s*$/i, "") || text : text;
  }

  /**
   * Create an element with optional text and class. textContent keeps text as data.
   *
   * :param tag: The tag name.
   * :param text: The text, or undefined for none.
   * :param className: The class, or undefined for none.
   * :return: The new element.
   */
  static element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    if (className) {
      node.className = className;
    }
    return node;
  }

  /**
   * Where a freelancer site publishes who it is: its name, the profiles it lists and the
   * other sites its owner controls (written by the Open Brief Kit).
   */
  static IDENTITY_PATH = "/.well-known/open-brief-identity.json";

  /**
   * Limits for an identity file, which another site writes.
   */
  static IDENTITY_LIMITS = {bytes: 20000, links: 8, sites: 5, label: 40};

  /**
   * Check a freelancer site's identity once it has answered (the visitor already agreed to
   * contact that site). Tests of other parts turn this off.
   */
  static checkIdentityOnAnswer = true;

  /**
   * Read a public JSON file from another site: no cookies, no redirects, small files only.
   * Nothing about the visitor's brief is sent.
   *
   * :param url: The https address.
   * :return: The parsed JSON.
   * :raises Error: When the file cannot be read or is too large.
   */
  static async fetchJson(url) {
    const response = await fetch(url, {credentials: "omit", cache: "no-store", redirect: "error"});
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const text = await response.text();
    if (text.length > App.IDENTITY_LIMITS.bytes) {
      throw new Error("The file is too large.");
    }
    return JSON.parse(text);
  }

  /**
   * Whether a value is an https origin with nothing after it, such as "https://example.com".
   *
   * :param value: The value.
   * :return: True or false.
   */
  static isOrigin(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && url.origin === value;
    } catch {
      return false;
    }
  }

  /**
   * Keep only the parts of an identity file Brief Desk can show safely: https links with
   * short labels, and https origins. Everything else is dropped.
   *
   * :param data: The parsed file.
   * :return: {name, links, sameOwnerSites}, or null when it is not an identity file.
   */
  static readIdentity(data) {
    if (!data || typeof data !== "object" || data.version !== 1 || typeof data.name !== "string") {
      return null;
    }
    const links = [];
    for (const link of Array.isArray(data.links) ? data.links : []) {
      if (links.length >= App.IDENTITY_LIMITS.links || !link || typeof link.label !== "string") {
        continue;
      }
      try {
        const url = new URL(link.url);
        if (url.protocol === "https:") {
          links.push({label: link.label.trim().slice(0, App.IDENTITY_LIMITS.label), url: url.href});
        }
      } catch {
        // Not a web address: left out.
      }
    }
    const sites = (Array.isArray(data.sameOwnerSites) ? data.sameOwnerSites : [])
      .filter(App.isOrigin)
      .slice(0, App.IDENTITY_LIMITS.sites);
    return {name: data.name.trim().slice(0, 80), links: links, sameOwnerSites: sites};
  }

  /**
   * Build a refusal: nothing changed, and the reason says what to fix.
   *
   * :param reason: The message.
   * :param field: The input the message is about.
   * :return: The refusal.
   */
  static refusal(reason, field) {
    return {
      ok: false,
      reason: reason,
      field: field,
    };
  }

  /**
   * Copy plain data, so callers never get the live objects.
   *
   * :param value: JSON data.
   * :return: A deep copy.
   */
  static copy(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * Give the name of the partner tool the runtime makes for a network URL: its whole
   * path, with "_" between the parts.
   *
   * :param networkUrl: The freelancer's network URL.
   * :return: The tool name, such as "zelvoraq".
   */
  static toolName(networkUrl) {
    const path = new URL(networkUrl).pathname.replace(/^\/+|\/+$/g, "");
    return path.replace(/\//g, "_").replace(/[^A-Za-z0-9_-]/g, "_");
  }

  /**
   * Give the freelancer's own page: the folder that holds its agent network.
   *
   * :param networkUrl: The freelancer's network URL.
   * :return: The page address.
   */
  static pageUrl(networkUrl) {
    return new URL("./", networkUrl).href;
  }

  /**
   * List the directory's freelancers with their tool name and page.
   *
   * :return: A copy of each entry, with tool and page added.
   */
  static freelancers() {
    const list = [];
    for (const entry of App.DIRECTORY.freelancers) {
      list.push({
        name: entry.name,
        description: entry.description,
        networkUrl: entry.networkUrl,
        tool: App.toolName(entry.networkUrl),
        page: App.pageUrl(entry.networkUrl),
        demo: entry.demo === true,
      });
    }
    return list;
  }

  /**
   * Find a directory entry by its exact network URL.
   *
   * :param networkUrl: The network URL.
   * :return: The entry from freelancers(), or null when the directory has none.
   */
  static findFreelancer(networkUrl) {
    for (const entry of App.freelancers()) {
      if (entry.networkUrl === networkUrl) {
        return entry;
      }
    }
    return null;
  }

  /**
   * Read the value of each number in a text. "1,200" is 1200 and "1.2k" is 1200.
   *
   * :param text: Any text.
   * :return: The values, in order.
   */
  static numbersIn(text) {
    const values = [];
    for (const match of String(text || "").matchAll(App.NUMBER)) {
      const thousands = /k$/i.test(match[0]);
      const value = Number(match[0].replace(/k$/i, "").replace(/[,\s]/g, ""));
      if (Number.isFinite(value)) {
        values.push(thousands ? value * 1000 : value);
      }
    }
    return values;
  }

  /**
   * Tell whether a text has a number equal to an amount.
   *
   * :param text: Any text.
   * :param amount: The amount, or null for none.
   * :return: True when some number in the text has the same value.
   */
  static mentionsAmount(text, amount) {
    if (amount === null || amount === undefined) {
      return false;
    }
    return App.numbersIn(text).includes(amount);
  }

  /**
   * Replace each number that equals an amount with App.HIDDEN.
   *
   * :param text: Any text.
   * :param amount: The amount, or null for none.
   * :return: The text without that amount.
   */
  static hideAmount(text, amount) {
    if (amount === null || amount === undefined) {
      return text;
    }
    return String(text).replace(App.NUMBER, App.hideMatch.bind(null, amount));
  }

  /**
   * Hide one number when it equals the amount. hideAmount() uses it.
   *
   * :param amount: The amount.
   * :param match: The number as written.
   * :return: App.HIDDEN, or the number unchanged.
   */
  static hideMatch(amount, match) {
    return App.numbersIn(match).includes(amount) ? App.HIDDEN : match;
  }

  /**
   * Make text comparable: lower case, one kind of quote and dash, single spaces.
   *
   * :param text: Any text.
   * :return: The comparable text.
   */
  static comparable(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[‘’‛′]/g, "'")
      .replace(/[“”‟″]/g, '"')
      .replace(/[‐-―−]/g, "-")
      .replace(/[*_`]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Read a price in US dollars as a freelancer wrote it, such as "$1,799" or "499 USD".
   *
   * :param text: The price text.
   * :return: The amount, or null when the text is not one price in dollars.
   */
  static parsePrice(text) {
    const value = String(text || "").trim();
    const amount = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?";
    const match = new RegExp(`^(?:US\\s?)?\\$\\s?(${amount})$|^(${amount})\\s?USD$`, "i").exec(value);
    if (!match) {
      return null;
    }
    return Number((match[1] || match[2]).replace(/,/g, ""));
  }

  /**
   * Check a brief without keeping it. The page's form uses this one check.
   *
   * :param details: description, timeline (optional) and budget (optional, US dollars,
   *   as a number or as the form's text).
   * :return: A refusal, or {ok: true} with the trimmed values and budgetUsd (or null).
   */
  static checkBrief(details) {
    const limits = App.LIMITS;
    const description = String(details.description || "").trim().replace(/\s+/g, " ");
    if (description.length < limits.descriptionMin) {
      return App.refusal(`Please describe your project in at least ${limits.descriptionMin} characters.`, "description");
    }
    if (description.length > limits.descriptionMax) {
      return App.refusal(`Please keep the description to ${limits.descriptionMax} characters.`, "description");
    }
    const timeline = String(details.timeline || "").trim().replace(/\s+/g, " ");
    if (timeline.length > limits.timeline) {
      return App.refusal(`Please keep the timeline to ${limits.timeline} characters.`, "timeline");
    }
    const rawBudget = String(details.budget ?? "").trim().replace(/^\$\s?/, "").replace(/,/g, "");
    let budgetUsd = null;
    if (rawBudget) {
      if (!/^\d+(?:\.\d{1,2})?$/.test(rawBudget)) {
        return App.refusal("Please enter the budget as a number of US dollars, such as 800.", "budget");
      }
      budgetUsd = Number(rawBudget);
      if (budgetUsd < 1 || budgetUsd > limits.budgetMax) {
        return App.refusal(`Please enter a budget from 1 to ${limits.budgetMax.toLocaleString("en-US")} US dollars.`, "budget");
      }
    }
    return {
      ok: true,
      description: description,
      timeline: timeline,
      budgetUsd: budgetUsd,
    };
  }

  /**
   * Render the page and connect the form.
   */
  start() {
    document.querySelector("#network-url").textContent = new URL("brief_desk", import.meta.url).href;
    this.renderDirectory();
    this.renderComparison();
    this.form.addEventListener("input", App.clearMessage);
    this.form.addEventListener("submit", this.onSubmit.bind(this));
    document.querySelector("#clear-comparison").addEventListener("click", this.onClear.bind(this));
    const example = document.querySelector("#example-brief");
    if (example) {
      example.addEventListener("click", this.onExample.bind(this));
    }
  }

  /**
   * The sample brief behind "Try an example brief", so a first-time visitor (or a judge)
   * sees the whole flow with one click. The budget is a sample too; it stays on the page.
   */
  static EXAMPLE = {
    description: "A WhatsApp assistant that answers appointment questions for our dental clinic and books visits after hours.",
    timeline: "within 6 weeks",
    budget: "800",
  };

  /**
   * Fill in the sample brief and send it, as if the visitor had typed it.
   */
  onExample() {
    this.descriptionField.value = App.EXAMPLE.description;
    this.timelineField.value = App.EXAMPLE.timeline;
    this.budgetField.value = App.EXAMPLE.budget;
    for (const field of [this.descriptionField, this.timelineField, this.budgetField]) {
      field.setCustomValidity("");
    }
    this.form.requestSubmit();
  }

  /**
   * The budget of the saved brief.
   *
   * :return: The budget in US dollars, or null when there is none.
   */
  budget() {
    return this.brief ? this.brief.budgetUsd : null;
  }

  /**
   * Tell whether a text holds the budget figure. site.js refuses to send such a text to
   * a freelancer's site or to the model.
   *
   * :param text: Any text, such as a request to a partner or its arguments as JSON.
   * :return: True when the brief has a budget and the text has a number equal to it.
   */
  budgetLeak(text) {
    return App.mentionsAmount(text, this.budget());
  }

  /**
   * Remove the budget figure from a text, such as a chat message the visitor typed.
   *
   * :param text: Any text.
   * :return: The text with every number equal to the budget hidden.
   */
  hideBudget(text) {
    return App.hideAmount(text, this.budget());
  }

  /**
   * Give the comparison rows as the assistant sees them: no budget, and no budget fit.
   *
   * :return: A copy of each row without startingPriceUsd.
   */
  comparisonView() {
    const rows = [];
    for (const row of this.rows) {
      rows.push({
        freelancer: row.freelancer,
        networkUrl: row.networkUrl,
        page: row.page,
        demo: row.demo,
        verdict: row.verdict,
        service: row.service,
        startingPrice: row.startingPrice,
        waysToWork: row.waysToWork,
      });
    }
    return App.copy(rows);
  }

  /**
   * Describe the brief, the directory and the comparison for the assistant. The budget
   * is left out: the result says only whether one was given. A number in the text that
   * equals the budget is hidden.
   *
   * :return: The brief as plain JSON data.
   */
  getBrief() {
    const view = {
      ok: true,
      hasBrief: this.brief !== null,
      brief: null,
      directory: App.freelancers(),
      comparison: this.comparisonView(),
      note: "Final scope and price come from each freelancer. Open Brief does not handle payments: deals happen directly with each freelancer or on a platform they choose.",
    };
    if (this.brief) {
      view.brief = {
        description: this.hideBudget(this.brief.description),
        timeline: this.brief.timeline ? this.hideBudget(this.brief.timeline) : "not given",
        budgetGiven: this.brief.budgetUsd !== null,
        budgetNote: "The budget stays on this page. Never ask for it or guess it.",
      };
    } else {
      view.notice = "The visitor has not saved a brief yet. Ask them to fill in the brief form on this page and select Ask the freelancers.";
    }
    return App.copy(view);
  }

  /**
   * Keep a brief in page memory. A new brief starts a new comparison: earlier answers
   * were about another brief.
   *
   * :param details: The same details as checkBrief().
   * :return: {ok: true} with whether a number in the text matched the budget, or a
   *   refusal from checkBrief().
   */
  saveBrief(details) {
    const check = App.checkBrief(details);
    if (!check.ok) {
      return check;
    }
    this.brief = {
      description: check.description,
      timeline: check.timeline,
      budgetUsd: check.budgetUsd,
    };
    this.rows = [];
    this.replies.clear();
    const hidden = App.mentionsAmount(`${check.description} ${check.timeline}`, check.budgetUsd);
    this.status.textContent = hidden
      ? "Brief saved. Your description mentions the same number as your budget, so that number is hidden from everyone else too."
      : "Brief saved.";
    this.renderComparison();
    return {
      ok: true,
      budgetGiven: check.budgetUsd !== null,
      hidBudgetFigure: hidden,
    };
  }

  /**
   * Compare a starting price with the visitor's budget. Only a price from a recorded
   * answer is checked, so the budget cannot be found by trying many prices.
   *
   * :param priceUsd: A freelancer's listed starting price in US dollars.
   * :return: {ok: true, result} with "within budget", "above budget" or "no budget
   *   given", or a refusal. Never the budget itself.
   */
  checkBudget(priceUsd) {
    if (!this.brief) {
      return App.refusal("There is no saved brief yet. Ask the visitor to save the brief form on this page.", "brief");
    }
    if (typeof priceUsd !== "number" || !Number.isFinite(priceUsd) || priceUsd < 0) {
      return App.refusal("Give the starting price as a number of US dollars.", "starting_price_usd");
    }
    if (this.budget() === null) {
      return {
        ok: true,
        result: "no budget given",
      };
    }
    let recorded = false;
    for (const row of this.rows) {
      if (row.startingPriceUsd === priceUsd) {
        recorded = true;
      }
    }
    if (!recorded) {
      return App.refusal("Check only a starting price that a freelancer gave: record its answer first, with that price.", "starting_price_usd");
    }
    return {
      ok: true,
      result: priceUsd <= this.budget() ? "within budget" : "above budget",
    };
  }

  /**
   * Keep the latest answer a freelancer's own agent gave for this brief.
   *
   * :param networkUrl: The freelancer's network URL from the directory.
   * :param text: The answer's text.
   * :return: True when the URL is in the directory and the answer was kept.
   */
  noteReply(networkUrl, text) {
    if (!this.brief || !App.findFreelancer(networkUrl) || !String(text || "").trim()) {
      return false;
    }
    this.replies.set(networkUrl, String(text));
    return true;
  }

  /**
   * Record one freelancer's answer as a comparison row, replacing an earlier row for the
   * same freelancer. A verdict that needs an answer is kept only when that freelancer's
   * own answer for this brief contains it, and so does every other value.
   *
   * :param args: networkUrl, verdict, and for an answered verdict optional service,
   *   startingPrice (as written, such as "$499") and waysToWork (a list).
   * :return: {ok: true, row}, or a refusal.
   */
  recordAnswer(args) {
    const limits = App.LIMITS;
    if (!this.brief) {
      return App.refusal("There is no saved brief yet. Ask the visitor to save the brief form on this page.", "brief");
    }
    const freelancer = App.findFreelancer(args.networkUrl);
    if (!freelancer) {
      return App.refusal("That network URL is not in this page's directory.", "networkUrl");
    }
    if (!App.VERDICTS.includes(args.verdict)) {
      return App.refusal(`The verdict must be one of: ${App.VERDICTS.join(", ")}.`, "verdict");
    }
    const service = String(args.service || "").trim();
    const startingPrice = String(args.startingPrice || "").trim();
    const ways = [];
    for (const way of args.waysToWork || []) {
      if (String(way).trim()) {
        ways.push(String(way).trim());
      }
    }
    if (service.length > limits.service) {
      return App.refusal(`Keep the service to ${limits.service} characters.`, "service");
    }
    if (startingPrice.length > limits.price) {
      return App.refusal(`Keep the starting price to ${limits.price} characters.`, "startingPrice");
    }
    if (ways.length > limits.ways) {
      return App.refusal(`Give at most ${limits.ways} ways to work.`, "waysToWork");
    }
    for (const way of ways) {
      if (way.length > limits.way) {
        return App.refusal(`Keep each way to work to ${limits.way} characters.`, "waysToWork");
      }
    }
    const reply = this.replies.get(freelancer.networkUrl) || "";
    let priceUsd = null;
    if (App.ANSWERED.includes(args.verdict)) {
      const refused = App.checkGrounding(freelancer, reply, args.verdict, service, startingPrice, ways);
      if (refused) {
        return refused;
      }
      priceUsd = startingPrice ? App.parsePrice(startingPrice) : null;
    } else {
      if (service || startingPrice || ways.length) {
        return App.refusal(`A "${args.verdict}" row has no service, price or ways to work. Leave them out.`, "verdict");
      }
      if (reply) {
        return App.refusal(`${freelancer.name} did answer this brief. Record its own verdict from that answer.`, "verdict");
      }
    }
    const row = {
      freelancer: freelancer.name,
      networkUrl: freelancer.networkUrl,
      page: freelancer.page,
      demo: freelancer.demo,
      verdict: args.verdict,
      service: service || null,
      startingPrice: startingPrice || null,
      startingPriceUsd: priceUsd,
      waysToWork: ways,
    };
    const kept = [];
    for (const old of this.rows) {
      if (old.networkUrl !== row.networkUrl) {
        kept.push(old);
      }
    }
    kept.push(row);
    this.rows = kept;
    this.renderComparison();
    if (App.checkIdentityOnAnswer && App.ANSWERED.includes(row.verdict)) {
      this.checkIdentity(row.networkUrl);
    }
    return {
      ok: true,
      row: App.copy(row),
    };
  }

  /**
   * Check that a freelancer's answer contains the verdict and every value recorded from it.
   *
   * :param freelancer: The directory entry.
   * :param reply: The freelancer's answer text, or "" when none arrived.
   * :param verdict: The verdict.
   * :param service: The service, or "".
   * :param startingPrice: The starting price as written, or "".
   * :param ways: The ways to work.
   * :return: A refusal, or null when everything is in the answer.
   */
  static checkGrounding(freelancer, reply, verdict, service, startingPrice, ways) {
    if (!reply) {
      return App.refusal(`No answer from ${freelancer.name} has arrived for this brief. Record "Not asked" if the visitor declined, or "Couldn't reach" otherwise.`, "verdict");
    }
    const answer = App.comparable(reply);
    if (!answer.includes(App.comparable(verdict))) {
      return App.refusal(`${freelancer.name}'s answer does not say "${verdict}". Record the verdict it gave, in its words.`, "verdict");
    }
    if (service && !answer.includes(App.comparable(service))) {
      return App.refusal(`${freelancer.name}'s answer does not contain the service "${service}". Copy it exactly from the answer.`, "service");
    }
    if (startingPrice) {
      if (App.parsePrice(startingPrice) === null) {
        return App.refusal("Give the starting price as the freelancer wrote it in US dollars, such as $499.", "startingPrice");
      }
      if (!answer.includes(App.comparable(startingPrice))) {
        return App.refusal(`${freelancer.name}'s answer does not contain the price "${startingPrice}". Copy it exactly from the answer.`, "startingPrice");
      }
    }
    for (const way of ways) {
      if (!answer.includes(App.comparable(way))) {
        return App.refusal(`${freelancer.name}'s answer does not contain the way to work "${way}". Copy it exactly from the answer.`, "waysToWork");
      }
    }
    return null;
  }

  /**
   * Remove every comparison row. The brief stays.
   *
   * :return: {ok: true} with how many rows were removed.
   */
  clearComparison() {
    const removed = this.rows.length;
    this.rows = [];
    this.renderComparison();
    return {
      ok: true,
      removed: removed,
      comparison: [],
    };
  }

  /**
   * Say how a starting price compares with the budget, for the page only.
   *
   * :param row: A comparison row.
   * :return: The words for the row's budget cell.
   */
  budgetWords(row) {
    if (row.startingPriceUsd === null) {
      return "—";
    }
    if (this.budget() === null) {
      return "No budget given";
    }
    return row.startingPriceUsd <= this.budget() ? "Within your budget" : "Above your budget";
  }

  /**
   * Check who a freelancer site says it is, once per site, and show the result.
   *
   * The page's own code does this, not the assistant. It reads the identity file from the
   * site's own origin, then asks each other site it names whether that site names it back
   * (a two-way link). Profiles elsewhere, such as Fiverr, are only listed:
   * Brief Desk cannot check them.
   *
   * :param networkUrl: The freelancer's network URL from the directory.
   * :return: The result: {state: "ok", origin, host, name, links, sites} or {state: "none", host}.
   */
  async checkIdentity(networkUrl) {
    const known = this.identities.get(networkUrl);
    if (known) {
      return known.done;
    }
    const origin = new URL(networkUrl).origin;
    const host = new URL(networkUrl).host;
    const entry = {state: "checking", host: host};
    entry.done = (async () => {
      let identity = null;
      try {
        identity = App.readIdentity(await this.fetchJson(`${origin}${App.IDENTITY_PATH}`));
      } catch {
        identity = null;
      }
      if (!identity) {
        return {state: "none", host: host};
      }
      const sites = [];
      for (const site of identity.sameOwnerSites) {
        let confirmed = false;
        try {
          const other = App.readIdentity(await this.fetchJson(`${site}${App.IDENTITY_PATH}`));
          confirmed = Boolean(other && other.sameOwnerSites.includes(origin));
        } catch {
          confirmed = false;
        }
        sites.push({origin: site, host: new URL(site).host, confirmed: confirmed});
      }
      return {state: "ok", origin: origin, host: host, name: identity.name, links: identity.links, sites: sites};
    })();
    this.identities.set(networkUrl, entry);
    this.renderDirectory();
    this.renderComparison();
    const result = await entry.done;
    Object.assign(entry, result);
    this.renderDirectory();
    this.renderComparison();
    return result;
  }

  /**
   * Show what Brief Desk found about a freelancer site.
   *
   * :param networkUrl: The freelancer's network URL.
   * :param short: True for the one-line form used in the comparison table.
   * :return: The element, or null before any check.
   */
  identityView(networkUrl, short) {
    const identity = this.identities.get(networkUrl);
    if (!identity) {
      return null;
    }
    const box = App.element("div", undefined, short ? "identity identity-short" : "identity");
    if (identity.state === "checking") {
      box.append(App.element("span", `Checking ${identity.host}…`));
      return box;
    }
    const domain = App.element("p", undefined, "identity-domain");
    domain.append("Answers from ", App.element("strong", identity.host), ", its own site");
    box.append(domain);
    if (identity.state !== "ok") {
      box.append(App.element("p", "This site publishes no identity file.", "identity-note"));
      return box;
    }
    for (const site of identity.sites) {
      box.append(site.confirmed
        ? App.element("p", `✓ Confirmed by ${site.host}, which lists this site back`, "identity-confirmed")
        : App.element("p", `Names ${site.host}, which does not confirm it`, "identity-note"));
    }
    if (short) {
      return box;
    }
    if (identity.links.length) {
      const list = App.element("p", "Profiles it lists: ", "identity-links");
      identity.links.forEach((link, index) => {
        const anchor = App.element("a", link.label);
        anchor.href = link.url;
        anchor.rel = "noopener noreferrer nofollow";
        list.append(index ? ", " : "", anchor);
      });
      box.append(list, App.element("p", "Brief Desk did not check these other sites.", "identity-note"));
    }
    return box;
  }

  /**
   * List the directory's freelancers, each with its own page and network URL.
   */
  renderDirectory() {
    const items = [];
    for (const entry of App.freelancers()) {
      const item = App.element("li", undefined, "freelancer");
      const heading = App.element("h3", App.displayName(entry.name, entry.demo));
      if (entry.demo) {
        heading.append(" ", App.element("span", "Demo", "badge"));
      }
      const link = App.element("a", `Visit ${App.displayName(entry.name, entry.demo)}'s own page`);
      link.href = entry.page;
      link.rel = "noopener";
      const network = App.element("p", undefined, "network");
      network.append("Agent network: ", App.element("code", entry.networkUrl));
      item.append(heading, App.element("p", entry.description), network);
      const identity = this.identityView(entry.networkUrl, false);
      if (identity) {
        item.append(identity);
      } else {
        const check = App.element("button", "Check who runs this site", "button button-ghost identity-check");
        check.type = "button";
        check.addEventListener("click", () => this.checkIdentity(entry.networkUrl));
        item.append(check);
      }
      item.append(link);
      items.push(item);
    }
    document.querySelector("#directory-list").replaceChildren(...items);
    document.querySelector("#directory-count").textContent = items.length === 1
      ? "1 freelancer site"
      : `${items.length} freelancer sites`;
  }

  /**
   * Show one row per freelancer asked, or the empty state.
   */
  renderComparison() {
    const rows = [];
    // Best fit first: Good fit, then Partial fit, Not a fit, Not asked, Couldn't reach.
    // The sort is stable, so rows with the same verdict keep the order they were asked in.
    const rank = (row) => App.VERDICTS.indexOf(row.verdict);
    for (const row of [...this.rows].sort((a, b) => rank(a) - rank(b))) {
      const line = App.element("tr");
      const name = App.element("th");
      name.setAttribute("scope", "row");
      name.textContent = App.displayName(row.freelancer, row.demo);
      if (row.demo) {
        name.append(" ", App.element("span", "Demo", "badge"));
      }
      const identity = this.identityView(row.networkUrl, true);
      if (identity) {
        name.append(identity);
      }
      const verdict = App.element("td");
      verdict.setAttribute("data-label", "Verdict");
      verdict.append(App.element("span", row.verdict, `verdict verdict-${App.verdictClass(row.verdict)}`));
      const link = App.element("a", "Open their page");
      link.href = row.page;
      link.rel = "noopener";
      const page = App.element("td");
      page.setAttribute("data-label", "Their page");
      page.append(link);
      line.append(
        name,
        verdict,
        App.cell("Matching service", row.service || "—"),
        App.cell("Listed starting price", row.startingPrice || "—"),
        App.cell("Your budget", this.budgetWords(row)),
        App.cell("Ways to work", row.waysToWork.length ? row.waysToWork.join("; ") : "—"),
        page,
      );
      rows.push(line);
    }
    document.querySelector("#comparison-rows").replaceChildren(...rows);
    document.querySelector("#comparison-table").hidden = rows.length === 0;
    document.querySelector("#comparison-empty").hidden = rows.length > 0;
    document.querySelector("#clear-comparison").disabled = rows.length === 0;
  }

  /**
   * Make one table cell with a label for the stacked phone layout.
   *
   * :param label: The column's name.
   * :param text: The cell's text.
   * :return: The cell.
   */
  static cell(label, text) {
    const cell = App.element("td", text);
    cell.setAttribute("data-label", label);
    return cell;
  }

  /**
   * Give the class name part for a verdict.
   *
   * :param verdict: One of App.VERDICTS.
   * :return: Such as "good" or "unreachable".
   */
  static verdictClass(verdict) {
    const names = {
      "Good fit": "good",
      "Partial fit": "partial",
      "Not a fit": "no",
      "Not asked": "not-asked",
      "Couldn't reach": "unreachable",
    };
    return names[verdict];
  }

  /**
   * Find the form field a refusal is about.
   *
   * :param field: The refusal's field name.
   * :return: The form field.
   */
  formField(field) {
    const fields = {
      description: this.descriptionField,
      timeline: this.timelineField,
      budget: this.budgetField,
    };
    return fields[field] || this.descriptionField;
  }

  /**
   * Handle the brief form: keep the brief, or show the site's message on its field.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const result = this.saveBrief({
      description: this.descriptionField.value,
      timeline: this.timelineField.value,
      budget: this.budgetField.value,
    });
    if (!result.ok) {
      this.formField(result.field).setCustomValidity(result.reason);
      this.form.reportValidity();
      return;
    }
    if (typeof App.onBriefSaved === "function") {
      App.onBriefSaved();
    } else {
      this.status.focus();
    }
  }

  /**
   * Handle the page's Clear button.
   */
  onClear() {
    this.clearComparison();
    this.status.textContent = "Comparison cleared. Your brief is still saved.";
  }

  /**
   * Clear a field's message as soon as the visitor edits it.
   *
   * :param event: The input event.
   */
  static clearMessage(event) {
    event.target.setCustomValidity("");
  }
}

// Start only on the site's page.
if (typeof document !== "undefined" && document.querySelector("#brief-form")) {
  App.page = new App();
  App.page.start();
}
