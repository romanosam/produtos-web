/*
 * Camada de dados do front-end. Dois repositórios com a mesma interface:
 *  - criarRepositorioApi: conversa com a API REST (Spring Boot) por fetch.
 *  - criarRepositorioLocal: guarda os produtos no navegador (modo demonstração).
 * A tela não precisa saber qual dos dois está em uso.
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica(require('./nucleo.js'));
  } else {
    raiz.ProdutosRepositorios = fabrica(raiz.ProdutosNucleo);
  }
})(typeof self !== 'undefined' ? self : this, function (nucleo) {
  'use strict';

  const { ErroApp, validarProduto } = nucleo;

  /**
   * @param {string} baseUrl ex.: "http://localhost:8080"
   * @param {{timeoutMs?: number, fetch?: Function}} [opcoes]
   */
  function criarRepositorioApi(baseUrl, opcoes = {}) {
    const base = String(baseUrl).trim().replace(/\/+$/, '');
    const timeoutMs = opcoes.timeoutMs || 4000;
    const chamarFetch = opcoes.fetch || ((...args) => globalThis.fetch(...args));

    async function requisitar(caminho, { metodo = 'GET', corpo } = {}) {
      const controle = new AbortController();
      const relogio = setTimeout(() => controle.abort(), timeoutMs);
      let resposta;
      try {
        resposta = await chamarFetch(base + caminho, {
          method: metodo,
          headers: corpo ? { 'Content-Type': 'application/json' } : undefined,
          body: corpo ? JSON.stringify(corpo) : undefined,
          signal: controle.signal,
        });
      } catch (erro) {
        throw new ErroApp('Não foi possível conectar à API em ' + base, { tipo: 'rede' });
      } finally {
        clearTimeout(relogio);
      }

      if (resposta.status === 204) return null;

      let dados = null;
      try {
        dados = await resposta.json();
      } catch (erro) {
        dados = null;
      }
      if (!resposta.ok) {
        throw new ErroApp((dados && dados.detail) || 'A API respondeu com o erro ' + resposta.status, {
          status: resposta.status,
          campos: (dados && dados.erros) || {},
          tipo: 'api',
        });
      }
      return dados;
    }

    return {
      modo: 'api',
      descricao: base,
      listar: () => requisitar('/api/produtos'),
      criar: (dados) => requisitar('/api/produtos', { metodo: 'POST', corpo: dados }),
      atualizar: (id, dados) => requisitar('/api/produtos/' + encodeURIComponent(id), { metodo: 'PUT', corpo: dados }),
      excluir: (id) => requisitar('/api/produtos/' + encodeURIComponent(id), { metodo: 'DELETE' }),
    };
  }

  const SEMENTE = [
    { nome: 'Teclado mecânico', quantidade: 12, preco: 249.9 },
    { nome: 'Mouse sem fio', quantidade: 30, preco: 89.9 },
    { nome: 'Monitor 24 polegadas', quantidade: 6, preco: 899 },
    { nome: 'Webcam Full HD', quantidade: 9, preco: 199.9 },
    { nome: 'Headset USB', quantidade: 15, preco: 159.5 },
  ];

  /**
   * @param {{getItem: Function, setItem: Function}} armazenamento ex.: localStorage
   * @param {{chave?: string}} [opcoes]
   */
  function criarRepositorioLocal(armazenamento, opcoes = {}) {
    const chave = opcoes.chave || 'produtos-web:demo';

    function sementeInicial() {
      return {
        proximoId: SEMENTE.length + 1,
        produtos: SEMENTE.map((p, i) => ({ id: i + 1, ...p })),
      };
    }

    function ler() {
      try {
        const bruto = armazenamento.getItem(chave);
        if (bruto) {
          const estado = JSON.parse(bruto);
          if (estado && Array.isArray(estado.produtos) && Number.isInteger(estado.proximoId)) return estado;
        }
      } catch (erro) {
        // dado corrompido ou armazenamento indisponível: recomeça da semente
      }
      return null;
    }

    let estado = ler() || sementeInicial();

    function gravar() {
      try {
        armazenamento.setItem(chave, JSON.stringify(estado));
      } catch (erro) {
        // sem armazenamento: os dados ficam só na memória desta página
      }
    }

    function validar(dados) {
      const resultado = validarProduto(dados);
      if (!resultado.valido) {
        throw new ErroApp('Há campos inválidos na requisição', { status: 400, campos: resultado.erros, tipo: 'validacao' });
      }
      return resultado.dados;
    }

    function localizar(id) {
      const indice = estado.produtos.findIndex((p) => p.id === Number(id));
      if (indice < 0) throw new ErroApp('Produto não encontrado com id ' + id, { status: 404 });
      return indice;
    }

    return {
      modo: 'demo',
      descricao: 'este navegador',
      async listar() {
        return estado.produtos.map((p) => ({ ...p })).sort((a, b) => a.id - b.id);
      },
      async criar(dados) {
        const limpo = validar(dados);
        const produto = { id: estado.proximoId++, ...limpo };
        estado.produtos.push(produto);
        gravar();
        return { ...produto };
      },
      async atualizar(id, dados) {
        const limpo = validar(dados);
        const indice = localizar(id);
        estado.produtos[indice] = { id: estado.produtos[indice].id, ...limpo };
        gravar();
        return { ...estado.produtos[indice] };
      },
      async excluir(id) {
        const indice = localizar(id);
        estado.produtos.splice(indice, 1);
        gravar();
        return null;
      },
    };
  }

  return { criarRepositorioApi, criarRepositorioLocal };
});
