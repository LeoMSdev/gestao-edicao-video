// Ranking histórico de editores e buckets de duração. Fonte: AGENTS.md.
// Ordem do ranking: menor média de versões -> menos atrasos ->
// menos pedidos de ajuste. O editor ideal é o primeiro; o usuário pode trocar.

const { diasEntre } = require('./prazo');

const DURACAO = Object.freeze({
  CURTO: 'curto',
  MEDIO: 'medio',
  LONGO: 'longo',
});

const LIMITE_CURTO = 7;
const LIMITE_MEDIO = 15;

// Duração total = prazo_entrega - inicio, em dias corridos.
function duracaoEmDias(projeto) {
  return diasEntre(projeto.inicio, projeto.prazo_entrega);
}

function bucketDuracao(projeto) {
  const dias = duracaoEmDias(projeto);
  if (dias <= LIMITE_CURTO) return DURACAO.CURTO;
  if (dias <= LIMITE_MEDIO) return DURACAO.MEDIO;
  return DURACAO.LONGO;
}

function contarBuckets(projetos) {
  const contagem = { curto: 0, medio: 0, longo: 0 };
  for (const projeto of projetos) contagem[bucketDuracao(projeto)] += 1;
  return contagem;
}

// "projeto.entregue_em > prazo_entrega" conta como atraso histórico.
function rankingEditores(projetos, versoes = []) {
  const versoesPorProjeto = new Map();
  for (const versao of versoes) {
    if (!versoesPorProjeto.has(versao.projeto_id)) {
      versoesPorProjeto.set(versao.projeto_id, []);
    }
    versoesPorProjeto.get(versao.projeto_id).push(versao);
  }

  const porEditor = new Map();
  for (const projeto of projetos) {
    let dados = porEditor.get(projeto.editor);
    if (!dados) {
      dados = {
        editor: projeto.editor,
        projetos: 0,
        versoes: 0,
        atrasos: 0,
        pedidosAjuste: 0,
      };
      porEditor.set(projeto.editor, dados);
    }

    const versoesDoProjeto = versoesPorProjeto.get(projeto.id) || [];
    dados.projetos += 1;
    dados.versoes += versoesDoProjeto.length;
    dados.pedidosAjuste += versoesDoProjeto.reduce(
      (total, versao) => total + (versao.pedidos_de_ajuste || 0),
      0,
    );
    if (projeto.entregue_em && projeto.entregue_em > projeto.prazo_entrega) {
      dados.atrasos += 1;
    }
  }

  return Array.from(porEditor.values())
    .map((dados) => ({
      ...dados,
      mediaVersoes: dados.versoes / dados.projetos,
    }))
    .sort((a, b) => (
      a.mediaVersoes - b.mediaVersoes
      || a.atrasos - b.atrasos
      || a.pedidosAjuste - b.pedidosAjuste
      || a.editor.localeCompare(b.editor, 'pt-BR')
    ));
}

function editorMaisAdequado(projetos, versoes = []) {
  return rankingEditores(projetos, versoes)[0]?.editor ?? null;
}

module.exports = {
  DURACAO,
  LIMITE_CURTO,
  LIMITE_MEDIO,
  duracaoEmDias,
  bucketDuracao,
  contarBuckets,
  rankingEditores,
  editorMaisAdequado,
};
