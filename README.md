# Páginas Raio-X Humano

Cópia das páginas publicadas, baixadas em 19/11/2026.

| Pasta | Endereço original |
|---|---|
| `raiox02/` | https://eventoraioxhumano.com/raiox02/ |
| `raiox03/` | https://eventoraioxhumano.com/raiox03/ |
| `raiox04/` | https://eventoraioxhumano.com/raiox04/ |
| `obrigado-workshop/` | https://eventoraioxhumano.com/obrigado-workshop/ |
| `vsl01v4/` | https://eventoraioxhumano.com/vsl01v4/ (usa imagens e fontes de `vsl01v1/`) |
| `pagina03/` | https://eventoraioxhumano.com/pagina03/ |
| `paginabio/` | https://quiz.brunosimplicio.com.br/paginabio/ |
| `bio/` | https://quiz.brunosimplicio.com.br/bio/ |
| `capt-aulao01/` | Captação da aula gratuita (feita no Claude); cada evento tem a sua tabela (04/01 = aula_gratuita_0401_leads; 14/12 ficou em aulao_gratuito_leads). Mudou o evento: criar tabela em supabase/eventos.sql, incluir em TABELAS na função aulao-lead-collect e trocar `origem` na página |
| `oficial/` | Canais oficiais: consulta se um WhatsApp é da equipe (anti-golpe). Para mudar números, edite a lista NUMEROS no fim do arquivo |
| `sorteio/` | Sorteio de Natal do Workshop (roleta). Leads vão para a tabela aulao_gratuito_leads com pagina = sorteio. Link do grupo e data ficam no CONFIG, no topo do arquivo |
| `o-caminho-da-cura/` | Captura do encontro O Caminho da Cura. Leads vão para aulao_gratuito_leads com pagina = o-caminho-da-cura. Data e link do grupo ficam no CONFIG, no topo do arquivo |
| `origemdador01/` | Quiz do workshop A Origem da Dor. Banco próprio: tabelas origemdador01_sessions e _events, lista pronta em origemdador01_leads (supabase/origemdador01.sql), função origemdador01-collect. Preço, lote, data e checkout em rx-config.js; textos da oferta em oferta.js; ao mudar, trocar o `?v=` no index.html. Vídeos vêm de /pagina-od01/assets/ |
| `/grupoeventoraiox` (middleware.js) | Link do grupo do WhatsApp: alterna entre 2 links do SendFlow a cada lançamento (terça 00h) |
| `raioxhumanobruno/` | https://raioxhumanobruno.com (só referência — veja abaixo) |

A estrutura das pastas é a mesma do domínio `eventoraioxhumano.com`, então a raiz deste repositório
pode ser publicada direto nesse domínio (o arquivo `rx-speed-*.js` fica na raiz porque a raiox04 o carrega de lá).

**raioxhumanobruno.com** é um funil da plataforma InLead (inlead.digital), não um site próprio:
o HTML salvo aqui é apenas uma referência e não funciona sozinho. Para editar essa página, use a conta da InLead.
