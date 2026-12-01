// The discovery call request this site shares with other agent sites, such as a client's
// Brief Desk assistant. bridge-actions.js registers it. Made with the Open Brief Kit.
//
// A partner's write runs in a window on this site that the visitor sees, not in the
// partner's page. This module shows the project summary there and a form for the
// visitor's own details, with the site's stylesheet. The calling assistant gets back only
// a reference and what was done, never what the visitor typed.
import { App } from "../script.js";

/**
 * Shares the discovery call request, made in one call, with the checks the page's own
 * form uses (App.checkRequest).
 *
 * The window starts with no requests, like a fresh page. This site has no server, so
 * the request is kept only in this window and nothing is sent. A build with a backend
 * would send it in submit.
 */
export class DiscoveryCallWindow {
  /**
   * THE ALLOWED CALLERS: the only sites whose assistants may open this window, as exact
   * origins with the port. Never "*": the kit refuses it in allowedWriteCallers, and any
   * entry that is not one exact origin is dropped here too. Change them in
   * kit-profile.json and generate the site again.
   */
  static CALLERS = App.PROFILE.allowedWriteCallers.filter(DiscoveryCallWindow.isExactOrigin);

  /**
   * The visitor's own details, which the agents never see. Names match App.checkRequest.
   */
  static FIELDS = [
    {
      name: "name",
      label: "Your name",
      type: "text",
      autocomplete: "name",
      maxLength: App.LIMITS.name,
    },
    {
      name: "email",
      label: "Email",
      type: "email",
      autocomplete: "email",
      maxLength: App.LIMITS.email,
    },
    {
      name: "whatsappNumber",
      label: "WhatsApp number, with country code (only if you prefer WhatsApp)",
      type: "tel",
      autocomplete: "tel",
      maxLength: App.LIMITS.whatsapp,
    },
  ];

  /**
   * The site's name, for the window's header and title.
   */
  static SITE_NAME = App.PROFILE.name;

  /**
   * The confirm button's label, which says what it does.
   */
  static CONFIRM_LABEL = "Send my request";

  /**
   * Layout for this small window, on top of the site's stylesheet.
   */
  static STYLE = `
.request-window header { display: flex; align-items: center; gap: 12px; padding: 16px 20px; }
.request-window main { max-width: 600px; padding: 0 16px 32px; }
.request-window h1 { font-size: 1.6rem; margin: 8px 0; }
.request-window .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 8px; }
.request-window .secondary { background: transparent; color: var(--accent); }
.request-window fieldset { border: 0; margin: 0; padding: 0; }
.request-window legend { font-weight: 700; margin-bottom: 12px; }
`;

  /**
   * The requests kept in this window, in memory only.
   */
  static requests = [];

  /**
   * Describe the shared request.
   *
   * :return: The action definition.
   */
  static definition() {
    return {
      name: "request_discovery_call",
      description: `Request a discovery call with ${App.PROFILE.team} in one call, with a short project summary. A window opens on ${App.PROFILE.name}'s site, where the visitor checks it and types their own name, email and preferred contact, so never ask for them or for a budget. It returns only once the visitor has confirmed or cancelled there. That site has no server, so the request stays in that window and nothing is sent. Returns a reference, or ok false with the site's reason, such as the visitor cancelling.`,
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: DiscoveryCallWindow.CALLERS,
      // The form below shows the request and asks the visitor to confirm or cancel, so the
      // bridge's generic dialog of the raw arguments is not needed.
      confirmsInWindow: true,
      // Only what the agent knows. Never names, emails, phone numbers or budgets.
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["projectSummary"],
        properties: {
          projectSummary: {
            type: "string",
            maxLength: 1200,
            description: "A short summary of the project, 10 to 600 characters, with no names, emails, phone numbers or budget.",
          },
          preferredContact: {
            type: "string",
            enum: ["email", "whatsapp"],
            description: "How the visitor wants to be contacted, if they said. They can change it in the window.",
          },
        },
      },
      execute: DiscoveryCallWindow.start,
    };
  }

  /**
   * Check the summary with the site's rules, then ask the visitor in this window.
   *
   * :param args: The validated request.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the result or the visitor's cancel.
   */
  static start(args, context) {
    const summary = String(args.projectSummary || "").trim();
    const refused = App.checkSummary(summary);
    if (refused !== null) {
      return refused;
    }
    const state = {
      summary: summary,
      preferredContact: args.preferredContact || "email",
      caller: DiscoveryCallWindow.hostOf(context?.callerOrigin),
      done: false,
    };
    return new Promise(DiscoveryCallWindow.showForm.bind(null, state));
  }

  /**
   * Show the request and the details form, and wait for the visitor.
   *
   * :param state: The summary, the contact choice, the caller and whether the form is done.
   * :param resolve: Resolves the action with its result.
   */
  static showForm(state, resolve) {
    state.resolve = resolve;
    document.title = `Discovery call request · ${DiscoveryCallWindow.SITE_NAME}`;
    DiscoveryCallWindow.addStyles();
    document.body.classList.add("request-window");
    const box = DiscoveryCallWindow.element("main", "");
    box.append(
      DiscoveryCallWindow.intro(state),
      DiscoveryCallWindow.summaryCard(state),
      DiscoveryCallWindow.form(state, box),
    );
    document.body.append(DiscoveryCallWindow.header(), box);
    state.form.elements.name.focus();
  }

  /**
   * Add the site's stylesheet and this window's layout to the page head.
   */
  static addStyles() {
    // Resolved from this module, so the bridge page's own location does not matter.
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.href = new URL("../favicon.svg", import.meta.url).href;
    document.head.append(sheet, icon, DiscoveryCallWindow.element("style", DiscoveryCallWindow.STYLE));
  }

  /**
   * Make the site's header, with its name, so the visitor sees whose window this is.
   *
   * :return: The header element.
   */
  static header() {
    const header = document.createElement("header");
    header.className = "site-header";
    header.append(DiscoveryCallWindow.element("span", DiscoveryCallWindow.SITE_NAME, "brand"));
    return header;
  }

  /**
   * Say which site asked for this, and where the visitor's details go.
   *
   * :param state: The window's state, with the caller's host.
   * :return: The intro section.
   */
  static intro(state) {
    const intro = DiscoveryCallWindow.element("section", "");
    intro.append(
      DiscoveryCallWindow.element("h1", "Request a discovery call"),
      DiscoveryCallWindow.element("p", `The assistant on ${state.caller} asked ${DiscoveryCallWindow.SITE_NAME} to request a discovery call for you. Type your details here, not in the chat. When you confirm, its chat gets a reference, not your details.`),
      DiscoveryCallWindow.element("p", App.discoveryNote(), "callout"),
    );
    return intro;
  }

  /**
   * Show the project summary the assistant sent, and what happens next.
   *
   * :param state: The window's state, with the summary.
   * :return: The summary section.
   */
  static summaryCard(state) {
    const card = DiscoveryCallWindow.element("section", "", "panel");
    card.setAttribute("aria-label", "What you are confirming");
    card.append(
      DiscoveryCallWindow.element("h2", "Your project"),
      DiscoveryCallWindow.element("p", state.summary),
      DiscoveryCallWindow.element("p", `Final scope, price and timeline are confirmed by ${App.PROFILE.team} after a short discovery call.`),
    );
    return card;
  }

  /**
   * Make the details form, with the confirm button and Cancel.
   *
   * :param state: The window's state. The form and its error lines are stored on it.
   * :param box: The window's content, replaced once the visitor confirms or cancels.
   * :return: The form.
   */
  static form(state, box) {
    const form = DiscoveryCallWindow.element("form", "", "panel");
    form.noValidate = true;
    state.form = form;
    state.messages = {};
    const fieldset = document.createElement("fieldset");
    fieldset.append(DiscoveryCallWindow.element("legend", "Your details"));
    for (const field of DiscoveryCallWindow.FIELDS.slice(0, 2)) {
      fieldset.append(DiscoveryCallWindow.field(state, field));
    }
    fieldset.append(DiscoveryCallWindow.contactField(state));
    fieldset.append(DiscoveryCallWindow.field(state, DiscoveryCallWindow.FIELDS[2]));
    const confirmButton = DiscoveryCallWindow.element("button", DiscoveryCallWindow.CONFIRM_LABEL);
    confirmButton.type = "submit";
    const cancelButton = DiscoveryCallWindow.element("button", "Cancel", "secondary");
    cancelButton.type = "button";
    const actions = DiscoveryCallWindow.element("div", "", "actions");
    actions.append(confirmButton, cancelButton);
    form.append(fieldset, actions);
    form.addEventListener("submit", DiscoveryCallWindow.submit.bind(null, state, box));
    cancelButton.addEventListener("click", DiscoveryCallWindow.cancel.bind(null, state, box));
    return form;
  }

  /**
   * Make the preferred contact select, with the choice the assistant passed.
   *
   * :param state: The window's state. The field's error line is stored on it.
   * :return: The field's wrapper.
   */
  static contactField(state) {
    const wrap = DiscoveryCallWindow.element("div", "", "field");
    const label = DiscoveryCallWindow.element("label", "Preferred contact");
    label.htmlFor = "write-preferredContact";
    const select = document.createElement("select");
    select.id = "write-preferredContact";
    select.name = "preferredContact";
    for (const [value, text] of Object.entries(App.CONTACTS)) {
      const option = DiscoveryCallWindow.element("option", text);
      option.value = value;
      option.selected = value === state.preferredContact;
      select.append(option);
    }
    state.messages.preferredContact = DiscoveryCallWindow.message("preferredContact");
    select.setAttribute("aria-describedby", state.messages.preferredContact.id);
    wrap.append(label, select, state.messages.preferredContact);
    return wrap;
  }

  /**
   * Make one labelled input with its error line.
   *
   * :param state: The window's state. The field's error line is stored on it.
   * :param field: The field from FIELDS.
   * :return: The field's wrapper.
   */
  static field(state, field) {
    const id = `write-${field.name}`;
    const wrap = DiscoveryCallWindow.element("div", "", "field");
    const label = DiscoveryCallWindow.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    input.id = id;
    input.name = field.name;
    input.type = field.type;
    input.autocomplete = field.autocomplete;
    input.maxLength = field.maxLength;
    input.required = field.name !== "whatsappNumber";
    state.messages[field.name] = DiscoveryCallWindow.message(field.name);
    input.setAttribute("aria-describedby", state.messages[field.name].id);
    wrap.append(label, input, state.messages[field.name]);
    return wrap;
  }

  /**
   * Check the details with the site's rules, and keep the request when they pass.
   *
   * :param state: The window's state, with the form, the summary and the resolver.
   * :param box: The window's content, replaced once the request is kept.
   * :param event: The submit event.
   */
  static submit(state, box, event) {
    event.preventDefault();
    if (state.done) {
      return;
    }
    const elements = state.form.elements;
    const check = App.checkRequest({
      name: elements.name.value,
      email: elements.email.value,
      projectSummary: state.summary,
      preferredContact: elements.preferredContact.value,
      whatsappNumber: elements.whatsappNumber.value,
    });
    DiscoveryCallWindow.showErrors(state, check.ok ? {} : {[check.field]: check.reason});
    if (!check.ok) {
      return;
    }
    const record = App.requestFrom(check, DiscoveryCallWindow.requests.length + 1);
    DiscoveryCallWindow.requests.push(record);
    state.done = true;
    box.replaceChildren(DiscoveryCallWindow.confirmation(state, record, check));
    state.resolve(DiscoveryCallWindow.result(record));
  }

  /**
   * Show each error under its field, mark the field invalid, and focus the first one.
   *
   * :param state: The window's state, with the form and its error lines.
   * :param errors: The errors by field name, empty when all is fine.
   */
  static showErrors(state, errors) {
    let first = null;
    for (const name of Object.keys(state.messages)) {
      const text = errors[name] || "";
      state.messages[name].textContent = text;
      state.messages[name].hidden = !text;
      const input = state.form.elements[name];
      if (input) {
        input.setAttribute("aria-invalid", text ? "true" : "false");
        if (text && !first) {
          first = input;
        }
      }
    }
    first?.focus();
  }

  /**
   * Show the kept request in this window, so the visitor can check their details here.
   *
   * :param state: The window's state, with the caller's host.
   * :param record: The kept request.
   * :param check: The passed check, with the contact's label.
   * :return: The confirmation section.
   */
  static confirmation(state, record, check) {
    const box = DiscoveryCallWindow.element("section", "", "panel confirmation");
    box.append(
      DiscoveryCallWindow.element("h2", "Request saved in this window"),
      DiscoveryCallWindow.element("p", `Request ${record.reference} for ${record.name}. Preferred contact: ${check.contactLabel}.`),
      DiscoveryCallWindow.element("p", `Nothing has been sent to ${App.PROFILE.team} yet: this site has no server.`),
      DiscoveryCallWindow.element("p", `This window closes now. The chat on ${state.caller} shows the reference too.`),
    );
    return box;
  }

  /**
   * End the action without a request, after the visitor clicks Cancel.
   *
   * :param state: The resolver, the caller's host and whether the form is done.
   * :param box: The window's content.
   */
  static cancel(state, box) {
    if (state.done) {
      return;
    }
    state.done = true;
    const notice = DiscoveryCallWindow.element("section", "", "panel");
    notice.append(
      DiscoveryCallWindow.element("h2", "Cancelled"),
      DiscoveryCallWindow.element("p", `Nothing was kept or sent. This window closes now, and the chat on ${state.caller} carries on.`),
    );
    box.replaceChildren(notice);
    state.resolve({
      ok: false,
      reason: `The visitor cancelled in ${DiscoveryCallWindow.SITE_NAME}'s window. Nothing was kept or sent.`,
    });
  }

  /**
   * Describe the result for the calling assistant: the page's own receipt, which leaves
   * out the visitor's name, email, number and summary.
   *
   * :param record: The kept request.
   * :return: The reference and what was done.
   */
  static result(record) {
    return {
      ...App.receipt(record),
      note: `The visitor confirmed in ${DiscoveryCallWindow.SITE_NAME}'s window, which has now closed. That site has no server, so the request was kept in that window only: nothing was emailed or sent to ${App.PROFILE.team} yet.`,
    };
  }

  /**
   * Tell whether a caller is one exact origin (never "*", no path).
   *
   * :param origin: The configured caller.
   * :return: True when it is an exact http(s) origin.
   */
  static isExactOrigin(origin) {
    try {
      return origin !== "*" && new URL(origin).origin === origin;
    } catch {
      return false;
    }
  }

  /**
   * Give the host of the calling site, for the window's text.
   *
   * :param origin: The caller's origin from the bridge, if any.
   * :return: The host, or "another site" when the origin is missing or not a URL.
   */
  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  /**
   * Make an element with text and an optional class.
   *
   * :param tag: The tag name.
   * :param text: The text.
   * :param className: The class, or "" for none.
   * :return: The element.
   */
  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  /**
   * Make a hidden error line for one field.
   *
   * :param name: The field's name, for the line's id.
   * :return: The element.
   */
  static message(name) {
    const line = DiscoveryCallWindow.element("p", "", "field-error");
    line.id = `write-${name}-error`;
    line.hidden = true;
    return line;
  }
}
