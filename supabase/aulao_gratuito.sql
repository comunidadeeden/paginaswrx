-- Aulão gratuito: inscritos da página de captação (capt-aulao01 e próximas).
-- Tabela exclusiva, separada dos quizzes/vendas do workshop. Só cria objetos NOVOS.
-- Pode ser rodado mais de uma vez sem duplicar nada.

create table if not exists public.aulao_gratuito_leads (
  event_id      uuid primary key,          -- id único do envio (evita duplicar)
  pagina        text not null,             -- capt-aulao01, capt-aulao02...
  aula          text,                      -- ex.: aula-gratuita-0712
  nome          text,
  email         text,
  whatsapp      text,
  test_mode     boolean not null default false,
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  utm_content   text,
  utm_term      text,
  fbclid        text,
  attribution   jsonb not null default '{}'::jsonb,
  page_url      text,
  created_at    timestamptz not null default now()
);
create index if not exists aulao_gratuito_leads_created_idx on public.aulao_gratuito_leads (created_at desc);
create index if not exists aulao_gratuito_leads_pagina_idx  on public.aulao_gratuito_leads (pagina, created_at desc);
create index if not exists aulao_gratuito_leads_email_idx   on public.aulao_gratuito_leads (email);

-- Ninguém de fora lê ou grava direto; só a função (service_role) escreve.
alter table public.aulao_gratuito_leads enable row level security;
revoke all on public.aulao_gratuito_leads from anon, authenticated;
