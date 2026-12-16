// Monta as rotas da API sob /api. Páginas ficam fora deste router (etapa 5).

const express = require('express');
const { criarRouterProjetos } = require('./projetos');
const { criarRouterAlertas } = require('./alertas');

function criarRouterApi(db) {
  const router = express.Router();
  router.use('/projetos', criarRouterProjetos(db));
  router.use(criarRouterAlertas(db));
  return router;
}

module.exports = { criarRouterApi };
