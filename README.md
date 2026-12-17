# Produtos Web

Painel web para gerenciar produtos, feito em **HTML, CSS e JavaScript puro**, sem framework nem etapa de build. Ele consome a [API de Produtos em Spring Boot](https://github.com/romanosam/Projeto-API-para-Java) e tem um **modo demonstração** que funciona sozinho, guardando os dados no navegador. Assim a página pode ser publicada no GitHub Pages e continuar útil para quem visita, mesmo sem a API no ar.

É um dos dois clientes da mesma API: o outro é o app desktop em Python [Gerenciador de Produtos](https://github.com/romanosam/Gerenciador-de-Produtos-GUI-DB-). A API documenta todas as rotas no Swagger, em `http://localhost:8080/swagger-ui.html`.

![HTML5](https://img.shields.io/badge/HTML5-E34F26)
![CSS3](https://img.shields.io/badge/CSS3-1572B6)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E)
![CI](https://github.com/romanosam/produtos-web/actions/workflows/ci.yml/badge.svg)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green)

**Demonstração online:** https://romanosam.github.io/produtos-web/ (ativa depois de habilitar o GitHub Pages em *Settings > Pages*, a partir da branch principal e da pasta raiz).

## Funcionalidades

- Cadastro, edição e exclusão de produtos, com confirmação antes de excluir.
- Busca pelo nome, sem diferenciar maiúsculas nem acentos (`mecanico` encontra `Teclado mecânico`).
- Resumo do estoque: produtos cadastrados, itens em estoque e valor total.
- Validação no formulário com as **mesmas regras e mensagens da API**, e erros devolvidos pela API exibidos junto de cada campo.
- Preço aceita `12,50`, `12.50`, `1.234,56` e `R$ 12,50`.
- **Conecta sozinho à API** quando roda na sua máquina (`http://localhost:8080` por padrão). Se não achar, entra no modo demonstração com produtos de exemplo salvos no `localStorage`. Publicado (GitHub Pages), abre direto no modo demonstração; a API pode ser ligada em *Configurar API*.
- Endereço da API configurável pela própria tela.
- Layout responsivo (a tabela vira uma lista de cartões no celular), tema claro e escuro automáticos, foco visível e rótulos para leitores de tela.

## Como executar

Não precisa instalar nada. Sirva a pasta com qualquer servidor estático:

```bash
git clone https://github.com/romanosam/produtos-web.git
cd produtos-web
python -m http.server 5500
# abra http://localhost:5500
```

Sem API rodando, a página abre em modo demonstração. Para usar a API de verdade, escolha uma das opções.

**Com a API em Java** (porta 8080, origem `localhost:5500` já liberada no CORS):

```bash
git clone https://github.com/romanosam/Projeto-API-para-Java.git
cd Projeto-API-para-Java
mvn spring-boot:run        # ou: docker compose up --build
```

**Sem Java**, com o servidor simulado deste repositório, que segue o mesmo contrato da API (rotas, status HTTP e formato dos erros), guardando os dados na memória:

```bash
node servidor-simulado/server.js
```

Clique em *Tentar conectar de novo* e o status passa para **API conectada**.

## Testes

Usam apenas o executor de testes que já vem no Node (20 ou mais), sem instalar dependências:

```bash
npm test      # ou: node --test
```

| Arquivo | O que cobre |
| --- | --- |
| `tests/nucleo.test.js` | conversão de preço, validação, formatação em reais, resumo do estoque e busca |
| `tests/repositorios.test.js` | repositório local (ciclo completo, ids, dado corrompido, armazenamento bloqueado) e repositório da API contra o servidor simulado (ciclo completo, erros 400 e 404, API fora do ar e tempo limite) |

Os testes rodam no GitHub Actions a cada push.

## Estrutura

```text
produtos-web/
├── index.html
├── css/styles.css
├── js/
│   ├── nucleo.js         regras puras: validação, moeda, resumo, busca
│   ├── repositorios.js   dados: repositório da API (fetch) e repositório local (modo demonstração)
│   └── app.js            tela: liga o HTML ao núcleo e aos repositórios
├── servidor-simulado/    API de mentira em Node para desenvolver sem Java
└── tests/
```

## Decisões de projeto

- **Dois repositórios com a mesma interface** (`listar`, `criar`, `atualizar`, `excluir`): a tela não sabe se fala com a API ou com o navegador, e trocar de modo não muda uma linha dela.
- **Núcleo sem DOM nem rede**: por isso dá para testar tudo no Node, e o mesmo código de validação roda na tela e no servidor simulado.
- **Textos entram na página por `textContent`**, nunca por `innerHTML`. Um nome de produto como `<img onerror=...>` aparece como texto e não executa.
- **Tempo limite nas chamadas** (4 segundos), para a tela não ficar esperando uma API que não responde.
- **`localStorage` pode estar bloqueado** (janela privada, por exemplo): o app continua funcionando com os dados só em memória.

## Próximos passos

- Paginação e ordenação por coluna.
- Login, quando a API tiver autenticação.
- Testes de interface automatizados no CI.

## Licença

Distribuído sob a licença MIT. Veja o arquivo [LICENSE](LICENSE).
