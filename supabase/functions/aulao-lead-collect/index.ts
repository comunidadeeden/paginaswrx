// Recebe as inscrições das páginas de captação. Cada evento grava na sua própria tabela (ver TABELAS).
// Publicar com "Verify JWT" DESLIGADO: a página chama sem login.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("AULAO_ALLOWED_ORIGINS") ??
  "https://pv.brunosimplicio.com.br,https://paginaswrx.vercel.app")
  .split(",").map((s) => s.trim()).filter(Boolean);
const PREVIEW_ORIGIN = /^https:\/\/paginaswrx(-[a-z0-9-]+)?\.vercel\.app$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY = 16 * 1024;

// Evento (campo "origem" enviado pela página) -> tabela exclusiva. Criar a tabela antes (supabase/eventos.sql).
// Evento fora da lista cai na tabela geral, para nenhum lead se perder.
const TABELA_GERAL = "aulao_gratuito_leads";
const TABELAS = new Map<string, string>([
  ["aula-gratuita-0401", "aula_gratuita_0401_leads"],
]);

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
const json = (body: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json" } });
const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const cors = corsHeaders(origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ ok: false, code: "method_not_allowed" }, 405, cors);
  if (!origin || cors["Access-Control-Allow-Origin"] !== origin) return json({ ok: false, code: "origin_not_allowed" }, 403, cors);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ ok: false, code: "payload_too_large" }, 413, cors);
  let p: Record<string, any>;
  try { p = JSON.parse(raw); } catch { return json({ ok: false, code: "invalid_json" }, 400, cors); }
  if (!p || typeof p !== "object" || Array.isArray(p)) return json({ ok: false, code: "invalid_body" }, 400, cors);
  if (!UUID.test(String(p.event_id ?? ""))) return json({ ok: false, code: "invalid_event_id" }, 400, cors);

  const email = String(p.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ ok: false, code: "invalid_email" }, 400, cors);
  const whatsapp = String(p.whats ?? "").replace(/\D/g, "");
  if (!/^\d{10,13}$/.test(whatsapp)) return json({ ok: false, code: "invalid_whatsapp" }, 400, cors);
  const pagina = txt(p.page_id, 64);
  if (!pagina) return json({ ok: false, code: "invalid_page" }, 400, cors);

  const a = p.attribution && typeof p.attribution === "object" && !Array.isArray(p.attribution) ? p.attribution : {};
  const aula = txt(p.origem, 64);
  const { error } = await db.from(TABELAS.get(aula ?? "") ?? TABELA_GERAL).upsert({
    event_id: p.event_id,
    pagina,
    aula,
    nome: txt(p.nome, 80),
    email,
    whatsapp,
    test_mode: p.test_mode === true,
    utm_source: txt(a.utm_source, 300),
    utm_medium: txt(a.utm_medium, 300),
    utm_campaign: txt(a.utm_campaign, 300),
    utm_content: txt(a.utm_content, 300),
    utm_term: txt(a.utm_term, 300),
    fbclid: txt(a.fbclid, 500),
    attribution: a,
    page_url: txt(p.page_url, 500),
  }, { onConflict: "event_id", ignoreDuplicates: true });
  if (error) { console.error("aulao_insert", error.message); return json({ ok: false, code: "store_failed" }, 500, cors); }
  return json({ ok: true, stored: true, event_id: p.event_id }, 200, cors);
});
