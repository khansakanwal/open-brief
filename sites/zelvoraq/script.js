// ZELVORAQ's page: services with tier prices, how we work, what is not included and the
// discovery call request form. All page content comes from App.AGENCY, so the page, the
// assistant (site-actions.js and site.js) and the action bridge (bridge/) share one set
// of facts and one set of rules. There is no server: a request stays in page memory.

/**
 * Runs the ZELVORAQ page and keeps discovery call requests in page memory.
 *
 * One instance, App.page, exists per page. Its operations check their whole input first,
 * refuse by returning {ok: false, reason, field} and change nothing then. Focus moves and
 * form resets stay in the page's own handlers, so the assistant never moves focus or
 * erases what the visitor typed. The static parts touch no page, so the bridge can use them.
 */
export class App {
  /**
   * Everything the page says about ZELVORAQ. The page renders it and the assistant reads it.
   */
  static AGENCY = {
    name: "ZELVORAQ",
    positioning: "ZELVORAQ builds AI-powered agents, automation systems and websites that help small businesses stop losing time and leads to manual, repetitive work: missed messages after hours, slow replies, data re-typed between tools and forms that go nowhere.",
    priceNote: "Listed tier prices for one-time builds. Final scope and price are confirmed by the ZELVORAQ team after a short discovery call.",
    services: [
      {
        id: "ai-agent-development",
        name: "AI Agent Development",
        flagship: true,
        summary: "A custom AI “employee” for one specific job that works around the clock, on channels like WhatsApp, your website or wherever your customers already are.",
        examples: [
          "Sales and lead-qualification agent",
          "Customer support agent",
          "Appointment-booking agent",
          "AI receptionist",
          "Other single-job agents like these",
        ],
        tiers: [
          {
            name: "Starter",
            price: "$499",
            includes: ["1 AI agent", "1 use case", "1 workflow", "Up to 2 integrations", "Testing", "Deployment", "1 revision"],
          },
          {
            name: "Growth",
            price: "$999",
            includes: ["1 advanced agent", "Up to 3 workflows", "Up to 4 integrations", "Multi-step logic", "2 revisions"],
          },
          {
            name: "Pro",
            price: "$1,799",
            includes: ["Advanced agent", "Up to 5 workflows", "Up to 6 integrations", "Advanced logic and memory", "3 revisions"],
          },
        ],
      },
      {
        id: "ai-business-automation",
        name: "AI Business Automation",
        flagship: false,
        summary: "End-to-end workflows that connect the tools you already use, such as your CRM, forms, calendar and WhatsApp.",
        examples: [
          "An enquiry comes in, is qualified, is logged to your CRM or a sheet, and a follow-up is triggered",
        ],
        tiers: [
          {name: "Starter", price: "$399", includes: []},
          {name: "Growth", price: "$799", includes: []},
          {name: "Pro", price: "$1,499", includes: []},
        ],
      },
      {
        id: "ai-powered-websites",
        name: "AI-Powered Websites",
        flagship: false,
        summary: "A website built to convert, bundled with an AI chatbot, lead capture, booking forms and basic automation.",
        examples: [
          "AI chatbot",
          "Lead capture",
          "Booking forms",
          "Basic automation",
        ],
        tiers: [
          {name: "Starter", price: "$399", includes: []},
          {name: "Professional", price: "$699", includes: []},
          {name: "Premium", price: "$1,199", includes: []},
        ],
      },
      {
        id: "ai-powered-ecommerce",
        name: "AI-Powered E-commerce",
        flagship: false,
        summary: "A new store built from scratch, or automation added to your existing store.",
        examples: [
          "Order confirmations",
          "Cart-recovery follow-ups",
          "Answers to order-status questions",
        ],
        tiers: [
          {name: "Starter", price: "$499", includes: []},
          {name: "Growth", price: "$899", includes: []},
          {name: "Pro", price: "$1,499", includes: []},
        ],
      },
    ],
    tierScopeNote: "What each tier covers for this service is confirmed with the ZELVORAQ team on the discovery call.",
    howWeWork: [
      "Every service is a one-time build that you own outright. It is not a subscription.",
      "Optional support and maintenance is available from $100/month ($100–$500/month, scoped to your needs). It is never required.",
      "Final scope, price and timeline are confirmed by the ZELVORAQ team after a short discovery call.",
    ],
    goodToKnow: [
      "Pricing questions beyond the listed tiers are answered by the ZELVORAQ team directly, for example on the discovery call.",
      "Delivery timelines are confirmed with you on the discovery call.",
      "Nothing on this page is a final quote or a promised result.",
    ],
    notIncluded: [
      "Domain and hosting costs",
      "Third-party subscriptions or paid APIs",
      "Unlimited revisions",
      "Ongoing maintenance (available as an optional add-on)",
    ],
    scopeRule: "Needs larger than a Pro tier, such as multi-channel + CRM + multiple agents, get a custom quote after the ZELVORAQ team reviews the scope.",
    directWay: {
      id: "direct",
      name: "Direct agreement with the ZELVORAQ team",
      how: "Request a discovery call on this page.",
    },
    // Ways to work through a third-party platform, listed after the direct agreement.
    // A platform option applies only to the services in appliesTo, and its own prices
    // are set on that platform, so the site never quotes them.
    platformOptions: [
      {
        id: "fiverr",
        platform: "Fiverr",
        name: "Hire us on Fiverr (platform-protected payment)",
        url: "https://www.fiverr.com/khansajutt/build-a-custom-ai-agent-for-customer-support-sales-or-bookings",
        appliesTo: ["ai-agent-development"],
        note: "Packages and prices on Fiverr are set on Fiverr and can differ from the tiers listed here.",
      },
    ],
    discoveryNote: "This demo build keeps your request in this browser only. Nothing is emailed or sent to the ZELVORAQ team yet.",
  };

  /**
   * Words in a request that point to each listed service. A word ending in "*" also
   * matches longer words that start with it. These only suggest candidates: the assistant
   * decides the fit from the whole profile.
   */
  static SERVICE_TERMS = {
    "ai-agent-development": ["ai agent*", "agent", "agents", "receptionist", "appointment*", "booking agent", "lead qualification", "qualify*", "customer support", "support agent", "whatsapp", "24/7", "around the clock", "after hours", "missed message*", "slow repl*", "sales agent"],
    "ai-business-automation": ["automat*", "workflow*", "crm", "integrat*", "spreadsheet*", "sheet", "calendar", "follow-up*", "follow up", "data entry", "re-typ*", "retyp*", "form", "enquir*", "inquir*"],
    "ai-powered-websites": ["website*", "web site*", "landing page*", "web design", "chatbot*", "lead capture", "booking form*", "homepage"],
    "ai-powered-ecommerce": ["e-commerce", "ecommerce", "online store*", "store", "shop*", "cart*", "checkout*", "abandoned", "order confirmation*", "order status", "orders", "woocommerce"],
  };

  /**
   * Words that name work that is not one of ZELVORAQ's listed services.
   */
  static UNLISTED_TERMS = ["logo*", "branding", "brand identity", "graphic design*", "illustrat*", "video edit*", "photograph*", "translat*", "copywrit*", "accounting", "bookkeeping", "legal advice", "mobile app*", "ios app*", "android app*", "game*"];

  /**
   * Words in a visitor's request that ask for a different price than the listed tiers.
   */
  static PRICE_CHANGE_TERMS = ["discount*", "% off", "percent off", "cheaper", "lower price*", "lower the price", "negotiat*", "coupon*", "promo code*", "best price"];

  /**
   * Words that suggest a need larger than a Pro tier.
   */
  static SCALE_TERMS = ["multi-channel", "multichannel", "omnichannel", "multiple agents", "several agents", "many agents", "multiple channels", "several channels"];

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
   * List the ways to work: the direct agreement, then any platform options.
   *
   * :return: The ways to work, each with name, how and the services it applies to, and
   *   for a platform option its link and note.
   */
  static waysToWork() {
    const ways = [];
    ways.push({
      name: App.AGENCY.directWay.name,
      how: App.AGENCY.directWay.how,
      appliesTo: "All listed services",
    });
    for (const way of App.AGENCY.platformOptions) {
      ways.push({
        name: way.name,
        platform: way.platform,
        how: `Only for ${App.serviceNames(way.appliesTo).join(", ")}.`,
        appliesTo: App.serviceNames(way.appliesTo),
        url: way.url,
        note: way.note,
      });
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
    for (const service of App.AGENCY.services) {
      if (ids.includes(service.id)) {
        names.push(service.name);
      }
    }
    return names;
  }

  /**
   * Describe ZELVORAQ as the page shows it: positioning, services with tiers, prices and
   * inclusions, how we work, what is not included, the scope rule, the ways to work and
   * how to request a discovery call. It holds public page facts only, never a request.
   *
   * :return: The profile as plain JSON.
   */
  static profile() {
    const services = [];
    for (const service of App.AGENCY.services) {
      const entry = {
        id: service.id,
        name: service.name,
        flagship: service.flagship,
        summary: service.summary,
        examples: service.examples,
        tiers: service.tiers,
      };
      if (!service.tiers[0].includes.length) {
        entry.tierScope = App.AGENCY.tierScopeNote;
      }
      services.push(entry);
    }
    return App.copy({
      name: App.AGENCY.name,
      positioning: App.AGENCY.positioning,
      priceNote: App.AGENCY.priceNote,
      services: services,
      howWeWork: App.AGENCY.howWeWork,
      goodToKnow: App.AGENCY.goodToKnow,
      notIncluded: App.AGENCY.notIncluded,
      scopeRule: App.AGENCY.scopeRule,
      waysToWork: App.waysToWork(),
      discoveryCall: {
        asks: "Name, email, a short project summary and the preferred contact (email, or WhatsApp with a number).",
        note: App.AGENCY.discoveryNote,
        link: new URL("./#discovery", import.meta.url).href,
      },
      servicesLink: new URL("./#services", import.meta.url).href,
    });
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
   *   listed, whether the request asks about a different price, mentions a budget or may be larger
   *   than a Pro tier, and what each of those means. Or a refusal for an empty request.
   */
  static matchServices(request) {
    const text = String(request || "").trim();
    if (!text) {
      return App.refusal("Describe the project in a few words.", "request");
    }
    const candidates = [];
    for (const service of App.AGENCY.services) {
      const matched = App.termsIn(text, App.SERVICE_TERMS[service.id]);
      if (matched.length) {
        const tiers = [];
        for (const tier of service.tiers) {
          tiers.push({
            name: tier.name,
            price: tier.price,
          });
        }
        candidates.push({
          id: service.id,
          name: service.name,
          matchedTerms: matched,
          tiers: tiers,
        });
      }
    }
    // Most matched terms first; a stable sort keeps the page's order for ties.
    candidates.sort(App.byMatches);
    const notListed = App.termsIn(text, App.UNLISTED_TERMS);
    const asksAboutPrice = App.termsIn(text, App.PRICE_CHANGE_TERMS).length > 0;
    const mentionsBudget = App.BUDGET.test(text);
    const mayBeLargerThanPro = App.termsIn(text, App.SCALE_TERMS).length > 0;
    const guidance = ["Candidates come from keywords only. Decide Good fit, Partial fit or Not a fit from the full agency profile."];
    if (!candidates.length) {
      guidance.push("No listed service matched these words. If no service in the profile covers the request, it is not one of ZELVORAQ's listed services.");
    }
    if (notListed.length) {
      guidance.push(`The request mentions ${notListed.join(", ")}: not among ZELVORAQ's listed services.`);
    }
    if (asksAboutPrice) {
      guidance.push(`Do not offer or agree to price changes. ${App.AGENCY.goodToKnow[0]}`);
    }
    if (mentionsBudget) {
      guidance.push("The request mentions a budget. Budget figures are ignored: give only the listed tier prices.");
    }
    if (mayBeLargerThanPro) {
      guidance.push(App.AGENCY.scopeRule);
    }
    return {
      ok: true,
      candidates: candidates,
      notListed: notListed,
      asksAboutPrice: asksAboutPrice,
      mentionsBudget: mentionsBudget,
      mayBeLargerThanPro: mayBeLargerThanPro,
      guidance: guidance,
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
      reference: `DEMO-${String(number).padStart(3, "0")}`,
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
      note: "The request is kept in this browser only, in this demo build. Nothing was emailed or sent to the ZELVORAQ team yet. The page shows the request.",
    };
  }

  /**
   * Render the page's content and connect the form.
   */
  start() {
    document.querySelector("#positioning").textContent = App.AGENCY.positioning;
    document.querySelector("#price-note").textContent = App.AGENCY.priceNote;
    document.querySelector("#scope-rule").textContent = App.AGENCY.scopeRule;
    document.querySelector("#demo-note").textContent = App.AGENCY.discoveryNote;
    document.querySelector("#network-url").textContent = new URL("zelvoraq", import.meta.url).href;
    this.renderServices();
    App.fillList(document.querySelector("#how-list"), App.AGENCY.howWeWork);
    App.fillList(document.querySelector("#good-to-know-list"), App.AGENCY.goodToKnow);
    App.fillList(document.querySelector("#not-included-list"), App.AGENCY.notIncluded);
    this.renderWays();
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
   * List the ways to work. A platform option links to the platform and says which
   * services it applies to and that its prices are set there.
   */
  renderWays() {
    const items = [];
    for (const way of App.waysToWork()) {
      const item = App.element("li");
      if (way.url) {
        const link = App.element("a", way.name);
        link.href = way.url;
        link.rel = "noopener";
        item.append(link, ` — ${way.how} ${way.note}`);
      } else {
        item.textContent = `${way.name}: ${way.how}`;
      }
      items.push(item);
    }
    document.querySelector("#ways-list").replaceChildren(...items);
  }

  /**
   * Render one card per service, each with its tier cards.
   */
  renderServices() {
    const cards = [];
    for (const service of App.AGENCY.services) {
      const card = App.element("article", undefined, service.flagship ? "service flagship" : "service");
      card.setAttribute("aria-labelledby", `service-${service.id}`);
      const heading = App.element("h3", service.name);
      heading.id = `service-${service.id}`;
      if (service.flagship) {
        card.append(App.element("p", "Flagship", "badge"));
      }
      card.append(heading, App.element("p", service.summary));
      const examples = App.element("ul", undefined, "examples");
      App.fillList(examples, service.examples);
      card.append(examples);
      const tiers = App.element("ul", undefined, "tiers");
      for (const tier of service.tiers) {
        const item = App.element("li", undefined, "tier");
        item.append(App.element("p", tier.name, "tier-name"), App.element("p", tier.price, "tier-price"));
        if (tier.includes.length) {
          const includes = App.element("ul", undefined, "tier-includes");
          App.fillList(includes, tier.includes);
          item.append(includes);
        }
        tiers.append(item);
      }
      card.append(tiers);
      if (!service.tiers[0].includes.length) {
        card.append(App.element("p", App.AGENCY.tierScopeNote, "tier-note"));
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
   * emailed or sent: this demo build has no server. It leaves the form and focus alone.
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
