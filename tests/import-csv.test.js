// Etapa 1: schema + importação idempotente dos históricos.

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { criarSchema } = require('../src/db/schema');
const { importarCsv } = require('../scripts/import-csv');

function bancoDeTeste() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  criarSchema(db);
  return db;
}

test('importa 40 projetos e 82 versões do histórico', (t) => {
  const db = bancoDeTeste();
  t.after(() => db.close());

  const resultado = importarCsv(db);

  assert.equal(resultado.projetosNoCsv, 40);
  assert.equal(resultado.versoesNoCsv, 82);
  assert.equal(resultado.projetosInseridos, 40);
  assert.equal(resultado.versoesInseridas, 82);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projetos').get().n, 40);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM versoes').get().n, 82);
});

test('todos os projetos históricos entram como entregue, com origem csv e entregue_em', (t) => {
  const db = bancoDeTeste();
  t.after(() => db.close());
  importarCsv(db);

  const statuses = db.prepare('SELECT DISTINCT status, origem FROM projetos').all();
  assert.deepEqual(statuses, [{ status: 'entregue', origem: 'csv' }]);

  const semEntregueEm = db.prepare(
    'SELECT COUNT(*) AS n FROM projetos WHERE entregue_em IS NULL',
  ).get().n;
  assert.equal(semEntregueEm, 0);

  const p13 = db.prepare('SELECT entregue_em FROM projetos WHERE id = ?').get('P13');
  assert.equal(p13.entregue_em, '2026-11-28');
});

test('exatamente 10 projetos foram entregues fora do prazo', (t) => {
  const db = bancoDeTeste();
  t.after(() => db.close());
  importarCsv(db);

  const atrasados = db.prepare(`
    SELECT id FROM projetos WHERE entregue_em > prazo_entrega ORDER BY id
  `).all().map((linha) => linha.id);

  assert.deepEqual(atrasados, [
    'P04', 'P05', 'P06', 'P12', 'P13', 'P15', 'P17', 'P25', 'P29', 'P36',
  ]);
});

test('reimportar não duplica nem altera os dados já gravados', (t) => {
  const db = bancoDeTeste();
  t.after(() => db.close());
  importarCsv(db);

  db.prepare("UPDATE projetos SET editor = 'Teste' WHERE id = 'P01'").run();

  const segundo = importarCsv(db);
  assert.equal(segundo.projetosInseridos, 0);
  assert.equal(segundo.versoesInseridas, 0);
  assert.equal(segundo.projetosIgnorados, 40);
  assert.equal(segundo.versoesIgnoradas, 82);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projetos').get().n, 40);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM versoes').get().n, 82);
  assert.equal(db.prepare('SELECT editor FROM projetos WHERE id = ?').get('P01').editor, 'Teste');
});

test('a quantidade de versões por projeto confere com o histórico', (t) => {
  const db = bancoDeTeste();
  t.after(() => db.close());
  importarCsv(db);

  const contagem = db.prepare(`
    SELECT projeto_id, COUNT(*) AS n FROM versoes GROUP BY projeto_id
  `).all();
  assert.equal(contagem.length, 40);

  const porId = new Map(contagem.map((linha) => [linha.projeto_id, linha.n]));
  assert.equal(porId.get('P13'), 5);
  assert.equal(porId.get('P17'), 6);
  assert.equal(porId.get('P01'), 1);
});
