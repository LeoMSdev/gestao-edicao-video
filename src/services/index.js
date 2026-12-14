// Regras de negócio puras da etapa 2 (status, prazo/risco, ranking e links).

module.exports = {
  ...require('./status'),
  ...require('./prazo'),
  ...require('./ranking'),
  ...require('./links'),
};
