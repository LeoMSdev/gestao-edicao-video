// Conexão com o SQLite do sistema (separado dos CSVs históricos).

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const { criarSchema } = require('./schema');

const CAMINHO_PADRAO = path.resolve(__dirname, '..', '..', 'db', 'gestao.db');

function criarConexao(caminho = CAMINHO_PADRAO) {
  fs.mkdirSync(path.dirname(caminho), { recursive: true });
  const db = new Database(caminho);
  db.pragma('foreign_keys = ON');
  criarSchema(db);
  return db;
}

module.exports = { criarConexao, CAMINHO_PADRAO };
