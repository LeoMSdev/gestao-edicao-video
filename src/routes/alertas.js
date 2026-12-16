// Rotas de alertas ativos e relatório de atrasos (etapa 4).

const express = require('express');
const { alertasAtivos, relatorioAtrasos } = require('../services/alertas');

function hoje() {
  return new Date().toISOString().slice(0, 10);
}

function criarRouterAlertas(db) {
  const router = express.Router();

  router.get('/alertas', (req, res) => {
    const projetos = db.prepare('SELECT * FROM projetos ORDER BY id').all();
    const versoes = db.prepare('SELECT * FROM versoes ORDER BY projeto_id, numero').all();
    res.status(200).json(alertasAtivos(projetos, versoes, hoje()));
  });

  router.get('/relatorio/atrasos', (req, res) => {
    const projetos = db.prepare('SELECT * FROM projetos ORDER BY id').all();
    res.status(200).json(relatorioAtrasos(projetos));
  });

  return router;
}

module.exports = { criarRouterAlertas };
