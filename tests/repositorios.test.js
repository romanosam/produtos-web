const test = require('node:test');
const assert = require('node:assert/strict');
const { criarRepositorioApi, criarRepositorioLocal } = require('../js/repositorios.js');
const { criarServidor } = require('../servidor-simulado/server.js');
const { ErroApp } = require('../js/nucleo.js');

function armazenamentoEmMemoria() {
  const dados = new Map();
  return {
    getItem: (chave) => (dados.has(chave) ? dados.get(chave) : null),
    setItem: (chave, valor) => dados.set(chave, String(valor)),
  };
}

// ---------- repositório local (modo demonstração) ----------

test('local: começa com produtos de exemplo', async () => {
  const repo = criarRepositorioLocal(armazenamentoEmMemoria());
  const produtos = await repo.listar();
  assert.equal(produtos.length, 5);
  assert.deepEqual(produtos.map((p) => p.id), [1, 2, 3, 4, 5]);
});

test('local: ciclo criar, atualizar e excluir', async () => {
  const repo = criarRepositorioLocal(armazenamentoEmMemoria());
  const criado = await repo.criar({ nome: 'Pen drive', quantidade: 4, preco: '39,90' });
  assert.equal(criado.id, 6);
  assert.equal(criado.preco, 39.9);

  const atualizado = await repo.atualizar(criado.id, { nome: 'Pen drive 64 GB', quantidade: 8, preco: 49.9 });
  assert.equal(atualizado.nome, 'Pen drive 64 GB');
  assert.equal(atualizado.id, 6);

  await repo.excluir(6);
  assert.equal((await repo.listar()).length, 5);
});

test('local: não reutiliza ids de produtos excluídos', async () => {
  const repo = criarRepositorioLocal(armazenamentoEmMemoria());
  await repo.excluir(5);
  const novo = await repo.criar({ nome: 'Novo', quantidade: 1, preco: 1 });
  assert.equal(novo.id, 6);
});

test('local: dados inválidos viram ErroApp com os campos', async () => {
  const repo = criarRepositorioLocal(armazenamentoEmMemoria());
  await assert.rejects(
    repo.criar({ nome: '', quantidade: -1, preco: 'x' }),
    (erro) => erro instanceof ErroApp && erro.status === 400 && erro.campos.nome === 'O nome é obrigatório' && 'preco' in erro.campos,
  );
});

test('local: id inexistente devolve erro 404', async () => {
  const repo = criarRepositorioLocal(armazenamentoEmMemoria());
  await assert.rejects(repo.excluir(999), (erro) => erro.status === 404 && /999/.test(erro.message));
  await assert.rejects(repo.atualizar(999, { nome: 'X', quantidade: 1, preco: 1 }), (erro) => erro.status === 404);
});

test('local: os dados persistem entre instâncias que usam o mesmo armazenamento', async () => {
  const armazenamento = armazenamentoEmMemoria();
  const primeiro = criarRepositorioLocal(armazenamento);
  await primeiro.criar({ nome: 'Persistido', quantidade: 2, preco: 10 });
  const segundo = criarRepositorioLocal(armazenamento);
  const nomes = (await segundo.listar()).map((p) => p.nome);
  assert.ok(nomes.includes('Persistido'));
});

test('local: armazenamento com dado corrompido recomeça da semente', async () => {
  const armazenamento = armazenamentoEmMemoria();
  armazenamento.setItem('produtos-web:demo', '{isto não é json');
  const repo = criarRepositorioLocal(armazenamento);
  assert.equal((await repo.listar()).length, 5);
});

test('local: funciona mesmo se o armazenamento recusar gravações', async () => {
  const quebrado = { getItem: () => null, setItem: () => { throw new Error('cota excedida'); } };
  const repo = criarRepositorioLocal(quebrado);
  await repo.criar({ nome: 'Só em memória', quantidade: 1, preco: 1 });
  assert.equal((await repo.listar()).length, 6);
});

// ---------- repositório da API, contra o servidor simulado ----------

async function comServidor(corpoDoTeste) {
  const servidor = criarServidor();
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  const { port } = servidor.address();
  try {
    await corpoDoTeste(criarRepositorioApi(`http://127.0.0.1:${port}/`), port);
  } finally {
    await new Promise((resolve) => servidor.close(resolve));
  }
}

test('api: ciclo completo contra o servidor simulado', () =>
  comServidor(async (repo) => {
    assert.deepEqual(await repo.listar(), []);

    const criado = await repo.criar({ nome: 'Monitor', quantidade: 2, preco: 800 });
    assert.deepEqual(criado, { id: 1, nome: 'Monitor', quantidade: 2, preco: 800 });

    const atualizado = await repo.atualizar(1, { nome: 'Monitor 27"', quantidade: 3, preco: 950.5 });
    assert.equal(atualizado.nome, 'Monitor 27"');
    assert.equal((await repo.listar()).length, 1);

    assert.equal(await repo.excluir(1), null);
    assert.deepEqual(await repo.listar(), []);
  }));

test('api: erros de validação trazem os campos no mesmo formato da API Java', () =>
  comServidor(async (repo) => {
    await assert.rejects(
      repo.criar({ nome: '', quantidade: -1, preco: -5 }),
      (erro) =>
        erro.status === 400 &&
        erro.tipo === 'api' &&
        erro.message === 'Há campos inválidos na requisição' &&
        erro.campos.nome === 'O nome é obrigatório' &&
        erro.campos.quantidade === 'A quantidade não pode ser negativa' &&
        erro.campos.preco === 'O preço não pode ser negativo',
    );
  }));

test('api: 404 devolve a mensagem do servidor', () =>
  comServidor(async (repo) => {
    await assert.rejects(repo.atualizar(42, { nome: 'X', quantidade: 1, preco: 1 }), (erro) => erro.status === 404 && erro.message === 'Produto não encontrado com id 42');
    await assert.rejects(repo.excluir(42), (erro) => erro.status === 404);
  }));

test('api: servidor fora do ar vira ErroApp do tipo rede', async () => {
  const repo = criarRepositorioApi('http://127.0.0.1:1', { timeoutMs: 500 });
  await assert.rejects(repo.listar(), (erro) => erro instanceof ErroApp && erro.tipo === 'rede');
});

test('api: respeita o tempo limite', async () => {
  const lento = (url, opcoes) =>
    new Promise((resolve, reject) => {
      opcoes.signal.addEventListener('abort', () => reject(new Error('abortado')));
    });
  const repo = criarRepositorioApi('http://exemplo.test', { timeoutMs: 50, fetch: lento });
  await assert.rejects(repo.listar(), (erro) => erro.tipo === 'rede');
});

test('api: resposta de erro sem JSON ainda gera uma mensagem útil', async () => {
  const falso = async () => ({ ok: false, status: 502, json: async () => { throw new Error('sem corpo'); } });
  const repo = criarRepositorioApi('http://exemplo.test', { fetch: falso });
  await assert.rejects(repo.listar(), (erro) => erro.status === 502 && /502/.test(erro.message));
});
