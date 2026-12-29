-- REGRA: cada evento tem a sua própria tabela de leads.
-- Evento novo: 1) copie um bloco abaixo trocando o nome; 2) inclua o evento em TABELAS na função aulao-lead-collect.
-- As tabelas têm as mesmas colunas de aulao_gratuito_leads. Só cria objetos NOVOS; pode rodar mais de uma vez.

-- Aula gratuita de 04/01/2027 (página capt-aulao01, aula = aula-gratuita-0401)
create table if not exists public.aula_gratuita_0401_leads (like public.aulao_gratuito_leads including all);
alter table public.aula_gratuita_0401_leads enable row level security;
revoke all on public.aula_gratuita_0401_leads from anon, authenticated;
