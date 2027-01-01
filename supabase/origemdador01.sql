-- Quiz do workshop A Origem da Dor (/origemdador01/): banco próprio, separado dos outros quizzes.
-- Só cria objetos NOVOS com prefixo origemdador01_. Pode ser rodado mais de uma vez.
-- Único contato com o resto: raiox_quiz_link_sck, que guarda sck -> sessão para ligar a venda da Kiwify.

-- 1) Uma linha por pessoa/sessão.
create table if not exists public.origemdador01_sessions (
  session_id          uuid primary key,
  session_token       uuid not null default gen_random_uuid(),
  client_key          uuid,
  source              text,
  lancamento          text,
  test_mode           boolean not null default false,
  nome                text,
  email               text,
  telefone            text,
  profile             text,
  answers             jsonb not null default '{}'::jsonb,  -- {"id da pergunta": "texto da resposta"}
  steps               jsonb not null default '[]'::jsonb,  -- etapas concluídas (5 perguntas + 2 pausas)
  utm_source          text,
  utm_medium          text,
  utm_campaign        text,
  utm_content         text,
  utm_term            text,
  fbclid              text,
  sck                 text,
  attribution         jsonb not null default '{}'::jsonb,
  consent             jsonb not null default '{}'::jsonb,
  page_url            text,
  last_event          text,
  last_sequence       integer,
  lead_event_id       uuid,
  lead_at             timestamptz,
  completed_at        timestamptz,
  checkout_clicked_at timestamptz,
  first_seen_at       timestamptz not null default now(),
  last_seen_at        timestamptz not null default now()
);
create index if not exists origemdador01_sessions_email_idx on public.origemdador01_sessions (email);
create index if not exists origemdador01_sessions_lead_idx  on public.origemdador01_sessions (lead_at desc);
create index if not exists origemdador01_sessions_seen_idx  on public.origemdador01_sessions (first_seen_at desc);
create index if not exists origemdador01_sessions_sck_idx   on public.origemdador01_sessions (sck);

-- 2) Histórico de cada passo.
create table if not exists public.origemdador01_events (
  event_id     uuid primary key,
  session_id   uuid not null references public.origemdador01_sessions (session_id) on delete cascade,
  event_name   text not null,
  sequence     integer,
  occurred_at  timestamptz,
  received_at  timestamptz not null default now(),
  test_mode    boolean not null default false,
  payload      jsonb not null
);
create index if not exists origemdador01_events_session_idx on public.origemdador01_events (session_id, sequence);
create index if not exists origemdador01_events_name_idx    on public.origemdador01_events (event_name, received_at desc);

-- 3) Lista de leads pronta para consultar e exportar (sem testes), com o nome real de cada pergunta.
create or replace view public.origemdador01_leads with (security_invoker = true) as
select lead_at, nome, email, telefone,
       answers->>'profile'         as quem_quer_ajudar,
       answers->>'body_reading'    as area_que_trava,
       answers->>'desired_reading' as quando_comecou,
       answers->>'face_reading'    as como_reage,
       answers->>'consequence'     as o_que_ja_tentou,
       completed_at is not null        as terminou,
       checkout_clicked_at is not null as clicou_checkout,
       utm_source, utm_medium, utm_campaign, utm_content, utm_term, sck, session_id
  from public.origemdador01_sessions
 where lead_at is not null and not test_mode;

-- Ninguém de fora lê ou grava direto; só a função (service_role) escreve.
alter table public.origemdador01_sessions enable row level security;
alter table public.origemdador01_events   enable row level security;
revoke all on public.origemdador01_sessions, public.origemdador01_events, public.origemdador01_leads from anon, authenticated;

-- 4) Grava um evento de forma atômica e devolve a confirmação que a página espera.
create or replace function public.origemdador01_ingest(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  sid   uuid    := (p->>'session_id')::uuid;
  eid   uuid    := (p->>'event_id')::uuid;
  ev    text    := p->>'event_name';
  tst   boolean := coalesce((p->>'test_mode')::boolean, false);
  seqn  integer := nullif(p->>'sequence', '')::integer;
  a     jsonb   := coalesce(p->'attribution', '{}'::jsonb);
  props jsonb   := coalesce(p->'properties', '{}'::jsonb);
  ld    jsonb   := coalesce(p->'lead', '{}'::jsonb);
  v_sck text    := (regexp_match(coalesce(p->'attribution'->>'sck', ''), '^\s*(\d+_\d+)(?:$|[~|])'))[1];
  v_ans jsonb   := '{}'::jsonb;
  v_stp jsonb   := '[]'::jsonb;
  ins   integer;
  s     origemdador01_sessions%rowtype;
begin
  if p->>'source' is distinct from 'quiz_origemdador01' then
    return jsonb_build_object('ok', false, 'stored', false, 'code', 'invalid_source', 'http_status', 400);
  end if;

  -- o sck é do rastreamento: só numero_numero, nada além disso
  if v_sck is null then a := a - 'sck'; else a := jsonb_set(a, '{sck}', to_jsonb(v_sck)); end if;

  if ev = 'quiz_answer' then
    v_ans := jsonb_build_object(props->>'question_id', props->>'answer_label');
  elsif ev = 'quiz_complete' and jsonb_typeof(props->'answers') = 'array' then
    select coalesce(jsonb_object_agg(x->>'question_id', x->>'answer_label'), '{}'::jsonb) into v_ans
      from jsonb_array_elements(props->'answers') x where x ? 'question_id';
  end if;
  if ev in ('quiz_answer', 'quiz_complete') and jsonb_typeof(props->'completed_steps') = 'array' then
    v_stp := props->'completed_steps';
  elsif ev = 'quiz_insight_continue' then
    v_stp := jsonb_build_array(props->>'step_id');
  end if;
  if ev = 'quiz_complete' and ((select count(*) from jsonb_object_keys(v_ans)) <> 5 or jsonb_array_length(v_stp) <> 7) then
    return jsonb_build_object('ok', false, 'stored', false, 'code', 'incomplete_snapshot', 'http_status', 422);
  end if;

  insert into origemdador01_sessions (session_id, client_key, source, lancamento, test_mode, page_url)
  values (sid, nullif(p->>'client_key', '')::uuid, p->>'source', p->>'lancamento', tst, p->>'page_url')
  on conflict (session_id) do nothing;
  select * into s from origemdador01_sessions where session_id = sid for update;

  insert into origemdador01_events (event_id, session_id, event_name, sequence, occurred_at, test_mode, payload)
  values (eid, sid, ev, seqn, nullif(p->>'occurred_at', '')::timestamptz, tst, p - 'session_token')
  on conflict (event_id) do nothing;
  get diagnostics ins = row_count;

  if ins > 0 then
    update origemdador01_sessions t set
      last_seen_at  = now(),
      last_event    = ev,
      last_sequence = greatest(coalesce(t.last_sequence, 0), coalesce(seqn, 0)),
      utm_source    = coalesce(t.utm_source,   a->>'utm_source'),
      utm_medium    = coalesce(t.utm_medium,   a->>'utm_medium'),
      utm_campaign  = coalesce(t.utm_campaign, a->>'utm_campaign'),
      utm_content   = coalesce(t.utm_content,  a->>'utm_content'),
      utm_term      = coalesce(t.utm_term,     a->>'utm_term'),
      fbclid        = coalesce(t.fbclid,       a->>'fbclid'),
      sck           = coalesce(v_sck, t.sck),
      attribution   = t.attribution || jsonb_strip_nulls(a),
      consent       = coalesce(p->'consent', t.consent),
      nome          = case when ev = 'lead_submit' then coalesce(nullif(trim(ld->>'nome'), ''), t.nome) else t.nome end,
      email         = case when ev = 'lead_submit' then coalesce(nullif(lower(trim(ld->>'email')), ''), t.email) else t.email end,
      telefone      = case when ev = 'lead_submit' then coalesce(nullif(ld->>'telefone', ''), t.telefone) else t.telefone end,
      lead_event_id = case when ev = 'lead_submit' then coalesce(t.lead_event_id, eid) else t.lead_event_id end,
      lead_at       = case when ev = 'lead_submit' then coalesce(t.lead_at, now()) else t.lead_at end,
      answers       = t.answers || v_ans,
      steps         = case when v_stp = '[]'::jsonb then t.steps else
                        (select jsonb_agg(distinct e) from jsonb_array_elements(t.steps || v_stp) e) end,
      profile       = case when ev = 'quiz_answer' then coalesce(props->>'selected_profile', t.profile) else t.profile end,
      completed_at  = case when ev = 'quiz_complete' then coalesce(t.completed_at, now()) else t.completed_at end,
      checkout_clicked_at = case when ev = 'rx_checkout_click' then coalesce(t.checkout_clicked_at, now()) else t.checkout_clicked_at end
    where t.session_id = sid
    returning * into s;

    if v_sck is not null and not tst then
      perform raiox_quiz_link_sck(v_sck, sid, 'origemdador01', 'quiz');
    end if;
  end if;

  return jsonb_build_object(
    'ok', true, 'stored', true, 'event_id', eid, 'test_mode', tst,
    'session_token', s.session_token,
    'duplicate', ins = 0,
    'lead_created', ev = 'lead_submit' and s.lead_event_id = eid,
    'quiz_status', jsonb_build_object(
      'status', case when s.completed_at is not null then 'concluido' else 'em_andamento' end,
      'finalizou', s.completed_at is not null,
      'perguntas_respondidas', (select count(*) from jsonb_object_keys(s.answers)),
      'etapas_concluidas', jsonb_array_length(s.steps)));
end;
$$;

-- 5) Lote: vários eventos em uma chamada, na mesma transação.
create or replace function public.origemdador01_ingest_lote(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e   jsonb;
  r   jsonb;
  ids jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p->'events') is distinct from 'array' or jsonb_array_length(p->'events') not between 1 and 50 then
    return jsonb_build_object('ok', false, 'stored', false, 'code', 'invalid_batch', 'http_status', 400);
  end if;
  for e in select * from jsonb_array_elements(p->'events') loop
    r := origemdador01_ingest(e);
    if (r->>'ok')::boolean is not true then
      raise exception 'batch_rejected: %', r->>'code';
    end if;
    ids := ids || jsonb_build_array(r->'event_id');
  end loop;
  return (r - 'event_id') || jsonb_build_object('event_ids', ids);
end;
$$;

revoke execute on function public.origemdador01_ingest(jsonb), public.origemdador01_ingest_lote(jsonb) from public, anon, authenticated;
grant execute on function public.origemdador01_ingest(jsonb), public.origemdador01_ingest_lote(jsonb) to service_role;
