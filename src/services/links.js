// Links de avaliação. Fonte: AGENTS.md (opção "a" confirmada) e decisão do
// usuário sobre o formato: /review/<token>.
// O link é criado somente se não existir; nunca gerar outro a cada boot.

const { randomBytes } = require('node:crypto');

const PREFIXO_LINK = '/review/';

function gerarToken() {
  return randomBytes(16).toString('hex');
}

function caminhoReview(token) {
  return `${PREFIXO_LINK}${token}`;
}

// Se já houver link, devolve exatamente o valor gravado e não consome o gerador.
function linkAvaliacao(linkExistente, geradorDeToken = gerarToken) {
  const existe = linkExistente !== null
    && linkExistente !== undefined
    && linkExistente !== '';
  if (existe) return linkExistente;
  return caminhoReview(geradorDeToken());
}

module.exports = {
  PREFIXO_LINK,
  gerarToken,
  caminhoReview,
  linkAvaliacao,
};
