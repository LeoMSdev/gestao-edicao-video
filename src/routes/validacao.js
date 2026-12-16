// Validação do corpo das requisições de projetos (etapa 3).
// Regras de negócio ficam em src/services/; aqui só se valida a entrada HTTP.

const { STATUS_VALIDOS } = require('../services/status');

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

const CAMPOS_EDITAVEIS = [
  'cliente', 'tipo', 'editor', 'inicio', 'prazo_entrega', 'status',
];
const CAMPOS_POST = ['id', ...CAMPOS_EDITAVEIS];
const CAMPOS_OBRIGATORIOS_POST = [
  'id', 'cliente', 'tipo', 'editor', 'inicio', 'prazo_entrega',
];

function erroDeValidacao(mensagem) {
  const erro = new Error(mensagem);
  erro.status = 400;
  return erro;
}

function validarData(valor, campo) {
  if (typeof valor !== 'string' || !DATA_ISO.test(valor)) {
    throw erroDeValidacao(`${campo} deve estar no formato YYYY-MM-DD`);
  }
  const [ano, mes, dia] = valor.split('-').map(Number);
  const normalizada = new Date(Date.UTC(ano, mes - 1, dia)).toISOString().slice(0, 10);
  if (normalizada !== valor) throw erroDeValidacao(`${campo} é uma data inválida: ${valor}`);
  return valor;
}

function validarTexto(valor, campo) {
  if (typeof valor !== 'string' || valor.trim() === '') {
    throw erroDeValidacao(`${campo} é obrigatório e deve ser um texto`);
  }
  return valor.trim();
}

function validarCorpo(corpo, permitidos, obrigatorios = []) {
  if (corpo === null || typeof corpo !== 'object' || Array.isArray(corpo)) {
    throw erroDeValidacao('O corpo da requisição deve ser um objeto JSON');
  }
  const desconhecidos = Object.keys(corpo).filter((campo) => !permitidos.includes(campo));
  if (desconhecidos.length > 0) {
    throw erroDeValidacao(`Campo(s) não permitido(s): ${desconhecidos.join(', ')}`);
  }
  const faltantes = obrigatorios.filter(
    (campo) => corpo[campo] === undefined || corpo[campo] === null || corpo[campo] === '',
  );
  if (faltantes.length > 0) {
    throw erroDeValidacao(`Campo(s) obrigatório(s): ${faltantes.join(', ')}`);
  }
}

function validarStatusOpcional(valor) {
  if (valor === undefined) return undefined;
  if (!STATUS_VALIDOS.includes(valor)) {
    throw erroDeValidacao(
      `Status inválido: ${valor}. Válidos: ${STATUS_VALIDOS.join(', ')}`,
    );
  }
  return valor;
}

// POST: exige todos os campos de identificação e datas do projeto.
function validarCorpoPost(corpo) {
  validarCorpo(corpo, CAMPOS_POST, CAMPOS_OBRIGATORIOS_POST);
  const dados = {
    id: validarTexto(corpo.id, 'id'),
    cliente: validarTexto(corpo.cliente, 'cliente'),
    tipo: validarTexto(corpo.tipo, 'tipo'),
    editor: validarTexto(corpo.editor, 'editor'),
    inicio: validarData(corpo.inicio, 'inicio'),
    prazo_entrega: validarData(corpo.prazo_entrega, 'prazo_entrega'),
  };
  const status = validarStatusOpcional(corpo.status);
  if (status !== undefined) dados.status = status;
  return dados;
}

// PATCH: aceita apenas os campos enviados.
function validarCorpoPatch(corpo) {
  validarCorpo(corpo, CAMPOS_EDITAVEIS);
  const dados = {};
  for (const campo of ['cliente', 'tipo', 'editor']) {
    if (corpo[campo] !== undefined) dados[campo] = validarTexto(corpo[campo], campo);
  }
  for (const campo of ['inicio', 'prazo_entrega']) {
    if (corpo[campo] !== undefined) dados[campo] = validarData(corpo[campo], campo);
  }
  const status = validarStatusOpcional(corpo.status);
  if (status !== undefined) dados.status = status;
  return dados;
}

module.exports = {
  CAMPOS_EDITAVEIS,
  validarCorpoPost,
  validarCorpoPatch,
};
