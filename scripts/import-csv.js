// Importação idempotente do histórico (data/*.csv) para o SQLite.
// Os CSVs são somente leitura: nunca são alterados por este script.
// Decisão confirmada: projetos históricos entram como 'entregue', com
// entregue_em = data da última aprovação (o CSV não tem data de entrega real).

const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const COLUNAS_PROJETOS = ['projeto_id', 'cliente', 'tipo', 'editor', 'inicio', 'prazo_entrega'];
const COLUNAS_VERSOES = [
  'projeto_id', 'versao', 'enviada_em', 'respondida_em', 'resposta', 'pedidos_de_ajuste',
];
const CAMINHO_PROJETOS = path.resolve(RAIZ, 'data', 'projetos.csv');
const CAMINHO_VERSOES = path.resolve(RAIZ, 'data', 'versoes.csv');
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

function lerCsv(caminho, colunasEsperadas) {
  const texto = fs.readFileSync(caminho, 'utf8').replace(/^\uFEFF/, '').trim();
  const linhas = texto.split(/\r?\n/);
  const cabecalho = linhas.shift().split(',').map((coluna) => coluna.trim());

  if (cabecalho.join(',') !== colunasEsperadas.join(',')) {
    throw new Error(
      `Cabeçalho inesperado em ${caminho}: ${cabecalho.join(',')}. ` +
      `Esperado: ${colunasEsperadas.join(',')}`,
    );
  }

  return linhas
    .filter((linha) => linha.trim() !== '')
    .map((linha, indice) => {
      const campos = linha.split(',').map((campo) => campo.trim());
      if (campos.length !== colunasEsperadas.length) {
        throw new Error(
          `Linha ${indice + 2} de ${caminho} tem ${campos.length} colunas; ` +
          `esperado ${colunasEsperadas.length}`,
        );
      }
      return Object.fromEntries(colunasEsperadas.map((coluna, i) => [coluna, campos[i]]));
    });
}

function validarData(valor, descricao) {
  if (!DATA_ISO.test(valor)) {
    throw new Error(`${descricao} deve estar no formato YYYY-MM-DD (recebido: ${valor})`);
  }
  return valor;
}

function importarCsv(db, opcoes = {}) {
  const caminhoProjetos = opcoes.projetosCsv || CAMINHO_PROJETOS;
  const caminhoVersoes = opcoes.versoesCsv || CAMINHO_VERSOES;
  const projetosCsv = lerCsv(caminhoProjetos, COLUNAS_PROJETOS);
  const versoesCsv = lerCsv(caminhoVersoes, COLUNAS_VERSOES);

  const versoesPorProjeto = new Map();
  for (const linha of versoesCsv) {
    const numero = Number(linha.versao);
    if (!Number.isInteger(numero) || numero < 1) {
      throw new Error(`Número de versão inválido para ${linha.projeto_id}: ${linha.versao}`);
    }
    const pedidos = Number(linha.pedidos_de_ajuste);
    if (!Number.isInteger(pedidos) || pedidos < 0) {
      throw new Error(`pedidos_de_ajuste inválido para ${linha.projeto_id}: ${linha.pedidos_de_ajuste}`);
    }
    if (linha.resposta !== '' && linha.resposta !== 'ajustes' && linha.resposta !== 'aprovado') {
      throw new Error(`resposta inválida para ${linha.projeto_id}: ${linha.resposta}`);
    }
    if (!versoesPorProjeto.has(linha.projeto_id)) versoesPorProjeto.set(linha.projeto_id, []);
    versoesPorProjeto.get(linha.projeto_id).push({
      projeto_id: linha.projeto_id,
      numero,
      enviada_em: validarData(linha.enviada_em, `enviada_em de ${linha.projeto_id}`),
      respondida_em: linha.respondida_em === ''
        ? null
        : validarData(linha.respondida_em, `respondida_em de ${linha.projeto_id}`),
      resposta: linha.resposta === '' ? null : linha.resposta,
      pedidos_de_ajuste: pedidos,
    });
  }

  const agora = new Date().toISOString();
  const inserirProjeto = db.prepare(`
    INSERT OR IGNORE INTO projetos
      (id, cliente, tipo, editor, inicio, prazo_entrega, status, origem,
       entregue_em, link_avaliacao, criado_em, atualizado_em)
    VALUES
      (@id, @cliente, @tipo, @editor, @inicio, @prazo_entrega, 'entregue', 'csv',
       @entregue_em, NULL, @agora, @agora)
  `);
  const inserirVersao = db.prepare(`
    INSERT OR IGNORE INTO versoes
      (projeto_id, numero, enviada_em, respondida_em, resposta, pedidos_de_ajuste,
       link_avaliacao, criado_em)
    VALUES
      (@projeto_id, @numero, @enviada_em, @respondida_em, @resposta,
       @pedidos_de_ajuste, NULL, @agora)
  `);

  const executarImportacao = db.transaction(() => {
    let projetosInseridos = 0;
    let versoesInseridas = 0;

    for (const linha of projetosCsv) {
      const versoes = (versoesPorProjeto.get(linha.projeto_id) || [])
        .sort((a, b) => a.numero - b.numero);

      if (versoes.length === 0) {
        throw new Error(
          `Projeto ${linha.projeto_id} não tem versões no CSV; ` +
          'é preciso definir a regra de importação antes de continuar',
        );
      }
      const ultima = versoes[versoes.length - 1];
      if (ultima.resposta !== 'aprovado' || ultima.respondida_em === null) {
        throw new Error(
          `Projeto ${linha.projeto_id} não termina em aprovado; ` +
          'não há data de aprovação para usar como entregue_em',
        );
      }

      projetosInseridos += inserirProjeto.run({
        id: linha.projeto_id,
        cliente: linha.cliente,
        tipo: linha.tipo,
        editor: linha.editor,
        inicio: validarData(linha.inicio, `inicio de ${linha.projeto_id}`),
        prazo_entrega: validarData(linha.prazo_entrega, `prazo_entrega de ${linha.projeto_id}`),
        entregue_em: ultima.respondida_em,
        agora,
      }).changes;

      for (const versao of versoes) {
        versoesInseridas += inserirVersao.run({ ...versao, agora }).changes;
      }
    }

    return {
      projetosNoCsv: projetosCsv.length,
      versoesNoCsv: versoesCsv.length,
      projetosInseridos,
      versoesInseridas,
      projetosIgnorados: projetosCsv.length - projetosInseridos,
      versoesIgnoradas: versoesCsv.length - versoesInseridas,
    };
  });

  return executarImportacao();
}

if (require.main === module) {
  const { criarConexao, CAMINHO_PADRAO } = require('../src/db/connection');
  const db = criarConexao();
  try {
    const resultado = importarCsv(db);
    console.log(`Banco: ${CAMINHO_PADRAO}`);
    console.log(
      `Projetos: ${resultado.projetosInseridos} inseridos / ` +
      `${resultado.projetosIgnorados} já existentes (${resultado.projetosNoCsv} no CSV)`,
    );
    console.log(
      `Versões: ${resultado.versoesInseridas} inseridas / ` +
      `${resultado.versoesIgnoradas} já existentes (${resultado.versoesNoCsv} no CSV)`,
    );
  } finally {
    db.close();
  }
}

module.exports = { importarCsv, lerCsv };
