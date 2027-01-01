/* Configuração pública: nunca coloque senhas ou service_role aqui. */
window.RX_CONFIG = {
  version: "raiox-v3.0",
  resumeSession: true,
  sessionMaxAgeMs: 21600000,
  correlateCheckout: false, // o sck vai limpo (numero_numero); o vínculo com a sessão fica no Supabase
  heartbeatSeconds: 30,
  testMode: false,
  campaignTag: "", // Tag do lançamento de A Origem da Dor. Vazio: usa origemdador01_2027_01.
  privacyPolicyUrl: "",
  consentVersion: "od01-2026-12-31"
};

/* ============ O QUE TROCAR EM CADA TURMA DE A ORIGEM DA DOR ============ */
window.OD_CONFIG = {
  // Todos os botões levam direto para esta tela de pagamento.
  // Hubla, produto "Evento A Origem da Dor".
  destinoUrl: "https://pay.hubla.com.br/VQo7TwAHD8AQhIpoxl7F",
  dataTexto: "Terça e quarta, às 20h, ao vivo",
  oferta: {
    lote: "1º lote",
    preco: "R$ 37",
    parcelas: "ou 4x de R$ 10,07 no cartão",
    proximoLote: "No próximo lote, o ingresso vai para R$ 47."
  },
  precoAtual: 37, // número, só para a medição
  pastaVideos: "/pagina-od01/assets/", // depoimentos em vídeo que já estão no site
  // Vídeo do resultado (VTurb). Vazio: o botão aparece na hora.
  videoId: "",
  videoScriptUrl: "",
  segundosAteBotao: 60 // só vale quando há vídeo
};

if (new URLSearchParams(window.location.search).get("rx_test") === "1") window.RX_CONFIG.testMode = true;
