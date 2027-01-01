/* Quiz do workshop A Origem da Dor. Mesmo motor do raiox01: 5 perguntas, 2 pausas, cadastro antes.
   Os ids das etapas e dos perfis são os do raiox01 de propósito, para o coletor aceitar o mesmo contrato.
   O que cada id significa aqui está em ORIGEM-DA-DOR.md. Data, destino, lotes e vídeo ficam em rx-config.js. */
const OD = window.OD_CONFIG;
const PRICE = Number.isFinite(OD.precoAtual) ? { currency: "BRL", value: OD.precoAtual } : {};

function checkoutPrefillKey() {
  return `od01_checkout_prefill_${state?.submissionId || window.RX.getSessionId()}`;
}

function saveCheckoutPrefill(lead) {
  if (!lead) return;
  try {
    sessionStorage.setItem(checkoutPrefillKey(), JSON.stringify({
      name: String(lead.name || "").trim(),
      email: String(lead.email || "").trim().toLowerCase(),
      phone: String(lead.phone || "").trim()
    }));
  } catch (_) {}
}

function getCheckoutPrefill() {
  if (state?.lead?.email) return state.lead;
  try {
    const raw = sessionStorage.getItem(checkoutPrefillKey());
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return null;
    const email = String(saved.email || "").trim().toLowerCase();
    const name = String(saved.name || "").trim();
    const phone = String(saved.phone || "").trim();
    if (!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return { name, email, phone };
  } catch (_) {
    return null;
  }
}

function splitBrazilPhoneForCheckout(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    digits = digits.slice(2);
  }
  if (digits.length !== 10 && digits.length !== 11) return null;
  return { areaCode: digits.slice(0, 2), number: digits.slice(2) };
}

const STEPS = [
  {
    id: "profile", // quem a pessoa quer ajudar
    type: "question",
    label: "Para quem é",
    text: "Quando você pensa em entender a origem de uma dor, quem você mais quer ajudar?",
    options: [
      { label: "A mim e à minha família. Quero parar de repetir a mesma história.", profile: "vida_pessoal" },
      { label: "As pessoas que já atendo como terapeuta.", profile: "terapeuta" },
      { label: "As pessoas que ainda quero atender um dia.", profile: "futuro_terapeuta" },
      { label: "Minha equipe, meus alunos ou meus clientes.", profile: "profissional_de_pessoas" }
    ]
  },
  {
    id: "body_reading", // área travada
    type: "question",
    label: "Onde trava",
    text: "Em qual área da vida você faz de tudo e volta para o mesmo lugar?",
    options: [
      { label: "Nos relacionamentos. Mudam as pessoas, a história se repete." },
      { label: "No dinheiro e no trabalho. Quando começa a andar, trava." },
      { label: "No corpo. O desconforto vai, volta e piora em certas fases." },
      { label: "Na família. Com pai, mãe ou filhos, o conflito é sempre o mesmo." }
    ]
  },
  {
    id: "insight_body",
    type: "insight",
    imagem: { arquivo: "mural-trauma.webp", largura: 530, altura: 355, alt: "Foto antiga de uma criança sentada na escada de casa, presa no mural com um fio vermelho" },
    title: "A dor que aparece hoje pode ter começado muito antes.",
    body: "Diante de uma experiência difícil, a criança tira uma conclusão sobre ela mesma. Essa conclusão cresce junto e, na vida adulta, pode aparecer como:",
    bullets: ["medo de abandono", "dificuldade de dizer não", "necessidade de agradar", "culpa por descansar", "escolhas que se repetem", "tensão no corpo"],
    footer: "Trauma é a raiz. O que aparece na sua vida é o fruto.",
    button: "Continuar"
  },
  {
    id: "desired_reading", // quando começou
    type: "question",
    label: "Quando começou",
    text: "Se você voltasse até a primeira vez que sentiu isso, onde iria parar?",
    options: [
      { label: "Na infância. Tenho uma cena na cabeça." },
      { label: "Na adolescência ou em um relacionamento que me marcou." },
      { label: "Em uma perda, uma separação ou uma mudança grande." },
      { label: "Não sei dizer. Parece que sempre foi assim." }
    ]
  },
  {
    id: "face_reading", // como reage: proteção, evitação, compensação, suporte
    type: "question",
    label: "Como você reage",
    text: "Quando essa dor aparece, o que você costuma fazer?",
    options: [
      { label: "Eu me fecho e não deixo ninguém chegar perto." },
      { label: "Eu fujo do assunto, da pessoa ou da situação." },
      { label: "Eu desconto em outra coisa: comida, compras, trabalho, celular." },
      { label: "Eu aguento em silêncio e carrego o peso de todo mundo." }
    ]
  },
  {
    id: "insight_face",
    type: "insight",
    imagem: { arquivo: "mural-dessignificacao.webp", largura: 872, altura: 675, alt: "Mural em que um fio vermelho liga a palavra trauma, um novelo na cabeça de uma mulher e a palavra dessignificação" },
    title: "Ressignificar e dessignificar são coisas diferentes.",
    body: "Ressignificar é tentar dar um sentido bonito para uma cena ruim. A cena continua dentro de você, com outro nome. A dessignificação, protocolo criado pelo Bruno, segue outro caminho:",
    bullets: ["encontrar a cena onde a dor começou", "entender o que você passou a acreditar ali", "trabalhar a raiz, para a lembrança perder o peso"],
    footer: "É esse caminho que você vai conhecer nas duas noites.",
    button: "Quero continuar"
  },
  {
    id: "consequence", // o que já tentou
    type: "question",
    label: "O que você já tentou",
    text: "O que você já fez para tentar resolver isso?",
    options: [
      { label: "Terapia. Entendi muita coisa, mas o padrão continuou." },
      { label: "Livros, cursos e vídeos. Sei bastante e mudei pouco." },
      { label: "Fui empurrando com força de vontade, um dia de cada vez." },
      { label: "Quase nada. Aprendi a conviver com isso." }
    ]
  }
];

// Resultado: a área dá o título, a reação dá a função, e o resto completa.
const AREAS = [
  { badge: "Relacionamentos", sinal: "O mesmo tipo de pessoa, a mesma briga, o mesmo fim.", title: "Mudam as pessoas, e a história continua a mesma.", text: "Quando a mesma dor volta com pessoas diferentes, vale olhar para onde ela nasceu, além de olhar para quem está do seu lado hoje." },
  { badge: "Dinheiro e trabalho", sinal: "Medo de cobrar, culpa por ganhar, travas quando a vida melhora.", title: "Quando a vida começa a andar, alguma coisa puxa você de volta.", text: "Muita gente procura a resposta só no esforço e na disciplina. O método olha também para o que você aprendeu cedo sobre merecer, cobrar e receber." },
  { badge: "Corpo", sinal: "Tensão e desconfortos que aumentam quando a vida aperta.", title: "O seu corpo também conta a sua história.", text: "Quando um desconforto vai e volta, o método olha para o que estava acontecendo na sua vida quando ele apareceu." },
  { badge: "Família", sinal: "Reações maiores do que o motivo com pai, mãe ou filhos.", title: "O conflito é de hoje. O peso pode ser bem mais antigo.", text: "Uma discussão pequena com pai, mãe ou filhos às vezes toca em uma cena antiga. Por isso a reação sai maior do que o motivo." }
];
const ORIGENS = [
  "Você já tem uma cena na cabeça. Esse é um bom ponto de partida.",
  "Você voltou até a adolescência ou um relacionamento. Vale investigar se a dor começou ali ou se ali ela só se repetiu.",
  "Você voltou até uma perda ou uma mudança grande. Às vezes um momento assim também acorda algo mais antigo.",
  "Você não soube dizer quando começou, e isso é comum. A origem nem sempre vem como lembrança. Muitas vezes ela vem como padrão."
];
const FUNCOES = [
  { name: "Proteção", text: "Você se fecha para não se machucar de novo." },
  { name: "Evitação", text: "Você sai de perto do que ainda não consegue encarar." },
  { name: "Compensação", text: "Você tenta preencher com outra coisa o espaço que ficou vazio." },
  { name: "Suporte", text: "Você carrega um peso que talvez nem seja seu." }
];
const PERFIS = {
  vida_pessoal: "O workshop serve para quem quer se entender e cuidar da própria família. Você não precisa ser terapeuta.",
  terapeuta: "Como você já atende, vai poder levar esse raciocínio para as suas sessões.",
  futuro_terapeuta: "Como você pensa em atender, começar pela própria história ajuda a entender a dos outros.",
  profissional_de_pessoas: "Como você lida com pessoas todos os dias, vai entender melhor o que existe por trás de cada reação."
};

const root = document.querySelector("#quiz-root");
const progressLabel = document.querySelector("#progress-label");
let state = createState();
// Resume only the state whose previous requests were acknowledged; no PII is restored.
const resumed=RX.getCheckpoint();
if(resumed && resumed.leadSaved && resumed.completedSteps.every((id,i)=>STEPS[i]?.id===id)){
  const count=resumed.completedSteps.length;
  const consistent=STEPS.filter(s=>s.type==='question'&&resumed.completedSteps.includes(s.id))
    .every(s=>Number.isInteger(resumed.answerIndexes[s.id])&&resumed.answerIndexes[s.id]>=0&&resumed.answerIndexes[s.id]<s.options.length);
  if(consistent){
    state={...state,...resumed,lead:null,stepIndex:count,screen:count<7?'step':'loading'};
    for(const step of STEPS.filter(s=>s.type==='question')){
      const idx=state.answerIndexes[step.id];if(Number.isInteger(idx)&&step.options[idx])state.answers[step.id]=step.options[idx].label;
    }
    state.profile=STEPS[0].options[state.answerIndexes.profile]?.profile||'';
  }
}


function createState() {
  const startedAt = new Date().toISOString();
  return {
    screen: "opening",
    stepIndex: 0,
    lead: null,
    leadSaved: false,
    answers: {},
    answerIndexes: {},
    completedSteps: [], // Etapas efetivamente respondidas/continuadas nesta tentativa.
    profile: "",
    utms: getTrackingParams(),
    submissionId: window.RX.getSessionId(),
    firstSentAt: startedAt,
    captureViewed: false,
    resultViewed: false,
    checkoutClicked: false
  };
}

let leadSavePromise = null;
let leadSaveInFlight = false;
let leadPersistenceBlocked = false;

function requireStoredAck(result) {
  if (!result || result.ok !== true || result.stored !== true) throw new Error("persistence_not_confirmed");
  return result;
}

function attemptLeadSave(honey = "") {
  if (leadSaveInFlight && leadSavePromise) return leadSavePromise;
  if (!state.lead) return Promise.resolve(false);
  leadPersistenceBlocked = Boolean(String(honey || "").trim());
  leadSaveInFlight = true;
  const submittedLead = {...state.lead};
  // RX preserves event IDs for retries and resolves only after a matching ACK.
  // No detached retries that could acknowledge edited form data.
  leadSavePromise = Promise.resolve()
    .then(() => RX.saveLead(submittedLead, honey))
    .then(result => {
      requireStoredAck(result);
      state.leadSaved = true;
      return true;
    })
    .catch(() => {
      state.leadSaved = false;
      RX.emit("rx_form_submit_error", {error_code:leadPersistenceBlocked ? "invalid_form" : "save_failed"});
      return false;
    })
    .finally(() => { leadSaveInFlight = false; });
  return leadSavePromise;
}

async function ensureLeadSaved() {
  if (state.leadSaved) return true;
  if (leadSaveInFlight && leadSavePromise && await leadSavePromise) return true;
  throw new Error("lead_not_confirmed");
}

// Each preceding operation is acknowledged before this finalization boundary.
async function flushOperationalSaves() {
  await ensureLeadSaved();
}

function getTrackingParams() {
  return window.RX.getAttribution();
}


function panel(content, acima = "") { return `<section class="screen panel">${acima}<div class="panel-inner">${content}</div></section>`; }
// Alfinetes ligados pelo fio vermelho, como no mural da capa. O fio termina no alto da ficha.
function fio(etapa) {
  const pontos = STEPS.map((_, i) => [30 + i * 640 / (STEPS.length - 1), i % 2 ? 46 : 16]);
  const traco = lista => "M" + lista.map(p => p.join(" ")).join("L");
  return `<svg class="fio" viewBox="0 0 700 84" aria-hidden="true"><defs><radialGradient id="latao" cx=".36" cy=".3" r=".75"><stop offset=".05" stop-color="#fff0bd"/><stop offset=".3" stop-color="#d9b25f"/><stop offset=".7" stop-color="#96702c"/><stop offset="1" stop-color="#47310f"/></radialGradient></defs>
    <path class="falta" d="${traco(pontos.slice(etapa - 1))}"/><path d="${traco([...pontos.slice(0, etapa), [pontos[etapa - 1][0], 74]])}"/>
    ${pontos.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i < etapa ? 13 : 9}"${i < etapa ? "" : ' class="vazio"'}/>`).join("")}<circle cx="${pontos[etapa - 1][0]}" cy="74" r="15"/></svg>`;
}

function render() {
  window.scrollTo({ top: 0, behavior: "smooth" });
  updateProgress();
  const current=STEPS[state.stepIndex];
  RX.setContext({screen:state.screen,step_index:Math.min(7,state.stepIndex+1),step_id:current?.id,step_type:current?.type});
  if (state.screen === "lead") return renderLead();
  if (state.screen === "opening") return renderOpening();
  if (state.screen === "step") return renderStep();
  if (state.screen === "loading") return renderLoading();
  return renderResult();
}

function updateProgress() {
  progressLabel.textContent = state.screen === "step" ? `${state.stepIndex + 1} de ${STEPS.length}` : "";
}

function renderLead() {
  const lead = state.lead || {};
  STEPS.forEach(step => { if (step.imagem) new Image().src = `./img/${step.imagem.arquivo}`; });
  root.innerHTML = panel(`
    <h1>Abra a sua ficha</h1>
    <p class="lead">Preencha para começar. No final você vê o seu resultado e os próximos passos do workshop A Origem da Dor.</p>
    <form class="form" id="lead-form" novalidate>
      <div class="field"><label for="name">Nome completo</label><input id="name" name="name" autocomplete="name" placeholder="Seu nome completo" maxlength="160" value="${escapeHtml(lead.name || "")}" required></div>
      <div class="field"><label for="email">Seu melhor e-mail</label><input id="email" name="email" type="email" maxlength="254" autocomplete="email" placeholder="voce@email.com" value="${escapeHtml(lead.email || "")}" required></div>
      <div class="field"><label for="phone">WhatsApp com DDD</label><input id="phone" name="phone" type="tel" inputmode="tel" maxlength="30" autocomplete="tel" placeholder="11 99999-9999" value="${escapeHtml(lead.phone || "")}" required></div>
      <div class="rx-honey" aria-hidden="true"><label>Site<input name="company_website" tabindex="-1" autocomplete="off"></label></div>
      <div class="error" id="form-error" role="alert"></div>
      <div class="fixed-cta"><button class="button button-primary" type="submit">Continuar</button></div>
    </form>
  `);
  document.querySelector("#lead-form").addEventListener("submit", handleLeadSubmit);
  document.querySelector("#lead-form").addEventListener("input", () => RX.emit("rx_form_start", {screen:"lead"}), {once:true});
  RX.emit("rx_form_view", {screen:"lead"});
}

async function handleLeadSubmit(event) {
  event.preventDefault();
  const element=event.currentTarget, button=element.querySelector('button[type="submit"]');
  if(button.disabled || leadSaveInFlight)return;
  RX.emit("rx_form_submit_attempt", {screen:"lead"});
  const form=new FormData(element);
  const lead={name:String(form.get("name")||"").trim().replace(/\s+/g," "),email:String(form.get("email")||"").trim().toLowerCase(),phone:RX.normalizePhone(form.get("phone")),marketing_contact:false};
  const error=validateLead(lead);
  if(error){document.querySelector("#form-error").textContent=error.message;RX.emit("rx_form_error",{error_code:error.code});return;}
  const label = button.textContent;
  const controls = [...element.querySelectorAll("input,select,textarea")].map(input => ({input,disabled:input.disabled}));
  button.disabled = true; button.textContent = "Salvando..."; button.setAttribute("aria-busy", "true");
  controls.forEach(({input}) => input.disabled = true);
  document.querySelector("#form-error").textContent = "";
  state.lead = lead;
  state.leadSaved = false;
  let saved = false;
  try {
    saved = await attemptLeadSave(form.get("company_website"));
  } finally {
    controls.forEach(({input,disabled}) => input.disabled = disabled);
    button.disabled = false; button.textContent = label; button.removeAttribute("aria-busy");
  }
  if (!saved) {
    document.querySelector("#form-error").textContent = leadPersistenceBlocked
      ? "Não foi possível validar o cadastro. Recarregue a página e preencha novamente."
      : "Não conseguimos salvar seu cadastro. Seus dados continuam preenchidos; confira sua conexão e tente novamente.";
    return;
  }
  saveCheckoutPrefill(lead);
  state.screen="step";
  RX.saveCheckpoint(state);
  render();
}

function validateLead(lead) {
  if(lead.name.length<4||lead.name.length>160||lead.name.split(/\s+/).length<2||/[<>@]/.test(lead.name))return {code:"invalid_full_name",message:"Informe seu nome completo, com nome e sobrenome."};
  if(lead.email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(lead.email))return {code:"invalid_email",message:"Informe um e-mail válido."};
  if(!/^\+[1-9]\d{7,14}$/.test(lead.phone))return {code:"invalid_phone",message:"Informe seu WhatsApp com DDD. Para outro país, inclua + e o código do país."};
  return null;
}

function renderOpening() {
  if (root.dataset.rxPrerendered !== "opening-v1" || !root.querySelector("#start-button")) {
    root.innerHTML = panel(`
    <figure class="hero"><img src="./img/capa-960.webp" srcset="./img/capa-640.webp 640w, ./img/capa-960.webp 960w, ./img/capa-1520.webp 1520w" sizes="(min-width: 900px) 660px, (max-width: 760px) 100vw, 760px" width="1520" height="855" fetchpriority="high" alt="Bruno Simplício diante de um mural de investigação: um fio vermelho liga a foto de uma criança, a palavra trauma e a palavra dessignificação"></figure>
    <div class="abertura">
    <h1 class="opening-title">O que trava a sua vida tem nome: <span class="etiqueta"><b>trauma</b></span></h1>
    <p class="lead">Trauma é a marca de uma dor que não foi resolvida, muitas vezes lá na infância. Você cresceu, mas ela ainda decide por você.</p>
    <p class="lead opening-sinais"><strong>Ele pode estar travando:</strong></p>
    <ul class="opening-list areas-trava">
      <li><strong>Vida financeira</strong> Culpa por ganhar e medo de cobrar.</li>
      <li><strong>Saúde</strong> Tensão e dores que vão e voltam.</li>
      <li><strong>Relacionamento</strong> A mesma história com pessoas diferentes.</li>
    </ul>
    <p class="lead opening-invitation">No fim, você vê como ele pode agir em você.</p>
    <div class="fixed-cta"><button class="button button-primary" id="start-button" type="button">Fazer o teste de 5 perguntas</button></div>
    </div>
  `);
  }
  delete root.dataset.rxPrerendered;
  document.querySelector("#start-button").dataset.rxReady = "1";
  document.querySelector("#start-button").removeAttribute("aria-busy");
  document.querySelector("#start-button").addEventListener("click", () => {
    state.captureViewed = true;
    state.screen = "lead";
    RX.emit("quiz_start", {screen:"opening"});
    render();
  });
  // A click during the non-blocking download is replayed exactly once.
  if (window.__OD01_START_PENDING) {
    window.__OD01_START_PENDING = false;
    document.querySelector("#start-button").click();
  }
}

function renderStep() {
  const step = STEPS[state.stepIndex];
  RX.emit("quiz_step_view", {step_id:step.id,step_index:state.stepIndex+1,step_type:step.type});
  if (step.type === "insight") return renderInsight(step);
  root.innerHTML = panel(`
    <p class="question-number">${step.label}</p>
    <h2 class="question-title">${step.text}</h2>
    <div class="options" role="radiogroup" aria-label="${step.text}">
      ${step.options.map((option, index) => `<button class="option" type="button" data-index="${index}">${option.label}</button>`).join("")}
    </div>
  `, fio(state.stepIndex + 1));
  document.querySelectorAll(".option").forEach((button) => button.addEventListener("click", () => answerStep(step, Number(button.dataset.index), button)));
}

function markStepCompleted(stepId) {
  if (!state.completedSteps.includes(stepId)) state.completedSteps.push(stepId);
}

function renderInsight(step) {
  root.innerHTML = panel(`
    <h2 class="insight-title">${step.title}</h2>
    <div class="insight-card">
      <p>${step.body}</p>
      <ul class="opening-list">${step.bullets.map((bullet) => `<li>${bullet}</li>`).join("")}</ul>
      <p><strong>${step.footer}</strong></p>
    </div>
    <div class="fixed-cta"><button class="button button-primary" id="continue-button" type="button">${step.button}</button></div>
  `, `${fio(state.stepIndex + 1)}<figure class="mural"><img src="./img/${step.imagem.arquivo}" width="${step.imagem.largura}" height="${step.imagem.altura}" alt="${step.imagem.alt}"></figure>`);
  RX.emit("quiz_insight_view", {step_id:step.id,step_index:state.stepIndex+1});
  document.querySelector("#continue-button").addEventListener("click", async () => {
    const button = document.querySelector("#continue-button");
    if (button.disabled || STEPS[state.stepIndex]?.id !== step.id) return;
    const label = button.textContent;
    button.disabled = true; button.textContent = "Salvando..."; button.setAttribute("aria-busy", "true");
    clearSaveError();
    const details = {step_id:step.id,step_index:state.stepIndex+1,step_type:step.type};
    try {
      await ensureLeadSaved();
      requireStoredAck(await RX.saveProgress("quiz_insight_continue", details));
      markStepCompleted(step.id);
      state.stepIndex += 1;
      RX.saveCheckpoint(state);
      render();
    } catch (_) {
      button.disabled = false;
      showSaveError("Não conseguimos confirmar esta etapa. Confira sua conexão e tente novamente.");
    } finally {
      button.textContent = label; button.removeAttribute("aria-busy");
    }
  });
}

function clearSaveError(){document.querySelector("#quiz-save-error")?.remove();}
function showSaveError(message){
  clearSaveError();const box=document.createElement("p");box.id="quiz-save-error";box.className="error";box.setAttribute("role","alert");box.textContent=message;
  const target=document.querySelector(".panel-inner");if(target)target.appendChild(box);
}
async function answerStep(step, optionIndex, button) {
  if (button.disabled || STEPS[state.stepIndex]?.id !== step.id) return;
  const option = step.options[optionIndex];
  if (!option) return;
  const buttons = [...document.querySelectorAll(".option")];
  buttons.forEach(item => item.disabled = true);
  button.classList.add("selected");
  button.setAttribute("aria-busy", "true");
  clearSaveError();
  const stepIndex = state.stepIndex + 1;
  const completed = state.completedSteps.includes(step.id) ? [...state.completedSteps] : [...state.completedSteps, step.id];
  const details = {question_id:step.id,option_index:optionIndex,answer_label:option.label,selected_profile:option.profile||undefined,step_index:stepIndex,option_count:step.options.length,completed_steps:completed};
  try {
    await ensureLeadSaved();
    requireStoredAck(await RX.saveProgress("quiz_answer", details));
    if (option.profile) state.profile = option.profile;
    state.answers[step.id] = option.label;
    state.answerIndexes[step.id] = optionIndex;
    markStepCompleted(step.id);
    RX.emit("quiz_step_complete", {step_id:step.id,step_index:stepIndex,step_type:step.type});
    state.stepIndex += 1;
    if (state.stepIndex >= STEPS.length) state.screen = "loading";
    RX.saveCheckpoint(state);
    render();
  } catch (_) {
    button.classList.remove("selected");
    buttons.forEach(item => item.disabled = false);
    showSaveError("Não conseguimos confirmar esta resposta. Confira sua conexão e clique novamente; você continua nesta pergunta.");
  } finally {
    button.removeAttribute("aria-busy");
  }
}

let completionInFlight = false;
async function finalizeQuizInBackground() {
  if (completionInFlight || state.screen !== "loading") return;
  completionInFlight = true;
  const retry = document.querySelector("#quiz-save-retry");
  if (retry) { retry.disabled = true; retry.hidden = true; }
  clearSaveError();
  try {
    await ensureLeadSaved();
    await flushOperationalSaves();
    const finalAnswers = STEPS.filter(step => step.type === "question").map(step => {
      const optionIndex = state.answerIndexes[step.id], option = step.options[optionIndex];
      return {question_id:step.id,option_index:optionIndex,answer_label:option?.label||state.answers[step.id]||"",selected_profile:option?.profile||undefined};
    });
    const result = requireStoredAck(await RX.saveProgress("quiz_complete", {step_index:STEPS.length,answers:finalAnswers,completed_steps:[...state.completedSteps]}));
    if (!RX.getTestMode() && (result.quiz_status?.finalizou !== true || result.quiz_status?.status !== "concluido" || Number(result.quiz_status?.perguntas_respondidas) !== 5 || Number(result.quiz_status?.etapas_concluidas) !== 7)) throw new Error("completion_not_confirmed");
    state.screen = "result";
    state.resultViewed = true;
    RX.saveCheckpoint(state);
    window.removeEventListener("online", finalizeQuizInBackground);
    render();
  } catch (_) {
    showSaveError("Não conseguimos confirmar o salvamento final. Suas respostas permanecem nesta página. Confira sua conexão e tente novamente.");
    if (retry) { retry.hidden = false; retry.disabled = false; }
    window.addEventListener("online", finalizeQuizInBackground, {once:true});
  } finally {
    completionInFlight = false;
  }
}

function renderLoading() {
  root.innerHTML = panel('<h2>Confirmando suas respostas</h2><p class="lead" role="status">Estamos salvando sua última etapa.</p><div class="fixed-cta"><button class="button button-primary" id="quiz-save-retry" type="button" hidden>Tentar salvar novamente</button></div>', fio(STEPS.length));
  document.querySelector("#quiz-save-retry").addEventListener("click", finalizeQuizInBackground);
  void finalizeQuizInBackground();
}

function renderResult() {
  const area = AREAS[state.answerIndexes.body_reading] || AREAS[0];
  const origem = ORIGENS[state.answerIndexes.desired_reading] || ORIGENS[3];
  const funcao = FUNCOES[state.answerIndexes.face_reading] || FUNCOES[0];
  const perfil = PERFIS[state.profile] || PERFIS.vida_pessoal;
  const player = OD.videoId && OD.videoScriptUrl ? { id: OD.videoId, scriptUrl: OD.videoScriptUrl } : null;
  root.innerHTML = panel(`
    <div class="result">
      <p class="question-number">Seu resultado: ${area.badge.toLowerCase()}</p>
      <h1>${area.title}</h1>
      ${player ? `<div class="video-frame" aria-label="Vídeo do workshop A Origem da Dor">
        <vturb-smartplayer id="${escapeHtml(player.id)}" style="display:block;margin:0 auto;width:100%;max-width:400px;"><div class="vturb-player-placeholder"></div></vturb-smartplayer>
      </div>` : ""}
      <p>${area.text}</p>
      <p>${origem}</p>
      <div class="funcao">
        <p>O jeito como você reage lembra a função de</p>
        <strong>${funcao.name}</strong>
        <p>${funcao.text} É uma das 4 Funções Ocultas do Sintoma, teoria criada pelo Bruno.</p>
      </div>
      <p>${perfil}</p>
    </div>
  `, fio(STEPS.length)) + `<div id="oferta"${player ? " hidden" : ""}>${renderOferta(area)}
    <div class="fixed-cta barra" id="checkout-cta"><p>${escapeHtml(OD.oferta.lote)}<strong>${escapeHtml(OD.oferta.preco)}</strong></p>${botaoCheckout("checkout-button", "Garantir minha vaga")}</div>
  </div>`;
  ligarOferta();
  if (player) {
    RX.bindVturb(document.getElementById(player.id));
    loadVturbPlayer(player);
  }
  RX.emit("quiz_result_view", {screen:"result"});
  RX.emit("view_item", {...PRICE,screen:"result"});
  const delay = player ? Number(OD.segundosAteBotao) || 0 : 0;
  const showCta = () => {const oferta=document.querySelector("#oferta");if(oferta){oferta.hidden=false;RX.emit("rx_cta_view",{element_id:"checkout-button",cta_delay_seconds:delay});}};
  if (delay) window.setTimeout(showCta, delay * 1000); else showCta();
  document.querySelectorAll(".ck").forEach(link => link.addEventListener("click", () => {
    state.checkoutClicked = true;RX.saveCheckpoint(state);
    RX.emit("rx_checkout_click", {element_id:link.id,link_domain:new URL(OD.destinoUrl).hostname,...PRICE});
  }));
}

function loadVturbPlayer(player) {
  if (!player || document.querySelector(`script[data-vturb-player="${player.id}"]`)) return;
  const script = document.createElement("script");
  script.src = player.scriptUrl;
  script.async = true;
  script.dataset.vturbPlayer = player.id;
  document.head.appendChild(script);
}

function buildCheckoutUrl() {
  const url = new URL(OD.destinoUrl);
  Object.entries(RX.getAttribution()).forEach(([key, value]) => url.searchParams.set(key, value));
  const pageMarker = "pg_origemdador01";
  const currentContent = url.searchParams.get("utm_content") || "";
  if (!currentContent.split("~").filter(Boolean).includes(pageMarker)) url.searchParams.set("utm_content", currentContent ? currentContent + "~" + pageMarker : pageMarker);
  url.searchParams.set("src", RX_CONFIG.source);
  const sck = RX.checkoutSck(); // sempre limpo (numero_numero)
  if (sck) url.searchParams.set("sck", sck); else url.searchParams.delete("sck");

  // Nome, e-mail e telefone só entram no link quando o destino é a tela de pagamento.
  const isCheckout = /(^|\.)(lastlink\.com|kiwify\.com\.br|hotmart\.com|hub\.la|hubla\.com\.br)$/.test(url.hostname);
  const lead = isCheckout ? getCheckoutPrefill() : null;
  if (lead) {
    if (lead.name) url.searchParams.set("name", String(lead.name).trim());
    if (lead.email) url.searchParams.set("email", String(lead.email).trim().toLowerCase());

    const phone = splitBrazilPhoneForCheckout(lead.phone);
    if (phone) {
      if (!/hotmart|hub\.la/.test(url.hostname)) {
        url.searchParams.set("phone", (/^pay\.(kiwify|hubla)\.com\.br$/.test(url.hostname) ? "" : "+55") + phone.areaCode + phone.number);
      } else {
        url.searchParams.set("phoneac", phone.areaCode);
        url.searchParams.set("phonenumber", phone.number);
      }
    }
  }

  return url.toString();
}

function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

render();
