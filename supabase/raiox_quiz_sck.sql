-- Raio-X Humano: vínculo sck -> sessão do quiz e vendas da Kiwify.
-- O sck do rastreamento é sempre numero_numero; as páginas não acrescentam mais nada a ele.
-- A ligação compra -> sessão é feita aqui no banco. Só mexe em objetos raiox_quiz_*.
-- Pode ser rodado mais de uma vez.

-- Limpa um sck: devolve só o numero_numero do começo (corta ~sufixo antigo), ou null.
create or replace function public.raiox_quiz_clean_sck(v text)
returns text language sql immutable as $$
  select (regexp_match(coalesce(v, ''), '^\s*(\d+_\d+)(?:$|[~|])'))[1];
$$;

-- 1) sck mais recente da sessão (para exportar fácil).
alter table public.raiox_quiz_sessions add column if not exists sck text;
create index if not exists raiox_quiz_sessions_sck_idx on public.raiox_quiz_sessions (sck);

-- 2) Vínculo sck -> sessão (quizzes e páginas de venda).
create table if not exists public.raiox_quiz_sck_links (
  sck           text not null,
  session_id    uuid not null,
  pagina        text,                 -- raiox02, raiox03, raiox04, vsl01v4, pagina03, paginabio
  origem        text,                 -- quiz | pagina_venda
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  primary key (sck, session_id)
);
create index if not exists raiox_quiz_sck_links_sck_idx on public.raiox_quiz_sck_links (sck, last_seen_at desc);
alter table public.raiox_quiz_sck_links enable row level security;
revoke all on public.raiox_quiz_sck_links from anon, authenticated;

create or replace function public.raiox_quiz_link_sck(p_sck text, p_session uuid, p_pagina text, p_origem text)
returns void language plpgsql security definer set search_path = public as $$
declare v text := raiox_quiz_clean_sck(p_sck);
begin
  if v is null or p_session is null then return; end if;
  insert into raiox_quiz_sck_links (sck, session_id, pagina, origem)
  values (v, p_session, p_pagina, p_origem)
  on conflict (sck, session_id) do update
    set last_seen_at = now(), pagina = coalesce(excluded.pagina, raiox_quiz_sck_links.pagina);
end; $$;
revoke execute on function public.raiox_quiz_link_sck(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.raiox_quiz_link_sck(text, uuid, text, text) to service_role;

-- 3) Ingestão do quiz: igual à anterior + grava o sck limpo e o vínculo.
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
  v_sck text  := raiox_quiz_clean_sck(coalesce(p->>'sck', a->>'sck'));
  tok   uuid;
  ins   integer;
  st    record;
begin
  -- nunca guarda sck fora do padrão
  if v_sck is null then a := a - 'sck'; else a := jsonb_set(a, '{sck}', to_jsonb(v_sck)); end if;

  insert into raiox_quiz_sessions (session_id, client_key, source, lancamento, test_mode, page_url,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, attribution, consent, sck)
  values (sid, nullif(p->>'client_key', '')::uuid, p->>'source', p->>'lancamento',
      coalesce((p->>'test_mode')::boolean, false), p->>'page_url',
      a->>'utm_source', a->>'utm_medium', a->>'utm_campaign', a->>'utm_content', a->>'utm_term', a->>'fbclid',
      a, coalesce(p->'consent', '{}'::jsonb), v_sck)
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
      sck           = coalesce(v_sck, s.sck),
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

  if v_sck is not null then
    perform raiox_quiz_link_sck(v_sck, sid, nullif(replace(coalesce(p->>'source', ''), 'quiz_', ''), ''), 'quiz');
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

-- 4) Vendas da Kiwify ligadas à sessão.
create table if not exists public.raiox_quiz_sales (
  order_id      text primary key,
  order_status  text,
  product_name  text,
  email         text,
  sck_raw       text,              -- como chegou no webhook
  sck           text,              -- limpo (numero_numero)
  session_id    uuid,
  pagina        text,
  answers       jsonb,
  profile       text,
  match_method  text,              -- sck | sufixo_antigo | nao_encontrada
  purchased_at  timestamptz,
  received_at   timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  test_mode     boolean not null default false,
  payload       jsonb not null
);
create index if not exists raiox_quiz_sales_sck_idx on public.raiox_quiz_sales (sck);
create index if not exists raiox_quiz_sales_session_idx on public.raiox_quiz_sales (session_id);
alter table public.raiox_quiz_sales enable row level security;
revoke all on public.raiox_quiz_sales from anon, authenticated;

create or replace function public.raiox_quiz_try_ts(v text)
returns timestamptz language plpgsql stable as $$
begin
  -- datas da Kiwify sem fuso são horário de Brasília
  if v ~ '([+-]\d\d(:?\d\d)?|Z)$' then return v::timestamptz; end if;
  return (v || ' -03')::timestamptz;
exception when others then return null; end; $$;

-- Recebe o corpo do webhook da Kiwify, liga à sessão e grava/atualiza a venda.
create or replace function public.raiox_quiz_match_sale(p jsonb, p_test boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order  text := coalesce(p->>'order_id', p->>'order_ref');
  v_raw    text := coalesce(p->'TrackingParameters'->>'sck', p->'tracking_parameters'->>'sck', p->>'sck');
  v_sck    text := raiox_quiz_clean_sck(v_raw);
  v_when   timestamptz := coalesce(raiox_quiz_try_ts(p->>'approved_date'), raiox_quiz_try_ts(p->>'created_at'), now());
  v_sid    uuid;
  v_pag    text;
  v_method text := 'nao_encontrada';
  m        text[];
  v_ans    jsonb;
  v_prof   text;
begin
  if v_order is null then return jsonb_build_object('ok', false, 'code', 'missing_order_id'); end if;

  -- a) pelo sck limpo: sessão mais recente vista antes da compra
  if v_sck is not null then
    select l.session_id, l.pagina into v_sid, v_pag
      from raiox_quiz_sck_links l
     where l.sck = v_sck and l.first_seen_at <= v_when + interval '10 minutes'
     order by l.last_seen_at desc limit 1;
    if v_sid is not null then v_method := 'sck'; end if;
  end if;

  -- b) plano B: sck antigo com sufixo ~rx02_<32 hex>, ~pagina03_<32 hex>...
  if v_sid is null then
    m := regexp_match(coalesce(v_raw, ''), '(?:^|~)(rx02|rx03|rx04|vsl01v4|pagina03|paginabio)(?:test)?_([0-9a-f]{32})(?:~|$)', 'i');
    if m is not null then
      v_sid := (substr(m[2],1,8)||'-'||substr(m[2],9,4)||'-'||substr(m[2],13,4)||'-'||substr(m[2],17,4)||'-'||substr(m[2],21,12))::uuid;
      v_pag := case lower(m[1]) when 'rx02' then 'raiox02' when 'rx03' then 'raiox03' when 'rx04' then 'raiox04' else lower(m[1]) end;
      v_method := 'sufixo_antigo';
    end if;
  end if;

  if v_sid is not null then
    select answers, profile into v_ans, v_prof from raiox_quiz_sessions where session_id = v_sid;
  end if;

  insert into raiox_quiz_sales (order_id, order_status, product_name, email, sck_raw, sck, session_id, pagina,
      answers, profile, match_method, purchased_at, test_mode, payload)
  values (v_order, p->>'order_status', p->'Product'->>'product_name', lower(p->'Customer'->>'email'),
      v_raw, v_sck, v_sid, v_pag, v_ans, v_prof, v_method, v_when, p_test, p)
  on conflict (order_id) do update set
      order_status = excluded.order_status, payload = excluded.payload, updated_at = now(),
      sck_raw = coalesce(excluded.sck_raw, raiox_quiz_sales.sck_raw),
      sck = coalesce(excluded.sck, raiox_quiz_sales.sck),
      session_id = coalesce(raiox_quiz_sales.session_id, excluded.session_id),
      pagina = coalesce(raiox_quiz_sales.pagina, excluded.pagina),
      answers = coalesce(raiox_quiz_sales.answers, excluded.answers),
      profile = coalesce(raiox_quiz_sales.profile, excluded.profile),
      match_method = case when raiox_quiz_sales.session_id is not null then raiox_quiz_sales.match_method else excluded.match_method end;

  return jsonb_build_object('ok', true, 'order_id', v_order, 'session_id', v_sid, 'pagina', v_pag, 'match_method', v_method);
end; $$;
revoke execute on function public.raiox_quiz_match_sale(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.raiox_quiz_match_sale(jsonb, boolean) to service_role;
