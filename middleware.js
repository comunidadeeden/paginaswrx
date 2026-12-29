// Link do grupo do WhatsApp que alterna a cada lançamento.
// Cada lançamento capta de terça 00:00 até segunda 23:59 (horário de Brasília).
// Lançamentos ímpares (L23, L25...) usam o link A; pares (L24, L26...) usam o link B.
// Só roda em /grupoeventoraiox; não afeta nenhuma outra página.

const LINK_IMPAR = "https://sndflw.com/i/BQEqImcsVcRcAXWgvpJI"; // L23, L25, L27...
const LINK_PAR = "https://sndflw.com/i/y06ZuSZyzkbk4GPYyYbN";   // L24, L26, L28...

// Início do L23: terça 01/12/2026 00:00 em Brasília (UTC-3) = 03:00 UTC.
const INICIO_REFERENCIA = Date.UTC(2026, 11, 1, 3, 0, 0);
const LANCAMENTO_REFERENCIA = 23;
const SEMANA_MS = 7 * 24 * 60 * 60 * 1000;

// Lançamentos que começaram antes da terça 00:00 (número: início real em UTC).
const INICIO_ANTECIPADO = {
  26: Date.UTC(2026, 11, 21, 22, 55, 0), // segunda 21/12/2026 19:55 em Brasília (semana do Natal)
  27: Date.UTC(2026, 11, 28, 23, 50, 0), // segunda 28/12/2026 20:50 em Brasília (volta ao normal)
};

export const config = {
  matcher: ["/grupoeventoraiox", "/grupoeventoraiox/"],
};

export function lancamentoAtual(agora) {
  const semanas = Math.floor((agora - INICIO_REFERENCIA) / SEMANA_MS);
  const numero = LANCAMENTO_REFERENCIA + semanas;
  const antecipado = INICIO_ANTECIPADO[numero + 1];
  return antecipado && agora >= antecipado ? numero + 1 : numero;
}

export function linkDoLancamento(numero) {
  return Math.abs(numero) % 2 === 1 ? LINK_IMPAR : LINK_PAR;
}

export default function middleware() {
  const numero = lancamentoAtual(Date.now());
  return new Response(null, {
    status: 307,
    headers: {
      Location: linkDoLancamento(numero),
      "Cache-Control": "no-store",
      "X-Lancamento": "L" + numero,
    },
  });
}
