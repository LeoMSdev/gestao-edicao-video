// Entrada do servidor. A geração de links na inicialização fica para a etapa 6.

const { criarConexao } = require('./db/connection');
const { criarApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;

const db = criarConexao();
const app = criarApp(db);

app.listen(PORT, () => {
  console.log(`API disponível em http://localhost:${PORT}/api`);
});
