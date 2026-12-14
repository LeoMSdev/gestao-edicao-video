// Schema SQLite. Fonte: AGENTS.md (decisões confirmadas e enum de status).

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS projetos (
  id             TEXT PRIMARY KEY,
  cliente        TEXT NOT NULL,
  tipo           TEXT NOT NULL,
  editor         TEXT NOT NULL,
  inicio         TEXT NOT NULL,
  prazo_entrega  TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'aguardando_produtora'
                 CHECK (status IN ('aguardando_cliente', 'aguardando_produtora', 'aprovacao_cliente', 'entregue')),
  origem         TEXT NOT NULL DEFAULT 'sistema'
                 CHECK (origem IN ('csv', 'sistema')),
  entregue_em    TEXT,
  link_avaliacao TEXT,
  criado_em      TEXT NOT NULL,
  atualizado_em  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS versoes (
  projeto_id         TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
  numero             INTEGER NOT NULL,
  enviada_em         TEXT NOT NULL,
  respondida_em      TEXT,
  resposta           TEXT CHECK (resposta IN ('ajustes', 'aprovado')),
  pedidos_de_ajuste  INTEGER NOT NULL DEFAULT 0 CHECK (pedidos_de_ajuste >= 0),
  link_avaliacao     TEXT,
  criado_em          TEXT NOT NULL,
  PRIMARY KEY (projeto_id, numero)
);

CREATE INDEX IF NOT EXISTS idx_projetos_status_prazo ON projetos(status, prazo_entrega);
CREATE INDEX IF NOT EXISTS idx_versoes_projeto_numero ON versoes(projeto_id, numero);
`;

function criarSchema(db) {
  db.exec(SCHEMA_SQL);
}

module.exports = { criarSchema, SCHEMA_SQL };
