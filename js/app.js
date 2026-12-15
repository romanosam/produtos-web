/*
 * Controlador da tela: liga o HTML ao núcleo (regras) e aos repositórios (dados).
 * Todo texto vindo do usuário ou da API entra na página por textContent,
 * nunca por innerHTML, para evitar injeção de HTML.
 */
(function () {
  'use strict';

  const { validarProduto, formatarMoeda, calcularResumo, filtrarProdutos } = window.ProdutosNucleo;
  const { criarRepositorioApi, criarRepositorioLocal } = window.ProdutosRepositorios;

  const CHAVE_URL = 'produtos-web:api-url';
  const CHAVE_FORCAR_DEMO = 'produtos-web:forcar-demo';
  const URL_PADRAO = 'http://localhost:8080';

  // Rodando na própria máquina, tenta a API local; publicado (GitHub Pages),
  // abre direto no modo demonstração. Assim o visitante não vê um aviso de
  // erro nem um pedido do navegador para acessar a rede local.
  const RODANDO_LOCAL =
    location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const DEMO_PADRAO = RODANDO_LOCAL ? '0' : '1';

  const $ = (id) => document.getElementById(id);

  const estado = {
    repo: null,
    produtos: [],
    busca: '',
    editandoId: null,
    excluindo: null,
  };

  // ---------- preferências (localStorage pode estar bloqueado) ----------

  const memoria = new Map();
  const armazenamentoEmMemoria = {
    getItem: (chave) => (memoria.has(chave) ? memoria.get(chave) : null),
    setItem: (chave, valor) => memoria.set(chave, String(valor)),
  };

  function armazenamento() {
    try {
      localStorage.setItem('__teste', '1');
      localStorage.removeItem('__teste');
      return localStorage;
    } catch (erro) {
      return armazenamentoEmMemoria;
    }
  }

  const prefs = armazenamento();
  const lerPref = (chave, padrao) => {
    try {
      const valor = prefs.getItem(chave);
      return valor === null ? padrao : valor;
    } catch (erro) {
      return padrao;
    }
  };
  const gravarPref = (chave, valor) => {
    try {
      prefs.setItem(chave, valor);
    } catch (erro) {
      /* sem armazenamento: vale só para esta visita */
    }
  };

  // ---------- avisos ----------

  function avisar(texto, tipo) {
    const aviso = document.createElement('div');
    aviso.className = 'aviso' + (tipo === 'erro' ? ' aviso--erro' : '');
    aviso.textContent = texto;
    $('avisos').appendChild(aviso);
    setTimeout(() => aviso.remove(), tipo === 'erro' ? 6000 : 3500);
  }

  // ---------- conexão ----------

  function definirStatus(tipo, texto) {
    const el = $('status-conexao');
    el.className = 'status status--' + tipo;
    el.textContent = texto;
  }

  async function conectar() {
    definirStatus('carregando', 'Conectando…');
    $('faixa-demo').hidden = true;
    const url = lerPref(CHAVE_URL, URL_PADRAO);
    const forcarDemo = lerPref(CHAVE_FORCAR_DEMO, DEMO_PADRAO) === '1';

    if (!forcarDemo) {
      const api = criarRepositorioApi(url);
      try {
        estado.produtos = await api.listar();
        estado.repo = api;
        definirStatus('api', 'API conectada');
        $('status-conexao').title = url;
        renderizar();
        return;
      } catch (erro) {
        // sem API: cai para o modo demonstração
      }
    }

    estado.repo = criarRepositorioLocal(prefs);
    estado.produtos = await estado.repo.listar();
    definirStatus('demo', 'Modo demonstração');
    $('status-conexao').title = '';
    $('faixa-demo-texto').textContent = forcarDemo
      ? 'Modo demonstração: os produtos ficam salvos só neste navegador. Para usar a API de Produtos, rode-a na sua máquina e abra "Configurar API".'
      : 'Não foi possível conectar à API em ' + url + '. Os produtos ficam salvos só neste navegador.';
    $('btn-reconectar').hidden = forcarDemo;
    $('faixa-demo').hidden = false;
    renderizar();
  }

  async function recarregar() {
    try {
      estado.produtos = await estado.repo.listar();
    } catch (erro) {
      avisar(erro.message, 'erro');
    }
    renderizar();
  }

  // ---------- renderização ----------

  function celula(texto, rotulo, classe) {
    const td = document.createElement('td');
    td.textContent = texto;
    td.dataset.rotulo = rotulo;
    if (classe) td.className = classe;
    return td;
  }

  function botaoAcao(texto, rotuloAcessivel, aoClicar, classe) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'botao botao--pequeno ' + classe;
    botao.textContent = texto;
    botao.setAttribute('aria-label', rotuloAcessivel);
    botao.addEventListener('click', aoClicar);
    return botao;
  }

  function linha(produto) {
    const tr = document.createElement('tr');
    tr.append(
      celula(String(produto.id), 'Código', 'col-id'),
      celula(produto.nome, 'Nome', 'celula-nome'),
      celula(String(produto.quantidade), 'Quantidade', 'col-num'),
      celula(formatarMoeda(produto.preco), 'Preço', 'col-num'),
    );
    const acoes = document.createElement('td');
    acoes.className = 'celula-acoes col-acoes';
    const grupo = document.createElement('div');
    grupo.className = 'acoes';
    grupo.append(
      botaoAcao('Editar', 'Editar ' + produto.nome, () => abrirFormulario(produto), 'botao--secundario'),
      botaoAcao('Excluir', 'Excluir ' + produto.nome, () => abrirExclusao(produto), 'botao--secundario'),
    );
    acoes.appendChild(grupo);
    tr.appendChild(acoes);
    return tr;
  }

  function renderizar() {
    const resumo = calcularResumo(estado.produtos);
    $('resumo-produtos').textContent = String(resumo.quantidadeProdutos);
    $('resumo-itens').textContent = String(resumo.itensEmEstoque);
    $('resumo-valor').textContent = formatarMoeda(resumo.valorEmEstoque);

    const lista = filtrarProdutos(estado.produtos, estado.busca);
    $('corpo').replaceChildren(...lista.map(linha));

    const vazio = $('vazio');
    if (lista.length === 0) {
      vazio.textContent = estado.produtos.length === 0
        ? 'Nenhum produto cadastrado ainda. Clique em “Novo produto” para começar.'
        : 'Nenhum produto encontrado para “' + estado.busca.trim() + '”.';
      vazio.hidden = false;
    } else {
      vazio.hidden = true;
    }
    $('tabela').hidden = lista.length === 0;
  }

  // ---------- formulário de produto ----------

  const CAMPOS = ['nome', 'quantidade', 'preco'];

  function limparErros() {
    for (const campo of CAMPOS) {
      $('e-' + campo).hidden = true;
      $('e-' + campo).textContent = '';
      $('f-' + campo).removeAttribute('aria-invalid');
    }
    $('e-geral').hidden = true;
    $('e-geral').textContent = '';
  }

  function mostrarErros(campos, mensagemGeral) {
    let primeiro = null;
    for (const campo of CAMPOS) {
      if (campos[campo]) {
        $('e-' + campo).textContent = campos[campo];
        $('e-' + campo).hidden = false;
        $('f-' + campo).setAttribute('aria-invalid', 'true');
        if (!primeiro) primeiro = $('f-' + campo);
      }
    }
    if (mensagemGeral) {
      $('e-geral').textContent = mensagemGeral;
      $('e-geral').hidden = false;
    }
    if (primeiro) primeiro.focus();
  }

  function abrirFormulario(produto) {
    limparErros();
    estado.editandoId = produto ? produto.id : null;
    $('dlg-produto-titulo').textContent = produto ? 'Editar produto' : 'Novo produto';
    $('f-nome').value = produto ? produto.nome : '';
    $('f-quantidade').value = produto ? String(produto.quantidade) : '';
    $('f-preco').value = produto ? String(produto.preco).replace('.', ',') : '';
    $('dlg-produto').showModal();
    $('f-nome').focus();
  }

  async function salvarProduto(evento) {
    evento.preventDefault();
    limparErros();
    const resultado = validarProduto({
      nome: $('f-nome').value,
      quantidade: $('f-quantidade').value,
      preco: $('f-preco').value,
    });
    if (!resultado.valido) {
      mostrarErros(resultado.erros);
      return;
    }

    const botao = $('f-salvar');
    botao.disabled = true;
    try {
      const edicao = estado.editandoId !== null;
      if (edicao) await estado.repo.atualizar(estado.editandoId, resultado.dados);
      else await estado.repo.criar(resultado.dados);
      $('dlg-produto').close();
      avisar(edicao ? 'Produto atualizado.' : 'Produto cadastrado.');
      await recarregar();
    } catch (erro) {
      if (erro.campos && Object.keys(erro.campos).length > 0) mostrarErros(erro.campos);
      else mostrarErros({}, erro.message);
    } finally {
      botao.disabled = false;
    }
  }

  // ---------- exclusão ----------

  function abrirExclusao(produto) {
    estado.excluindo = produto;
    $('dlg-excluir-texto').textContent = 'O produto “' + produto.nome + '” será removido da lista.';
    $('dlg-excluir').showModal();
  }

  async function confirmarExclusao(evento) {
    evento.preventDefault();
    const produto = estado.excluindo;
    if (!produto) return;
    const botao = $('x-confirmar');
    botao.disabled = true;
    try {
      await estado.repo.excluir(produto.id);
      $('dlg-excluir').close();
      avisar('Produto excluído.');
    } catch (erro) {
      $('dlg-excluir').close();
      avisar(erro.message, 'erro');
    } finally {
      botao.disabled = false;
      estado.excluindo = null;
    }
    await recarregar();
  }

  // ---------- configuração da API ----------

  function abrirConfig() {
    $('e-url').hidden = true;
    $('c-url').removeAttribute('aria-invalid');
    $('c-url').value = lerPref(CHAVE_URL, URL_PADRAO);
    $('c-demo').checked = lerPref(CHAVE_FORCAR_DEMO, DEMO_PADRAO) === '1';
    $('dlg-config').showModal();
    $('c-url').focus();
  }

  async function salvarConfig(evento) {
    evento.preventDefault();
    const url = $('c-url').value.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) {
      $('e-url').textContent = 'Informe um endereço que comece com http:// ou https://';
      $('e-url').hidden = false;
      $('c-url').setAttribute('aria-invalid', 'true');
      $('c-url').focus();
      return;
    }
    gravarPref(CHAVE_URL, url);
    gravarPref(CHAVE_FORCAR_DEMO, $('c-demo').checked ? '1' : '0');
    $('dlg-config').close();
    await conectar();
  }

  // ---------- eventos ----------

  $('btn-novo').addEventListener('click', () => abrirFormulario(null));
  $('form-produto').addEventListener('submit', salvarProduto);
  $('f-cancelar').addEventListener('click', () => $('dlg-produto').close());

  $('form-excluir').addEventListener('submit', confirmarExclusao);
  $('x-cancelar').addEventListener('click', () => $('dlg-excluir').close());

  $('btn-config').addEventListener('click', abrirConfig);
  $('form-config').addEventListener('submit', salvarConfig);
  $('c-cancelar').addEventListener('click', () => $('dlg-config').close());

  $('btn-reconectar').addEventListener('click', conectar);

  $('busca').addEventListener('input', (evento) => {
    estado.busca = evento.target.value;
    renderizar();
  });

  conectar();
})();
