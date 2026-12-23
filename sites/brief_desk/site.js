// Mounts the assistant inside the Brief Desk page. Load it with:
//   <script type="module" src="site.js"></script>
// It also installs Brief Desk's budget guard on the runtime's engine (see guard()) and
// keeps each freelancer's own answer, so the page can check what the assistant records
// (see watchReplies()). It does not change the runtime's files.
// This is the URL index.html loads the page script from, so both share the one page object.
import { App } from "./script.js";

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page. Brief Desk has no irreversible action of its own: asking a
 * freelancer goes through the runtime's consent card, and a discovery call request opens
 * in the freelancer's own window.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Hello! Save your brief above and I'll ask each freelancer site in the directory whether it can do your project, after you allow each site. I fill in the comparison only from their own answers. Your budget stays on this page.";

  /**
   * The chat message the page's form sends when the visitor saves a brief. It holds no
   * brief text: the assistant reads the brief with website_get_brief.
   */
  static ASK_MESSAGE = "Please ask the freelancers in the directory about my saved brief.";

  /**
   * The words of the consent card's decline button, which the runtime calls "Decline".
   */
  static DECLINE_LABEL = "Don't send";

  /**
   * What the agent is told when Brief Desk stops a request that holds the budget figure.
   * It names no number.
   */
  static BLOCKED = "Brief Desk did not send this: it contains the visitor's budget figure, which never leaves this page. Write it again with only the project need and the timeline.";

  /**
   * The confirmation dialog's words for each irreversible action. Brief Desk has none:
   * its two writes only change this page's comparison, which the visitor can clear.
   */
  static DIALOGS = {};

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      AssistantMount.guard(booted.engine, new URL(document.URL).origin);
      AssistantMount.watchReplies(booted.engine.trace);
      App.onBriefSaved = AssistantMount.askFreelancers;
      // Without a key the chat cannot answer yet, unless the site pays for the model
      // (agent-manifest.json, llm_router.publisher_funded). This is the same test as the
      // runtime's "API key required" badge in runtime/ui.js.
      const needsKey = !booted.engine.mockLLM && !booted.engine.publisherFundedLLM
        && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Keep the budget figure on this page, in code, whatever the model writes:
   *
   * - a request to a freelancer's network that holds the figure is refused before its
   *   consent card, so nothing is fetched from that site;
   * - a call to an action a freelancer's bridge shares, such as a discovery call request,
   *   whose arguments hold the figure, is refused before it reaches that site;
   * - a chat message the visitor types has the figure hidden before it reaches the model.
   *
   * "Always allow" on a card skips only the card, not this check: the runtime calls
   * requestConsent() for every partner call.
   *
   * :param engine: The runtime engine, with requestConsent, actions.execute and streamTurn.
   * :param pageOrigin: This page's origin. Its own actions run here and send nothing.
   */
  static guard(engine, pageOrigin) {
    const askConsent = engine.requestConsent.bind(engine);
    engine.requestConsent = AssistantMount.guardedConsent.bind(null, askConsent);
    const execute = engine.actions.execute.bind(engine.actions);
    engine.actions.execute = AssistantMount.guardedExecute.bind(null, execute, pageOrigin);
    const streamTurn = engine.streamTurn.bind(engine);
    engine.streamTurn = AssistantMount.hiddenBudgetTurn.bind(null, streamTurn);
  }

  /**
   * Ask for consent to contact a partner, unless the request holds the budget figure.
   *
   * :param askConsent: The engine's own requestConsent.
   * :param info: What the card would show, with the request text.
   * :return: The visitor's answer.
   * :raises Error: AssistantMount.BLOCKED, which the agent gets as "Error from tool".
   */
  static async guardedConsent(askConsent, info) {
    if (App.page && App.page.budgetLeak(info && info.requestText)) {
      throw new Error(AssistantMount.BLOCKED);
    }
    return askConsent(info);
  }

  /**
   * Run a plan of actions, unless one of another site's actions gets the budget figure.
   *
   * :param execute: The registry's own execute.
   * :param pageOrigin: This page's origin.
   * :param plan: The prepared actions, each with entry and args.
   * :param confirm: The confirmation callback.
   * :param invocationId: The runtime's id for the call.
   * :return: The receipts.
   * :raises Error: AssistantMount.BLOCKED, before anything runs.
   */
  static async guardedExecute(execute, pageOrigin, plan, confirm, invocationId) {
    for (const step of plan) {
      const origin = new URL(step.entry.base).origin;
      if (origin !== pageOrigin && App.page && App.page.budgetLeak(JSON.stringify(step.args))) {
        throw new Error(AssistantMount.BLOCKED);
      }
    }
    return execute(plan, confirm, invocationId);
  }

  /**
   * Start a chat turn with the budget figure hidden from the visitor's message.
   *
   * :param streamTurn: The engine's own streamTurn.
   * :param text: The visitor's message.
   * :param options: The turn's options, unchanged.
   * :return: The turn's event stream.
   */
  static hiddenBudgetTurn(streamTurn, text, options) {
    const safe = App.page ? App.page.hideBudget(text) : text;
    return streamTurn(safe, options);
  }

  /**
   * Keep each directory freelancer's own answer, as the runtime reports it when that
   * freelancer's network finishes. record_freelancer_answer accepts only values found in it.
   *
   * :param trace: The runtime's trace bus.
   */
  static watchReplies(trace) {
    trace.addEventListener("event", AssistantMount.onTraceEvent);
  }

  /**
   * Note an agent's answer when it comes from a directory freelancer's network.
   *
   * :param event: The trace event, with detail.
   */
  static onTraceEvent(event) {
    const detail = event.detail || {};
    if (detail.phase !== "note" || detail.kind !== "agent_result" || !App.page) {
      return;
    }
    const networkUrl = AssistantMount.freelancerFor(detail.origin, detail.network);
    if (networkUrl) {
      App.page.noteReply(networkUrl, detail.text);
    }
  }

  /**
   * Find the directory entry for a network that ran in this browser.
   *
   * :param host: The host the runtime names the network by, such as "127.0.0.1:8080".
   * :param network: The network name.
   * :return: The entry's network URL, or null.
   */
  static freelancerFor(host, network) {
    for (const entry of App.freelancers()) {
      const url = new URL(entry.networkUrl);
      const name = url.pathname.split("/").filter(Boolean).pop();
      if (url.host === host && name === network) {
        return entry.networkUrl;
      }
    }
    return null;
  }

  /**
   * After the page's form saves a brief, send the fixed request to the chat, so the
   * assistant asks the freelancers. The message holds no brief text.
   */
  static askFreelancers() {
    const status = document.querySelector("#brief-status");
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    status.textContent = `${status.textContent} The assistant below will ask each freelancer site, after you allow it.`;
    document.querySelector("#assistant").scrollIntoView({block: "start"});
    if (input && send && !input.disabled) {
      input.value = AssistantMount.ASK_MESSAGE;
      send.click();
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline".
   */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    const card = AssistantMount.focusConsentCard(info);
    const decision = await answer;
    if (card && card.dataset) {
      // The runtime writes the same "done" line for every answer; this lets the page's
      // CSS show Allowed and Declined differently.
      card.dataset.decision = decision === "decline" ? "declined" : "allowed";
    }
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Show the whole request on the consent card. The runtime cuts the quoted request at
   * 140 characters (runtime/ui.js, ".ns-consent-req"), often mid-word, so the visitor
   * would not see everything that is sent. guardedConsent() has already refused any
   * request that holds the budget figure, so the full text is safe to show.
   *
   * :param card: The newest consent card.
   * :param info: What the runtime was asked to show, with the request text.
   */
  static showFullRequest(card, info) {
    const request = card.querySelector(".ns-consent-req");
    const text = info && typeof info.requestText === "string" ? info.requestText.trim() : "";
    if (request && text) {
      request.textContent = `\u201c${text}\u201d`;
    }
  }

  /**
   * Name the newest consent card after its title, for screen readers, and call its
   * decline button "Don't send". Move focus to that title when focus is in the chat or
   * on the page body, not from the page's own form. Show the whole request on it.
   *
   * :param info: What the runtime was asked to show, with the request text.
   * :return: The card, or null when none is shown.
   */
  static focusConsentCard(info) {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return null;
    }
    AssistantMount.showFullRequest(card, info);
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const decline = card.querySelector('button[data-d="decline"]');
    if (decline) {
      decline.textContent = AssistantMount.DECLINE_LABEL;
    }
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return card;
    }
    title.tabIndex = -1;
    title.focus();
    return card;
  }

  /**
   * Work out what the dialog says for one action. Brief Desk lists none in DIALOGS, so
   * this is kept only for the template's shape.
   *
   * :param item: An action waiting for confirmation.
   * :return: The title, sentence, button labels, details, exact call text and refusal.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action. Brief Desk has none.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: {} always.
   */
  static reviewDetails(action, args) {
    return {};
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
