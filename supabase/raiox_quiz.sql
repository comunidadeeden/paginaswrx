-- Raio-X Humano: tabelas dos quizzes (raiox02, raiox03, raiox04) e cliques de checkout das páginas de venda.
-- Só cria objetos NOVOS com prefixo raiox_quiz_. Não altera nenhuma tabela, função ou política existente.
-- Pode ser rodado mais de uma vez sem duplicar nada.

-- 1) Uma linha por pessoa/sessão do quiz.
create table if not exists public.raiox_quiz_sessions (
  session_id          uuid primary key,
  session_token       uuid not null default gen_random_uuid(),
  client_key          uuid,
  source              text,            -- quiz_raiox02, quiz_raiox03...
  lancamento          text,
  test_mode           boolean not null default false,
  email               text,
  telefone            text,
  marketing_contact   boolean,
  profile             text,            -- perfil escolhido na 1ª pergunta
  answers             jsonb not null default '{}'::jsonb,  -- {"pergunta": "resposta"}
  utm_source          text,
  utm_medium          text,
  utm_campaign        text,
  utm_content         text,
  utm_term            text,
  fbclid              text,
  attribution         jsonb not null default '{}'::jsonb,
  consent             jsonb not null default '{}'::jsonb,
  page_url            text,
  last_event          text,
  last_sequence       integer,
  lead_at             timestamptz,
  completed_at        timestamptz,
  checkout_clicked_at timestamptz,
  first_seen_at       timestamptz not null default now(),
  last_seen_at        timestamptz not null default now()
);
create index if not exists raiox_quiz_sessions_email_idx on public.raiox_quiz_sessions (email);
create index if not exists raiox_quiz_sessions_first_seen_idx on public.raiox_quiz_sessions (first_seen_at desc);
create index if not exists raiox_quiz_sessions_source_idx on public.raiox_quiz_sessions (source, first_seen_at desc);

-- 2) Histórico de cada passo do quiz (abriu, cadastrou, respondeu, concluiu, clicou no checkout...).
create table if not exists public.raiox_quiz_events (
  event_id     uuid primary key,
  session_id   uuid not null references public.raiox_quiz_sessions (session_id) on delete cascade,
  event_name   text not null,
  sequence     integer,
  occurred_at  timestamptz,
  received_at  timestamptz not null default now(),
  source       text,
  test_mode    boolean not null default false,
  payload      jsonb not null
);
create index if not exists raiox_quiz_events_session_idx on public.raiox_quiz_events (session_id, sequence);
create index if not exists raiox_quiz_events_name_idx on public.raiox_quiz_events (event_name, received_at desc);

-- 3) Cliques em checkout registrados pelas páginas (vsl01v4, pagina03 e quizzes).
create table if not exists public.raiox_quiz_sales_events (
  event_id     uuid primary key,
  page_id      text not null,
  session_id   uuid,
  event_name   text,
  test_mode    boolean not null default false,
  received_at  timestamptz not null default now(),
  payload      jsonb not null
);
create index if not exists raiox_quiz_sales_events_page_idx on public.raiox_quiz_sales_events (page_id, received_at desc);

-- Segurança: ninguém de fora lê ou grava direto. Só a função (service_role) escreve.
alter table public.raiox_quiz_sessions     enable row level security;
alter table public.raiox_quiz_events       enable row level security;
alter table public.raiox_quiz_sales_events enable row level security;
revoke all on public.raiox_quiz_sessions, public.raiox_quiz_events, public.raiox_quiz_sales_events from anon, authenticated;

-- 4) Grava um evento do quiz de forma atômica e devolve o token da sessão.
create or replace function public.raiox_quiz_ingest(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  sid   uuid  := (p->>'session_id')::uuid;
  eid   uuid  := (p->>'event_id')::uuid;
  ev    text  := p->>'event_name';
  a     jsonb := coalesce(p->'attribution', '{}'::jsonb);
  props jsonb := coalesce(p->'properties', '{}'::jsonb);
  ld    jsonb := coalesce(p->'lead', '{}'::jsonb);
  tok   uuid;
  ins   integer;
  st    record;
begin
  insert into raiox_quiz_sessions (session_id, client_key, source, lancamento, test_mode, page_url,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, attribution, consent)
  values (sid, nullif(p->>'client_key', '')::uuid, p->>'source', p->>'lancamento',
      coalesce((p->>'test_mode')::boolean, false), p->>'page_url',
      a->>'utm_source', a->>'utm_medium', a->>'utm_campaign', a->>'utm_content', a->>'utm_term', a->>'fbclid',
      a, coalesce(p->'consent', '{}'::jsonb))
  on conflict (session_id) do nothing;

  select session_token into tok from raiox_quiz_sessions where session_id = sid for update;

  insert into raiox_quiz_events (event_id, session_id, event_name, sequence, occurred_at, source, test_mode, payload)
  values (eid, sid, ev, nullif(p->>'sequence', '')::integer, nullif(p->>'occurred_at', '')::timestamptz,
      p->>'source', coalesce((p->>'test_mode')::boolean, false), p)
  on conflict (event_id) do nothing;
  get diagnostics ins = row_count;

  if ins > 0 then
    update raiox_quiz_sessions s set
      last_seen_at  = now(),
      last_event    = ev,
      last_sequence = greatest(coalesce(s.last_sequence, 0), coalesce(nullif(p->>'sequence', '')::integer, 0)),
      page_url      = coalesce(p->>'page_url', s.page_url),
      utm_source    = coalesce(s.utm_source,   a->>'utm_source'),
      utm_medium    = coalesce(s.utm_medium,   a->>'utm_medium'),
      utm_campaign  = coalesce(s.utm_campaign, a->>'utm_campaign'),
      utm_content   = coalesce(s.utm_content,  a->>'utm_content'),
      utm_term      = coalesce(s.utm_term,     a->>'utm_term'),
      fbclid        = coalesce(s.fbclid,       a->>'fbclid'),
      attribution   = s.attribution || a,
      consent       = case when p ? 'consent' then p->'consent' else s.consent end,
      email         = case when ev = 'lead_submit' then coalesce(nullif(lower(trim(ld->>'email')), ''), s.email) else s.email end,
      telefone      = case when ev = 'lead_submit' then coalesce(nullif(ld->>'telefone', ''), s.telefone) else s.telefone end,
      lead_at       = case when ev = 'lead_submit' then coalesce(s.lead_at, now()) else s.lead_at end,
      marketing_contact = case when ev = 'lead_submit'
                          then coalesce((p->'consent'->>'marketing_contact')::boolean, s.marketing_contact)
                          else s.marketing_contact end,
      answers       = case when ev = 'quiz_answer' and props ? 'question_id'
                          then s.answers || jsonb_build_object(props->>'question_id', props->>'answer_label')
                          else s.answers end,
      profile       = case when ev = 'quiz_answer' and props ? 'selected_profile' then props->>'selected_profile' else s.profile end,
      completed_at  = case when ev = 'quiz_complete' then coalesce(s.completed_at, now()) else s.completed_at end,
      checkout_clicked_at = case when ev = 'rx_checkout_click' then coalesce(s.checkout_clicked_at, now()) else s.checkout_clicked_at end
    where s.session_id = sid;
  end if;

  select lead_at, completed_at, (select count(*) from jsonb_object_keys(answers)) as n
    into st from raiox_quiz_sessions where session_id = sid;
  return jsonb_build_object(
    'session_token', tok,
    'duplicate', ins = 0,
    'quiz_status', jsonb_build_object('lead_saved', st.lead_at is not null, 'answers', st.n, 'completed', st.completed_at is not null)
  );
end;
$$;

revoke execute on function public.raiox_quiz_ingest(jsonb) from public, anon, authenticated;
grant execute on function public.raiox_quiz_ingest(jsonb) to service_role;
