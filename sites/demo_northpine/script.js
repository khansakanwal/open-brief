// This front door's page: services with tier prices, how the work runs, what is not
// included, what is not offered at all, the ways to work and the discovery call request
// form. All page content comes from App.PROFILE, so the page, the assistant
// (site-actions.js and site.js) and the action bridge (bridge/) share one set of facts
// and one set of rules. There is no server: a request stays in page memory.
//
// Made with the Open Brief Kit. App.PROFILE is the kit's profile with its defaults
// filled in (kit-profile.json holds the profile as written). To change any fact, edit
// kit-profile.json and generate the site again.

/**
 * Runs the page and keeps discovery call requests in page memory.
 *
 * One instance, App.page, exists per page. Its operations check their whole input first,
 * refuse by returning {ok: false, reason, field} and change nothing then. Focus moves and
 * form resets stay in the page's own handlers, so the assistant never moves focus or
 * erases what the visitor typed. The static parts touch no page, so the bridge can use them.
 */
export class App {
  /**
   * Everything the page says. The page renders it and the assistant reads it.
   */
  static PROFILE = {
    "name": "Northpine Studio",
    "networkName": "northpine",
    "team": "the Northpine Studio team",
    "demo": true,
    "tagline": "Logos and brand identity for small businesses, built to last.",
    "about": "Northpine Studio is a fictional demo profile made with the Open Brief Kit. It shows how a logo and brand identity designer could present their work to clients and to other sites' AI assistants. It does only logo and brand identity design.",
    "services": [
      {
        "id": "logo-design",
        "name": "Logo Design",
        "summary": "A custom logo for a new or growing business, delivered as print and web files.",
        "flagship": true,
        "examples": [],
        "keywords": [
          "logo*",
          "logotype",
          "wordmark",
          "brand mark",
          "emblem"
        ],
        "tiers": [
          {
            "name": "Essential",
            "price_usd": 250,
            "includes": [
              "2 logo concepts",
              "2 revision rounds",
              "Web and print files"
            ]
          },
          {
            "name": "Signature",
            "price_usd": 450,
            "includes": [
              "4 logo concepts",
              "3 revision rounds",
              "Web and print files",
              "Black and white versions"
            ]
          }
        ]
      },
      {
        "id": "brand-identity",
        "name": "Brand Identity",
        "summary": "A visual identity around your logo: colours, type and simple usage rules.",
        "flagship": false,
        "examples": [],
        "keywords": [
          "brand identity",
          "branding",
          "visual identity",
          "brand guide*",
          "style guide*",
          "colour palette",
          "color palette",
          "rebrand*"
        ],
        "tiers": [
          {
            "name": "Starter Kit",
            "price_usd": 700,
            "includes": [
              "Logo from the Signature tier",
              "Colour palette",
              "Type pairing",
              "One-page brand guide"
            ]
          },
          {
            "name": "Full Identity",
            "price_usd": 1200,
            "includes": [
              "Logo from the Signature tier",
              "Colour palette",
              "Type pairing",
              "Brand guide",
              "Business card and social media templates"
            ]
          }
        ]
      }
    ],
    "notIncluded": [
      "Printing costs",
      "Font licences for paid typefaces",
      "Trademark searches or registration"
    ],
    "cannotDo": [
      "Software, apps or websites",
      "Chatbots, AI agents or automation",
      "Copywriting or SEO",
      "Video, animation or photography"
    ],
    "waysToWork": [
      {
        "label": "Direct agreement with the Northpine Studio team",
        "appliesTo": [
          "logo-design",
          "brand-identity"
        ],
        "note": "Request a discovery call on this page."
      }
    ],
    "links": [],
    "howWeWork": [
      "Final scope, price and timeline are confirmed by the Northpine Studio team after a short discovery call."
    ],
    "goodToKnow": [
      "Pricing questions beyond the listed tiers are answered by the Northpine Studio team directly, for example on the discovery call.",
      "Delivery timelines are confirmed with you on the discovery call.",
      "Nothing on this page is a final quote or a promised result."
    ],
    "scaleKeywords": [],
    "notListedKeywords": [
      "software",
      "app",
      "apps",
      "website*",
      "web site*",
      "chatbot*",
      "bot",
      "ai agent*",
      "agent",
      "assistant",
      "automat*",
      "whatsapp",
      "booking*",
      "copywrit*",
      "seo",
      "blog*",
      "video*",
      "animation*",
      "photograph*"
    ],
    "priceChangeKeywords": [
      "discount*",
      "% off",
      "percent off",
      "cheaper",
      "lower price*",
      "lower the price",
      "negotiat*",
      "coupon*",
      "promo code*",
      "best price"
    ],
    "theme": {
      "primary": "#2f5d50",
      "accent": "#2f5d50",
      "background": "#f7f5f0",
      "mode": "light"
    },
    "allowedWriteCallers": [
      "https://openbrief-desk.vercel.app"
    ],
    "freeModelRouter": "https://openbrief-desk.vercel.app/api/v1",
    "sampleQueries": [
      "What does Northpine Studio offer, and what are the listed prices?",
      "Can you help with logo design?",
      "Do you also do this: software, apps or websites?",
      "Can you give me 30% off?",
      "I'd like to request a discovery call."
    ]
  };

  /**
   * The demo banner's words, shown on the page and at the start of agent answers.
   */
  static DEMO_NOTE = "Demo profile — not a real business. Prices are illustrative.";

  /**
   * An amount of money or the word "budget".
   */
  static BUDGET = /[$€£]\s?\d|\d[\d,.]*\s?(?:k\b|usd|eur|gbp|dollars?|euros?|pounds?)|\bbudget/i;

  /**
   * An email address: something, one @, a domain with a dot, and no spaces.
   */
  static EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /**
   * A phone number as people type it: digits, spaces, dashes, dots, brackets and a leading +.
   */
  static PHONE = /^\+?[\d\s().-]+$/;

  /**
   * The limits the site checks, in characters (the WhatsApp number in digits too).
   */
  static LIMITS = {
    name: 80,
    email: 120,
    summaryMin: 10,
    summaryMax: 600,
    whatsapp: 20,
    whatsappDigitsMin: 7,
    whatsappDigitsMax: 15,
  };

  /**
   * The ways the visitor can be contacted, with the page's labels.
   */
  static CONTACTS = {
    email: "Email",
    whatsapp: "WhatsApp",
  };

  /**
   * The page object that the page, site-actions.js and site.js share. Set once below.
   */
  static page = null;

  /**
   * Find the page's elements and start with no requests.
   */
  constructor() {
    // Requests made on this page, in page memory only. Refreshing the page clears them.
    this.requests = [];
    this.form = document.querySelector("#discovery-form");
    this.nameField = document.querySelector("#visitor-name");
    this.emailField = document.querySelector("#visitor-email");
    this.summaryField = document.querySelector("#project-summary");
    this.contactField = document.querySelector("#preferred-contact");
    this.whatsappField = document.querySelector("#whatsapp-number");
    this.confirmation = document.querySelector("#request-confirmation");
  }

  /**
   * Give an address next to this script, such as the page's "#discovery" section.
   * In the kit's preview the script is a blob: with no folder, so the document's base
   * address is used instead.
   *
   * :param path: The relative path.
   * :return: The absolute address.
   */
  static siteUrl(path) {
    for (const base of [import.meta.url, globalThis.document?.baseURI]) {
      try {
        return new URL(path, base).href;
      } catch {
        // A blob: script has no folder; try the next base.
      }
    }
    return path;
  }

  /**
   * Format whole US dollars, such as "$1,799".
   *
   * :param amount: Whole dollars.
   * :return: The text.
   */
  static usd(amount) {
    return `$${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
  }

  /**
   * The line under "Services": listed prices, with final scope and price on a call.
   *
   * :return: The text.
   */
  static priceNote() {
    return `Listed tier prices in US dollars. Final scope and price are confirmed by ${App.PROFILE.team} after a short discovery call.`;
  }

  /**
   * The note under a service whose tiers list no inclusions.
   *
   * :return: The text.
   */
  static tierScopeNote() {
    return `What each tier covers for this service is confirmed with ${App.PROFILE.team} on the discovery call.`;
  }

  /**
   * Where a discovery call request goes: nowhere yet, since the site has no server.
   *
   * :return: The text.
   */
  static discoveryNote() {
    return `This site has no server: it keeps your request in this browser only. Nothing is emailed or sent to ${App.PROFILE.team} yet.`;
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
   * Build a refusal: nothing changed, and the reason says what to fix.
   *
   * :param reason: The message for the visitor.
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
   * Tell whether a way to work covers every listed service.
   *
   * :param way: A way from App.PROFILE.waysToWork.
   * :return: True when it applies to all services.
   */
  static coversAll(way) {
    return App.PROFILE.services.every((service) => way.appliesTo.includes(service.id));
  }

  /**
   * List the ways to work in the profile's order. A way with a link is a third-party
   * platform: its own prices are set there, so the site never quotes them.
   *
   * :return: The ways to work, each with name, how and the services it applies to, and
   *   for a platform its link and note.
   */
  static waysToWork() {
    const ways = [];
    for (const way of App.PROFILE.waysToWork) {
      const all = App.coversAll(way);
      if (way.url) {
        const entry = {
          name: way.label,
          platform: true,
          how: all ? "For all listed services." : `Only for ${App.serviceNames(way.appliesTo).join(", ")}.`,
          appliesTo: all ? "All listed services" : App.serviceNames(way.appliesTo),
          url: way.url,
        };
        if (way.note) {
          entry.note = way.note;
        }
        ways.push(entry);
      } else {
        ways.push({
          name: way.label,
          how: way.note || "Request a discovery call on this page.",
          appliesTo: all ? "All listed services" : App.serviceNames(way.appliesTo),
        });
      }
    }
    return ways;
  }

  /**
   * Give the names of services by id, in the page's order.
   *
   * :param ids: Service ids.
   * :return: Their names.
   */
  static serviceNames(ids) {
    const names = [];
    for (const service of App.PROFILE.services) {
      if (ids.includes(service.id)) {
        names.push(service.name);
      }
    }
    return names;
  }

  /**
   * Describe the business as the page shows it: what it does, services with tiers,
   * prices and inclusions, how the work runs, what is not included, what it does not do,
   * the ways to work, links and how to request a discovery call. It holds public page
   * facts only, never a request.
   *
   * :return: The profile as plain JSON.
   */
  static profile() {
    const profile = {
      name: App.PROFILE.name,
      demo: App.PROFILE.demo,
    };
    if (App.PROFILE.demo) {
      profile.demoNote = App.DEMO_NOTE;
    }
    const services = [];
    for (const service of App.PROFILE.services) {
      const entry = {
        id: service.id,
        name: service.name,
        flagship: service.flagship,
        summary: service.summary,
        examples: service.examples,
        tiers: service.tiers.map(App.tierFacts),
      };
      if (!service.tiers.some(App.hasIncludes)) {
        entry.tierScope = App.tierScopeNote();
      }
      services.push(entry);
    }
    Object.assign(profile, {
      tagline: App.PROFILE.tagline,
      about: App.PROFILE.about,
      priceNote: App.priceNote(),
      services: services,
      howWeWork: App.PROFILE.howWeWork,
      goodToKnow: App.PROFILE.goodToKnow,
      notIncluded: App.PROFILE.notIncluded,
      cannotDo: App.PROFILE.cannotDo,
    });
    if (App.PROFILE.scopeNote) {
      profile.scopeNote = App.PROFILE.scopeNote;
    }
    Object.assign(profile, {
      waysToWork: App.waysToWork(),
      links: App.PROFILE.links,
      discoveryCall: {
        asks: "Name, email, a short project summary and the preferred contact (email, or WhatsApp with a number).",
        note: App.discoveryNote(),
        link: App.siteUrl("./#discovery"),
      },
      servicesLink: App.siteUrl("./#services"),
    });
    return App.copy(profile);
  }

  /**
   * Give a tier as the page shows it.
   *
   * :param tier: A tier from the profile.
   * :return: Its name, listed price and inclusions.
   */
  static tierFacts(tier) {
    return {
      name: tier.name,
      price: App.usd(tier.price_usd),
      includes: tier.includes,
    };
  }

  /**
   * Tell whether a tier lists what it includes.
   *
   * :param tier: A tier.
   * :return: True when it has inclusions.
   */
  static hasIncludes(tier) {
    return tier.includes.length > 0;
  }

  /**
   * Make the pattern for one term: a whole word, or with "*" a word that starts with it.
   *
   * :param term: The term, such as "shop*" or "crm".
   * :return: The regular expression.
   */
  static termPattern(term) {
    const prefix = term.endsWith("*");
    const text = (prefix ? term.slice(0, -1) : term).replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const start = /^\w/.test(term) ? "\\b" : "";
    const end = prefix ? "\\w*" : (/\w$/.test(text) ? "\\b" : "");
    return new RegExp(`${start}${text}${end}`, "i");
  }

  /**
   * List the terms that appear in a text.
   *
   * :param text: The request text.
   * :param terms: The terms to look for.
   * :return: The terms found, without "*".
   */
  static termsIn(text, terms) {
    const found = [];
    for (const term of terms) {
      if (App.termPattern(term).test(text)) {
        found.push(term.replace(/\*$/, ""));
      }
    }
    return found;
  }

  /**
   * Map a project request to candidate services by keywords, the same way every time.
   * It does not judge the fit, and it never repeats a budget figure.
   *
   * :param request: The project request in plain words.
   * :return: The candidate services with their tier prices, terms for work that is not
   *   offered, whether the request asks about a different price, mentions a budget or may
   *   be larger than the top tier, and what each of those means. Or a refusal for an
   *   empty request.
   */
  static matchServices(request) {
    const text = String(request || "").trim();
    if (!text) {
      return App.refusal("Describe the project in a few words.", "request");
    }
    const candidates = [];
    for (const service of App.PROFILE.services) {
      const matched = App.termsIn(text, service.keywords);
      if (matched.length) {
        candidates.push({
          id: service.id,
          name: service.name,
          matchedTerms: matched,
          tiers: service.tiers.map(App.tierPrice),
        });
      }
    }
    // Most matched terms first; a stable sort keeps the page's order for ties.
    candidates.sort(App.byMatches);
    const notListed = App.termsIn(text, App.PROFILE.notListedKeywords);
    const asksAboutPrice = App.termsIn(text, App.PROFILE.priceChangeKeywords).length > 0;
    const mentionsBudget = App.BUDGET.test(text);
    const mayBeLargerThanTopTier = App.termsIn(text, App.PROFILE.scaleKeywords).length > 0;
    const guidance = ["Candidates come from keywords only. Decide Good fit, Partial fit or Not a fit from the full profile, including cannotDo."];
    if (App.PROFILE.demo) {
      guidance.push(`Start the answer with: ${App.DEMO_NOTE}`);
    }
    if (!candidates.length) {
      guidance.push(`No listed service matched these words. If no service in the profile covers the request, it is not one of ${App.PROFILE.name}'s listed services.`);
    }
    if (notListed.length) {
      guidance.push(`The request mentions ${notListed.join(", ")}: not among ${App.PROFILE.name}'s listed services (see cannotDo).`);
    }
    if (asksAboutPrice) {
      guidance.push(`Do not offer or agree to price changes. Pricing questions beyond the listed tiers are answered by ${App.PROFILE.team} directly, for example on the discovery call.`);
    }
    if (mentionsBudget) {
      guidance.push("The request mentions a budget. Budget figures are ignored and never passed on: give only the listed tier prices.");
    }
    if (mayBeLargerThanTopTier) {
      guidance.push(App.PROFILE.scopeNote);
    }
    return {
      ok: true,
      candidates: candidates,
      notListed: notListed,
      asksAboutPrice: asksAboutPrice,
      mentionsBudget: mentionsBudget,
      mayBeLargerThanTopTier: mayBeLargerThanTopTier,
      guidance: guidance,
    };
  }

  /**
   * Give a tier's name and listed price.
   *
   * :param tier: A tier from the profile.
   * :return: The name and price.
   */
  static tierPrice(tier) {
    return {
      name: tier.name,
      price: App.usd(tier.price_usd),
    };
  }

  /**
   * Order candidates by how many terms matched, most first.
   *
   * :param a: One candidate.
   * :param b: Another candidate.
   * :return: The sort order.
   */
  static byMatches(a, b) {
    return b.matchedTerms.length - a.matchedTerms.length;
  }

  /**
   * Check a discovery call request without keeping it. The page's form, the assistant's
   * action, its confirmation dialog and the bridge's window all use this one check.
   *
   * :param details: name, email, projectSummary, preferredContact ("email" or
   *   "whatsapp", email when empty) and whatsappNumber (for WhatsApp only).
   * :return: A refusal, or {ok: true} with the trimmed values and the contact's label.
   */
  static checkRequest(details) {
    const limits = App.LIMITS;
    const name = String(details.name || "").trim();
    if (!name) {
      return App.refusal("Please enter your name.", "name");
    }
    if (name.length > limits.name) {
      return App.refusal(`Please keep your name to ${limits.name} characters.`, "name");
    }
    const email = String(details.email || "").trim();
    if (!email) {
      return App.refusal("Please enter your email address.", "email");
    }
    if (email.length > limits.email) {
      return App.refusal(`Please keep the email address to ${limits.email} characters.`, "email");
    }
    if (!App.EMAIL.test(email)) {
      return App.refusal("Please enter a valid email address, such as name@example.com.", "email");
    }
    const summary = String(details.projectSummary || "").trim();
    const summaryRefused = App.checkSummary(summary);
    if (summaryRefused !== null) {
      return summaryRefused;
    }
    const contact = details.preferredContact || "email";
    if (!Object.hasOwn(App.CONTACTS, contact)) {
      return App.refusal("Please choose email or WhatsApp as your preferred contact.", "preferredContact");
    }
    // The page's number field is disabled for email, so a number is used only for WhatsApp.
    const number = contact === "whatsapp" ? String(details.whatsappNumber || "").trim() : "";
    if (contact === "whatsapp") {
      if (!number) {
        return App.refusal("Please enter your WhatsApp number with its country code.", "whatsappNumber");
      }
      if (number.length > limits.whatsapp) {
        return App.refusal(`Please keep the WhatsApp number to ${limits.whatsapp} characters.`, "whatsappNumber");
      }
      if (!App.PHONE.test(number)) {
        return App.refusal("Please use only digits, spaces, dashes, brackets and a leading + in the WhatsApp number.", "whatsappNumber");
      }
      const digits = number.replace(/\D/g, "").length;
      if (digits < limits.whatsappDigitsMin || digits > limits.whatsappDigitsMax) {
        return App.refusal(`Please enter a WhatsApp number with ${limits.whatsappDigitsMin} to ${limits.whatsappDigitsMax} digits.`, "whatsappNumber");
      }
    }
    return {
      ok: true,
      name: name,
      email: email,
      projectSummary: summary,
      preferredContact: contact,
      whatsappNumber: number,
      contactLabel: contact === "whatsapp" ? `WhatsApp: ${number}` : `Email: ${email}`,
    };
  }

  /**
   * Check a project summary on its own. checkRequest() uses it, and so does the bridge's
   * window before it asks the visitor for their details.
   *
   * :param summary: The trimmed summary.
   * :return: A refusal, or null when the summary is fine.
   */
  static checkSummary(summary) {
    if (summary.length < App.LIMITS.summaryMin) {
      return App.refusal(`Please describe your project in at least ${App.LIMITS.summaryMin} characters.`, "projectSummary");
    }
    if (summary.length > App.LIMITS.summaryMax) {
      return App.refusal(`Please keep the project summary to ${App.LIMITS.summaryMax} characters.`, "projectSummary");
    }
    return null;
  }

  /**
   * Make a request record from a check that passed. The page and the bridge's window use it.
   *
   * :param check: The result of checkRequest() when it passed.
   * :param number: The request's number in this page or window.
   * :return: The record, kept in memory only.
   */
  static requestFrom(check, number) {
    return {
      reference: `REQ-${String(number).padStart(3, "0")}`,
      name: check.name,
      email: check.email,
      projectSummary: check.projectSummary,
      preferredContact: check.preferredContact,
      whatsappNumber: check.whatsappNumber,
      sent: false,
    };
  }

  /**
   * Describe a kept request for the assistant: the reference and what happened, without
   * the visitor's name, email, number or summary.
   *
   * :param record: The request record.
   * :return: The receipt.
   */
  static receipt(record) {
    return {
      ok: true,
      reference: record.reference,
      preferredContact: record.preferredContact,
      sent: false,
      note: `The request is kept in this browser only: this site has no server. Nothing was emailed or sent to ${App.PROFILE.team} yet. The page shows the request.`,
    };
  }

  /**
   * Render the page's content and connect the form.
   */
  start() {
    document.querySelector("#about").textContent = App.PROFILE.about;
    document.querySelector("#price-note").textContent = App.priceNote();
    document.querySelector("#discovery-note").textContent = App.discoveryNote();
    document.querySelector("#network-url").textContent = App.siteUrl(App.PROFILE.networkName);
    const scope = document.querySelector("#scope-note");
    scope.textContent = App.PROFILE.scopeNote || "";
    scope.hidden = !App.PROFILE.scopeNote;
    this.renderServices();
    App.fillList(document.querySelector("#how-list"), App.PROFILE.howWeWork);
    App.fillList(document.querySelector("#good-to-know-list"), App.PROFILE.goodToKnow);
    App.fillList(document.querySelector("#not-included-list"), App.PROFILE.notIncluded.length ? App.PROFILE.notIncluded : ["Nothing beyond the listed tiers is included."]);
    App.fillList(document.querySelector("#cannot-do-list"), App.PROFILE.cannotDo);
    this.renderWays();
    this.renderLinks();
    this.form.addEventListener("input", App.clearMessage);
    this.contactField.addEventListener("change", this.updateContact.bind(this));
    this.form.addEventListener("submit", this.onSubmit.bind(this));
    this.updateContact();
  }

  /**
   * Replace a list's items with one item per text.
   *
   * :param list: The list element.
   * :param texts: The texts.
   */
  static fillList(list, texts) {
    const items = [];
    for (const text of texts) {
      items.push(App.element("li", text));
    }
    list.replaceChildren(...items);
  }

  /**
   * List the ways to work. A platform links to the platform and says which services it
   * applies to and, when given, its note.
   */
  renderWays() {
    const items = [];
    for (const way of App.waysToWork()) {
      const item = App.element("li");
      if (way.url) {
        const link = App.element("a", way.name);
        link.href = way.url;
        link.rel = "noopener";
        item.append(link, ` — ${[way.how, way.note].filter(Boolean).join(" ")}`);
      } else {
        item.textContent = `${way.name}: ${way.how}`;
      }
      items.push(item);
    }
    document.querySelector("#ways-list").replaceChildren(...items);
  }

  /**
   * List the profile's links elsewhere, or hide the list when there are none.
   */
  renderLinks() {
    const items = [];
    for (const entry of App.PROFILE.links) {
      const item = App.element("li");
      const link = App.element("a", entry.label);
      link.href = entry.url;
      link.rel = "noopener";
      item.append(link);
      items.push(item);
    }
    document.querySelector("#links-list").replaceChildren(...items);
    document.querySelector("#links").hidden = items.length === 0;
  }

  /**
   * Render one card per service, each with its tier cards.
   */
  renderServices() {
    const cards = [];
    for (const service of App.PROFILE.services) {
      const card = App.element("article", undefined, service.flagship ? "service flagship" : "service");
      card.setAttribute("aria-labelledby", `service-${service.id}`);
      const heading = App.element("h3", service.name);
      heading.id = `service-${service.id}`;
      if (service.flagship) {
        card.append(App.element("p", "Flagship", "badge"));
      }
      card.append(heading, App.element("p", service.summary));
      if (service.examples.length) {
        const examples = App.element("ul", undefined, "examples");
        App.fillList(examples, service.examples);
        card.append(examples);
      }
      const tiers = App.element("ul", undefined, "tiers");
      for (const tier of service.tiers) {
        const item = App.element("li", undefined, "tier");
        item.append(App.element("p", tier.name, "tier-name"), App.element("p", App.usd(tier.price_usd), "tier-price"));
        if (tier.includes.length) {
          const includes = App.element("ul", undefined, "tier-includes");
          App.fillList(includes, tier.includes);
          item.append(includes);
        }
        tiers.append(item);
      }
      card.append(tiers);
      if (!service.tiers.some(App.hasIncludes)) {
        card.append(App.element("p", App.tierScopeNote(), "tier-note"));
      }
      cards.push(card);
    }
    document.querySelector("#services-list").replaceChildren(...cards);
  }

  /**
   * Show the WhatsApp number field only when WhatsApp is the preferred contact.
   */
  updateContact() {
    const whatsapp = this.contactField.value === "whatsapp";
    document.querySelector("#whatsapp-fields").hidden = !whatsapp;
    this.whatsappField.disabled = !whatsapp;
    this.whatsappField.required = whatsapp;
  }

  /**
   * Keep a discovery call request in page memory and show it on the page. Nothing is
   * emailed or sent: this site has no server. It leaves the form and focus alone.
   *
   * :param details: The same details as checkRequest().
   * :return: The receipt from receipt(), or a refusal from checkRequest().
   */
  requestDiscoveryCall(details) {
    const check = App.checkRequest(details);
    if (!check.ok) {
      return check;
    }
    const record = App.requestFrom(check, this.requests.length + 1);
    this.requests.push(record);
    document.querySelector("#request-summary").textContent =
      `Request ${record.reference} for ${record.name}. Preferred contact: ${check.contactLabel}.`;
    document.querySelector("#request-project").textContent = `Project: ${record.projectSummary}`;
    // An old refusal on the page's form must not sit next to the new confirmation.
    for (const field of [this.nameField, this.emailField, this.summaryField, this.contactField, this.whatsappField]) {
      field.setCustomValidity("");
    }
    this.confirmation.hidden = false;
    return App.receipt(record);
  }

  /**
   * Find the form field a refusal is about.
   *
   * :param field: The refusal's field name.
   * :return: The form field.
   */
  formField(field) {
    const fields = {
      name: this.nameField,
      email: this.emailField,
      projectSummary: this.summaryField,
      preferredContact: this.contactField,
      whatsappNumber: this.whatsappField,
    };
    return fields[field] || this.nameField;
  }

  /**
   * Handle the request form: keep the request, or show the site's message on its field.
   * Then reset the form and focus the confirmation.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const result = this.requestDiscoveryCall({
      name: this.nameField.value,
      email: this.emailField.value,
      projectSummary: this.summaryField.value,
      preferredContact: this.contactField.value,
      whatsappNumber: this.whatsappField.value,
    });
    if (!result.ok) {
      this.formField(result.field).setCustomValidity(result.reason);
      this.form.reportValidity();
      return;
    }
    this.form.reset();
    this.updateContact();
    this.confirmation.focus();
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

// Start only on the site's page. The action bridge (bridge/) imports this file for the
// profile and the checks, in a frame that has none of the page's elements.
if (typeof document !== "undefined" && document.querySelector("#services-list")) {
  App.page = new App();
  App.page.start();
}
