// CRUD REST de projetos sob /api/projetos (etapa 3).
// Diferente das 4 rotas de status: o status é apenas um campo, alterado por PATCH.

const express = require('express');
const { STATUS } = require('../services/status');
const { validarCorpoPost, validarCorpoPatch } = require('./validacao');

function hoje() {
  return new Date().toISOString().slice(0, 10);
}

function buscarProjeto(db, id) {
  return db.prepare('SELECT * FROM projetos WHERE id = ?').get(id);
}

function criarRouterProjetos(db) {
  const router = express.Router();

  router.get('/', (req, res) => {
    const projetos = db.prepare('SELECT * FROM projetos ORDER BY id').all();
    res.status(200).json(projetos);
  });

  router.get('/:id', (req, res) => {
    const projeto = buscarProjeto(db, req.params.id);
    if (!projeto) {
      return res.status(404).json({ erro: 'Projeto não encontrado' });
    }
    return res.status(200).json(projeto);
  });

  router.post('/', (req, res, next) => {
    try {
      const dados = validarCorpoPost(req.body);
      if (buscarProjeto(db, dados.id)) {
        return res.status(409).json({ erro: 'Já existe um projeto com este id' });
      }

      const agora = new Date().toISOString();
      const status = dados.status || STATUS.AGUARDANDO_PRODUTORA;
      const entregueEm = status === STATUS.ENTREGUE ? hoje() : null;

      db.prepare(`
        INSERT INTO projetos
          (id, cliente, tipo, editor, inicio, prazo_entrega, status, origem,
           entregue_em, link_avaliacao, criado_em, atualizado_em)
        VALUES
          (@id, @cliente, @tipo, @editor, @inicio, @prazo_entrega, @status, 'sistema',
           @entregue_em, NULL, @agora, @agora)
      `).run({ ...dados, status, entregue_em: entregueEm, agora });

      return res.status(201).json(buscarProjeto(db, dados.id));
    } catch (erro) {
      return next(erro);
    }
  });

  router.patch('/:id', (req, res, next) => {
    try {
      const atual = buscarProjeto(db, req.params.id);
      if (!atual) {
        return res.status(404).json({ erro: 'Projeto não encontrado' });
      }

      const alteracoes = validarCorpoPatch(req.body);
      if (alteracoes.status !== undefined) {
        const entrou = alteracoes.status === STATUS.ENTREGUE
          && atual.status !== STATUS.ENTREGUE;
        const saiu = alteracoes.status !== STATUS.ENTREGUE
          && atual.status === STATUS.ENTREGUE;
        if (entrou) alteracoes.entregue_em = hoje();
        if (saiu) alteracoes.entregue_em = null;
      }
      alteracoes.atualizado_em = new Date().toISOString();

      const colunas = Object.keys(alteracoes);
      const sets = colunas.map((coluna) => `${coluna} = @${coluna}`).join(', ');
      db.prepare(`UPDATE projetos SET ${sets} WHERE id = @id`).run({
        ...alteracoes,
        id: req.params.id,
      });

      return res.status(200).json(buscarProjeto(db, req.params.id));
    } catch (erro) {
      return next(erro);
    }
  });

  router.delete('/:id', (req, res) => {
    const resultado = db.prepare('DELETE FROM projetos WHERE id = ?').run(req.params.id);
    if (resultado.changes === 0) {
      return res.status(404).json({ erro: 'Projeto não encontrado' });
    }
    return res.status(200).json({ mensagem: 'Projeto excluído', id: req.params.id });
  });

  return router;
}

module.exports = { criarRouterProjetos };
