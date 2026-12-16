// Aplicação Express. Recebe o banco por injeção para permitir testes em memória.

const express = require('express');
const { criarRouterApi } = require('./routes/api');

function criarApp(db) {
  const app = express();
  app.use(express.json());
  app.use('/api', criarRouterApi(db));

  app.use((req, res) => {
    res.status(404).json({ erro: 'Rota não encontrada' });
  });

  app.use((erro, req, res, next) => {
    const status = Number.isInteger(erro.status) && erro.status >= 400 && erro.status < 500
      ? erro.status
      : 500;
    if (status === 500) console.error(erro);
    res.status(status).json({
      erro: status === 500 ? 'Erro interno do servidor' : erro.message,
    });
  });

  return app;
}

module.exports = { criarApp };
