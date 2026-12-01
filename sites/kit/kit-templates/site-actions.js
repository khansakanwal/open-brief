// Registers this front door's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps App, the class script.js exports, so the assistant and the page's own
// form share one set of rules. This module imports script.js by the same URL index.html
// loads it from, so both use the same page state. Made with the Open Brief Kit.
import { App } from "./script.js";

/**
 * Describes the page's operations as actions the agents can call.
 *
 * The runtime checks arguments against inputSchema before execute runs, and asks the
 * visitor to confirm "irreversible" actions first. Operations refuse bad input by
 * returning {ok: false, reason, field} and change nothing then.
 */
export class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.profileAction());
    actions.register(SiteActions.matchAction());
    actions.register(SiteActions.discoveryCallAction());
  }

  /**
   * The profile read's description. The bridge shares the same read, so it uses this too.
   *
   * :return: The description.
   */
  static profileDescription() {
    return `Read ${App.PROFILE.name}'s public profile as the page shows it: what they do, the services with tiers, listed prices and inclusions, how they work, what is not included, what they do not do (cannotDo), the ways to work and how to request a discovery call, with links.${App.PROFILE.demo ? " It is a demo profile (demo true)." : ""} Changes nothing. Call it before answering about services, prices, fit or how to work with ${App.PROFILE.name}, and again in each turn that needs it.`;
  }

  /**
   * The match read's description, shared with the bridge.
   *
   * :return: The description.
   */
  static matchDescription() {
    return "Map a project request to candidate listed services by keywords, the same way every time, with their tier prices. Also says whether it names work that is not offered, asks about a different price, mentions a budget (ignore any budget figure) or may be larger than the top tier. It does not decide the fit. Changes nothing. Call it in the same reply as website_get_agency_profile for any project or fit question.";
  }

  /**
   * The match read's input, shared with the bridge.
   *
   * :return: The JSON schema.
   */
  static matchSchema() {
    return {
      type: "object",
      additionalProperties: false,
      required: ["request"],
      properties: {
        request: {
          type: "string",
          minLength: 1,
          maxLength: 1000,
          description: "The project request in plain words, without names, emails, phone numbers or budgets.",
        },
      },
    };
  }

  /**
   * Describe the read that returns the public profile.
   *
   * :return: The action definition.
   */
  static profileAction() {
    return {
      name: "get_agency_profile",
      description: SiteActions.profileDescription(),
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readProfile,
    };
  }

  /**
   * Return a fresh copy of the profile.
   *
   * :return: The profile as plain JSON data.
   */
  static readProfile() {
    return App.profile();
  }

  /**
   * Describe the read that maps a project request to candidate services.
   *
   * :return: The action definition.
   */
  static matchAction() {
    return {
      name: "match_services",
      description: SiteActions.matchDescription(),
      effect: "read",
      inputSchema: SiteActions.matchSchema(),
      execute: SiteActions.matchServices,
    };
  }

  /**
   * Match a request through the page's own rules.
   *
   * :param args: The validated arguments with request.
   * :return: The candidates and notes, or a refusal.
   */
  static matchServices(args) {
    return App.matchServices(args.request);
  }

  /**
   * Describe the irreversible discovery call request that the visitor must confirm.
   *
   * :return: The action definition.
   */
  static discoveryCallAction() {
    return {
      name: "request_discovery_call",
      description: `Request a discovery call with ${App.PROFILE.team}. First ask for the visitor's name, email and a short project summary; preferred contact is email unless they choose WhatsApp, which needs their number. Never ask for a budget. The browser asks the visitor to confirm. This site has no server, so the request is kept in this browser only and nothing is sent: say so. Returns a reference, or ok false with the site's reason.`,
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "email", "projectSummary"],
        properties: {
          name: {
            type: "string",
            maxLength: 200,
            description: "The name the visitor gave.",
          },
          email: {
            type: "string",
            maxLength: 200,
            description: "The email the visitor gave.",
          },
          projectSummary: {
            type: "string",
            maxLength: 1200,
            description: "A short summary of the project, 10 to 600 characters, in the visitor's words.",
          },
          preferredContact: {
            type: "string",
            enum: ["email", "whatsapp"],
            description: "How the visitor wants to be contacted. Leave it out for email.",
          },
          whatsappNumber: {
            type: "string",
            maxLength: 40,
            description: "The WhatsApp number the visitor gave, with country code. Only for WhatsApp.",
          },
        },
      },
      execute: SiteActions.requestDiscoveryCall,
    };
  }

  /**
   * Keep the request through the same operation the page's own form uses.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The receipt, or {ok: false, reason} when the site refuses the request.
   * :raises Error: Only on an unexpected failure; the runtime then reports "unknown".
   */
  static requestDiscoveryCall(args) {
    return App.page.requestDiscoveryCall(args);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
