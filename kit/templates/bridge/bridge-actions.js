// The actions this site shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in the bridge frame, which has no page.
// All of the page's content lives in App.PROFILE in script.js, so the reads use it
// directly and need not fetch the page. The reads have the names, descriptions and input
// of the page's own actions (site-actions.js), so the network's instructions fit both.
// The discovery call request is in discovery-call-window.js. Made with the Open Brief Kit.
import { App } from "../script.js";
import { SiteActions } from "../site-actions.js";
import { DiscoveryCallWindow } from "./discovery-call-window.js";

/**
 * Shares two reads with every agent site, and the discovery call request with the sites
 * listed in DiscoveryCallWindow.CALLERS (the profile's allowedWriteCallers).
 *
 * A partner's agent calls them from the partner's page. Each read runs here, in a hidden
 * frame on this site's origin. The request runs in a window on this site, where the
 * visitor types their own details and confirms it.
 */
class BridgeActions {
  /**
   * Every site on the web. Both reads return only what the public page shows (the
   * profile) or a keyword match over it. Writes never use this.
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
      description: SiteActions.profileDescription(),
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
      description: SiteActions.matchDescription(),
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: SiteActions.matchSchema(),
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
