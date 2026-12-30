// The Open Brief Kit page: a form that builds one profile, checks it with the kit's own
// rules, previews the page and downloads the whole generated site as a .zip. Everything
// runs in this browser. lib/ holds the same generator the command-line kit uses (copied
// by kit/sync-kit-page.mjs), and the templates and runtime are fetched from this site.
import { generateSite, TEST_HELPERS, VERBATIM_TEMPLATES } from "./lib/generate.mjs";
import { networkNameFrom, validateProfile } from "./lib/schema.mjs";
import { makeZip } from "./lib/zip.mjs";

/**
 * Runs the kit page.
 */
class KitPage {
  /**
   * An empty profile with one service, one tier and one way to work, so the form shows
   * every kind of field.
   *
   * :return: The profile.
   */
  static emptyProfile() {
    return {
      name: "",
      tagline: "",
      about: "",
      services: [{id: "", name: "", summary: "", tiers: [{name: "", price_usd: undefined}]}],
      notIncluded: [],
      waysToWork: [{label: "", appliesTo: [], note: "Request a discovery call on this page."}],
      cannotDo: [],
      links: [],
      theme: {primary: "#115e59", accent: "#115e59", background: "#f6f8f7", mode: "light"},
      demo: false,
      allowedWriteCallers: [],
    };
  }

  /**
   * Start with an empty profile and connect the controls.
   */
  constructor() {
    this.profile = KitPage.emptyProfile();
    this.form = document.querySelector("#profile-form");
    this.status = document.querySelector("#build-status");
    this.files = null;
    this.cache = new Map();
    this.previewUrl = null;
  }

  /**
   * Fetch one of this site's files as text, once.
   *
   * :param path: The path relative to the page.
   * :return: The text.
   * :raises Error: When the file cannot be fetched.
   */
  async text(path) {
    if (!this.cache.has(path)) {
      const request = fetch(new URL(path, document.baseURI)).then((response) => {
        if (!response.ok) {
          throw new Error(`Could not load ${path} (${response.status}).`);
        }
        return response.text();
      });
      // A failed fetch is not kept, so the next build tries again.
      request.catch(() => this.cache.delete(path));
      this.cache.set(path, request);
    }
    return this.cache.get(path);
  }

  /**
   * The generator's sources, read from this site.
   *
   * :return: The sources object generateSite() takes.
   */
  async sources() {
    const list = JSON.parse(await this.text("kit-files.json"));
    await this.warmUp(list);
    const { parseHocon } = await import("./runtime/hocon.js");
    return {
      runtimeFiles: list.runtime,
      readTemplate: (file) => this.text(`kit-templates/${file}`),
      readRuntime: (file) => this.text(`runtime/${file}`),
      readTestHelper: (name) => this.text(`kit-templates/skill-tests/${name}`),
      bridgePage: await this.text("kit-templates/skill-bridge/action-bridge.html"),
      parseHocon: parseHocon,
    };
  }

  /**
   * Fetch every file the generator reads, all at once, into the cache. The generator
   * then reads them one after another from memory, so a build takes about a second
   * instead of one network round trip per file.
   *
   * :param list: The parsed kit-files.json.
   * :return: A promise that settles when every fetch has finished. A failed fetch is
   *   reported again by the build itself.
   */
  warmUp(list) {
    const paths = [
      ...VERBATIM_TEMPLATES.map((file) => `kit-templates/${file}`),
      "kit-templates/index.html", "kit-templates/styles.css", "kit-templates/script.js", "kit-templates/README.md",
      ...TEST_HELPERS.map((name) => `kit-templates/skill-tests/${name}`),
      "kit-templates/skill-bridge/action-bridge.html",
      ...list.runtime.map((file) => `runtime/${file}`),
    ];
    return Promise.allSettled([...new Set(paths)].map((path) => this.text(path)));
  }

  /**
   * Fill the example list and render the empty form.
   */
  async start() {
    const list = JSON.parse(await this.text("kit-files.json"));
    const choice = document.querySelector("#example-choice");
    for (const file of list.examples) {
      const example = JSON.parse(await this.text(`examples/${file}`));
      const option = document.createElement("option");
      option.value = file;
      option.textContent = `${example.name}${example.demo ? " (demo)" : ""}`;
      choice.append(option);
    }
    document.querySelector("#load-example").addEventListener("click", this.loadExample.bind(this));
    document.querySelector("#clear-profile").addEventListener("click", this.load.bind(this, KitPage.emptyProfile(), "Started an empty profile."));
    document.querySelector("#add-service").addEventListener("click", this.addService.bind(this));
    document.querySelector("#add-way").addEventListener("click", this.addWay.bind(this));
    document.querySelector("#add-link").addEventListener("click", this.addLink.bind(this));
    document.querySelector("#validate").addEventListener("click", this.validate.bind(this));
    document.querySelector("#preview").addEventListener("click", this.preview.bind(this));
    document.querySelector("#download").addEventListener("click", this.download.bind(this));
    document.querySelector("#load-json").addEventListener("click", this.loadJson.bind(this));
    this.form.addEventListener("input", this.onInput.bind(this));
    this.form.addEventListener("change", this.onInput.bind(this));
    this.form.addEventListener("click", this.onFormClick.bind(this));
    this.form.addEventListener("submit", (event) => event.preventDefault());
    this.render();
    // Fetch the generator's files while the visitor reads the page, so "Preview my page"
    // answers quickly. Idle time only; nothing is shown.
    const warm = () => this.warmUp(list);
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(warm, {timeout: 4000});
    } else {
      setTimeout(warm, 1500);
    }
  }

  /**
   * Load the chosen example profile.
   */
  async loadExample() {
    const file = document.querySelector("#example-choice").value;
    const example = JSON.parse(await this.text(`examples/${file}`));
    this.load(example, `Loaded the example "${example.name}". Change anything, then check it.`);
  }

  /**
   * Replace the profile and redraw the form.
   *
   * :param profile: The new profile.
   * :param message: What to say in the status line.
   */
  load(profile, message) {
    this.profile = JSON.parse(JSON.stringify(profile));
    this.render();
    this.clearErrors();
    this.say(message);
  }

  /**
   * Load the profile pasted as JSON.
   */
  loadJson() {
    const status = document.querySelector("#json-status");
    try {
      const parsed = JSON.parse(document.querySelector("#json-input").value);
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("It must be one object in { }.");
      }
      this.load({...KitPage.emptyProfile(), services: [], waysToWork: [], ...parsed}, "Loaded your profile JSON.");
      status.textContent = "Loaded. The form above now shows it.";
    } catch (error) {
      status.textContent = `This is not valid JSON: ${error.message}`;
    }
  }

  /**
   * Say something in the status line.
   *
   * :param message: The text.
   * :param ok: True to style it as a success.
   */
  say(message, ok = false) {
    this.status.textContent = message;
    this.status.classList.toggle("ok", ok);
  }

  /**
   * Make an element.
   *
   * :param tag: The tag.
   * :param attrs: Attributes, with "text" for textContent.
   * :param children: Child nodes.
   * :return: The element.
   */
  static el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === false) {
        continue;
      }
      if (key === "text") {
        node.textContent = value;
      } else {
        node.setAttribute(key, value === true ? "" : String(value));
      }
    }
    node.append(...children);
    return node;
  }

  /**
   * The field id for a profile path, such as "f-services-0-name".
   *
   * :param path: The path.
   * :return: The id.
   */
  static idFor(path) {
    return `f-${path.replace(/\./g, "-")}`;
  }

  /**
   * Make a labelled text field for a path.
   *
   * :param path: The profile path.
   * :param label: The label.
   * :param value: The value.
   * :param options: textarea, lines, words, number, hint, optional, max.
   * :return: The field's wrapper.
   */
  static field(path, label, value, options = {}) {
    const id = KitPage.idFor(path);
    const labelNode = KitPage.el("label", {for: id, text: label});
    if (options.optional) {
      labelNode.append(" ", KitPage.el("span", {class: "optional", text: "(optional)"}));
    }
    let text = value ?? "";
    if (options.lines) {
      text = (value || []).join("\n");
    } else if (options.words) {
      text = (value || []).join(", ");
    }
    const attrs = {id: id, "data-path": path, maxlength: options.max};
    if (options.lines) {
      attrs["data-lines"] = "true";
    }
    if (options.words) {
      attrs["data-words"] = "true";
    }
    if (options.number) {
      Object.assign(attrs, {type: "number", min: "1", step: "1", inputmode: "numeric", "data-number": "true"});
    }
    if (options.url) {
      Object.assign(attrs, {type: "url", inputmode: "url"});
    }
    if (options.hint) {
      attrs["aria-describedby"] = `${id}-hint`;
    }
    const input = options.textarea || options.lines ? KitPage.el("textarea", {...attrs, rows: options.rows || 3}) : KitPage.el("input", attrs);
    input.value = text;
    const wrap = KitPage.el("div", {class: "field"}, labelNode, input);
    if (options.hint) {
      wrap.append(KitPage.el("small", {id: `${id}-hint`, text: options.hint}));
    }
    return wrap;
  }

  /**
   * Make a small button that adds or removes an item.
   *
   * :param text: The visible text.
   * :param action: The data-action value.
   * :param path: The item's path.
   * :param label: The accessible name, when it differs from the text.
   * :param remove: True for a remove button.
   * :return: The button.
   */
  static button(text, action, path, label, remove = false) {
    return KitPage.el("button", {type: "button", class: `button button-ghost button-small${remove ? " button-remove" : ""}`, "data-action": action, "data-path": path, "aria-label": label, text: text});
  }

  /**
   * Draw the whole form from the profile.
   */
  render() {
    const p = this.profile;
    for (const input of this.form.querySelectorAll("[data-path]:not(#services-editor *):not(#ways-editor *):not(#links-editor *)")) {
      const value = KitPage.get(p, input.dataset.path);
      if (input.type === "checkbox") {
        input.checked = value === true;
      } else if (input.dataset.lines) {
        input.value = (value || []).join("\n");
      } else if (input.dataset.words) {
        input.value = (value || []).join(", ");
      } else {
        input.value = value ?? "";
      }
    }
    this.renderServices();
    this.renderWays();
    this.renderLinks();
    this.showJson();
  }

  /**
   * Draw the services, each with its tiers.
   */
  renderServices() {
    const items = (this.profile.services || []).map((service, index) => {
      const base = `services.${index}`;
      const title = service.name ? service.name : `Service ${index + 1}`;
      const box = KitPage.el("fieldset", {class: "item", id: `${KitPage.idFor(base)}-box`});
      box.append(KitPage.el("legend", {text: `Service ${index + 1}`}));
      box.append(KitPage.field(`${base}.name`, "Service name", service.name, {max: 60}));
      box.append(KitPage.field(`${base}.id`, "Short id", service.id, {max: 40, hint: "Lowercase words joined by dashes, such as logo-design. Filled in from the name when empty."}));
      box.append(KitPage.field(`${base}.summary`, "Summary", service.summary, {textarea: true, rows: 2, max: 300}));
      box.append(KitPage.field(`${base}.keywords`, "Words clients use for it", service.keywords, {words: true, optional: true, hint: "Comma-separated, lowercase, such as \"logo*, wordmark\". Empty: words from the name."}));
      const flagshipId = KitPage.idFor(`${base}.flagship`);
      const flagship = KitPage.el("input", {id: flagshipId, type: "checkbox", "data-path": `${base}.flagship`});
      flagship.checked = service.flagship === true;
      box.append(KitPage.el("div", {class: "check-field field"}, flagship, KitPage.el("label", {for: flagshipId, text: "Main service (shown first, with a badge)"})));
      const tiers = KitPage.el("div", {class: "tiers-editor"});
      (service.tiers || []).forEach((tier, tierIndex) => {
        const tierBase = `${base}.tiers.${tierIndex}`;
        const tierBox = KitPage.el("fieldset", {class: "item", id: `${KitPage.idFor(tierBase)}-box`});
        tierBox.append(KitPage.el("legend", {text: `Tier ${tierIndex + 1}`}));
        tierBox.append(KitPage.field(`${tierBase}.name`, "Tier name", tier.name, {max: 40}));
        tierBox.append(KitPage.field(`${tierBase}.price_usd`, "Price in US dollars", tier.price_usd, {number: true}));
        tierBox.append(KitPage.field(`${tierBase}.includes`, "What it includes, one per line", tier.includes, {lines: true, optional: true, rows: 3}));
        tierBox.append(KitPage.button("Remove tier", "remove", tierBase, `Remove tier ${tierIndex + 1} of ${title}`, true));
        tiers.append(tierBox);
      });
      box.append(tiers);
      const buttons = KitPage.el("div", {class: "item-head"});
      buttons.append(KitPage.button("Add a tier", "add-tier", base, `Add a tier to ${title}`));
      buttons.append(KitPage.button("Remove service", "remove", base, `Remove ${title}`, true));
      box.append(buttons);
      return box;
    });
    document.querySelector("#services-editor").replaceChildren(...items);
  }

  /**
   * Draw the ways to work, each with a checkbox per service.
   */
  renderWays() {
    const services = this.profile.services || [];
    const items = (this.profile.waysToWork || []).map((way, index) => {
      const base = `waysToWork.${index}`;
      const box = KitPage.el("fieldset", {class: "item", id: `${KitPage.idFor(base)}-box`});
      box.append(KitPage.el("legend", {text: `Way to work ${index + 1}`}));
      box.append(KitPage.field(`${base}.label`, "Label", way.label, {max: 80, hint: "Such as \"Direct agreement with the Acme team\" or \"Hire me on Upwork\"."}));
      box.append(KitPage.field(`${base}.url`, "Web address", way.url, {url: true, optional: true, hint: "Only for a platform. Starts with https://."}));
      box.append(KitPage.field(`${base}.note`, "Note", way.note, {optional: true, max: 200}));
      const applies = KitPage.el("fieldset", {class: "applies", id: KitPage.idFor(`${base}.appliesTo`), tabindex: "-1"});
      applies.append(KitPage.el("legend", {text: "For which services"}));
      services.forEach((service, serviceIndex) => {
        const id = `${KitPage.idFor(`${base}.appliesTo`)}-${serviceIndex}`;
        const box2 = KitPage.el("input", {id: id, type: "checkbox", "data-applies": base, "data-service": String(serviceIndex)});
        box2.checked = Boolean(service.id) && (way.appliesTo || []).includes(service.id);
        applies.append(KitPage.el("div", {class: "check-field"}, box2, KitPage.el("label", {for: id, text: service.name || `Service ${serviceIndex + 1}`})));
      });
      box.append(applies);
      box.append(KitPage.button("Remove", "remove", base, `Remove way to work ${index + 1}`, true));
      return box;
    });
    document.querySelector("#ways-editor").replaceChildren(...items);
  }

  /**
   * Draw the links.
   */
  renderLinks() {
    const items = (this.profile.links || []).map((link, index) => {
      const base = `links.${index}`;
      const box = KitPage.el("fieldset", {class: "item", id: `${KitPage.idFor(base)}-box`});
      box.append(KitPage.el("legend", {text: `Link ${index + 1}`}));
      box.append(KitPage.field(`${base}.label`, "Label", link.label, {max: 60}));
      box.append(KitPage.field(`${base}.url`, "Web address", link.url, {url: true}));
      box.append(KitPage.button("Remove", "remove", base, `Remove link ${index + 1}`, true));
      return box;
    });
    document.querySelector("#links-editor").replaceChildren(...items);
  }

  /**
   * Read a value at a dotted path.
   *
   * :param object: The object.
   * :param path: The path.
   * :return: The value, or undefined.
   */
  static get(object, path) {
    return path.split(".").reduce((value, key) => (value == null ? undefined : value[key]), object);
  }

  /**
   * Set a value at a dotted path, removing the key when the value is undefined.
   *
   * :param object: The object.
   * :param path: The path.
   * :param value: The value.
   */
  static set(object, path, value) {
    const keys = path.split(".");
    const last = keys.pop();
    let target = object;
    for (const key of keys) {
      if (target[key] == null) {
        target[key] = {};
      }
      target = target[key];
    }
    if (value === undefined) {
      delete target[last];
    } else {
      target[last] = value;
    }
  }

  /**
   * Turn a field's text into the profile's value.
   *
   * :param input: The field.
   * :return: The value, or undefined for an empty optional field.
   */
  static valueOf(input) {
    if (input.type === "checkbox") {
      return input.checked;
    }
    if (input.dataset.lines) {
      return input.value.split("\n").map((line) => line.trim()).filter(Boolean);
    }
    if (input.dataset.words) {
      const words = input.value.split(",").map((word) => word.trim().toLowerCase()).filter(Boolean);
      return words.length ? words : undefined;
    }
    if (input.dataset.number) {
      return input.value === "" ? undefined : Number(input.value);
    }
    const optional = /\.(url|note|keywords)$|^team$/.test(input.dataset.path);
    return optional && input.value.trim() === "" ? undefined : input.value;
  }

  /**
   * Keep the profile in step with what the visitor types.
   *
   * :param event: The input or change event.
   */
  onInput(event) {
    const input = event.target;
    if (input.dataset.applies) {
      this.readApplies(input.dataset.applies);
    } else if (input.dataset.path) {
      const path = input.dataset.path;
      let value = KitPage.valueOf(input);
      if (path === "demo" || /\.flagship$/.test(path)) {
        value = input.checked;
      }
      KitPage.set(this.profile, path, value);
      // A service's id follows its name until the visitor types an id.
      if (/^services\.\d+\.id$/.test(path)) {
        delete input.dataset.auto;
      }
      const name = /^services\.(\d+)\.name$/.exec(path);
      if (name) {
        this.fillServiceId(Number(name[1]));
      }
      if (input.getAttribute("aria-invalid") === "true") {
        input.removeAttribute("aria-invalid");
      }
    }
    this.showJson();
  }

  /**
   * Fill a service's id from its name when the id is empty or was filled the same way.
   *
   * :param index: The service's index.
   */
  fillServiceId(index) {
    const service = this.profile.services[index];
    const idField = document.getElementById(KitPage.idFor(`services.${index}.id`));
    const auto = !service.id || idField.dataset.auto === "true";
    if (!auto) {
      return;
    }
    const oldId = service.id;
    service.id = networkNameFrom(service.name || "").replace(/_/g, "-").replace(/^site-/, "").slice(0, 40);
    idField.value = service.id;
    idField.dataset.auto = "true";
    for (const way of this.profile.waysToWork || []) {
      way.appliesTo = (way.appliesTo || []).map((id) => (id === oldId ? service.id : id));
    }
  }

  /**
   * Read a way to work's service checkboxes.
   *
   * :param base: The way's path.
   */
  readApplies(base) {
    const ids = [];
    for (const box of this.form.querySelectorAll(`[data-applies="${base}"]`)) {
      const service = this.profile.services[Number(box.dataset.service)];
      if (box.checked && service && service.id) {
        ids.push(service.id);
      }
    }
    KitPage.get(this.profile, base).appliesTo = ids;
  }

  /**
   * Handle the add and remove buttons inside the form.
   *
   * :param event: The click event.
   */
  onFormClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) {
      return;
    }
    const path = button.dataset.path;
    if (button.dataset.action === "add-tier") {
      const service = KitPage.get(this.profile, path);
      service.tiers = service.tiers || [];
      service.tiers.push({name: "", price_usd: undefined});
      this.render();
      this.focus(`${path}.tiers.${service.tiers.length - 1}.name`);
    } else if (button.dataset.action === "remove") {
      const keys = path.split(".");
      const index = Number(keys.pop());
      const list = KitPage.get(this.profile, keys.join("."));
      const removed = list.splice(index, 1)[0];
      if (keys[0] === "services" && keys.length === 1 && removed && removed.id) {
        for (const way of this.profile.waysToWork || []) {
          way.appliesTo = (way.appliesTo || []).filter((id) => id !== removed.id);
        }
      }
      this.render();
      this.say("Removed.");
      const next = list.length ? `${keys.join(".")}.${Math.min(index, list.length - 1)}` : null;
      if (next) {
        document.getElementById(`${KitPage.idFor(next)}-box`)?.querySelector("input, textarea")?.focus();
      } else {
        document.querySelector(keys[0] === "services" && keys.length > 1 ? "#services-editor" : "#profile-form").querySelector("button")?.focus();
      }
    }
  }

  /**
   * Add a service and focus its name.
   */
  addService() {
    this.profile.services = this.profile.services || [];
    this.profile.services.push({id: "", name: "", summary: "", tiers: [{name: "", price_usd: undefined}]});
    this.render();
    this.focus(`services.${this.profile.services.length - 1}.name`);
  }

  /**
   * Add a way to work and focus its label.
   */
  addWay() {
    this.profile.waysToWork = this.profile.waysToWork || [];
    this.profile.waysToWork.push({label: "", appliesTo: (this.profile.services || []).map((s) => s.id).filter(Boolean)});
    this.render();
    this.focus(`waysToWork.${this.profile.waysToWork.length - 1}.label`);
  }

  /**
   * Add a link and focus its label.
   */
  addLink() {
    this.profile.links = this.profile.links || [];
    this.profile.links.push({label: "", url: ""});
    this.render();
    this.focus(`links.${this.profile.links.length - 1}.label`);
  }

  /**
   * Focus the field for a path.
   *
   * :param path: The profile path.
   */
  focus(path) {
    document.getElementById(KitPage.idFor(path))?.focus();
  }

  /**
   * The profile as it will be checked and saved: without empty optional values.
   *
   * :return: A copy of the profile.
   */
  cleanProfile() {
    const copy = JSON.parse(JSON.stringify(this.profile));
    for (const service of copy.services || []) {
      for (const tier of service.tiers || []) {
        if (Array.isArray(tier.includes) && !tier.includes.length) {
          delete tier.includes;
        }
      }
    }
    return copy;
  }

  /**
   * Show the profile as JSON.
   */
  showJson() {
    document.querySelector("#profile-json").textContent = JSON.stringify(this.cleanProfile(), null, 2);
  }

  /**
   * Remove every error mark from the form.
   */
  clearErrors() {
    for (const node of document.querySelectorAll(".field-error")) {
      node.remove();
    }
    for (const node of document.querySelectorAll("[aria-invalid]")) {
      node.removeAttribute("aria-invalid");
      const described = (node.getAttribute("aria-describedby") || "").split(" ").filter((id) => !id.startsWith("err-")).join(" ");
      if (described) {
        node.setAttribute("aria-describedby", described);
      } else {
        node.removeAttribute("aria-describedby");
      }
    }
    document.querySelector("#error-summary").hidden = true;
  }

  /**
   * Find the form control an error is about: the field for its path, or the nearest
   * field above it (a list's text area, a service's box).
   *
   * :param path: The error's path.
   * :return: The element, or null.
   */
  static controlFor(path) {
    const keys = path ? path.split(".") : [];
    while (keys.length) {
      const id = KitPage.idFor(keys.join("."));
      const node = document.getElementById(id) || document.getElementById(`${id}-box`);
      if (node) {
        return node;
      }
      keys.pop();
    }
    return null;
  }

  /**
   * Check the profile and show what to fix, next to each field and in a summary.
   *
   * :return: True when the profile is valid.
   */
  validate() {
    this.clearErrors();
    const result = validateProfile(this.cleanProfile());
    if (result.ok) {
      this.say("Your profile is ready: no fixes needed. Preview it or download your site.", true);
      return true;
    }
    const list = document.querySelector("#error-list");
    const items = [];
    result.errors.forEach((error, index) => {
      const control = KitPage.controlFor(error.path);
      const item = document.createElement("li");
      if (control) {
        if (!control.id) {
          control.id = `err-target-${index}`;
        }
        const link = KitPage.el("a", {href: `#${control.id}`, text: error.message});
        link.addEventListener("click", (event) => {
          event.preventDefault();
          (control.matches("input, textarea, select") ? control : control.querySelector("input, textarea, select") || control).focus();
        });
        item.append(link);
        const message = KitPage.el("p", {class: "field-error", id: `err-${index}`, text: error.message});
        if (control.matches("input, textarea, select")) {
          control.setAttribute("aria-invalid", "true");
          control.setAttribute("aria-describedby", `${control.getAttribute("aria-describedby") || ""} err-${index}`.trim());
          control.closest(".field, .check-field")?.append(message) ?? control.after(message);
        } else {
          control.querySelector("legend")?.after(message);
        }
      } else {
        item.textContent = error.message;
      }
      items.push(item);
    });
    list.replaceChildren(...items);
    const summary = document.querySelector("#error-summary");
    summary.hidden = false;
    this.say(`Your profile needs ${result.errors.length === 1 ? "one fix" : `${result.errors.length} fixes`}. The list below links to each field.`);
    return false;
  }

  /**
   * Generate the site from the profile, after checking it.
   *
   * :return: The generator's result, or null when the profile needs fixes.
   */
  async build() {
    if (!this.validate()) {
      return null;
    }
    this.say("Building your site… this takes a few seconds.");
    const result = await generateSite(this.cleanProfile(), await this.sources());
    if (!result.ok) {
      this.validate();
      return null;
    }
    return result;
  }

  /**
   * Show the generated page in the preview frame, without the assistant.
   */
  async preview() {
    try {
      const result = await this.build();
      if (!result) {
        return;
      }
      const files = result.files;
      if (this.previewUrl) {
        URL.revokeObjectURL(this.previewUrl);
      }
      this.previewUrl = URL.createObjectURL(new Blob([files.get("script.js")], {type: "text/javascript"}));
      const css = files.get("styles.css").replace(/<\/style/gi, "<\\/style");
      let html = files.get("index.html");
      html = html.replace('<link rel="stylesheet" href="styles.css">', `<style>${css}</style>`);
      html = html.replace('<link rel="icon" href="favicon.svg" type="image/svg+xml">', "");
      html = html.replace('<script type="module" src="script.js"></script>', `<script type="module" src="${this.previewUrl}"></script>`);
      html = html.replace('<script type="module" src="site.js"></script>', "");
      html = html.replace(/<p id="assistant-status" role="status">[^<]*<\/p>/, '<p id="assistant-status" role="status">Preview: the AI front door runs here once the site is published.</p>');
      const frame = document.querySelector("#preview-frame");
      document.querySelector("#preview-wrap").hidden = false;
      frame.srcdoc = html;
      this.say(`Preview ready: ${result.profile.name}. Scroll inside the frame to see the whole page.`, true);
    } catch (error) {
      this.say(`The preview failed: ${error.message}`);
    }
  }

  /**
   * Download the generated site as a .zip, in a folder named after the network.
   */
  async download() {
    try {
      const result = await this.build();
      if (!result) {
        return;
      }
      const folder = `${result.network}-front-door`;
      const entries = [...result.files].map(([path, data]) => ({path: path, data: data}));
      const zip = makeZip(entries, folder);
      const url = URL.createObjectURL(new Blob([zip], {type: "application/zip"}));
      const link = KitPage.el("a", {href: url, download: `${folder}.zip`});
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      this.say(`Downloaded ${folder}.zip (${entries.length} files, ${Math.round(zip.length / 1024)} KB). Unzip it and follow "Publish it for free" below.`, true);
    } catch (error) {
      this.say(`The download failed: ${error.message}`);
    }
  }
}

const page = new KitPage();
page.start().catch((error) => {
  document.querySelector("#build-status").textContent = `The kit could not start: ${error.message}`;
});
