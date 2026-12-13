# AGENTS.md — Sistema de Gestão de Edição de Vídeo (v1)

## Regra de ouro

**Nunca invente regra de negócio, prazo, status, campo, endpoint ou comportamento.**
Se algo não estiver escrito aqui ou não tiver sido confirmado pelo usuário, **pergunte e pare**.
Não "melhore", não generalise, não antecipe etapas futuras. Este arquivo é a fonte da verdade.

## Fluxo de trabalho — imutável

O cronograma tem **7 etapas**. Implemente **uma por vez**:

1. Init do projeto + schema SQLite + importação dos CSVs (com teste)
2. Services: status, risco de prazo, ranking de editores, links
3. Rotas CRUD `/api`
4. Alertas + relatório de atrasos
5. Páginas HTML (EJS): dashboard + página do cliente
6. Geração de links na inicialização
7. Testes finais + README

**Ao terminar uma etapa: pare.** Informe exatamente como testar e **espere o usuário testar e confirmar**
antes de iniciar a próxima. Nunca implemente duas etapas no mesmo turno. Nunca pule etapas.
Se o usuário pedir algo fora da etapa atual, pergunte se quer alterar o cronograma.

## Decisões confirmadas pelo usuário (não renegociar)

| Tema | Decisão |
|---|---|
| Formato da API | **CRUD REST + campo `status`**. Não criar 4 rotas de status |
| Status válidos (enum fechado) | `aguardando_cliente`, `aguardando_produtora`, `aprovacao_cliente`, `entregue` — **nunca** criar outros |
| Significado dos status | `aguardando_cliente` = sem resposta; `aguardando_produtora` = ajustes **ou** projeto iniciado sem versão; `aprovacao_cliente` = aprovação do cliente; `entregue` = concluído pela produtora |
| Prazo para projetos **em ajustes** | `respondida_em + 2 dias corridos` (contados da resposta do cliente pedindo ajustes) |
| Prazo para os **demais ativos** | `prazo_entrega` |
| Nível de risco | Em ajustes: atrasado se passou do prazo de 2 dias, em risco se faltam **≤ 1 dia**. Demais ativos: atrasado se passou do prazo, em risco se faltam **≤ 3 dias** |
| `entregue` | Não entra na lista de alertas ativos; entra no relatório se `entregue_em > prazo_entrega` |
| Curto / médio / longo | **Duração total** = `prazo_entrega − inicio` em dias corridos: `curto ≤ 7`, `médio 8–15`, `longo > 15` |
| Editor mais adequado | **Automático pelo histórico**: menor média de versões por projeto → menos atrasos → menos pedidos de ajuste. O usuário pode trocar depois |
| Páginas | **HTML no próprio Express (EJS)**: `/projetos` (dashboard) e `/review/:token` (página pública do cliente) |
| Persistência | **SQLite** |
| Opção "a" confirmada | Link de avaliação é criado **somente se não existir**. Nunca gerar um novo link a cada inicialização — isso invalidaria links já enviados ao cliente |
| Opção "b" confirmada | Projetos históricos importados como `entregue`, com `entregue_em` = data da **última aprovação** (proxy: o CSV não tem data de entrega real) |

## Base de dados e dados de origem

- `data/projetos.csv` — colunas: `projeto_id,cliente,tipo,editor,inicio,prazo_entrega` (40 linhas, P01–P40).
- `data/versoes.csv` — colunas: `projeto_id,versao,enviada_em,respondida_em,resposta,pedidos_de_ajuste` (82 linhas).
- `resposta` no CSV só assume `aprovado` ou `ajustes`.
- **Os CSVs são histórico somente leitura: nunca alterar ou sobrescrever.**
- Hoje (quando do planejamento): **2026-12-13**. Prazo máximo no CSV: **2026-11-25**.
  Por isso os 40 projetos históricos entram como `entregue` — se entrassem como ativos, virariam 40 alertas falsos.

### Fatos já validados (use para conferir a importação)

- 40 projetos, 82 versões, **10 aprovados fora do prazo**: `P04, P05, P06, P12, P13, P15, P17, P25, P29, P36`.
- Atrasos: P04 7d, P05 2d, P06 3d, P12 15d, P13 20d, P15 14d, P17 18d, P25 4d, P29 4d, P36 6d.
- Ranking histórico de editores (média de versões / atrasos): **Nina 1,43 / 0**; **Gui 1,92 / 2**; **Lara 2,08 / 5**; **Theo 2,75 / 3**.
- Distribuição por duração total: **3 curtos, 30 médios, 7 longos**.
- Todos os projetos do CSV terminam com `aprovado`; nenhum termina em `ajustes` e nenhum está sem versão.

## Arquitetura prevista

```
AGENTS.md
package.json
opencode.json(c)          # config do OpenCode (MCPs)
data/                     # CSVs originais, somente leitura
src/db/                   # conexão + schema SQLite
src/services/             # regras de negócio puras (status, risco, ranking, links)
src/routes/               # rotas Express (/api)
src/views/                # templates EJS
scripts/import-csv.js     # importação idempotente
tests/                    # node:test + supertest
```

- API sob `/api`; páginas fora de `/api` (`/projetos`, `/review/:token`).
- Datas sempre no formato `YYYY-MM-DD`. Para cálculo de diferença em dias, usar `Date.UTC`
  para evitar deslocamento de fuso horário.
- Código e mensagens em **português (PT-BR)**; nomes de arquivos em `kebab-case`.
- SQLite: usar `better-sqlite3`. **Se a instalação falhar no Windows por falta de compilador**,
  usar o módulo nativo `node:sqlite` do Node 24 e **avisar o usuário antes de seguir**.

## Critérios de conferência por etapa

- **Etapa 1**: `npm test` passa; importar 40 projetos / 82 versões / 10 atrasados; reimportar não duplica dados.
- **Etapa 2**: funções puras testadas para as duas réguas de prazo, enum de status, ranking e buckets.
- **Etapa 3**: CRUD responde 200/201/404/409; troca de status grava `entregue_em`.
- **Etapa 4**: alertas e relatório conferem com os 10 atrasados conhecidos.
- **Etapa 5**: dashboard e página do cliente abrem e o formulário muda o status.
- **Etapa 6**: reiniciar o servidor **não** troca os links já gerados.
- **Etapa 7**: suíte completa verde + README com exemplos de requisição.

## Ferramentas

- MCP `context7` disponível para consultar documentação de bibliotecas (Express, SQLite etc.).
- Skills do projeto: `projeto-edicao-video` e `entrega-por-etapa` (carregue quando relevantes).
- Antes de editar config do OpenCode, seguir a documentação V2 em <https://opencode.ai/docs/>.
