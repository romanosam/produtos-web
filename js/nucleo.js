/*
 * Núcleo do front-end: funções puras, sem acesso ao DOM nem à rede.
 * Funciona no navegador (window.ProdutosNucleo) e no Node (require), o que
 * permite testar tudo com `node --test`.
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.ProdutosNucleo = fabrica();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Mensagens iguais às da API Java, para a tela mostrar o mesmo texto
  // com ou sem backend.
  const MENSAGENS = {
    nomeObrigatorio: 'O nome é obrigatório',
    nomeLongo: 'O nome deve ter no máximo 120 caracteres',
    quantidadeObrigatoria: 'A quantidade é obrigatória',
    quantidadeInteira: 'A quantidade deve ser um número inteiro',
    quantidadeNegativa: 'A quantidade não pode ser negativa',
    precoObrigatorio: 'O preço é obrigatório',
    precoInvalido: 'Informe um preço válido, como 12,50',
    precoNegativo: 'O preço não pode ser negativo',
    precoDigitos: 'O preço aceita até 10 dígitos inteiros e 2 casas decimais',
  };

  class ErroApp extends Error {
    /**
     * @param {string} mensagem texto para mostrar ao usuário
     * @param {{status?: number, campos?: Object<string,string>, tipo?: 'rede'|'api'|'validacao'}} [detalhes]
     */
    constructor(mensagem, detalhes = {}) {
      super(mensagem);
      this.name = 'ErroApp';
      this.status = detalhes.status || 0;
      this.campos = detalhes.campos || {};
      this.tipo = detalhes.tipo || 'api';
    }
  }

  /** Converte "12,50", "12.50", "1.234,56" ou "R$ 12,50" em número. Devolve NaN se não der. */
  function parsePreco(entrada) {
    if (typeof entrada === 'number') return Number.isFinite(entrada) ? entrada : NaN;
    let texto = String(entrada == null ? '' : entrada).replace(/R\$/gi, '').replace(/\s/g, '');
    if (texto === '') return NaN;
    if (texto.includes(',')) {
      texto = texto.replace(/\./g, '').replace(',', '.');
    } else if (/^-?\d{1,3}(\.\d{3})+$/.test(texto)) {
      texto = texto.replace(/\./g, ''); // "1.234" é mil duzentos e trinta e quatro
    }
    return /^-?\d+(\.\d+)?$/.test(texto) ? Number(texto) : NaN;
  }

  /**
   * Valida os dados do formulário com as mesmas regras da API.
   * @returns {{valido: boolean, erros: Object<string,string>, dados: ?{nome:string, quantidade:number, preco:number}}}
   */
  function validarProduto(entrada) {
    const erros = {};
    const nome = String(entrada.nome == null ? '' : entrada.nome).trim();
    if (!nome) erros.nome = MENSAGENS.nomeObrigatorio;
    else if (nome.length > 120) erros.nome = MENSAGENS.nomeLongo;

    const bruta = entrada.quantidade;
    const quantidade = typeof bruta === 'number' ? bruta : Number(String(bruta == null ? '' : bruta).trim());
    if (bruta == null || String(bruta).trim() === '') erros.quantidade = MENSAGENS.quantidadeObrigatoria;
    else if (Number.isNaN(quantidade) || !Number.isInteger(quantidade)) erros.quantidade = MENSAGENS.quantidadeInteira;
    else if (quantidade < 0) erros.quantidade = MENSAGENS.quantidadeNegativa;

    const preco = parsePreco(entrada.preco);
    if (entrada.preco == null || String(entrada.preco).trim() === '') erros.preco = MENSAGENS.precoObrigatorio;
    else if (Number.isNaN(preco)) erros.preco = MENSAGENS.precoInvalido;
    else if (preco < 0) erros.preco = MENSAGENS.precoNegativo;
    else if (preco >= 1e10 || Math.abs(preco * 100 - Math.round(preco * 100)) > 1e-6) erros.preco = MENSAGENS.precoDigitos;

    const valido = Object.keys(erros).length === 0;
    return {
      valido,
      erros,
      dados: valido ? { nome, quantidade, preco: Math.round(preco * 100) / 100 } : null,
    };
  }

  const formatadorMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  function formatarMoeda(valor) {
    return formatadorMoeda.format(valor);
  }

  /** Totais do estoque, calculados em centavos para não acumular erro de ponto flutuante. */
  function calcularResumo(produtos) {
    let itens = 0;
    let centavos = 0;
    for (const p of produtos) {
      itens += p.quantidade;
      centavos += Math.round(p.preco * 100) * p.quantidade;
    }
    return { quantidadeProdutos: produtos.length, itensEmEstoque: itens, valorEmEstoque: centavos / 100 };
  }

  function semAcentos(texto) {
    return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  /** Filtra pelo nome ignorando maiúsculas e acentos. */
  function filtrarProdutos(produtos, termo) {
    const busca = semAcentos(String(termo || '').trim());
    if (!busca) return produtos.slice();
    return produtos.filter((p) => semAcentos(p.nome).includes(busca));
  }

  return { MENSAGENS, ErroApp, parsePreco, validarProduto, formatarMoeda, calcularResumo, filtrarProdutos };
});
