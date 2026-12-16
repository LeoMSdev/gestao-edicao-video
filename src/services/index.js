// Regras de negócio puras (status, prazo/risco, ranking, links e alertas).

module.exports = {
  ...require('./status'),
  ...require('./prazo'),
  ...require('./ranking'),
  ...require('./links'),
  ...require('./alertas'),
};
