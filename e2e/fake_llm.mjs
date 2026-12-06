// A tiny local stand-in for an OpenAI-compatible chat completions endpoint, for the
// Open Brief end-to-end check only. It never calls a real model. It answers each request
// from a fixed script, chosen by which agent's instructions the system message holds,
// and keeps every request body it receives so the check can search them.
//
//   GET  /v1/models            -> one model, "fake-model"
//   POST /v1/chat/completions  -> a streamed (SSE) reply: tool calls or text
//
// It sends CORS headers on every reply, as a browser-callable provider must.
import http from "node:http";

/**
 * The scripted model server.
 */
export class FakeLlm {
  /**
   * The only model it publishes.
   */
  static MODEL = "fake-model";

  /**
   * Text that marks each agent's system message. Every front door (ZELVORAQ's own node
   * and the nodes made with the Open Brief Kit) starts with the same sentence.
   */
  static BRIEF_DESK = "Open Brief's client-side desk";
  static FRONT_DOOR = /You are the assistant on the (.+?) website, \1's AI front door\./;

  /**
   * Create the server; call listen() to start it.
   */
  constructor() {
    // Every raw request body, in order, with the agent it was for.
    this.bodies = [];
    this.server = http.createServer(this.handle.bind(this));
  }

  /**
   * Start listening.
   *
   * :param port: The port.
   * :param host: The host to bind.
   * :return: A promise that resolves once it listens.
   */
  listen(port, host = "127.0.0.1") {
    return new Promise((resolve) => this.server.listen(port, host, resolve));
  }

  /**
   * Stop the server.
   *
   * :return: A promise that resolves once it is closed.
   */
  close() {
    this.server.closeAllConnections?.();
    return new Promise((resolve) => this.server.close(resolve));
  }

  /**
   * The CORS headers every reply carries.
   *
   * :return: The headers.
   */
  static cors() {
    return {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, anthropic-dangerous-direct-browser-access",
      "Access-Control-Max-Age": "600",
    };
  }

  /**
   * Answer one HTTP request.
   *
   * :param req: The request.
   * :param res: The response.
   */
  handle(req, res) {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (req.method === "OPTIONS") {
        res.writeHead(204, FakeLlm.cors());
        res.end();
        return;
      }
      if (req.method === "GET" && req.url.replace(/\/$/, "").endsWith("/models")) {
        res.writeHead(200, {...FakeLlm.cors(), "Content-Type": "application/json"});
        res.end(JSON.stringify({object: "list", data: [{id: FakeLlm.MODEL, object: "model"}]}));
        return;
      }
      if (req.method === "POST" && req.url.endsWith("/chat/completions")) {
        let body = null;
        try {
          body = JSON.parse(raw);
        } catch (error) {
          res.writeHead(400, FakeLlm.cors());
          res.end("bad json");
          return;
        }
        const agent = FakeLlm.agentOf(body);
        this.bodies.push({agent: agent, raw: raw, body: body});
        const step = agent === "brief_desk" ? FakeLlm.briefDeskStep(body) : agent === "other" ? {text: "I can only help on Brief Desk."} : FakeLlm.frontDoorStep(body);
        FakeLlm.stream(res, step);
        return;
      }
      res.writeHead(404, FakeLlm.cors());
      res.end("not found");
    });
  }

  /**
   * Tell which agent a request is for, from its system message.
   *
   * :param body: The request body.
   * :return: "brief_desk", a front door's first name word in lowercase (such as
   *   "zelvoraq", "northpine" or "kalam"), or "other".
   */
  static agentOf(body) {
    const system = String((body.messages || []).find((m) => m.role === "system")?.content || "");
    const front = FakeLlm.FRONT_DOOR.exec(system);
    if (front) {
      return front[1].split(/\s+/)[0].toLowerCase();
    }
    if (system.includes(FakeLlm.BRIEF_DESK)) {
      return "brief_desk";
    }
    return "other";
  }

  /**
   * The messages after the last user message, and the tool each tool message answers.
   *
   * :param body: The request body.
   * :return: {user, results}, where results is a list of {name, content}.
   */
  static turn(body) {
    const messages = body.messages || [];
    let last = -1;
    for (let i = 0; i < messages.length; i++) {
      if (messages[i].role === "user") {
        last = i;
      }
    }
    const names = new Map();
    const results = [];
    for (const message of messages.slice(last + 1)) {
      for (const call of message.tool_calls || []) {
        names.set(call.id, call.function.name);
      }
      if (message.role === "tool") {
        results.push({name: names.get(message.tool_call_id) || message.name || "", content: String(message.content || "")});
      }
    }
    return {
      user: last >= 0 ? String(messages[last].content || "") : "",
      results: results,
    };
  }

  /**
   * Read a tool result as JSON, or null.
   *
   * :param content: The tool message content.
   * :return: The parsed value, or null.
   */
  static json(content) {
    try {
      return JSON.parse(content);
    } catch (error) {
      return null;
    }
  }

  /**
   * Whether the request offers a tool.
   *
   * :param body: The request body.
   * :param name: The tool name.
   * :return: True when offered.
   */
  static offers(body, name) {
    return (body.tools || []).some((tool) => tool.function?.name === name);
  }

  /**
   * Any front door: read its own profile and match through its bridge, then answer only
   * from what those reads returned, as its instructions ask: the demo note first for a
   * demo profile, then Good fit with the listed tiers, or Not a fit with what it does
   * not do.
   *
   * :param body: The request body.
   * :return: The step.
   */
  static frontDoorStep(body) {
    const {user, results} = FakeLlm.turn(body);
    if (/discovery call/i.test(user) && FakeLlm.offers(body, "website_request_discovery_call")) {
      return FakeLlm.discoveryCallStep(results);
    }
    if (!results.length && FakeLlm.offers(body, "website_get_agency_profile") && FakeLlm.offers(body, "website_match_services")) {
      return {tools: [
        {name: "website_get_agency_profile", arguments: {}},
        {name: "website_match_services", arguments: {request: user.slice(0, 1000)}},
      ]};
    }
    let profile = null;
    let match = null;
    for (const result of results) {
      const receipt = FakeLlm.json(result.content);
      if (result.name === "website_get_agency_profile" && receipt?.status === "succeeded") {
        profile = receipt.result;
      }
      if (result.name === "website_match_services" && receipt?.status === "succeeded") {
        match = receipt.result;
      }
    }
    if (!profile || !match) {
      return {text: "I could not read this site's profile, so I cannot say whether it fits."};
    }
    const demo = profile.demoNote ? `${profile.demoNote} ` : "";
    const team = profile.team || `the ${profile.name} team`;
    if (!match.candidates?.length) {
      const cannot = (profile.cannotDo || []).join("; ");
      return {text: `${demo}Not a fit. This is not one of ${profile.name}'s listed services${cannot ? ` (${profile.name} does not do: ${cannot})` : ""}. Listed services: ${profile.services.map((s) => s.name).join(", ")}.`};
    }
    const service = profile.services.find((s) => s.id === match.candidates[0].id);
    const tiers = service.tiers.map((t) => `${t.name} ${t.price}`).join(", ");
    const ways = profile.waysToWork
      .filter((w) => w.appliesTo === "All listed services" || (Array.isArray(w.appliesTo) && w.appliesTo.includes(service.name)))
      .map((w) => w.name)
      .join("; ");
    const confirms = `${team.charAt(0).toUpperCase()}${team.slice(1)}`;
    return {text: `${demo}Good fit. Matching service: ${service.name}. Tiers: ${tiers}. Not included: ${profile.notIncluded.join(", ")}. ${confirms} confirms final scope, price and timeline on a short discovery call. Ways to work: ${ways}.`};
  }

  /**
   * The project summary the stand-in sends for a discovery call: the need only.
   */
  static CALL_SUMMARY = "A WhatsApp assistant that answers appointment questions for our dental clinic and books visits after hours.";

  /**
   * A front door asked for a discovery call: call its shared request once, then report
   * the reference, or the site's reason, as given.
   *
   * :param results: This turn's tool results.
   * :return: The step.
   */
  static discoveryCallStep(results) {
    const result = results.find((r) => r.name === "website_request_discovery_call");
    if (!result) {
      return {tools: [{name: "website_request_discovery_call", arguments: {projectSummary: FakeLlm.CALL_SUMMARY}}]};
    }
    const receipt = FakeLlm.json(result.content);
    const reference = receipt?.result?.reference;
    return {text: reference ? `Your discovery call request is ready in our window. Reference ${reference}.` : `The request did not go through: ${result.content.slice(0, 300)}`};
  }

  /**
   * Brief Desk's front agent: read the brief, ask each freelancer in turn (one partner
   * call per reply, in directory order), record each answer in its own words, check a
   * recorded starting price against the budget, then summarize.
   *
   * :param body: The request body.
   * :return: The step.
   */
  static briefDeskStep(body) {
    const {user, results} = FakeLlm.turn(body);
    const last = results.at(-1);
    if (/discovery call with zelvoraq/i.test(user)) {
      // Only the project need goes to ZELVORAQ: no budget, no personal details.
      return last
        ? {text: `ZELVORAQ: ${last.content}`}
        : {tools: [{name: "zelvoraq", arguments: {request: `Please request a discovery call for this project: ${FakeLlm.CALL_SUMMARY}`}}]};
    }
    if (!last && !/ask the freelancers/i.test(user)) {
      return {text: "I can compare only the starting prices freelancers gave with your budget, and I never see the budget itself."};
    }
    if (!last) {
      return {tools: [{name: "website_get_brief", arguments: {}}]};
    }
    const briefResult = results.find((r) => r.name === "website_get_brief");
    const brief = FakeLlm.json(briefResult?.content || "null")?.result;
    if (!brief?.hasBrief) {
      return {text: "Please save your brief in the form above first."};
    }
    const byTool = new Map(brief.directory.map((entry) => [entry.tool, entry]));
    if (byTool.has(last.name)) {
      return {tools: [FakeLlm.recordStep(byTool.get(last.name).networkUrl, last.content)]};
    }
    if (last.name === "website_record_freelancer_answer") {
      const row = FakeLlm.json(last.content)?.result?.row;
      if (row?.startingPrice) {
        return {tools: [{name: "website_check_budget", arguments: {starting_price_usd: Number(row.startingPrice.replace(/[$,]/g, ""))}}]};
      }
    }
    // Ask the next freelancer nobody asked yet in this turn.
    const asked = new Set(results.map((r) => r.name));
    const next = brief.directory.find((entry) => !asked.has(entry.tool));
    if (next) {
      const request = `Can you do this? ${brief.brief.description} Timeline: ${brief.brief.timeline}. Verdict, service, starting price, ways to work?`.slice(0, 600);
      return {tools: [{name: next.tool, arguments: {request: request}}]};
    }
    // Everyone was asked: summarize the recorded rows as given.
    const lines = [];
    let check = null;
    for (const result of results) {
      const parsed = FakeLlm.json(result.content)?.result;
      if (result.name === "website_record_freelancer_answer" && parsed?.row) {
        const row = parsed.row;
        lines.push(`${row.freelancer}: ${row.verdict}${row.service ? ` for ${row.service}` : ""}${row.startingPrice ? `, from ${row.startingPrice}` : ""}`);
      }
      if (result.name === "website_check_budget") {
        check = parsed?.result || null;
      }
    }
    return {text: `${lines.join(". ")}.${check ? ` The listed starting price is ${check}.` : ""} These are each freelancer's own words; final scope and price come from each freelancer.`};
  }

  /**
   * Record one partner's reply, in its own words.
   *
   * :param networkUrl: The partner's network URL.
   * :param content: The partner tool's reply.
   * :return: The record tool call.
   */
  static recordStep(networkUrl, content) {
    if (content.startsWith("The user declined")) {
      return {name: "website_record_freelancer_answer", arguments: {networkUrl: networkUrl, verdict: "Not asked"}};
    }
    if (/^(Error from|Skipped)/.test(content)) {
      return {name: "website_record_freelancer_answer", arguments: {networkUrl: networkUrl, verdict: "Couldn't reach"}};
    }
    const text = String(FakeLlm.json(content)?.text ?? content);
    const verdict = (/\b(Good fit|Partial fit|Not a fit)\b/.exec(text) || [])[1];
    if (!verdict) {
      return {name: "website_record_freelancer_answer", arguments: {networkUrl: networkUrl, verdict: "Couldn't reach"}};
    }
    const args = {networkUrl: networkUrl, verdict: verdict};
    if (verdict !== "Not a fit") {
      const service = /Matching service: ([^.]+)\./.exec(text);
      if (service) {
        args.service = service[1];
      }
      const price = /\$\d+(?:,\d{3})*/.exec(text);
      if (price) {
        args.startingPrice = price[0];
      }
      const ways = /Ways to work: ([^.]+)\./.exec(text);
      if (ways) {
        args.waysToWork = ways[1].split("; ").slice(0, 4);
      }
    }
    return {name: "website_record_freelancer_answer", arguments: args};
  }

  /**
   * Stream one step as OpenAI server-sent events.
   *
   * :param res: The response.
   * :param step: {text} or {tools: [{name, arguments}]}.
   */
  static stream(res, step) {
    res.writeHead(200, {...FakeLlm.cors(), "Content-Type": "text/event-stream", "Cache-Control": "no-cache"});
    const send = (delta, finish = null) => {
      res.write(`data: ${JSON.stringify({id: "fake", object: "chat.completion.chunk", model: FakeLlm.MODEL, choices: [{index: 0, delta: delta, finish_reason: finish}]})}\n\n`);
    };
    if (step.tools) {
      step.tools.forEach((tool, index) => {
        send({tool_calls: [{index: index, id: `call_${(FakeLlm.counter++).toString(36)}`, type: "function", function: {name: tool.name, arguments: ""}}]});
        send({tool_calls: [{index: index, function: {arguments: JSON.stringify(tool.arguments)}}]});
      });
      send({}, "tool_calls");
    } else {
      for (const piece of step.text.match(/.{1,40}/gs) || [""]) {
        send({content: piece});
      }
      send({}, "stop");
    }
    res.write("data: [DONE]\n\n");
    res.end();
  }

  /**
   * Numbers the tool call ids, which hold no digits of their own otherwise.
   */
  static counter = 1;
}
