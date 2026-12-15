/*
 * Servidor simulado da API de Produtos, para desenvolver o front-end sem Java.
 * Segue o mesmo contrato da API Spring Boot (rotas, status HTTP e formato dos erros),
 * mas guarda os dados só na memória.
 *
 *   node servidor-simulado/server.js          # porta 8080
 *   PORT=9000 node servidor-simulado/server.js
 */
const http = require('http');
const { validarProduto } = require('../js/nucleo.js');

function criarServidor() {
  let proximoId = 1;
  const produtos = new Map();

  function enviar(res, status, corpo, tipo = 'application/json') {
    const texto = corpo === undefined ? '' : JSON.stringify(corpo);
    res.writeHead(status, {
      'Content-Type': tipo,
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end(texto);
  }

  function problema(res, status, titulo, detalhe, extra = {}) {
    enviar(res, status, { title: titulo, status, detail: detalhe, ...extra }, 'application/problem+json');
  }

  function lerCorpo(req) {
    return new Promise((resolve, reject) => {
      let bruto = '';
      req.on('data', (parte) => (bruto += parte));
      req.on('end', () => {
        try {
          resolve(bruto ? JSON.parse(bruto) : null);
        } catch (erro) {
          reject(erro);
        }
      });
    });
  }

  return http.createServer(async (req, res) => {
    const caminho = new URL(req.url, 'http://localhost').pathname.replace(/\/+$/, '');
    const correspondencia = caminho.match(/^\/api\/produtos(?:\/([^/]+))?$/);

    if (req.method === 'OPTIONS') return enviar(res, 204);
    if (caminho === '/actuator/health') return enviar(res, 200, { status: 'UP' });
    if (!correspondencia) return problema(res, 404, 'Recurso não encontrado', 'Rota inexistente');

    const idTexto = correspondencia[1];
    if (idTexto !== undefined && !/^\d+$/.test(idTexto)) {
      return problema(res, 400, 'Requisição inválida', "Valor inválido para o parâmetro 'id'");
    }
    const id = idTexto === undefined ? null : Number(idTexto);
    const naoEncontrado = () => problema(res, 404, 'Recurso não encontrado', 'Produto não encontrado com id ' + id);

    try {
      if (id === null && req.method === 'GET') return enviar(res, 200, [...produtos.values()]);

      if (id !== null && req.method === 'GET') {
        return produtos.has(id) ? enviar(res, 200, produtos.get(id)) : naoEncontrado();
      }

      if (req.method === 'POST' || req.method === 'PUT') {
        if ((req.method === 'POST') !== (id === null)) return problema(res, 405, 'Método não permitido', 'Método não suportado');
        let corpo;
        try {
          corpo = await lerCorpo(req);
        } catch (erro) {
          corpo = undefined;
        }
        if (!corpo || typeof corpo !== 'object') {
          return problema(res, 400, 'Requisição inválida', 'Corpo da requisição ausente ou com formato inválido');
        }
        const resultado = validarProduto(corpo);
        if (!resultado.valido) {
          return problema(res, 400, 'Dados inválidos', 'Há campos inválidos na requisição', { erros: resultado.erros });
        }
        if (id === null) {
          const novo = { id: proximoId++, ...resultado.dados };
          produtos.set(novo.id, novo);
          res.setHeader('Location', `http://${req.headers.host}/api/produtos/${novo.id}`);
          return enviar(res, 201, novo);
        }
        if (!produtos.has(id)) return naoEncontrado();
        const atualizado = { id, ...resultado.dados };
        produtos.set(id, atualizado);
        return enviar(res, 200, atualizado);
      }

      if (id !== null && req.method === 'DELETE') {
        if (!produtos.delete(id)) return naoEncontrado();
        return enviar(res, 204);
      }

      return problema(res, 405, 'Método não permitido', 'Método não suportado');
    } catch (erro) {
      return problema(res, 500, 'Erro interno', 'Erro inesperado no servidor simulado');
    }
  });
}

module.exports = { criarServidor };

if (require.main === module) {
  const porta = Number(process.env.PORT || 8080);
  criarServidor().listen(porta, () => {
    console.log(`Servidor simulado da API em http://localhost:${porta}/api/produtos`);
  });
}
