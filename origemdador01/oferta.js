/* Oferta do workshop A Origem da Dor, mostrada depois do resultado do quiz.
   Preço, data, lote e link do checkout vêm de rx-config.js (OD_CONFIG). */
const NOITES = [
  { dia: "Noite 1", quando: "Terça, às 20h", titulo: "De onde vem a dor", itens: [
    "Como um trauma é criado e por que ele continua agindo na vida adulta",
    "As marcas que a relação com pai e mãe deixa no seu jeito de amar, trabalhar e reagir",
    "A diferença entre o trauma de um único impacto e o que se forma por repetição",
    "Peso, ausência e manipulação: o que cada um deixa registrado no rosto"
  ] },
  { dia: "Noite 2", quando: "Quarta, às 20h", titulo: "Como tirar o peso que ela ainda tem", itens: [
    "As 4 Funções Ocultas do Sintoma e o que o seu corpo pode estar tentando resolver",
    "Por que ressignificar não basta e o que muda quando você dessignifica",
    "O protocolo de dessignificação explicado passo a passo",
    "Como levar isso para os relacionamentos, o dinheiro, o corpo e a família"
  ] }
];
const LEVA = [
  "As 2 noites ao vivo com Bruno Simplício",
  "O mapa de como um trauma nasce e se repete",
  "Leitura de peso, ausência e manipulação no rosto",
  "Traumas paternos e maternos",
  "As 4 Funções Ocultas do Sintoma",
  "O protocolo de dessignificação",
  "Bônus ao vivo: análise do rosto pelo Bruno, para pessoas escolhidas no chat"
];
// Vídeos que já estão no site, na página do workshop anterior.
const ALUNAS = [
  { nome: "Fabiana Santos", foto: "fabiana", video: "9d4cef9acf0d53e584f85b39009532c8", fala: "Nem eu sabia que tudo aquilo estava internalizado dentro de mim.", texto: "Passou pela dessignificação e viu mudar o ambiente de casa e a relação com as clientes." },
  { nome: "Bruna, terapeuta", foto: "bruna", video: "459eb2599c25381f818d7c5c27fe3b88", fala: "Descobri traumas que eu nem sabia que existiam.", texto: "Entrou buscando técnicas para os pacientes e percebeu que precisava se conhecer primeiro." },
  { nome: "Renata", foto: "renata", video: "5369c702df55416877351a0cec4b6306", fala: "Eu achava que já sabia muito.", texto: "Achava que já tinha ressignificado os traumas do passado. Com a dessignificação, viu que ainda havia o que trabalhar." },
  { nome: "Tatiana", foto: "tatiana", video: "324b2c7c8de3979ee3d9918f02a1c7fb", fala: "Enxergar esses padrões está sendo muito libertador.", texto: "Reconheceu na própria vida a repetição da história da mãe, e isso a ajudou a entender o divórcio." }
];
const PRINTS = [
  [752, 280, "Vera Sousa, psicanalista: sem palavras para expressar, você é a inovação das terapias, me emocionei demais"],
  [750, 212, "Paula Maria: foi incrível me perceber, perceber traços do meu filho e os erros que cometi que o formaram"],
  [758, 292, "Dani Moutinho: foi muito mais esclarecedora essa aula, sinto que estou com alguns bloqueios que me impedem de crescer, então foi de muito valor"],
  [754, 254, "Anny, neuroterapeuta: foi revelador, consegui descobrir meu filho e meu marido"],
  [760, 276, "Elaine: me surpreendi demais, achei que era só uma passada superficial, mas entrega demais"]
];
const PARA_QUEM = [
  ["Quem quer se entender", "Você quer saber de onde vêm as suas dores e escolhas, sem tratar só o que aparece."],
  ["Quem cuida da família", "Você não quer que os seus filhos carreguem uma história que começou antes deles."],
  ["Quem já atende", "Você quer chegar à raiz com mais segurança e parar de depender só do relato."],
  ["Quem quer começar a atender", "Você sente vontade de ajudar pessoas e quer conhecer o método antes de decidir."]
];
const DUVIDAS = [
  ["Preciso ser terapeuta?", "Não. O workshop serve tanto para quem quer se entender quanto para quem já atende."],
  ["Vai ficar gravado?", "Não. As duas noites são ao vivo e não ficam gravadas. Reserve o horário."],
  ["Vou precisar contar a minha história?", "Não. Você pode assistir às duas noites sem se expor. Só participa do chat quem quiser."],
  ["Posso pedir reembolso?", "Sim, em até 7 dias após a compra, desde que faltem pelo menos 48 horas para o início do evento."]
];

const botaoCheckout = (id, texto) => `<a class="button button-primary ck" id="${id}" href="${escapeHtml(buildCheckoutUrl())}" target="_blank" rel="noopener noreferrer">${texto}</a>`;
const lista = itens => `<ul class="opening-list">${itens.map(item => `<li>${item}</li>`).join("")}</ul>`;

function renderOferta(area) {
  const p = OD.oferta;
  return `
  <section class="of noites">
    <p class="event">Workshop A Origem da Dor</p>
    <h2>Duas noites para encontrar a raiz do que você acabou de responder</h2>
    <p>Você marcou <strong>${area.badge.toLowerCase()}</strong>. É a área onde a dor aparece. No workshop, o Bruno mostra o caminho até onde ela começou.</p>
    ${NOITES.map(n => `<article class="noite"><header><strong>${n.dia}</strong><span>${n.quando}</span></header><h3>${n.titulo}</h3>${lista(n.itens)}</article>`).join("")}
    ${botaoCheckout("checkout-noites", "Quero participar das 2 noites")}
  </section>

  <section class="of papel">
    <h2>A mesma origem pode travar áreas diferentes</h2>
    <dl class="areas">${AREAS.map(a => `<div${a === area ? ' class="sua"' : ""}><dt>${a.badge}${a === area ? "<span>sua resposta</span>" : ""}</dt><dd>${a.sinal}</dd></div>`).join("")}</dl>
  </section>

  <section class="of">
    <h2>Quem já passou pelo método do Bruno</h2>
    <p>Toque para assistir. São alunas da mentoria dele.</p>
    <div class="alunas">${ALUNAS.map(a => `<figure><button type="button" class="play" data-video="${a.video}" aria-label="Assistir ao depoimento de ${a.nome}"><img src="./img/aluna-${a.foto}.webp" width="360" height="203" loading="lazy" alt=""></button><figcaption><q>${a.fala}</q><strong>${a.nome}</strong><span>${a.texto}</span></figcaption></figure>`).join("")}</div>
    <h3 class="prints-t">Mensagens de quem assistiu a um workshop do Bruno</h3>
    <div class="prints" tabindex="0" role="group" aria-label="Mensagens de participantes, arraste para o lado">${PRINTS.map(([w, h, alt], i) => `<img src="./img/print-${i + 1}.webp" width="${w}" height="${h}" loading="lazy" alt="${alt}">`).join("")}</div>
  </section>

  <section class="of bruno">
    <img src="./img/bruno.webp" width="620" height="758" loading="lazy" alt="Bruno Simplício">
    <div><h2>Com quem você vai aprender</h2>
    <p>Bruno Simplício é psicanalista, analista comportamental e corporal, e especialista em rastreio de traumas. Já fez mais de 9.000 atendimentos.</p>
    <p>Neles, viu a mesma cena se repetir: pessoas que passam anos tratando o que aparece, sem chegar à raiz. Foi por isso que criou a Teoria das 4 Funções Ocultas do Sintoma e o Protocolo de Dessignificação.</p></div>
  </section>

  <section class="of papel">
    <h2>Este workshop é para</h2>
    <dl class="areas">${PARA_QUEM.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>
  </section>

  <section class="of ingresso papel" id="ingresso">
    <p class="question-number">Seu ingresso</p>
    <h2>A Origem da Dor, 2 noites ao vivo</h2>
    <p class="data">${escapeHtml(OD.dataTexto)}</p>
    ${lista(LEVA)}
    <div class="preco">${p.lote ? `<span>${escapeHtml(p.lote)}</span>` : ""}<strong>${escapeHtml(p.preco)}</strong>${p.parcelas ? `<span>${escapeHtml(p.parcelas)}</span>` : ""}</div>
    ${botaoCheckout("checkout-ingresso", "Garantir minha vaga")}
    ${p.proximoLote ? `<p class="prox">${escapeHtml(p.proximoLote)}</p>` : ""}
    <p class="garantia"><strong>Compra com reembolso.</strong> Você pode pedir o dinheiro de volta em até 7 dias, desde que faltem pelo menos 48 horas para o evento.</p>
  </section>

  <section class="of">
    <h2>Perguntas antes de comprar</h2>
    ${DUVIDAS.map(([q, r]) => `<details><summary>${q}</summary><p>${r}</p></details>`).join("")}
  </section>

  <section class="of fecho">
    <h2>A dor já mostrou onde aparece. Agora falta saber onde começou.</h2>
    ${botaoCheckout("checkout-final", `Quero minha vaga por ${escapeHtml(p.preco)}`)}
  </section>`;
}

function ligarOferta() {
  document.querySelectorAll(".play").forEach(b => b.addEventListener("click", () => {
    const v = document.createElement("video");
    v.src = OD.pastaVideos + b.dataset.video + ".mp4";
    v.controls = true; v.playsInline = true; v.autoplay = true;
    document.querySelectorAll(".alunas video").forEach(o => o.pause());
    b.replaceWith(v); v.play().catch(() => {});
  }));
}
