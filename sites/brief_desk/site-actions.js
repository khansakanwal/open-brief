// Registers Brief Desk's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps App, the class script.js exports, so the assistant and the page share
// one set of rules. This module imports script.js by the same URL index.html loads it
// from, so both use the same page state. No action returns the budget: get_brief says only
// whether one was given, and check_budget says only "within budget", "above budget" or
// "no budget given".
import { App } from "./script.js";

/**
 * Describes the Brief Desk page's operations as actions the agents can call.
 *
 * The runtime checks arguments against inputSchema before execute runs. None of these
 * actions sends anything anywhere: the two writes change only this page's comparison,
 * which the visitor can clear and ask again.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.briefAction());
    actions.register(SiteActions.budgetAction());
    actions.register(SiteActions.recordAction());
    actions.register(SiteActions.clearAction());
  }

  /**
   * Describe the read that returns the brief, the directory and the comparison.
   *
   * :return: The action definition.
   */
  static briefAction() {
    return {
      name: "get_brief",
      description: "Read the visitor's saved brief (project description and timeline; the budget is never included, only whether one was given), the directory of freelancer sites with each one's partner tool name and own page link, and the comparison rows so far. Changes nothing. Call it first in each turn that needs the brief, the directory or the comparison.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readBrief,
    };
  }

  /**
   * Return a fresh copy of the brief as the assistant may see it.
   *
   * :return: The brief, directory and comparison as plain JSON data.
   */
  static readBrief() {
    return App.page.getBrief();
  }

  /**
   * Describe the read that compares a recorded starting price with the budget.
   *
   * :return: The action definition.
   */
  static budgetAction() {
    return {
      name: "check_budget",
      description: "Say whether a freelancer's listed starting price is within the visitor's budget. Returns only \"within budget\", \"above budget\" or \"no budget given\", never the budget. Only a starting price already recorded in the comparison is checked: record the answer first. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["starting_price_usd"],
        properties: {
          starting_price_usd: {
            type: "number",
            minimum: 0,
            maximum: 10000000,
            description: "The starting price in US dollars from a recorded comparison row, such as 499 for $499.",
          },
        },
      },
      execute: SiteActions.checkBudget,
    };
  }

  /**
   * Compare the price through the page's own rule.
   *
   * :param args: The validated arguments with starting_price_usd.
   * :return: The comparison word, or a refusal.
   */
  static checkBudget(args) {
    return App.page.checkBudget(args.starting_price_usd);
  }

  /**
   * Describe the write that records one freelancer's answer as a comparison row.
   *
   * :return: The action definition.
   */
  static recordAction() {
    return {
      name: "record_freelancer_answer",
      description: "Call it only when the visitor asks you to ask the freelancers, once for each freelancer after its partner tool returned. Fills that freelancer's row in the page's comparison, replacing an earlier row. Copy the verdict, service, price and ways to work exactly as the freelancer wrote them: the page refuses words that are not in that freelancer's own answer. Use \"Not asked\" when the visitor declined and \"Couldn't reach\" when the reply was empty, skipped or an error, with no other fields. Returns the row, or ok false with the reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["networkUrl", "verdict"],
        properties: {
          networkUrl: {
            type: "string",
            enum: SiteActions.directoryUrls(),
            description: "The freelancer's network URL from website_get_brief's directory.",
          },
          verdict: {
            type: "string",
            enum: App.VERDICTS,
            description: "The freelancer's own verdict, or Not asked or Couldn't reach.",
          },
          service: {
            type: "string",
            maxLength: 120,
            description: "The matching service, in the freelancer's words.",
          },
          startingPrice: {
            type: "string",
            maxLength: 40,
            description: "The listed starting price as the freelancer wrote it, such as $499.",
          },
          waysToWork: {
            type: "array",
            maxItems: 4,
            items: {
              type: "string",
              maxLength: 160,
            },
            description: "Each way to work the freelancer named, in its words.",
          },
        },
      },
      execute: SiteActions.recordAnswer,
    };
  }

  /**
   * List the directory's network URLs, for the schema's enum.
   *
   * :return: The URLs.
   */
  static directoryUrls() {
    const urls = [];
    for (const entry of App.freelancers()) {
      urls.push(entry.networkUrl);
    }
    return urls;
  }

  /**
   * Record the row through the page's own rules.
   *
   * :param args: The validated arguments.
   * :return: The row, or a refusal.
   */
  static recordAnswer(args) {
    return App.page.recordAnswer(args);
  }

  /**
   * Describe the write that empties the comparison.
   *
   * :return: The action definition.
   */
  static clearAction() {
    return {
      name: "clear_comparison",
      description: "Call it only when the visitor asks to clear or start the comparison again. Removes every row from the page's comparison; the brief stays. Returns how many rows were removed.",
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.clearComparison,
    };
  }

  /**
   * Clear the comparison through the page's own operation.
   *
   * :return: The receipt.
   */
  static clearComparison() {
    return App.page.clearComparison();
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
