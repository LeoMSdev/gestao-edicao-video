// Etapa 3: CRUD REST de projetos sob /api.

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const request = require('supertest');
const { criarSchema } = require('../src/db/schema');
const { criarApp } = require('../src/app');

function ambiente(t) {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  criarSchema(db);
  t.after(() => db.close());
  return { db, app: criarApp(db) };
}

function dadosValidos(id = 'P101') {
  return {
    id,
    cliente: 'Cliente Teste',
    tipo: 'Reels',
    editor: 'Nina',
    inicio: '2026-12-01',
    prazo_entrega: '2026-12-10',
  };
}

const hoje = () => new Date().toISOString().slice(0, 10);

test('GET /api/projetos responde 200 com a lista', async (t) => {
  const { app } = ambiente(t);
  const resposta = await request(app).get('/api/projetos').expect(200);
  assert.deepEqual(resposta.body, []);
});

test('POST /api/projetos cria com 201 e Defaults do schema', async (t) => {
  const { app, db } = ambiente(t);
  const resposta = await request(app).post('/api/projetos').send(dadosValidos()).expect(201);

  assert.equal(resposta.body.id, 'P101');
  assert.equal(resposta.body.cliente, 'Cliente Teste');
  assert.equal(resposta.body.status, 'aguardando_produtora');
  assert.equal(resposta.body.origem, 'sistema');
  assert.equal(resposta.body.entregue_em, null);
  assert.equal(resposta.body.link_avaliacao, null);
  assert.ok(resposta.body.criado_em);
  assert.ok(resposta.body.atualizado_em);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projetos').get().n, 1);
});

test('POST com status entregue grava entregue_em com a data de hoje', async (t) => {
  const { app } = ambiente(t);
  const resposta = await request(app)
    .post('/api/projetos')
    .send({ ...dadosValidos(), status: 'entregue' })
    .expect(201);
  assert.equal(resposta.body.status, 'entregue');
  assert.equal(resposta.body.entregue_em, hoje());
});

test('POST com id já existente responde 409', async (t) => {
  const { app } = ambiente(t);
  await request(app).post('/api/projetos').send(dadosValidos()).expect(201);
  const resposta = await request(app)
    .post('/api/projetos')
    .send(dadosValidos())
    .expect(409);
  assert.match(resposta.body.erro, /já existe/i);
});

test('POST rejeita corpo inválido com 400', async (t) => {
  const { app } = ambiente(t);
  const semCliente = dadosValidos();
  delete semCliente.cliente;
  await request(app).post('/api/projetos').send(semCliente).expect(400);
  await request(app).post('/api/projetos')
    .send({ ...dadosValidos(), inicio: '01/12/2026' }).expect(400);
  await request(app).post('/api/projetos')
    .send({ ...dadosValidos(), prazo_entrega: '2026-02-30' }).expect(400);
  await request(app).post('/api/projetos')
    .send({ ...dadosValidos(), status: 'em_ajustes' }).expect(400);
  await request(app).post('/api/projetos')
    .send({ ...dadosValidos(), campo_desconhecido: 1 }).expect(400);
});

test('GET /api/projetos/:id responde 200 e 404', async (t) => {
  const { app } = ambiente(t);
  await request(app).post('/api/projetos').send(dadosValidos()).expect(201);

  const resposta = await request(app).get('/api/projetos/P101').expect(200);
  assert.equal(resposta.body.editor, 'Nina');
  const inexistente = await request(app).get('/api/projetos/NAO').expect(404);
  assert.match(inexistente.body.erro, /não encontrado/i);
});

test('PATCH altera só os campos enviados', async (t) => {
  const { app } = ambiente(t);
  await request(app).post('/api/projetos').send(dadosValidos()).expect(201);

  const resposta = await request(app)
    .patch('/api/projetos/P101')
    .send({ editor: 'Gui' })
    .expect(200);
  assert.equal(resposta.body.editor, 'Gui');
  assert.equal(resposta.body.cliente, 'Cliente Teste');
  assert.equal(resposta.body.prazo_entrega, '2026-12-10');
  assert.equal(resposta.body.status, 'aguardando_produtora');
});

test('PATCH para entregue grava entregue_em; para fora limpa', async (t) => {
  const { app } = ambiente(t);
  await request(app).post('/api/projetos').send(dadosValidos()).expect(201);

  const entregue = await request(app)
    .patch('/api/projetos/P101')
    .send({ status: 'entregue' })
    .expect(200);
  assert.equal(entregue.body.entregue_em, hoje());

  const deVolta = await request(app)
    .patch('/api/projetos/P101')
    .send({ status: 'aguardando_cliente' })
    .expect(200);
  assert.equal(deVolta.body.status, 'aguardando_cliente');
  assert.equal(deVolta.body.entregue_em, null);
});

test('PATCH sem mudança de status preserva entregue_em', async (t) => {
  const { app } = ambiente(t);
  await request(app).post('/api/projetos')
    .send({ ...dadosValidos(), status: 'entregue' }).expect(201);

  const resposta = await request(app)
    .patch('/api/projetos/P101')
    .send({ editor: 'Theo' })
    .expect(200);
  assert.equal(resposta.body.entregue_em, hoje());

  const repetido = await request(app)
    .patch('/api/projetos/P101')
    .send({ status: 'entregue' })
    .expect(200);
  assert.equal(repetido.body.entregue_em, hoje());
});

test('PATCH rejeita projeto inexistente e status inválido', async (t) => {
  const { app } = ambiente(t);
  await request(app).patch('/api/projetos/NAO').send({ editor: 'Gui' }).expect(404);
  await request(app).post('/api/projetos').send(dadosValidos()).expect(201);
  await request(app).patch('/api/projetos/P101')
    .send({ status: 'aprovado' }).expect(400);
});

test('DELETE remove o projeto e suas versões em cascata', async (t) => {
  const { app, db } = ambiente(t);
  await request(app).post('/api/projetos').send(dadosValidos()).expect(201);
  db.prepare(`
    INSERT INTO versoes
      (projeto_id, numero, enviada_em, respondida_em, resposta, pedidos_de_ajuste, criado_em)
    VALUES (?, 1, '2026-12-02', NULL, NULL, 0, ?)
  `).run('P101', new Date().toISOString());

  const resposta = await request(app).delete('/api/projetos/P101').expect(200);
  assert.equal(resposta.body.id, 'P101');
  await request(app).get('/api/projetos/P101').expect(404);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM versoes WHERE projeto_id = ?').get('P101').n, 0);
  await request(app).delete('/api/projetos/P101').expect(404);
});

test('rota fora de /api responde 404', async (t) => {
  const { app } = ambiente(t);
  await request(app).get('/projetos').expect(404);
});
