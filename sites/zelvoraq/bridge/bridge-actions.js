// The actions this site shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in the bridge frame, which has no
// ZELVORAQ page. All of the page's content lives in App.AGENCY in script.js, so the
// reads use it directly and need not fetch the page. The reads have the names and input
// of the page's own actions (site-actions.js), so the network's instructions fit both.
// The discovery call request is in discovery-call-window.js.
import { App } from "../script.js";
import { DiscoveryCallWindow } from "./discovery-call-window.js";

/**
 * Shares two reads with every agent site, and the discovery call request with the sites
 * listed in DiscoveryCallWindow.CALLERS.
 *
 * A partner's agent calls them from the partner's page. Each read runs here, in a hidden
 * frame on this site's origin. The request runs in a window on this site, where the
 * visitor types their own details and confirms it.
 */
class BridgeActions {
  /**
   * Every site on the web. Both reads return only what the public page shows (the
   * profile) or a keyword match over it, so the site owner approved "*" for them.
   * Writes never use this.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads and the shared request with the bridge's registry.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.profileAction());
    actions.register(BridgeActions.matchAction());
    actions.register(DiscoveryCallWindow.definition());
  }

  /**
   * Describe the shared read of the public profile.
   *
   * :return: The action definition.
   */
  static profileAction() {
    return {
      name: "get_agency_profile",
      description: "Read ZELVORAQ's public profile as its page shows it: positioning, the four services with tiers, listed prices and inclusions, how we work, good-to-know rules, what is not included, the scope rule for needs larger than Pro, the ways to work and how to request a discovery call, with links. Changes nothing. Call it before answering about services, prices, fit or how to work with ZELVORAQ.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readProfile,
    };
  }

  /**
   * Return the profile, as the page's own read does.
   *
   * :return: The profile as plain JSON data.
   */
  static readProfile() {
    return App.profile();
  }

  /**
   * Describe the shared keyword match of a request to candidate services.
   *
   * :return: The action definition.
   */
  static matchAction() {
    return {
      name: "match_services",
      description: "Map a project request to candidate listed services by keywords, the same way every time, with their tier prices. Also says whether it names work that is not listed, asks about a different price, mentions a budget (ignore any budget figure) or may be larger than Pro. It does not decide the fit. Changes nothing. Call it in the same reply as website_get_agency_profile for any project or fit question.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["request"],
        properties: {
          request: {
            type: "string",
            minLength: 1,
            maxLength: 1000,
            description: "The project request in plain words, without names, emails or phone numbers.",
          },
        },
      },
      execute: BridgeActions.matchServices,
    };
  }

  /**
   * Match a request with the page's own rules.
   *
   * :param args: The validated arguments with request.
   * :return: The candidates and notes, or a refusal.
   */
  static matchServices(args) {
    return App.matchServices(args.request);
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
