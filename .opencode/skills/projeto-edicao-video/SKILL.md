---
name: projeto-edicao-video
description: Use ao trabalhar neste projeto de gestão de edição de vídeo, para conferir regras de negócio, status, prazos e dados antes de escrever código
---

# Contexto do projeto de edição de vídeo

Antes de **qualquer** alteração neste projeto, leia `AGENTS.md` na raiz. Ele é a fonte da verdade.

## Resumo de segurança

- Nunca invente regra de negócio. Se faltar informação, pergunte e pare.
- Status é **enum fechado**: `aguardando_cliente`, `aguardando_produtora`, `aprovacao_cliente`, `entregue`.
- A API é **CRUD + campo `status`**, não rotas de status.
- Ajustes usam `respondida_em + 2 dias corridos`; os demais ativos usam `prazo_entrega`.
- Curto/médio/longo é pela **duração total** (`prazo_entrega − inicio`): ≤7 / 8–15 / >15 dias.
- Editor ideal é calculado automaticamente pelo histórico (menos versões, menos atrasos, menos pedidos).
- CSVs em `data/` são histórico **somente leitura**; os 40 projetos são importados como `entregue`.
- Links de avaliação são criados **apenas se não existirem** — nunca regenerar no boot.

## Dados de conferência

40 projetos, 82 versões, 10 atrasados (P04, P05, P06, P12, P13, P15, P17, P25, P29, P36).
Ranking: Nina 1,43/0 atrasos, Gui 1,92/2, Lara 2,08/5, Theo 2,75/3.
Duração: 3 curtos, 30 médios, 7 longos.

## Se precisar de detalhes

Leia `AGENTS.md` completo — especialmente as tabelas "Decisões confirmadas" e "Fatos já validados".
