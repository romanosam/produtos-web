const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parsePreco,
  validarProduto,
  formatarMoeda,
  calcularResumo,
  filtrarProdutos,
  MENSAGENS,
} = require('../js/nucleo.js');

// O Intl usa espaço sem quebra entre "R$" e o valor; normalizamos para comparar.
const semNbsp = (texto) => texto.replace(/ /g, ' ');

test('parsePreco aceita vírgula, ponto, milhar e símbolo da moeda', () => {
  assert.equal(parsePreco('12,50'), 12.5);
  assert.equal(parsePreco('12.50'), 12.5);
  assert.equal(parsePreco('1.234,56'), 1234.56);
  assert.equal(parsePreco('1.234'), 1234);
  assert.equal(parsePreco('R$ 99,90'), 99.9);
  assert.equal(parsePreco(7), 7);
});

test('parsePreco devolve NaN para texto que não é número', () => {
  assert.ok(Number.isNaN(parsePreco('')));
  assert.ok(Number.isNaN(parsePreco('abc')));
  assert.ok(Number.isNaN(parsePreco('12,5,0')));
  assert.ok(Number.isNaN(parsePreco(null)));
});

test('validarProduto aceita dados corretos e normaliza os tipos', () => {
  const r = validarProduto({ nome: '  Teclado  ', quantidade: '3', preco: '120,50' });
  assert.equal(r.valido, true);
  assert.deepEqual(r.dados, { nome: 'Teclado', quantidade: 3, preco: 120.5 });
  assert.deepEqual(r.erros, {});
});

test('validarProduto aceita zero em quantidade e preço', () => {
  assert.equal(validarProduto({ nome: 'Brinde', quantidade: 0, preco: 0 }).valido, true);
});

test('validarProduto devolve as mesmas mensagens da API Java', () => {
  const r = validarProduto({ nome: '  ', quantidade: -1, preco: -5 });
  assert.equal(r.valido, false);
  assert.equal(r.dados, null);
  assert.equal(r.erros.nome, 'O nome é obrigatório');
  assert.equal(r.erros.quantidade, 'A quantidade não pode ser negativa');
  assert.equal(r.erros.preco, 'O preço não pode ser negativo');
});

test('validarProduto exige todos os campos', () => {
  const r = validarProduto({ nome: '', quantidade: '', preco: '' });
  assert.equal(r.erros.nome, MENSAGENS.nomeObrigatorio);
  assert.equal(r.erros.quantidade, MENSAGENS.quantidadeObrigatoria);
  assert.equal(r.erros.preco, MENSAGENS.precoObrigatorio);
});

test('validarProduto recusa quantidade fracionada, preço inválido e muitas casas decimais', () => {
  assert.equal(validarProduto({ nome: 'X', quantidade: '1,5', preco: '1' }).erros.quantidade, MENSAGENS.quantidadeInteira);
  assert.equal(validarProduto({ nome: 'X', quantidade: 1.5, preco: '1' }).erros.quantidade, MENSAGENS.quantidadeInteira);
  assert.equal(validarProduto({ nome: 'X', quantidade: 1, preco: 'abc' }).erros.preco, MENSAGENS.precoInvalido);
  assert.equal(validarProduto({ nome: 'X', quantidade: 1, preco: '1,999' }).erros.preco, MENSAGENS.precoDigitos);
  assert.equal(validarProduto({ nome: 'X', quantidade: 1, preco: '99999999999' }).erros.preco, MENSAGENS.precoDigitos);
});

test('validarProduto limita o nome a 120 caracteres', () => {
  assert.equal(validarProduto({ nome: 'a'.repeat(120), quantidade: 1, preco: 1 }).valido, true);
  assert.equal(validarProduto({ nome: 'a'.repeat(121), quantidade: 1, preco: 1 }).erros.nome, MENSAGENS.nomeLongo);
});

test('formatarMoeda usa o padrão brasileiro', () => {
  assert.equal(semNbsp(formatarMoeda(1234.5)), 'R$ 1.234,50');
  assert.equal(semNbsp(formatarMoeda(0)), 'R$ 0,00');
});

test('calcularResumo soma itens e valor em estoque sem erro de ponto flutuante', () => {
  const resumo = calcularResumo([
    { quantidade: 3, preco: 0.1 },
    { quantidade: 2, preco: 19.99 },
  ]);
  assert.equal(resumo.quantidadeProdutos, 2);
  assert.equal(resumo.itensEmEstoque, 5);
  assert.equal(resumo.valorEmEstoque, 40.28);
});

test('calcularResumo de lista vazia é zero', () => {
  assert.deepEqual(calcularResumo([]), { quantidadeProdutos: 0, itensEmEstoque: 0, valorEmEstoque: 0 });
});

test('filtrarProdutos ignora maiúsculas e acentos', () => {
  const lista = [{ nome: 'Teclado mecânico' }, { nome: 'Mouse' }, { nome: 'Câmera' }];
  assert.deepEqual(filtrarProdutos(lista, 'MECANICO').map((p) => p.nome), ['Teclado mecânico']);
  assert.deepEqual(filtrarProdutos(lista, 'camera').map((p) => p.nome), ['Câmera']);
  assert.equal(filtrarProdutos(lista, '').length, 3);
  assert.equal(filtrarProdutos(lista, 'xyz').length, 0);
});
