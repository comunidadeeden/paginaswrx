// Raio-X Humano: recebe os eventos dos quizzes e das páginas de venda e grava no Supabase.
// Publicar com "Verify JWT" DESLIGADO: as páginas chamam sem login.
// Responde no mesmo formato que o quiz já espera:
//   quiz:          { ok, stored, event_id, test_mode, session_token, quiz_status }
//   página venda:  { ok, stored, event_id, page_id, test_mode }
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("RAIOX_ALLOWED_ORIGINS") ??
  "https://pv.brunosimplicio.com.br,https://eventoraioxhumano.com,https://www.eventoraioxhumano.com,https://paginaswrx.vercel.app")
  .split(",").map((s) => s.trim()).filter(Boolean);
// Prévias da Vercel do projeto paginaswrx (ex.: paginaswrx-git-main-xxx.vercel.app).
const PREVIEW_ORIGIN = /^https:\/\/paginaswrx(-[a-z0-9-]+)?\.vercel\.app$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY = 64 * 1024;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = !!origin && (ALLOWED_ORIGINS.includes(origin) || PREVIEW_ORIGIN.test(origin));
  return {
    "Access-Control-Allow-Origin": allowed ? origin! : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const cors = corsHeaders(origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ ok: false, code: "method_not_allowed" }, 405, cors);
  if (!origin || cors["Access-Control-Allow-Origin"] !== origin) {
    return json({ ok: false, code: "origin_not_allowed" }, 403, cors);
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ ok: false, code: "payload_too_large" }, 413, cors);
  let p: Record<string, any>;
  try { p = JSON.parse(raw); } catch { return json({ ok: false, code: "invalid_json" }, 400, cors); }
  if (!p || typeof p !== "object" || Array.isArray(p)) return json({ ok: false, code: "invalid_body" }, 400, cors);
  if (!UUID.test(String(p.event_id ?? ""))) return json({ ok: false, code: "invalid_event_id" }, 400, cors);
  const testMode = p.test_mode === true;

  // Página de venda (só esses eventos têm page_id; os do quiz não têm).
  if (typeof p.page_id === "string") {
    const pageId = p.page_id.slice(0, 64);
    const sid = UUID.test(String(p.session_id ?? "")) ? p.session_id : null;
    // sck limpo (só "numero_numero"); qualquer sufixo antigo é descartado.
    const sck = (/^\s*(\d+_\d+)(?=$|[~|])/.exec(String(p.sck ?? p.attribution?.sck ?? "")) ?? [])[1] ?? null;
    if (p.attribution && typeof p.attribution === "object") {
      if (sck) p.attribution.sck = sck; else delete p.attribution.sck;
    }
    const { error } = await db.from("raiox_quiz_sales_events").upsert({
      event_id: p.event_id,
      page_id: pageId,
      session_id: sid,
      event_name: typeof p.event_name === "string" ? p.event_name.slice(0, 64) : null,
      test_mode: testMode,
      payload: p,
    }, { onConflict: "event_id", ignoreDuplicates: true });
    if (error) { console.error("sales_insert", error.message); return json({ ok: false, code: "store_failed" }, 500, cors); }
    if (sck && sid) {
      const r = await db.rpc("raiox_quiz_link_sck", { p_sck: sck, p_session: sid, p_pagina: pageId, p_origem: "pagina_venda" });
      if (r.error) console.error("link_sck", r.error.message);
    }
    return json({ ok: true, stored: true, event_id: p.event_id, page_id: pageId, test_mode: testMode }, 200, cors);
  }

  // Quiz.
  if (!UUID.test(String(p.session_id ?? ""))) return json({ ok: false, code: "invalid_session_id" }, 400, cors);
  if (typeof p.event_name !== "string" || !/^[a-z0-9_]{2,64}$/.test(p.event_name)) {
    return json({ ok: false, code: "invalid_event_name" }, 400, cors);
  }
  if (p.client_key != null && !UUID.test(String(p.client_key))) delete p.client_key;
  if (p.event_name === "lead_submit") {
    const lead = p.lead ?? {};
    if (String(lead.honey ?? "").trim()) return json({ ok: false, code: "invalid_form" }, 400, cors);
    const email = String(lead.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ ok: false, code: "invalid_email" }, 400, cors);
  }

  const { data, error } = await db.rpc("raiox_quiz_ingest", { p });
  if (error) { console.error("ingest", error.message); return json({ ok: false, code: "store_failed" }, 500, cors); }

  return json({
    ok: true,
    stored: true,
    event_id: p.event_id,
    test_mode: testMode,
    session_token: data.session_token,
    quiz_status: data.quiz_status,
  }, 200, cors);
});
