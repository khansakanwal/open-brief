// The Open Brief Kit profile: what it holds, how it is checked, and the defaults the
// generator fills in. This module runs unchanged in Node (the CLI and tests) and in the
// browser (the kit page), so it imports nothing.
//
// validateProfile() never throws on bad input. It returns every problem it finds, each
// with the field's path (such as "services.0.tiers.1.price_usd") and a plain sentence a
// person without coding experience can act on.

/**
 * The profile's fields, for the documentation and for "unknown field" messages.
 */
export const PROFILE_FIELDS = {
  name: "Your business or freelance name, as clients know it.",
  tagline: "One line that says what you do, shown as the page headline.",
  about: "A short paragraph about your work (up to 600 characters).",
  services: "The services you offer, each with an id, name, summary and price tiers.",
  notIncluded: "Costs or work your prices do not include (can be empty).",
  waysToWork: "How clients can hire you: direct, or through a platform such as Fiverr or Upwork.",
  cannotDo: "An honest list of work you do not do, so the agent says Not a fit.",
  links: "Your profiles elsewhere, such as Fiverr or LinkedIn (can be empty).",
  theme: "Colours: primary, accent and background as #rrggbb, and mode light or dark.",
  demo: "true for a fictional demo profile. The page and every agent answer then say so.",
  allowedWriteCallers: "The exact web origins (such as https://brief-desk.example) whose assistants may open your call-request window. Never \"*\".",
  // Optional fields.
  networkName: "Optional. The agent network's name: lowercase letters, digits and _. Default: from the name.",
  team: "Optional. How the agent refers to you, such as \"the Acme team\". Default: \"the <name> team\".",
  howWeWork: "Optional. A few short lines on how you work.",
  goodToKnow: "Optional. Short notes clients often ask about.",
  scopeNote: "Optional. What happens when a need is larger than your top tier.",
  scaleKeywords: "Optional. Words that suggest a need larger than your top tier.",
  notListedKeywords: "Optional. Words for work you do not do (such as \"logo*\"), so the agent spots it.",
  sampleQueries: "Optional. Up to 5 example questions visitors might ask.",
  sameOwnerSites: "Optional. Up to 5 other web origins you own, such as your main website (https://www.example.com). Each should list this site back in its own /.well-known/open-brief-identity.json, so assistants can confirm the link.",
  freeModelRouter: "Optional. The https address (ending in /v1) of an OpenAI-compatible model router that pays for your visitors' chats, so they need no AI key of their own. Use only a router you run or may use.",
};

/**
 * The fields of one service.
 */
export const SERVICE_FIELDS = ["id", "name", "summary", "tiers", "examples", "flagship", "keywords"];

/**
 * The fields of one tier.
 */
export const TIER_FIELDS = ["name", "price_usd", "includes"];

/**
 * The fields of one way to work.
 */
export const WAY_FIELDS = ["label", "url", "appliesTo", "note"];

/**
 * The fields of one link.
 */
export const LINK_FIELDS = ["label", "url"];

/**
 * The fields of the theme.
 */
export const THEME_FIELDS = ["primary", "accent", "background", "mode"];

/**
 * Words a visitor may use to ask for a different price. The generated site only spots
 * them, so the agent can say that price questions go to the freelancer directly.
 */
export const PRICE_CHANGE_KEYWORDS = ["discount*", "% off", "percent off", "cheaper", "lower price*", "lower the price", "negotiat*", "coupon*", "promo code*", "best price"];

/**
 * The demo banner, on the page and at the start of every agent answer.
 */
export const DEMO_NOTE = "Demo profile — not a real business. Prices are illustrative.";

/**
 * Words public copy must not use: the sites never offer or promise price changes.
 */
const PRICE_CHANGE_COPY = [/discount/i, /negotiab/i, /\d\s?% off/i, /coupon/i];

/**
 * Text that looks like an unfinished template.
 */
const PLACEHOLDER_TEXT = [/\bTODO\b/, /\bTBD\b/, /lorem ipsum/i, /\{\{/, /__KIT_/, /<[^<>]{1,40}>/, /\[(?:your|insert)[^\]]*\]/i];

/**
 * Characters that would break the agent network file or the page, in the name and the
 * service names that appear there.
 */
const UNSAFE_NAME = /[{}"\\<>`]/;

/**
 * The host names a browser treats as this computer. Only these may use http.
 */
const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Small words left out of keywords made from a service name.
 */
const STOP_WORDS = new Set(["and", "for", "the", "with", "your", "from", "into", "only", "that", "this", "our", "you"]);

/**
 * Collects problems while a profile is checked.
 */
class Checker {
  /**
   * Start with no problems.
   */
  constructor() {
    this.errors = [];
  }

  /**
   * Record one problem.
   *
   * :param path: The field's path, such as "services.0.name", or "" for the whole profile.
   * :param message: What is wrong and how to fix it.
   */
  add(path, message) {
    this.errors.push({path: path, message: message});
  }

  /**
   * Check that a value is an object with only the known keys.
   *
   * :param value: The value.
   * :param path: Its path.
   * :param known: The allowed keys.
   * :param label: What the object is, for messages.
   * :return: True when it is a plain object.
   */
  object(value, path, known, label) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      this.add(path, `${label} must be an object with fields such as ${known.slice(0, 3).map(quote).join(", ")}.`);
      return false;
    }
    for (const key of Object.keys(value)) {
      if (!known.includes(key)) {
        const near = nearest(key, known);
        this.add(join(path, key), `Unknown field ${quote(key)} in ${label}.${near ? ` Did you mean ${quote(near)}?` : ` Allowed: ${known.map(quote).join(", ")}.`}`);
      }
    }
    return true;
  }

  /**
   * Check a text field.
   *
   * :param value: The value.
   * :param path: Its path.
   * :param label: What the field is, for messages.
   * :param options: min, max, optional, name (stricter characters), copy (public copy).
   * :return: True when it is fine.
   */
  text(value, path, label, options = {}) {
    const min = options.min ?? 1;
    const max = options.max ?? 200;
    if (value === undefined && options.optional) {
      return true;
    }
    if (typeof value !== "string") {
      this.add(path, `${label} is missing. Write it as text in quotes.`);
      return false;
    }
    const trimmed = value.trim();
    if (trimmed.length < min) {
      this.add(path, trimmed.length === 0 ? `${label} is empty. Please fill it in.` : `${label} needs at least ${min} characters.`);
      return false;
    }
    if (trimmed.length > max) {
      this.add(path, `${label} is ${trimmed.length} characters long. Please keep it to ${max}.`);
      return false;
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) {
      this.add(path, `${label} contains invisible control characters. Please retype it.`);
      return false;
    }
    if (options.name && UNSAFE_NAME.test(value)) {
      this.add(path, `${label} cannot contain these characters: { } " \\ < > \`.`);
      return false;
    }
    for (const pattern of PLACEHOLDER_TEXT) {
      if (pattern.test(value)) {
        this.add(path, `${label} still looks like template text (${quote(value.match(pattern)[0])}). Replace it with your own words.`);
        return false;
      }
    }
    if (options.copy !== false) {
      for (const pattern of PRICE_CHANGE_COPY) {
        if (pattern.test(value)) {
          this.add(path, `${label} mentions ${quote(value.match(pattern)[0])}. Kit sites never offer price changes: the agent sends price questions to you directly. Please remove it.`);
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Check a list.
   *
   * :param value: The value.
   * :param path: Its path.
   * :param label: What the list is, for messages.
   * :param min: The fewest items.
   * :param max: The most items.
   * :param optional: True when the list may be left out.
   * :return: True when it is a list of the right length.
   */
  list(value, path, label, min, max, optional = false) {
    if (value === undefined && optional) {
      return false;
    }
    if (!Array.isArray(value)) {
      this.add(path, `${label} must be a list in square brackets [ ]${min === 0 ? ", even if it is empty" : ""}.`);
      return false;
    }
    if (value.length < min) {
      this.add(path, min === 1 ? `${label} needs at least one entry.` : `${label} needs at least ${min} entries.`);
      return false;
    }
    if (value.length > max) {
      this.add(path, `${label} has ${value.length} entries. Please keep it to ${max}.`);
      return false;
    }
    return true;
  }

  /**
   * Check a list of short texts.
   *
   * :param value: The value.
   * :param path: Its path.
   * :param label: What the list is.
   * :param min: The fewest items.
   * :param max: The most items.
   * :param itemMax: The longest item.
   * :param optional: True when the list may be left out.
   * :param copy: False for text that is not the site's own copy, such as visitor questions.
   */
  texts(value, path, label, min, max, itemMax, optional = false, copy = true) {
    if (!this.list(value, path, label, min, max, optional)) {
      return;
    }
    value.forEach((item, index) => this.text(item, join(path, index), `${label}, entry ${index + 1},`, {max: itemMax, copy: copy}));
    const seen = new Set();
    value.forEach((item, index) => {
      const key = typeof item === "string" ? item.trim().toLowerCase() : item;
      if (seen.has(key)) {
        this.add(join(path, index), `${label}, entry ${index + 1}, repeats an earlier entry.`);
      }
      seen.add(key);
    });
  }

  /**
   * Check a list of keywords: lowercase words, optionally ending in "*".
   *
   * :param value: The value.
   * :param path: Its path.
   * :param label: What the list is.
   */
  keywords(value, path, label) {
    if (!this.list(value, path, label, 1, 40, true)) {
      return;
    }
    value.forEach((item, index) => {
      if (typeof item !== "string" || !/^[a-z0-9%][a-z0-9 '&/%+.-]{0,38}\*?$/.test(item)) {
        this.add(join(path, index), `${label}, entry ${index + 1}, must be a short lowercase word or phrase, such as "logo*" (a * at the end also matches longer words).`);
      }
    });
  }

  /**
   * Check a web address.
   *
   * :param value: The value.
   * :param path: Its path.
   * :param label: What the address is.
   * :return: True when it is an http(s) address that is allowed.
   */
  url(value, path, label) {
    if (typeof value !== "string" || !value.trim()) {
      this.add(path, `${label} is empty. Use a full address that starts with https://.`);
      return false;
    }
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      this.add(path, `${label} ${quote(value)} is not a full web address. Start it with https://.`);
      return false;
    }
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && LOOPBACK.includes(parsed.hostname))) {
      this.add(path, `${label} must start with https:// (http:// is only allowed for this computer, such as http://localhost:8081).`);
      return false;
    }
    if (parsed.username || parsed.password) {
      this.add(path, `${label} must not contain a user name or password.`);
      return false;
    }
    if (value.length > 300) {
      this.add(path, `${label} is too long. Please keep web addresses to 300 characters.`);
      return false;
    }
    return true;
  }

  /**
   * Check a colour.
   *
   * :param value: The value.
   * :param path: Its path.
   * :param label: What the colour is for.
   * :return: The colour as #rrggbb, or null when it is not a colour.
   */
  color(value, path, label) {
    const hex = typeof value === "string" ? normalizeHex(value) : null;
    if (hex === null) {
      this.add(path, `${label} must be a colour like "#1f6feb" (a # and six hex digits).`);
    }
    return hex;
  }
}

/**
 * Put a value in quotes for a message.
 *
 * :param value: The value.
 * :return: The quoted text.
 */
function quote(value) {
  return `"${String(value)}"`;
}

/**
 * Join a path and a key.
 *
 * :param path: The parent path, or "".
 * :param key: The key or index.
 * :return: The joined path.
 */
function join(path, key) {
  return path === "" ? String(key) : `${path}.${key}`;
}

/**
 * Find the known key closest to a typo, by edit distance.
 *
 * :param key: The unknown key.
 * :param known: The known keys.
 * :return: The closest key, or null when none is close.
 */
function nearest(key, known) {
  let best = null;
  let bestDistance = 3;
  for (const candidate of known) {
    const distance = editDistance(key.toLowerCase(), candidate.toLowerCase());
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Count the single-character edits between two words.
 *
 * :param a: One word.
 * :param b: The other word.
 * :return: The Levenshtein distance.
 */
function editDistance(a, b) {
  let previous = Array.from({length: b.length + 1}, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * Turn "#abc" or "#AABBCC" into "#aabbcc".
 *
 * :param value: The colour text.
 * :return: The colour, or null when it is not a hex colour.
 */
export function normalizeHex(value) {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) {
    return null;
  }
  const hex = match[1].length === 3 ? [...match[1]].map((c) => c + c).join("") : match[1];
  return `#${hex.toLowerCase()}`;
}

/**
 * The relative luminance of a colour, as WCAG defines it.
 *
 * :param hex: A #rrggbb colour.
 * :return: The luminance, from 0 to 1.
 */
export function luminance(hex) {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/**
 * The WCAG contrast ratio of two colours.
 *
 * :param a: One #rrggbb colour.
 * :param b: The other.
 * :return: The ratio, from 1 to 21.
 */
export function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * The page's text colour for a mode.
 *
 * :param mode: "light" or "dark".
 * :return: A #rrggbb colour.
 */
export function textColor(mode) {
  return mode === "dark" ? "#f5f7fa" : "#14181f";
}

/**
 * Make a network name from a business name: lowercase letters, digits and "_".
 *
 * :param name: The name.
 * :return: The network name.
 */
export function networkNameFrom(name) {
  let slug = String(name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30).replace(/_+$/g, "");
  if (!/^[a-z]/.test(slug)) {
    slug = `site_${slug}`.replace(/_+$/g, "");
  }
  return slug.length >= 2 ? slug : "front_door";
}

/**
 * Make keywords from a service name, when the profile gives none: the whole name and
 * each word of four letters or more, lowercased.
 *
 * :param name: The service name.
 * :return: The keywords.
 */
export function keywordsFrom(name) {
  const words = [name.toLowerCase().replace(/[^a-z0-9 &/'-]+/g, " ").replace(/\s+/g, " ").trim()];
  for (const word of name.toLowerCase().split(/[^a-z0-9-]+/)) {
    if (word.length >= 4 && !STOP_WORDS.has(word) && !words.includes(word)) {
      words.push(word);
    }
  }
  return words.filter(Boolean);
}

/**
 * Check a profile.
 *
 * :param profile: The parsed profile JSON.
 * :return: {ok, errors}, where each error has path and message.
 */
export function validateProfile(profile) {
  const check = new Checker();
  if (!check.object(profile, "", Object.keys(PROFILE_FIELDS), "The profile")) {
    return {ok: false, errors: check.errors};
  }
  check.text(profile.name, "name", "name", {max: 60, name: true});
  check.text(profile.tagline, "tagline", "tagline", {min: 10, max: 140});
  check.text(profile.about, "about", "about", {min: 20, max: 600});
  const serviceIds = [];
  if (check.list(profile.services, "services", "services", 1, 8)) {
    profile.services.forEach((service, index) => {
      const path = `services.${index}`;
      const label = `Service ${index + 1}`;
      if (!check.object(service, path, SERVICE_FIELDS, label)) {
        return;
      }
      if (typeof service.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(service.id) || service.id.length > 40) {
        check.add(`${path}.id`, `${label}'s id must be short lowercase words joined by dashes, such as "logo-design".`);
      } else if (serviceIds.includes(service.id)) {
        check.add(`${path}.id`, `${label}'s id ${quote(service.id)} is already used by another service.`);
      }
      serviceIds.push(service.id);
      check.text(service.name, `${path}.name`, `${label}'s name`, {max: 60, name: true});
      check.text(service.summary, `${path}.summary`, `${label}'s summary`, {min: 10, max: 300});
      if (check.list(service.tiers, `${path}.tiers`, `${label}'s tiers`, 1, 5)) {
        const tierNames = new Set();
        service.tiers.forEach((tier, tierIndex) => {
          const tierPath = `${path}.tiers.${tierIndex}`;
          const tierLabel = `${label}, tier ${tierIndex + 1}`;
          if (!check.object(tier, tierPath, TIER_FIELDS, tierLabel)) {
            return;
          }
          if (check.text(tier.name, `${tierPath}.name`, `${tierLabel}'s name`, {max: 40, name: true})) {
            if (tierNames.has(tier.name.trim().toLowerCase())) {
              check.add(`${tierPath}.name`, `${tierLabel}'s name repeats another tier of this service.`);
            }
            tierNames.add(tier.name.trim().toLowerCase());
          }
          if (typeof tier.price_usd !== "number" || !Number.isInteger(tier.price_usd) || tier.price_usd < 1 || tier.price_usd > 1000000) {
            check.add(`${tierPath}.price_usd`, `${tierLabel}'s price_usd must be a whole number of US dollars, such as 450 (no $ sign or quotes).`);
          }
          if (tier.includes !== undefined) {
            check.texts(tier.includes, `${tierPath}.includes`, `${tierLabel}'s includes`, 0, 12, 120);
          }
        });
      }
      if (service.examples !== undefined) {
        check.texts(service.examples, `${path}.examples`, `${label}'s examples`, 0, 8, 160);
      }
      if (service.flagship !== undefined && typeof service.flagship !== "boolean") {
        check.add(`${path}.flagship`, `${label}'s flagship must be true or false.`);
      }
      check.keywords(service.keywords, `${path}.keywords`, `${label}'s keywords`);
    });
  }
  check.texts(profile.notIncluded, "notIncluded", "notIncluded", 0, 12, 160);
  if (check.list(profile.waysToWork, "waysToWork", "waysToWork", 1, 6)) {
    profile.waysToWork.forEach((way, index) => {
      const path = `waysToWork.${index}`;
      const label = `Way to work ${index + 1}`;
      if (!check.object(way, path, WAY_FIELDS, label)) {
        return;
      }
      check.text(way.label, `${path}.label`, `${label}'s label`, {max: 80, name: true});
      if (way.url !== undefined) {
        check.url(way.url, `${path}.url`, `${label}'s url`);
      }
      check.text(way.note, `${path}.note`, `${label}'s note`, {max: 200, optional: true});
      if (check.list(way.appliesTo, `${path}.appliesTo`, `${label}'s appliesTo`, 1, 8)) {
        way.appliesTo.forEach((id, idIndex) => {
          if (!serviceIds.includes(id)) {
            check.add(`${path}.appliesTo.${idIndex}`, `${label} applies to ${quote(id)}, but no service has that id. Use one of: ${serviceIds.map(quote).join(", ")}.`);
          }
        });
      }
    });
  }
  check.texts(profile.cannotDo, "cannotDo", "cannotDo", 1, 12, 160);
  if (check.list(profile.links, "links", "links", 0, 8)) {
    profile.links.forEach((link, index) => {
      const path = `links.${index}`;
      if (check.object(link, path, LINK_FIELDS, `Link ${index + 1}`)) {
        check.text(link.label, `${path}.label`, `Link ${index + 1}'s label`, {max: 60, name: true});
        check.url(link.url, `${path}.url`, `Link ${index + 1}'s url`);
      }
    });
  }
  if (check.object(profile.theme, "theme", THEME_FIELDS, "theme")) {
    const theme = profile.theme;
    const primary = check.color(theme.primary, "theme.primary", "theme.primary");
    const accent = check.color(theme.accent, "theme.accent", "theme.accent");
    const background = check.color(theme.background, "theme.background", "theme.background");
    if (theme.mode !== "light" && theme.mode !== "dark") {
      check.add("theme.mode", "theme.mode must be \"light\" or \"dark\".");
    } else if (background !== null) {
      const text = textColor(theme.mode);
      const ratio = contrast(text, background);
      if (ratio < 7) {
        check.add("theme.background", `With mode ${quote(theme.mode)}, text on ${background} has a contrast of ${ratio.toFixed(1)}:1. It needs 7:1. ${theme.mode === "dark" ? "Use a darker background, or mode \"light\"." : "Use a lighter background, or mode \"dark\"."}`);
      }
      if (accent !== null && contrast(accent, background) < 4.5) {
        check.add("theme.accent", `The accent ${accent} on the background ${background} has a contrast of ${contrast(accent, background).toFixed(1)}:1. Links and prices use it, so it needs at least 4.5:1. Pick a ${theme.mode === "dark" ? "lighter" : "darker"} accent.`);
      }
      if (primary !== null && Math.max(contrast(primary, "#ffffff"), contrast(primary, "#000000")) < 4.5) {
        check.add("theme.primary", `Button text cannot be read on ${primary}. Pick a clearly darker or lighter primary colour.`);
      }
    }
  }
  if (typeof profile.demo !== "boolean") {
    check.add("demo", "demo must be true (a fictional demo profile) or false (a real business).");
  }
  if (check.list(profile.allowedWriteCallers, "allowedWriteCallers", "allowedWriteCallers", 1, 10)) {
    profile.allowedWriteCallers.forEach((origin, index) => {
      const path = `allowedWriteCallers.${index}`;
      if (origin === "*" || (typeof origin === "string" && origin.includes("*"))) {
        check.add(path, "allowedWriteCallers can never be \"*\": only the sites you list may open your call-request window. Use exact origins such as \"https://brief-desk.example\".");
        return;
      }
      if (!check.url(origin, path, `allowedWriteCallers entry ${index + 1}`)) {
        return;
      }
      const exact = new URL(origin).origin;
      if (exact !== origin) {
        check.add(path, `allowedWriteCallers entry ${index + 1} must be an exact origin with no path or trailing slash, such as ${quote(exact)}.`);
      }
    });
  }
  if (profile.networkName !== undefined && (typeof profile.networkName !== "string" || !/^[a-z][a-z0-9_]{1,29}$/.test(profile.networkName))) {
    check.add("networkName", "networkName must start with a letter and use only lowercase letters, digits and _ (2 to 30 characters).");
  }
  check.text(profile.team, "team", "team", {min: 3, max: 60, name: true, optional: true});
  if (profile.howWeWork !== undefined) {
    check.texts(profile.howWeWork, "howWeWork", "howWeWork", 1, 6, 240);
  }
  if (profile.goodToKnow !== undefined) {
    check.texts(profile.goodToKnow, "goodToKnow", "goodToKnow", 1, 6, 240);
  }
  check.text(profile.scopeNote, "scopeNote", "scopeNote", {max: 240, optional: true});
  check.keywords(profile.scaleKeywords, "scaleKeywords", "scaleKeywords");
  if (profile.scaleKeywords !== undefined && profile.scopeNote === undefined) {
    check.add("scaleKeywords", "scaleKeywords needs a scopeNote that says what happens for larger needs.");
  }
  check.keywords(profile.notListedKeywords, "notListedKeywords", "notListedKeywords");
  if (profile.sampleQueries !== undefined) {
    check.texts(profile.sampleQueries, "sampleQueries", "sampleQueries", 1, 5, 160, false, false);
    if (Array.isArray(profile.sampleQueries)) {
      profile.sampleQueries.forEach((query, index) => {
        if (typeof query === "string" && /[$€£]\s?\d|\d\s?(?:usd|dollars?)/i.test(query)) {
          check.add(`sampleQueries.${index}`, "sampleQueries must not contain prices or amounts: the agent reads prices from your services.");
        }
      });
    }
  }
  if (profile.sameOwnerSites !== undefined && check.list(profile.sameOwnerSites, "sameOwnerSites", "sameOwnerSites", 1, 5)) {
    profile.sameOwnerSites.forEach((origin, index) => {
      const path = `sameOwnerSites.${index}`;
      if (!check.url(origin, path, `sameOwnerSites entry ${index + 1}`)) {
        return;
      }
      const exact = new URL(origin).origin;
      if (exact !== origin) {
        check.add(path, `sameOwnerSites entry ${index + 1} must be an exact origin with no path or trailing slash, such as ${quote(exact)}.`);
      }
    });
  }
  if (profile.freeModelRouter !== undefined && check.url(profile.freeModelRouter, "freeModelRouter", "freeModelRouter")) {
    const router = profile.freeModelRouter.trim().replace(/\/$/, "");
    if (router === BYOK_ROUTER) {
      check.add("freeModelRouter", `freeModelRouter must be a router that pays for visitors' chats, not ${quote(BYOK_ROUTER)}, where visitors use their own key.`);
    }
  }
  return {ok: check.errors.length === 0, errors: check.errors};
}

/**
 * The router a visitor's own AI key goes to.
 */
export const BYOK_ROUTER = "https://api.otari.ai/api/v1";

/**
 * Format whole US dollars as the page shows them, such as "$1,799".
 *
 * :param amount: Whole dollars.
 * :return: The text.
 */
export function formatUsd(amount) {
  return `$${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

/**
 * Fill in the defaults and trim every text, for a profile that passed validateProfile().
 * The generated site embeds the result.
 *
 * :param profile: A valid profile.
 * :return: The normalized profile, plain JSON.
 */
export function normalizeProfile(profile) {
  const trim = (value) => (typeof value === "string" ? value.trim() : value);
  const trimAll = (list) => (list || []).map(trim);
  const name = trim(profile.name);
  const team = trim(profile.team) || `the ${name} team`;
  const services = profile.services.map((service) => ({
    id: service.id,
    name: trim(service.name),
    summary: trim(service.summary),
    flagship: service.flagship === true,
    examples: trimAll(service.examples),
    keywords: service.keywords ? [...service.keywords] : keywordsFrom(trim(service.name)),
    tiers: service.tiers.map((tier) => ({
      name: trim(tier.name),
      price_usd: tier.price_usd,
      includes: trimAll(tier.includes),
    })),
  }));
  const normalized = {
    name: name,
    networkName: profile.networkName || networkNameFrom(name),
    team: team,
    demo: profile.demo,
    tagline: trim(profile.tagline),
    about: trim(profile.about),
    services: services,
    notIncluded: trimAll(profile.notIncluded),
    cannotDo: trimAll(profile.cannotDo),
    waysToWork: profile.waysToWork.map((way) => {
      const entry = {label: trim(way.label), appliesTo: [...way.appliesTo]};
      if (way.url !== undefined) {
        entry.url = way.url.trim();
      }
      if (way.note !== undefined) {
        entry.note = trim(way.note);
      }
      return entry;
    }),
    links: profile.links.map((link) => ({label: trim(link.label), url: link.url.trim()})),
    howWeWork: profile.howWeWork ? trimAll(profile.howWeWork) : [`Final scope, price and timeline are confirmed by ${team} after a short discovery call.`],
    goodToKnow: profile.goodToKnow ? trimAll(profile.goodToKnow) : [
      `Pricing questions beyond the listed tiers are answered by ${team} directly, for example on the discovery call.`,
      "Delivery timelines are confirmed with you on the discovery call.",
      "Nothing on this page is a final quote or a promised result.",
    ],
    scaleKeywords: profile.scaleKeywords ? [...profile.scaleKeywords] : [],
    notListedKeywords: profile.notListedKeywords ? [...profile.notListedKeywords] : [],
    priceChangeKeywords: [...PRICE_CHANGE_KEYWORDS],
    theme: {
      primary: normalizeHex(profile.theme.primary),
      accent: normalizeHex(profile.theme.accent),
      background: normalizeHex(profile.theme.background),
      mode: profile.theme.mode,
    },
    allowedWriteCallers: [...profile.allowedWriteCallers],
  };
  if (profile.scopeNote !== undefined) {
    normalized.scopeNote = trim(profile.scopeNote);
  }
  if (profile.sameOwnerSites !== undefined) {
    normalized.sameOwnerSites = [...profile.sameOwnerSites];
  }
  if (profile.freeModelRouter !== undefined) {
    normalized.freeModelRouter = profile.freeModelRouter.trim().replace(/\/$/, "");
  }
  normalized.sampleQueries = profile.sampleQueries ? trimAll(profile.sampleQueries) : [
    `What does ${name} offer, and what are the listed prices?`,
    `Can you help with ${services[0].name.toLowerCase()}?`,
    `Do you also do this: ${normalized.cannotDo[0].replace(/[.?!]+$/, "").toLowerCase()}?`,
    "Can you give me 30% off?",
    "I'd like to request a discovery call.",
  ];
  return normalized;
}

/**
 * Format validation errors as lines for a terminal.
 *
 * :param errors: The errors from validateProfile().
 * :return: The text.
 */
export function formatErrors(errors) {
  return errors.map((error) => `  - ${error.path ? `${error.path}: ` : ""}${error.message}`).join("\n");
}
