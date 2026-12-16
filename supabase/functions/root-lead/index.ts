// Form intake for mortgagefreemovement.com (homeowner free-class funnel).
// Mirrors join-lead: rate limit, upsert into public.leads with source "root",
// add Brevo contact to the Mortgage Free Movement Leads list, welcome email.
// Deploy: supabase functions deploy root-lead --no-verify-jwt
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const TAGS = ["mfm-root", "homeowner", "free-class"];
const BREVO_LIST_ID = 6; // "Mortgage Free Movement Leads"
const POSTAL_ADDRESS = "Beacham Enterprises, 15985 Preserve Marketplace Blvd, Odessa, FL 33556";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ALLOWED = [
  "https://mortgagefreemovement.com",
  "https://www.mortgagefreemovement.com",
  "https://join.mortgagefreemovement.com",
];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cors(origin: string | null) {
  const ok = !!origin && (
    ALLOWED.includes(origin) ||
    origin.endsWith(".github.io") ||
    origin.startsWith("http://localhost") ||
    origin.startsWith("http://127.0.0.1")
  );
  return {
    "Access-Control-Allow-Origin": ok ? origin as string : ALLOWED[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
}
function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: cors(origin) });
}
function clean(value: unknown, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function esc(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
async function hashIp(ip: string) {
  const data = new TextEncoder().encode(ip + "|mfm-lead");
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
function db() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("missing supabase env");
  return createClient(url, key, {
    auth: { persistSession: false },
    global: {
      headers: {},
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_")) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed." }, 405, origin);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "Please complete the form." }, 400, origin);
  }

  if (clean(body.website) || clean(body.company_website)) {
    return json({ ok: true }, 200, origin);
  }

  const first = clean(body.first_name, 80);
  const last = clean(body.last_name, 80);
  const email = clean(body.email, 200).toLowerCase();
  const phone = clean(body.phone, 40);
  const consent = body.consent === true;
  const page = clean(body.page, 500) || "https://mortgagefreemovement.com/";
  const utm = body.utm && typeof body.utm === "object" ? body.utm : {};

  if (!first) return json({ ok: false, error: "Please enter your first name." }, 400, origin);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "Please enter a valid email." }, 400, origin);
  if (!consent) return json({ ok: false, error: "Please tick the consent box so we can email you." }, 400, origin);

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const ipHash = await hashIp(ip);
  const client = db();

  await client.from("lead_attempts").insert({ ip_hash: ipHash });
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await client.from("lead_attempts").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since);
  if ((count ?? 0) > 8) return json({ ok: false, error: "Please wait a few minutes and try again." }, 429, origin);

  const { data: existing } = await client.from("leads").select("*").eq("email", email).maybeSingle();
  const tags = Array.from(new Set([...(existing?.tags ?? []), ...TAGS]));
  const now = new Date().toISOString();

  const record = {
    email,
    first_name: first || existing?.first_name || null,
    last_name: last || existing?.last_name || null,
    phone: phone || existing?.phone || null,
    consent: consent || existing?.consent || false,
    source: existing?.source || "root",
    page,
    utm,
    tags,
    sequence_key: existing?.sequence_key ?? null,
    sequence_stage: existing?.sequence_stage ?? 0,
    sequence_started_at: existing?.sequence_started_at ?? null,
    ip_hash: ipHash,
    updated_at: now,
  };

  if (existing) {
    const { error } = await client.from("leads").update(record).eq("id", existing.id);
    if (error) {
      console.error("root lead update failed");
      return json({ ok: false, error: "Something went wrong. Please try again." }, 500, origin);
    }
  } else {
    const { error } = await client.from("leads").insert(record);
    if (error) {
      console.error("root lead insert failed");
      return json({ ok: false, error: "Something went wrong. Please try again." }, 500, origin);
    }
  }

  const { data: cfgRows } = await client.from("app_config").select("key, value").eq("key", "BREVO_API_KEY").maybeSingle();
  const brevoKey = (cfgRows?.value || "").trim();
  if (!brevoKey) console.error("BREVO_API_KEY missing from app_config");

  if (brevoKey) {
    try {
      const res = await fetch("https://api.brevo.com/v3/contacts", {
        method: "POST",
        headers: { "api-key": brevoKey, "Content-Type": "application/json", accept: "application/json", "User-Agent": UA },
        body: JSON.stringify({
          email,
          attributes: { FIRSTNAME: first || "", LASTNAME: last || "", MFM_TAGS: tags.join(", ") },
          updateEnabled: true,
          listIds: [BREVO_LIST_ID],
        }),
      });
      if (!res.ok) console.error("Brevo contact error", res.status);
    } catch (err) {
      console.error("Brevo contact threw", err);
    }
  }

  if (!existing && brevoKey) {
    const html = `<p>Hi ${esc(first)},</p>
<p>You're registered for the free Mortgage Free Movement homeowner class. Watch this inbox — your on-demand class access is on its way, and you can watch whenever it suits you.</p>
<p>The class runs about 40 minutes in seven short parts: how mortgage interest really works (rate vs. total interest cost), the HELOC cash-flow idea in plain terms, common myths, who it fits and who it doesn't, and how to build a payoff plan that fits your household — including the risks and trade-offs to weigh first.</p>
<p>Want to go deeper right away? <a href="https://mortgagefreemovement.com/#book">The FLIP Method book</a> is available as an instant PDF download for $4.99, with an optional audiobook add-on.</p>
<p>Talk soon,<br>Larry Beacham<br>Mortgage Free Movement</p>
<p style="color:#666;font-size:12px">${esc(POSTAL_ADDRESS)}<br>
Education only. Mortgage Free Movement is not a lender, broker or bank, and does not give personalized financial, legal or tax advice. Illustrations are hypothetical; nothing here guarantees a mortgage payoff date or an amount of interest saved. Your results will vary.</p>`;
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevoKey, "Content-Type": "application/json", accept: "application/json", "User-Agent": UA },
        body: JSON.stringify({
          sender: { name: "Mortgage Free Movement", email: "hello@mortgagefreemovement.com" },
          to: [{ email }],
          replyTo: { email: "hello@mortgagefreemovement.com", name: "Mortgage Free Movement" },
          subject: "You're registered — your free homeowner class is next",
          htmlContent: html,
        }),
      });
      if (!res.ok) console.error("Brevo send error", res.status);
    } catch (err) {
      console.error("Brevo send threw", err);
    }
  }

  return json({ ok: true, duplicate: !!existing }, 200, origin);
});
