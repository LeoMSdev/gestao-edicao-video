// Regras de prazo e nível de risco. Fonte: AGENTS.md.
// Datas sempre YYYY-MM-DD; diferenças em dias via Date.UTC para evitar fuso.

const { STATUS } = require('./status');

const DIAS_DO_PRAZO = 86400000;
const DIAS_PARA_CORRIGIR = 2;

const REGRAS_PRAZO = Object.freeze({
  AJUSTES: 'ajustes',
  PRAZO_ENTREGA: 'prazo_entrega',
});

const NIVEL_RISCO = Object.freeze({
  ATRASADO: 'atrasado',
  EM_RISCO: 'em_risco',
  NO_PRAZO: 'no_prazo',
});

// Em ajustes: risco se faltam <= 1 dia. Demais ativos: <= 3 dias.
const LIMITE_RISCO = Object.freeze({
  [REGRAS_PRAZO.AJUSTES]: 1,
  [REGRAS_PRAZO.PRAZO_ENTREGA]: 3,
});

function timestampUtc(data) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!partes) throw new Error(`Data inválida: ${data}. Use o formato YYYY-MM-DD`);
  const [, ano, mes, dia] = partes;
  return Date.UTC(Number(ano), Number(mes) - 1, Number(dia));
}

// Dias corridos de "inicio" até "fim" (positivo se "fim" for posterior).
function diasEntre(inicio, fim) {
  return (timestampUtc(fim) - timestampUtc(inicio)) / DIAS_DO_PRAZO;
}

function somarDias(data, quantos) {
  return new Date(timestampUtc(data) + quantos * DIAS_DO_PRAZO)
    .toISOString()
    .slice(0, 10);
}

// Um projeto está "em ajustes" quando a última resposta do cliente pediu
// ajustes e há data dessa resposta — é dela que se contam os 2 dias corridos.
function emAjustes(ultimaVersao) {
  return Boolean(
    ultimaVersao
    && ultimaVersao.resposta === 'ajustes'
    && ultimaVersao.respondida_em,
  );
}

// As duas réguas de prazo confirmadas no AGENTS.md.
function prazoProjeto(projeto, ultimaVersao = null) {
  if (emAjustes(ultimaVersao)) {
    return {
      data: somarDias(ultimaVersao.respondida_em, DIAS_PARA_CORRIGIR),
      regra: REGRAS_PRAZO.AJUSTES,
    };
  }
  return {
    data: projeto.prazo_entrega,
    regra: REGRAS_PRAZO.PRAZO_ENTREGA,
  };
}

// Dias restantes até o prazo aplicável (negativo quando já passou).
function diasAtePrazo(projeto, ultimaVersao, hoje) {
  return diasEntre(hoje, prazoProjeto(projeto, ultimaVersao).data);
}

// "entregue" não entra na lista de alertas ativos, por isso retorna null.
function avaliarRisco(projeto, ultimaVersao = null, hoje) {
  if (projeto.status === STATUS.ENTREGUE) return null;

  const { data, regra } = prazoProjeto(projeto, ultimaVersao);
  const diasRestantes = diasEntre(hoje, data);
  if (diasRestantes < 0) return NIVEL_RISCO.ATRADADO;
  if (diasRestantes <= LIMITE_RISCO[regra]) return NIVEL_RISCO.EM_RISCO;
  return NIVEL_RISCO.NO_PRAZO;
}

module.exports = {
  REGRAS_PRAZO,
  NIVEL_RISCO,
  LIMITE_RISCO,
  DIAS_PARA_CORRIGIR,
  diasEntre,
  somarDias,
  emAjustes,
  prazoProjeto,
  diasAtePrazo,
  avaliarRisco,
};
