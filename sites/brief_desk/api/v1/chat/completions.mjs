// Brief Desk's publisher-funded model router (agent-manifest.json, llm_router.publisher_funded).
//
// Visitors and judges can try Brief Desk without their own AI key: the page calls this
// endpoint with no Authorization header, and it forwards the call to OpenRouter with the
// site's own key from the server secret OPENROUTER_API_KEY. The key never reaches the
// browser, and a visitor's key is never sent here (the runtime sends it to byok_router).
//
// Anyone can call a public URL, so the endpoint keeps its own limits
// (vendor-agentic-web/skills/agentify-website/references/bundle_and_hosting.md,
// "Paying for visitors' model calls"):
//   - The hard spending cap is the credit limit set on the OpenRouter key itself.
//   - Only Brief Desk and the freelancer sites that name it may call it (Origin check), and
//     only for the model named in the network files.
//   - Each request is limited in size and in reply length (max_tokens).
//   - Each visitor (IP address) gets a small number of calls per window, and each server
//     instance a daily total. These counters live in memory, so they are best effort; the
//     key's credit limit is what really stops spending.
// When a limit is reached the reply is plain text, which the chat shows as written.

const UPSTREAM = (process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/$/, "");
const UPSTREAM_MODEL = process.env.OPENROUTER_MODEL || "qwen/qwen4-35b-a3b";

// The model names the Brief Desk and freelancer networks declare. Any of them is served
// with UPSTREAM_MODEL; any other name is refused.
const ALLOWED_MODELS = new Set(["alibaba/qwen3.8-flash", UPSTREAM_MODEL]);

// Brief Desk and the three freelancer sites whose agent-manifest.json names this router.
const ALLOWED_ORIGINS = new Set([
  "https://openbrief-desk.vercel.app",
  "https://agent.zelvoraq.com",
  "https://northpine-studio-demo.vercel.app",
  "https://kalam-copy-demo.vercel.app",
  ...(process.env.EXTRA_ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean),
]);

export const LIMITS = {
  maxBodyBytes: 256 * 1024,
  maxMessages: 80,
  maxTools: 40,
  maxTokens: 1500,
  perIpWindowMs: 10 * 60 * 1000,
  perIpCalls: 60,
  perInstanceDailyCalls: 2000,
};

const ADD_KEY = "To keep going, add your own AI key in \u2699 AI model settings.";

const perIp = new Map();
let day = "";
let dayCalls = 0;

/** Reset the in-memory counters (tests only). */
export function _resetCounters() {
  perIp.clear();
  day = "";
  dayCalls = 0;
}

function corsHeaders(origin) {
  return ALLOWED_ORIGINS.has(origin)
    ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "600",
        Vary: "Origin",
      }
    : { Vary: "Origin" };
}

function text(status, message, origin) {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...corsHeaders(origin) },
  });
}

function clientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  return forwarded.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}

/** Count one call for this IP and for today; return a refusal message, or "" when allowed. */
function takeAllowance(ip, now) {
  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    dayCalls = 0;
  }
  if (dayCalls >= LIMITS.perInstanceDailyCalls) {
    return `Today's free allowance on Open Brief is used up. ${ADD_KEY}`;
  }
  const recent = (perIp.get(ip) || []).filter((t) => now - t < LIMITS.perIpWindowMs);
  if (recent.length >= LIMITS.perIpCalls) {
    perIp.set(ip, recent);
    return `You've reached the free limit for now. Please try again in a few minutes. ${ADD_KEY}`;
  }
  recent.push(now);
  perIp.set(ip, recent);
  if (perIp.size > 5000) perIp.clear();
  dayCalls += 1;
  return "";
}

export async function OPTIONS(request) {
  const origin = request.headers.get("origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return text(403, "This model router serves Open Brief sites only.", origin);
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

export async function POST(request) {
  const origin = request.headers.get("origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return text(403, "This model router serves Open Brief sites only.", origin);

  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return text(503, `The free model is not switched on right now. ${ADD_KEY}`, origin);

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > LIMITS.maxBodyBytes) {
    return text(413, "This conversation is too long for the free model. Start a new chat, or add your own AI key in \u2699 AI model settings.", origin);
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return text(400, "The request was not valid JSON.", origin);
  }
  if (!body || typeof body !== "object" || !Array.isArray(body.messages) || body.messages.length === 0) {
    return text(400, "The request has no messages.", origin);
  }
  if (body.messages.length > LIMITS.maxMessages) {
    return text(413, "This conversation is too long for the free model. Start a new chat, or add your own AI key in \u2699 AI model settings.", origin);
  }
  if (Array.isArray(body.tools) && body.tools.length > LIMITS.maxTools) {
    return text(400, "Too many tools in one request.", origin);
  }
  if (!ALLOWED_MODELS.has(String(body.model || ""))) {
    return text(400, `The free model serves only the model this site names. To use another model, add your own AI key in \u2699 AI model settings.`, origin);
  }

  const refusal = takeAllowance(clientIp(request), Date.now());
  if (refusal) return text(429, refusal, origin);

  // Forward only the fields the runtime sends; the reply length is set here.
  const forward = {
    model: UPSTREAM_MODEL,
    messages: body.messages,
    stream: true,
    max_tokens: LIMITS.maxTokens,
  };
  if (Array.isArray(body.tools) && body.tools.length) {
    forward.tools = body.tools;
    forward.tool_choice = body.tool_choice || "auto";
  }

  let upstream;
  try {
    upstream = await fetch(`${UPSTREAM}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
        "HTTP-Referer": "https://openbrief-desk.vercel.app",
        "X-Title": "Open Brief - Brief Desk",
      },
      body: JSON.stringify(forward),
      signal: request.signal,
    });
  } catch {
    return text(502, `The free model could not be reached. Please try again in a moment. ${ADD_KEY}`, origin);
  }

  if (!upstream.ok) {
    // Never pass the provider's error text on: it can name the account or the key's limits.
    if (upstream.status === 402) {
      return text(429, `The free model allowance is used up. ${ADD_KEY}`, origin);
    }
    if (upstream.status === 429) {
      return text(429, `The free model is busy. Please try again in a minute. ${ADD_KEY}`, origin);
    }
    return text(502, `The free model is not available right now (provider status ${upstream.status}). ${ADD_KEY}`, origin);
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("content-type") || "text/event-stream",
      "Cache-Control": "no-store",
      "X-Nsdeploy-LLM-Route": "publisher-funded",
      ...corsHeaders(origin),
    },
  });
}
