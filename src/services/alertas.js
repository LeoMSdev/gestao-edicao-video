// Alertas ativos e relatório de atrasos. Fonte: AGENTS.md (etapa 4).
// Funções puras: recebem os dados e a data de referência, não acessam o banco.

const { STATUS } = require('./status');
const {
  NIVEL_RISCO,
  prazoProjeto,
  avaliarRisco,
  diasEntre,
} = require('./prazo');

function ultimaVersaoPorProjeto(versoes) {
  const ultimas = new Map();
  for (const versao of versoes) {
    const atual = ultimas.get(versao.projeto_id);
    if (!atual || versao.numero > atual.numero) {
      ultimas.set(versao.projeto_id, versao);
    }
  }
  return ultimas;
}

// Entregue nunca entra. Dos ativos, entram apenas atrasado e em_risco.
function alertasAtivos(projetos, versoes = [], hoje) {
  const ultimas = ultimaVersaoPorProjeto(versoes);

  return projetos
    .filter((projeto) => projeto.status !== STATUS.ENTREGUE)
    .map((projeto) => {
      const ultima = ultimas.get(projeto.id) || null;
      const { data, regra } = prazoProjeto(projeto, ultima);
      return {
        ...projeto,
        prazo: data,
        regra,
        dias_restantes: diasEntre(hoje, data),
        nivel: avaliarRisco(projeto, ultima, hoje),
      };
    })
    .filter((alerta) => (
      alerta.nivel === NIVEL_RISCO.ATRADADO || alerta.nivel === NIVEL_RISCO.EM_RISCO
    ));
}

// Só entregues com entregue_em > prazo_entrega (os 10 atrasados conhecidos).
function relatorioAtrasos(projetos) {
  return projetos
    .filter((projeto) => (
      projeto.status === STATUS.ENTREGUE
      && projeto.entregue_em
      && projeto.entregue_em > projeto.prazo_entrega
    ))
    .map((projeto) => ({
      ...projeto,
      dias_atraso: diasEntre(projeto.prazo_entrega, projeto.entregue_em),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

module.exports = {
  alertasAtivos,
  relatorioAtrasos,
};
