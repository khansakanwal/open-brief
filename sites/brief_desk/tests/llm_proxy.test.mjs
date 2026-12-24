// Tests for Brief Desk's publisher-funded model router (api/v1/chat/completions.mjs).
// No provider is called: global fetch is replaced by a stand-in that records the request.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.OPENROUTER_API_KEY = "test-key-not-secret";
process.env.OPENROUTER_BASE_URL = "https://upstream.test/api/v1";
process.env.OPENROUTER_MODEL = "test/upstream-model";

const proxy = await import("../api/v1/chat/completions.mjs");
const ORIGIN = "https://openbrief-desk.vercel.app";

let calls;
beforeEach(() => {
  proxy._resetCounters();
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return new Response("data: {\"choices\":[{\"delta\":{\"content\":\"hi\"}}]}\n\ndata: [DONE]\n\n", {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });
  };
});

function req(body, { origin = ORIGIN, ip = "203.0.113.7", headers = {} } = {}) {
  return new Request(`${ORIGIN}/api/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, "x-forwarded-for": ip, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const ok = { model: "alibaba/qwen3.8-flash", messages: [{ role: "user", content: "hello" }], stream: true };

test("forwards an allowed call with the server key, the mapped model and a max_tokens", async () => {
  const res = await proxy.POST(req({ ...ok, tools: [{ type: "function", function: { name: "t", parameters: {} } }] }, { headers: { Authorization: "Bearer visitor-key" } }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal(res.headers.get("X-Nsdeploy-LLM-Route"), "publisher-funded");
  assert.match(await res.text(), /hi/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://upstream.test/api/v1/chat/completions");
  assert.equal(calls[0].init.headers.Authorization, "Bearer test-key-not-secret");
  assert.equal(calls[0].body.model, "test/upstream-model");
  assert.equal(calls[0].body.stream, true);
  assert.equal(calls[0].body.max_tokens, proxy.LIMITS.maxTokens);
  assert.equal(calls[0].body.tool_choice, "auto");
});

test("refuses other origins and missing origins", async () => {
  for (const origin of ["https://evil.example", ""]) {
    const res = await proxy.POST(req(ok, { origin }));
    assert.equal(res.status, 403);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), null);
  }
  assert.equal(calls.length, 0);
});

test("serves the three freelancer sites that name this router, and no look-alikes", async () => {
  const partners = ["https://agent.zelvoraq.com", "https://northpine-studio-demo.vercel.app", "https://kalam-copy-demo.vercel.app"];
  for (const origin of partners) {
    const res = await proxy.POST(req(ok, { origin, ip: "203.0.113.20" }));
    assert.equal(res.status, 200, origin);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), origin);
    await res.text();
  }
  assert.equal(calls.length, partners.length);
  for (const origin of ["https://zelvoraq.com", "http://agent.zelvoraq.com", "https://agent.zelvoraq.com.evil.example", "https://northpine-studio-demo-git-x.vercel.app"]) {
    const res = await proxy.POST(req(ok, { origin, ip: "203.0.113.21" }));
    assert.equal(res.status, 403, origin);
  }
  assert.equal(calls.length, partners.length);
});

test("answers the CORS preflight for Brief Desk only", async () => {
  const pre = (origin) => new Request(`${ORIGIN}/api/v1/chat/completions`, { method: "OPTIONS", headers: { Origin: origin } });
  const good = await proxy.OPTIONS(pre(ORIGIN));
  assert.equal(good.status, 204);
  assert.match(good.headers.get("Access-Control-Allow-Methods"), /POST/);
  assert.equal((await proxy.OPTIONS(pre("https://evil.example"))).status, 403);
});

test("refuses other models, bad JSON, empty and oversized requests as plain text", async () => {
  const cases = [
    [req({ ...ok, model: "openai/expensive-model" }), 400],
    [req("{not json"), 400],
    [req({ ...ok, messages: [] }), 400],
    [req({ ...ok, messages: Array.from({ length: proxy.LIMITS.maxMessages + 1 }, () => ({ role: "user", content: "x" })) }), 413],
    [req({ ...ok, messages: [{ role: "user", content: "x".repeat(proxy.LIMITS.maxBodyBytes) }] }), 413],
  ];
  for (const [request, status] of cases) {
    const res = await proxy.POST(request);
    assert.equal(res.status, status);
    assert.match(res.headers.get("Content-Type"), /^text\/plain/);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN, "error replies carry CORS too");
  }
  assert.equal(calls.length, 0);
});

test("limits calls per visitor and tells them how to keep going", async () => {
  for (let i = 0; i < proxy.LIMITS.perIpCalls; i++) assert.equal((await proxy.POST(req(ok))).status, 200);
  const res = await proxy.POST(req(ok));
  assert.equal(res.status, 429);
  assert.match(await res.text(), /add your own AI key/);
  assert.equal((await proxy.POST(req(ok, { ip: "198.51.100.9" }))).status, 200, "another visitor still gets an answer");
});

test("hides the provider's error text and maps a used-up credit to a friendly 429", async () => {
  globalThis.fetch = async () => new Response("{\"error\":\"key sk-or-secret limit reached for account X\"}", { status: 402 });
  const res = await proxy.POST(req(ok));
  assert.equal(res.status, 429);
  const body = await res.text();
  assert.match(body, /allowance is used up/);
  assert.doesNotMatch(body, /sk-or|account X/);
});

test("says the free model is off when no server key is set", async () => {
  const saved = process.env.OPENROUTER_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  try {
    const res = await proxy.POST(req(ok));
    assert.equal(res.status, 503);
    assert.match(await res.text(), /not switched on/);
  } finally {
    process.env.OPENROUTER_API_KEY = saved;
  }
});
