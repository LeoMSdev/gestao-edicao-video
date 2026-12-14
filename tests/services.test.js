// Etapa 2: serviços puros de status, prazo/risco, ranking e links.

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { criarSchema } = require('../src/db/schema');
const { importarCsv } = require('../scripts/import-csv');
const {
  STATUS,
  STATUS_VALIDOS,
  eStatusValido,
  validarStatus,
  statusPorUltimaVersao,
  REGRAS_PRAZO,
  NIVEL_RISCO,
  diasEntre,
  somarDias,
  emAjustes,
  prazoProjeto,
  diasAtePrazo,
  avaliarRisco,
  DURACAO,
  duracaoEmDias,
  bucketDuracao,
  contarBuckets,
  rankingEditores,
  editorMaisAdequado,
  gerarToken,
  caminhoReview,
  linkAvaliacao,
} = require('../src/services');

function bancoHistorico(t) {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  criarSchema(db);
  importarCsv(db);
  t.after(() => db.close());
  return db;
}

test('enum de status é fechado com exatamente os quatro valores confirmados', () => {
  assert.deepEqual(STATUS_VALIDOS, [
    'aguardando_cliente',
    'aguardando_produtora',
    'aprovacao_cliente',
    'entregue',
  ]);
  assert.deepEqual(Object.values(STATUS), STATUS_VALIDOS);
  assert.equal(eStatusValido('entregue'), true);
  assert.equal(eStatusValido('em_ajustes'), false);
  assert.equal(eStatusValido(undefined), false);
  assert.equal(validarStatus('aprovacao_cliente'), 'aprovacao_cliente');
  assert.throws(() => validarStatus('aprovado'), /Status inválido/);
});

test('statusPorUltimaVersao aplica o significado de cada status', () => {
  assert.equal(statusPorUltimaVersao(null), STATUS.AGUARDANDO_PRODUTORA);
  assert.equal(
    statusPorUltimaVersao({ respondida_em: null, resposta: null }),
    STATUS.AGUARDANDO_CLIENTE,
  );
  assert.equal(
    statusPorUltimaVersao({ respondida_em: '2026-12-01', resposta: 'ajustes' }),
    STATUS.AGUARDANDO_PRODUTORA,
  );
  assert.equal(
    statusPorUltimaVersao({ respondida_em: '2026-12-01', resposta: 'aprovado' }),
    STATUS.APROVACAO_CLIENTE,
  );
  assert.throws(
    () => statusPorUltimaVersao({ respondida_em: '2026-12-01', resposta: 'outro' }),
    /Resposta de versão inválida/,
  );
});

test('diasEntre usa Date.UTC e ignora fuso horário', () => {
  assert.equal(diasEntre('2026-12-10', '2026-12-12'), 2);
  assert.equal(diasEntre('2026-12-12', '2026-12-10'), -2);
  assert.equal(diasEntre('2026-12-10', '2026-12-10'), 0);
  assert.equal(somarDias('2026-12-30', 2), '2027-01-01');
  assert.throws(() => diasEntre('10/12/2026', '2026-12-10'), /Data inválida/);
});

test('réguas de prazo: ajustes usam respondida_em + 2 dias; demais, prazo_entrega', () => {
  const projeto = { prazo_entrega: '2026-12-20', status: STATUS.AGUARDANDO_PRODUTORA };
  const ajustes = { resposta: 'ajustes', respondida_em: '2026-12-10' };

  assert.equal(emAjustes(ajustes), true);
  assert.equal(emAjustes({ resposta: 'aprovado', respondida_em: '2026-12-10' }), false);
  assert.equal(emAjustes({ resposta: 'ajustes', respondida_em: null }), false);
  assert.equal(emAjustes(null), false);

  assert.deepEqual(prazoProjeto(projeto, ajustes), {
    data: '2026-12-12',
    regra: REGRAS_PRAZO.AJUSTES,
  });
  assert.deepEqual(prazoProjeto(projeto, null), {
    data: '2026-12-20',
    regra: REGRAS_PRAZO.PRAZO_ENTREGA,
  });
  assert.equal(diasAtePrazo(projeto, ajustes, '2026-12-13'), -1);
});

test('risco em ajustes: atrasado após 2 dias, em risco com <= 1 dia', () => {
  const projeto = { prazo_entrega: '2026-12-20', status: STATUS.AGUARDANDO_PRODUTORA };
  const ajustes = { resposta: 'ajustes', respondida_em: '2026-12-10' };

  assert.equal(avaliarRisco(projeto, ajustes, '2026-12-13'), NIVEL_RISCO.ATRADADO);
  assert.equal(avaliarRisco(projeto, ajustes, '2026-12-12'), NIVEL_RISCO.EM_RISCO);
  assert.equal(avaliarRisco(projeto, ajustes, '2026-12-11'), NIVEL_RISCO.EM_RISCO);
  assert.equal(avaliarRisco(projeto, ajustes, '2026-12-10'), NIVEL_RISCO.NO_PRAZO);
});

test('risco dos demais ativos: atrasado após o prazo, em risco com <= 3 dias', () => {
  const projeto = { prazo_entrega: '2026-12-20', status: STATUS.AGUARDANDO_CLIENTE };
  const semResposta = { respondida_em: null, resposta: null };

  assert.equal(avaliarRisco(projeto, semResposta, '2026-12-21'), NIVEL_RISCO.ATRADADO);
  assert.equal(avaliarRisco(projeto, semResposta, '2026-12-20'), NIVEL_RISCO.EM_RISCO);
  assert.equal(avaliarRisco(projeto, semResposta, '2026-12-17'), NIVEL_RISCO.EM_RISCO);
  assert.equal(avaliarRisco(projeto, semResposta, '2026-12-16'), NIVEL_RISCO.NO_PRAZO);
  // Projeto sem versão também segue a régua de prazo_entrega.
  assert.equal(avaliarRisco(projeto, null, '2026-12-17'), NIVEL_RISCO.EM_RISCO);
  // Entregue não entra na lista de alertas ativos.
  assert.equal(
    avaliarRisco({ ...projeto, status: STATUS.ENTREGUE }, null, '2026-12-31'),
    null,
  );
});

test('ranking histórico confere com Nina/Gui/Lara/Theo', (t) => {
  const db = bancoHistorico(t);
  const projetos = db.prepare('SELECT * FROM projetos ORDER BY id').all();
  const versoes = db.prepare('SELECT * FROM versoes ORDER BY projeto_id, numero').all();

  const ranking = rankingEditores(projetos, versoes);
  assert.deepEqual(ranking.map((linha) => linha.editor), ['Nina', 'Gui', 'Lara', 'Theo']);
  assert.deepEqual(
    ranking.map((linha) => Math.round(linha.mediaVersoes * 100) / 100),
    [1.43, 1.92, 2.08, 2.75],
  );
  assert.deepEqual(ranking.map((linha) => linha.atrasos), [0, 2, 5, 3]);
  assert.deepEqual(ranking.map((linha) => linha.pedidosAjuste), [15, 56, 71, 51]);
  assert.equal(editorMaisAdequado(projetos, versoes), 'Nina');
});

test('ranking desempata por atrasos e depois por pedidos de ajuste', () => {
  const projetos = [
    { id: 'A', editor: 'EditorA', entregue_em: '2026-01-02', prazo_entrega: '2026-01-01' },
    { id: 'B', editor: 'EditorB', entregue_em: '2026-01-01', prazo_entrega: '2026-01-01' },
    { id: 'C', editor: 'EditorC', entregue_em: '2026-01-01', prazo_entrega: '2026-01-01' },
    { id: 'D', editor: 'EditorD', entregue_em: '2026-01-01', prazo_entrega: '2026-01-01' },
  ];
  const versoes = [
    { projeto_id: 'A', pedidos_de_ajuste: 0 },
    { projeto_id: 'B', pedidos_de_ajuste: 9 },
    { projeto_id: 'C', pedidos_de_ajuste: 0 },
    { projeto_id: 'D', pedidos_de_ajuste: 5 },
  ];
  // Mesma média (1 versão por projeto): menos atrasos, depois menos pedidos.
  const ranking = rankingEditores(projetos, versoes);
  assert.deepEqual(
    ranking.map((linha) => linha.editor),
    ['EditorC', 'EditorD', 'EditorB', 'EditorA'],
  );
});

test('buckets de duração: 3 curtos, 30 médios e 7 longos', (t) => {
  const db = bancoHistorico(t);
  const projetos = db.prepare('SELECT * FROM projetos ORDER BY id').all();

  assert.deepEqual(contarBuckets(projetos), { curto: 3, medio: 30, longo: 7 });
  assert.equal(bucketDuracao({ inicio: '2026-01-01', prazo_entrega: '2026-01-08' }), DURACAO.CURTO);
  assert.equal(bucketDuracao({ inicio: '2026-01-01', prazo_entrega: '2026-01-09' }), DURACAO.MEDIO);
  assert.equal(bucketDuracao({ inicio: '2026-01-01', prazo_entrega: '2026-01-16' }), DURACAO.MEDIO);
  assert.equal(bucketDuracao({ inicio: '2026-01-01', prazo_entrega: '2026-01-17' }), DURACAO.LONGO);
  assert.equal(duracaoEmDias({ inicio: '2026-01-01', prazo_entrega: '2026-01-08' }), 7);
});

test('link de avaliação só é criado se não existir', () => {
  const geradorFixo = () => 'abc123';
  assert.equal(linkAvaliacao('/review/ja-enviado', () => {
    throw new Error('não deve gerar novo link');
  }), '/review/ja-enviado');
  assert.equal(linkAvaliacao(null, geradorFixo), '/review/abc123');
  assert.equal(linkAvaliacao('', geradorFixo), '/review/abc123');
  assert.equal(caminhoReview('abc123'), '/review/abc123');
});

test('tokens gerados são Hex e diferentes entre si', () => {
  const primeiro = gerarToken();
  const segundo = gerarToken();
  assert.match(primeiro, /^[0-9a-f]{32}$/);
  assert.match(segundo, /^[0-9a-f]{32}$/);
  assert.notEqual(primeiro, segundo);
  assert.match(linkAvaliacao(null), /^\/review\/[0-9a-f]{32}$/);
});
