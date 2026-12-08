/**
 * FinGuard GBA Zero-Key Judge Proxy — Cloudflare Worker Anti-Abuse Security Gateway
 * - Strictly enforces Origin allowlist (GitHub Pages + local dev)
 * - Auto-expires after 2027-03-31T23:59:59Z (HTTP 410 Gone) to cap long-tail public exposure
 * - Requires Cyberport judge passcode via X-Demo-Passcode header matching env.DEMO_PASSCODE
 * - Strictly locks model allowlist to verified cost-capped SCNet models
 * - Caps max_tokens <= 1800 and payload <= 24 KB
 * - Per-IP sliding-window rate limit (30 req / hour)
 * - Injects server-side env.SCNET_API_KEY without exposing secret to browser clients
 */

const ALLOWED_ORIGINS = new Set([
  'https://dgh19981102-max.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
]);

const EXPIRES_AT_MS = Date.parse('2027-03-31T23:59:59Z');

const ALLOWED_MODELS = new Set([
  'GLM-5.2',
  'DeepSeek-V4.1-Flash-1017',
  'Qwen3.8-Flash',
]);

const MAX_BODY_BYTES = 24 * 1024;
const MAX_TOKENS_CAP = 1800;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX_REQ = 30;
const DAILY_GLOBAL_MAX_REQ = 120;
const SCNET_UPSTREAM = 'https://api.scnet.ai/api/llm/v1/chat/completions';

const ipCounters = new Map();
const fallbackDailyCounters = new Map();

function corsHeaders(origin, extra = {}) {
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://dgh19981102-max.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Demo-Passcode',
    'Access-Control-Expose-Headers': 'X-FinGuard-Daily-Remaining',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
    ...extra,
  };
}

function jsonError(status, message, origin) {
  return new Response(JSON.stringify({ error: { message, code: status } }), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) },
  });
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = ipCounters.get(ip);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    ipCounters.set(ip, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQ) {
    return false;
  }
  entry.count += 1;
  return true;
}

async function consumeDailyGlobalQuota(env) {
  const dayKey = `daily:${new Date().toISOString().slice(0, 10)}`;
  if (env.DEMO_QUOTA && typeof env.DEMO_QUOTA.get === 'function') {
    const raw = await env.DEMO_QUOTA.get(dayKey);
    const current = Number.parseInt(raw || '0', 10) || 0;
    if (current >= DAILY_GLOBAL_MAX_REQ) {
      return { allowed: false, remaining: 0 };
    }
    const next = current + 1;
    await env.DEMO_QUOTA.put(dayKey, String(next), { expirationTtl: 172800 });
    return { allowed: true, remaining: Math.max(0, DAILY_GLOBAL_MAX_REQ - next) };
  }
  const current = fallbackDailyCounters.get(dayKey) || 0;
  if (current >= DAILY_GLOBAL_MAX_REQ) {
    return { allowed: false, remaining: 0 };
  }
  const next = current + 1;
  fallbackDailyCounters.set(dayKey, next);
  return { allowed: true, remaining: Math.max(0, DAILY_GLOBAL_MAX_REQ - next) };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';

    if (request.method === 'OPTIONS') {
      if (!ALLOWED_ORIGINS.has(origin)) {
        return new Response('Origin not allowed', { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (Date.now() > EXPIRES_AT_MS) {
      return jsonError(410, 'Demo window closed after Cyberport Final (2027-03-31).', origin);
    }

    if (request.method !== 'POST') {
      return jsonError(405, 'Method not allowed; use POST.', origin);
    }

    if (!ALLOWED_ORIGINS.has(origin)) {
      return jsonError(403, 'Origin not in FinGuard allowlist.', origin);
    }

    const scnetApiKey = (env.SCNET_API_KEY || '').trim();
    const demoPasscode = (env.DEMO_PASSCODE || '').trim();

    if (!scnetApiKey) {
      return jsonError(500, 'Gateway missing SCNET_API_KEY secret.', origin);
    }

    if (!demoPasscode) {
      return jsonError(500, 'Gateway missing DEMO_PASSCODE secret.', origin);
    }

    const passcode = (request.headers.get('X-Demo-Passcode') || '').trim();
    if (!passcode || passcode !== demoPasscode) {
      return jsonError(401, 'Valid Cyberport judge passcode required in X-Demo-Passcode.', origin);
    }

    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!checkRateLimit(clientIp)) {
      return jsonError(429, 'Rate limit exceeded (max 30 requests/hour per IP).', origin);
    }

    const rawText = await request.text();
    if (new TextEncoder().encode(rawText).byteLength > MAX_BODY_BYTES) {
      return jsonError(413, 'Request payload exceeds 24 KB limit.', origin);
    }

    let payload;
    try {
      payload = JSON.parse(rawText);
    } catch {
      return jsonError(400, 'Invalid JSON body.', origin);
    }

    const model = String(payload?.model || '');
    if (!ALLOWED_MODELS.has(model)) {
      return jsonError(400, `Model "${model}" is not in the FinGuard public demo allowlist.`, origin);
    }

    const quota = await consumeDailyGlobalQuota(env);
    if (!quota.allowed) {
      return jsonError(
        429,
        'Daily global demo quota reached (120 req/day). Try again tomorrow or use Zero-Key Sandbox.',
        origin
      );
    }

    const upstreamBody = {
      model,
      messages: Array.isArray(payload.messages) ? payload.messages.slice(0, 6) : [],
      temperature: typeof payload.temperature === 'number' ? Math.min(0.5, Math.max(0, payload.temperature)) : 0.1,
      max_tokens: Math.min(MAX_TOKENS_CAP, Math.max(32, Number(payload.max_tokens) || 900)),
    };

    const upstreamRes = await fetch(SCNET_UPSTREAM, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${scnetApiKey}`,
      },
      body: JSON.stringify(upstreamBody),
    });

    const respText = await upstreamRes.text();
    return new Response(respText, {
      status: upstreamRes.status,
      headers: {
        'Content-Type': 'application/json',
        ...corsHeaders(origin, { 'X-FinGuard-Daily-Remaining': String(quota.remaining) }),
      },
    });
  },
};
