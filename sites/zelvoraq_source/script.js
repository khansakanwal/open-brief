// ZELVORAQ's page: services with tier prices, how we work, what is not included and the
// discovery call request form. All page content comes from App.AGENCY, so the facts live
// in one place. There is no server: a request stays in page memory.

/**
 * Runs the ZELVORAQ page and keeps discovery call requests in page memory.
 */
class App {
  /**
   * Everything the page says about ZELVORAQ. The page renders it.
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
  };

  /**
   * An email address: something, one @, a domain with a dot, and no spaces.
   */
  static EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /**
   * A phone number as people type it: digits, spaces, dashes, dots, brackets and a leading +.
   */
  static PHONE = /^\+?[\d\s().-]+$/;

  /**
   * Find the page's elements and start with no requests.
   */
  constructor() {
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
   * List the ways to work: the direct agreement, then any platform options.
   *
   * :return: The ways to work.
   */
  static waysToWork() {
    return [App.AGENCY.directWay, ...App.AGENCY.platformOptions];
  }

  /**
   * Render the page's content and connect the form.
   */
  start() {
    document.querySelector("#positioning").textContent = App.AGENCY.positioning;
    document.querySelector("#price-note").textContent = App.AGENCY.priceNote;
    document.querySelector("#scope-rule").textContent = App.AGENCY.scopeRule;
    this.renderServices();
    App.fillList(document.querySelector("#how-list"), App.AGENCY.howWeWork);
    App.fillList(document.querySelector("#not-included-list"), App.AGENCY.notIncluded);
    const items = [];
    for (const way of App.waysToWork()) {
      const item = App.element("li");
      if (way.url) {
        const link = App.element("a", way.name);
        link.href = way.url;
        link.rel = "noopener";
        item.append(link, ` — Only for AI Agent Development. ${way.note}`);
      } else {
        item.textContent = `${way.name}: ${way.how}`;
      }
      items.push(item);
    }
    document.querySelector("#ways-list").replaceChildren(...items);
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
   * Check a request and keep it in page memory, then show the confirmation.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const name = this.nameField.value.trim();
    const email = this.emailField.value.trim();
    const summary = this.summaryField.value.trim();
    let field = null;
    let reason = "";
    if (!name) {
      field = this.nameField;
      reason = "Please enter your name.";
    } else if (!App.EMAIL.test(email)) {
      field = this.emailField;
      reason = "Please enter a valid email address, such as name@example.com.";
    } else if (summary.length < 10) {
      field = this.summaryField;
      reason = "Please describe your project in at least 10 characters.";
    } else if (this.contactField.value === "whatsapp" && !App.PHONE.test(this.whatsappField.value.trim())) {
      field = this.whatsappField;
      reason = "Please enter your WhatsApp number with its country code.";
    }
    if (field) {
      field.setCustomValidity(reason);
      this.form.reportValidity();
      return;
    }
    this.requests.push({name: name, email: email, summary: summary, preferredContact: this.contactField.value});
    document.querySelector("#request-summary").textContent = `Thanks, ${name}. We saved your request in this browser.`;
    this.confirmation.hidden = false;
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

new App().start();
