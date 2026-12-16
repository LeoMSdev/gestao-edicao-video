// Etapa 4: alertas ativos e relatório de atrasos.

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const request = require('supertest');
const { criarSchema } = require('../src/db/schema');
const { importarCsv } = require('../scripts/import-csv');
const { criarApp } = require('../src/app');
const {
  alertasAtivos,
  relatorioAtrasos,
  somarDias,
  NIVEL_RISCO,
  REGRAS_PRAZO,
} = require('../src/services');

const hoje = () => new Date().toISOString().slice(0, 10);

function banco(t, comHistorico = false) {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  criarSchema(db);
  if (comHistorico) importarCsv(db);
  t.after(() => db.close());
  return { db, app: criarApp(db) };
}

function projeto(id, prazo_entrega, status = 'aguardando_cliente') {
  return {
    id,
    cliente: 'Cliente',
    tipo: 'Reels',
    editor: 'Nina',
    inicio: somarDias(hoje(), -10),
    prazo_entrega,
    status,
  };
}

test('relatório lista exatamente os 10 entregues fora do prazo e os dias de atraso', (t) => {
  const { db } = banco(t, true);
  const projetos = db.prepare('SELECT * FROM projetos ORDER BY id').all();
  const atrasados = relatorioAtrasos(projetos);

  assert.deepEqual(atrasados.map((linha) => linha.id), [
    'P04', 'P05', 'P06', 'P12', 'P13', 'P15', 'P17', 'P25', 'P29', 'P36',
  ]);
  assert.deepEqual(atrasados.map((linha) => linha.dias_atraso), [
    7, 2, 3, 15, 20, 14, 18, 4, 4, 6,
  ]);
});

test('relatório ignora projetos no prazo e ativos', () => {
  const resultado = relatorioAtrasos([
    { ...projeto('A', somarDias(hoje(), -5), 'entregue'), entregue_em: somarDias(hoje(), -5) },
    { ...projeto('B', somarDias(hoje(), -5), 'entregue'), entregue_em: somarDias(hoje(), -4) },
    { ...projeto('C', somarDias(hoje(), -5), 'aguardando_cliente'), entregue_em: null },
  ]);
  assert.deepEqual(resultado.map((linha) => linha.id), ['B']);
  assert.equal(resultado[0].dias_atraso, 1);
});

test('alertas ativos trazem atrasado e em_risco, e excluem entregue e no_prazo', () => {
  const projetos = [
    projeto('Atrasado', somarDias(hoje(), -1)),
    projeto('Risco', somarDias(hoje(), 3)),
    projeto('Tranquilo', somarDias(hoje(), 4)),
    projeto('Entregue', somarDias(hoje(), -10), 'entregue'),
  ];

  const alertas = alertasAtivos(projetos, [], hoje());
  assert.deepEqual(alertas.map((linha) => linha.id), ['Atrasado', 'Risco']);
  assert.deepEqual(alertas.map((linha) => linha.nivel), [
    NIVEL_RISCO.ATRADADO,
    NIVEL_RISCO.EM_RISCO,
  ]);
  assert.deepEqual(alertas.map((linha) => linha.dias_restantes), [-1, 3]);
  assert.deepEqual(alertas.map((linha) => linha.regra), [
    REGRAS_PRAZO.PRAZO_ENTREGA,
    REGRAS_PRAZO.PRAZO_ENTREGA,
  ]);
});

test('alertas em ajustes usam respondida_em + 2 dias', () => {
  const projetos = [
    projeto('AjusteAtrasado', somarDias(hoje(), 30), 'aguardando_produtora'),
    projeto('AjusteRisco', somarDias(hoje(), 30), 'aguardando_produtora'),
  ];
  const versoes = [
    {
      projeto_id: 'AjusteAtrasado', numero: 1, resposta: 'ajustes',
      respondida_em: somarDias(hoje(), -3),
    },
    {
      projeto_id: 'AjusteRisco', numero: 1, resposta: 'ajustes',
      respondida_em: somarDias(hoje(), -1),
    },
  ];

  const alertas = alertasAtivos(projetos, versoes, hoje());
  assert.deepEqual(alertas.map((linha) => linha.id), ['AjusteAtrasado', 'AjusteRisco']);
  assert.deepEqual(alertas.map((linha) => linha.regra), [
    REGRAS_PRAZO.AJUSTES,
    REGRAS_PRAZO.AJUSTES,
  ]);
  assert.deepEqual(alertas.map((linha) => linha.prazo), [
    somarDias(hoje(), -1),
    somarDias(hoje(), 1),
  ]);
  assert.deepEqual(alertas.map((linha) => linha.nivel), [
    NIVEL_RISCO.ATRADADO,
    NIVEL_RISCO.EM_RISCO,
  ]);
});

test('GET /api/relatorio/atrasos responde 200 com os 10 atrasados do histórico', async (t) => {
  const { app } = banco(t, true);
  const resposta = await request(app).get('/api/relatorio/atrasos').expect(200);

  assert.equal(resposta.body.length, 10);
  assert.deepEqual(resposta.body.map((linha) => linha.id), [
    'P04', 'P05', 'P06', 'P12', 'P13', 'P15', 'P17', 'P25', 'P29', 'P36',
  ]);
  assert.equal(resposta.body.find((linha) => linha.id === 'P13').dias_atraso, 20);
});

test('GET /api/alertas responde 200 e vazio com o histórico todo entregue', async (t) => {
  const { app } = banco(t, true);
  const resposta = await request(app).get('/api/alertas').expect(200);
  assert.deepEqual(resposta.body, []);
});

test('GET /api/alertas lista só os ativos em atraso ou risco', async (t) => {
  const { app } = banco(t);
  const criar = (id, prazo, status) => request(app).post('/api/projetos').send({
    id,
    cliente: 'Cliente',
    tipo: 'Reels',
    editor: 'Nina',
    inicio: somarDias(hoje(), -10),
    prazo_entrega: prazo,
    ...(status ? { status } : {}),
  }).expect(201);

  await criar('A1', somarDias(hoje(), -1));
  await criar('A2', somarDias(hoje(), 3));
  await criar('A3', somarDias(hoje(), 10));
  await criar('A4', somarDias(hoje(), -10), 'entregue');

  const resposta = await request(app).get('/api/alertas').expect(200);
  assert.deepEqual(resposta.body.map((linha) => linha.id), ['A1', 'A2']);
  assert.deepEqual(resposta.body.map((linha) => linha.nivel), [
    NIVEL_RISCO.ATRADADO,
    NIVEL_RISCO.EM_RISCO,
  ]);
});

test('GET /api/alertas aplica a régua de ajustes', async (t) => {
  const { app, db } = banco(t);
  await request(app).post('/api/projetos').send({
    id: 'A5',
    cliente: 'Cliente',
    tipo: 'Reels',
    editor: 'Nina',
    inicio: somarDias(hoje(), -10),
    prazo_entrega: somarDias(hoje(), 30),
  }).expect(201);
  db.prepare(`
    INSERT INTO versoes
      (projeto_id, numero, enviada_em, respondida_em, resposta, pedidos_de_ajuste, criado_em)
    VALUES (?, 1, ?, ?, 'ajustes', 2, ?)
  `).run('A5', somarDias(hoje(), -4), somarDias(hoje(), -3), new Date().toISOString());

  const resposta = await request(app).get('/api/alertas').expect(200);
  assert.equal(resposta.body.length, 1);
  assert.equal(resposta.body[0].id, 'A5');
  assert.equal(resposta.body[0].regra, REGRAS_PRAZO.AJUSTES);
  assert.equal(resposta.body[0].prazo, somarDias(hoje(), -1));
  assert.equal(resposta.body[0].nivel, NIVEL_RISCO.ATRADADO);
});
