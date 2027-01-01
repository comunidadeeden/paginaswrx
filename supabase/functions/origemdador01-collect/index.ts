// Quiz A Origem da Dor (/origemdador01/): recebe cadastro e respostas e grava nas tabelas origemdador01_*.
// Publicar com "Verify JWT" DESLIGADO: a página chama sem login. Banco em supabase/origemdador01.sql.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://pv.brunosimplicio.com.br", "https://paginaswrx.vercel.app"];
const PREVIEW_ORIGIN = /^https:\/\/paginaswrx(-[a-z0-9-]+)?\.vercel\.app$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY = 32 * 1024;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

// Devolve o código do erro, ou null se o evento é válido.
function invalid(p: any): string | null {
  if (!p || typeof p !== "object" || Array.isArray(p)) return "invalid_body";
  if (!UUID.test(String(p.event_id ?? ""))) return "invalid_event_id";
  if (!UUID.test(String(p.session_id ?? ""))) return "invalid_session_id";
  if (typeof p.event_name !== "string" || !/^[a-z0-9_]{2,64}$/.test(p.event_name)) return "invalid_event_name";
  if (p.client_key != null && !UUID.test(String(p.client_key))) return "invalid_client_key";
  if (p.event_name === "lead_submit") {
    const lead = p.lead ?? {};
    if (String(lead.honey ?? "").trim()) return "invalid_form";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(lead.email ?? "").trim())) return "invalid_email";
    if (!/^\+[1-9]\d{7,14}$/.test(String(lead.telefone ?? ""))) return "invalid_phone";
  }
  // Relógio errado no aparelho: usa a hora do servidor.
  const t = Date.parse(String(p.occurred_at ?? "")), now = Date.now();
  if (!(t <= now + 6e5 && t >= now - 7 * 864e5)) p.occurred_at = new Date(now).toISOString();
  return null;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const allowed = ALLOWED_ORIGINS.includes(origin) || PREVIEW_ORIGIN.test(origin);
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": allowed ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  const fail = (code: string, status: number) => reply({ ok: false, stored: false, code }, status);

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return fail("method_not_allowed", 405);
  if (!allowed) return fail("origin_not_allowed", 403);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return fail("payload_too_large", 413);
  let p: any;
  try { p = JSON.parse(raw); } catch { return fail("invalid_json", 400); }

  const batch = Array.isArray(p?.events);
  for (const e of batch ? p.events : [p]) {
    const code = invalid(e);
    if (code) return fail(code, 400);
  }

  const { data, error } = await db.rpc(batch ? "origemdador01_ingest_lote" : "origemdador01_ingest", { p });
  if (error || !data) { console.error("ingest", error?.message); return fail("store_failed", 500); }
  return reply(data, Number(data.http_status) || 200);
});
