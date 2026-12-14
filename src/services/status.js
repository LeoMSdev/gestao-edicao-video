// Regras de status. Fonte: AGENTS.md (enum fechado e significado dos status).
// Não criar outros status além destes quatro.

const STATUS = Object.freeze({
  AGUARDANDO_CLIENTE: 'aguardando_cliente',
  AGUARDANDO_PRODUTORA: 'aguardando_produtora',
  APROVACAO_CLIENTE: 'aprovacao_cliente',
  ENTREGUE: 'entregue',
});

const STATUS_VALIDOS = Object.freeze(Object.values(STATUS));

function eStatusValido(status) {
  return STATUS_VALIDOS.includes(status);
}

function validarStatus(status) {
  if (!eStatusValido(status)) {
    throw new Error(`Status inválido: ${status}. Válidos: ${STATUS_VALIDOS.join(', ')}`);
  }
  return status;
}

// Status inferido do estado da última versão enviada ao cliente:
// - sem versão            -> aguardando_produtora (projeto iniciado sem versão)
// - versão sem resposta   -> aguardando_cliente (sem resposta)
// - resposta "ajustes"    -> aguardando_produtora
// - resposta "aprovado"   -> aprovacao_cliente
// "entregue" não é inferido das versões: é concluído pela produtora.
function statusPorUltimaVersao(ultimaVersao = null) {
  if (ultimaVersao === null || ultimaVersao === undefined) {
    return STATUS.AGUARDANDO_PRODUTORA;
  }
  const semResposta = ultimaVersao.respondida_em === null
    || ultimaVersao.respondida_em === undefined
    || ultimaVersao.respondida_em === '';
  if (semResposta) return STATUS.AGUARDANDO_CLIENTE;
  if (ultimaVersao.resposta === 'aprovado') return STATUS.APROVACAO_CLIENTE;
  if (ultimaVersao.resposta === 'ajustes') return STATUS.AGUARDANDO_PRODUTORA;
  throw new Error(`Resposta de versão inválida: ${ultimaVersao.resposta}`);
}

module.exports = {
  STATUS,
  STATUS_VALIDOS,
  eStatusValido,
  validarStatus,
  statusPorUltimaVersao,
};
