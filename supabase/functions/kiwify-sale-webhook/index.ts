// Kiwify → venda: liga a compra à sessão do quiz/página pelo sck limpo (numero_numero),
// com fallback para o sufixo antigo "~rx02_<32hex>". Grava em raiox_quiz_sales.
// Publicar com "Verify JWT" DESLIGADO. Secret obrigatório: KIWIFY_WEBHOOK_TOKEN (token do webhook na Kiwify).
// URL na Kiwify: https://<projeto>.supabase.co/functions/v1/kiwify-sale-webhook
import { createClient } from "npm:@supabase/supabase-js@2";

const TOKEN = Deno.env.get("KIWIFY_WEBHOOK_TOKEN") ?? "";
const MAX_BODY = 256 * 1024;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function hmacSha1Hex(key: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, code: "method_not_allowed" }, 405);
  if (!TOKEN) return json({ ok: false, code: "token_not_configured" }, 503);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ ok: false, code: "payload_too_large" }, 413);
  const signature = (new URL(req.url).searchParams.get("signature") ?? "").toLowerCase();
  if (!signature || !safeEqual(signature, await hmacSha1Hex(TOKEN, raw))) {
    return json({ ok: false, code: "invalid_signature" }, 401);
  }

  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, code: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, code: "invalid_body" }, 400);
  // Alguns envios vêm embrulhados em { order: {...} }.
  const p = (body.order && typeof body.order === "object" ? body.order : body) as Record<string, unknown>;

  const { data, error } = await db.rpc("raiox_quiz_match_sale", { p, p_test: false });
  if (error) { console.error("match_sale", error.message); return json({ ok: false, code: "store_failed" }, 500); }
  return json(data, 200);
});
