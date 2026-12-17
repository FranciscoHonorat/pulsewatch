# ADR 001

## Status:

Pendente

## Contexto

A **PulseWatch API** precisa expor uma superfície HTTP minimalista composta pelos endpoints `GET /api/status`, `GET /api/status/:id` (leitura de snapshots em memória de disponibilidade e latência) e `GET /health` (sondagem de saúde do próprio processo), além de suporte a preflight CORS (`OPTIONS`) para consumo por clientes web.

Os requisitos não funcionais definidos na especificação do projeto estabelecem:

- Latência `p95` inferior a 10 ms nas leituras de status.
- Pegada mínima de memória e zero dependências externas desnecessárias no núcleo de execução.
- Isolamento estrito entre o transporte HTTP, o motor assíncrono de monitoramento e a camada de persistência.

Foram avaliadas três alternativas para a camada de servidor HTTP:

1. **Módulo nativo `node:http`:** API de baixo nível embutida no runtime do Node.js.
2. **Micro-frameworks (Express / Fastify):** abstrações leves com roteamento e cadeia de middlewares.
3. **Frameworks opinativos completos (NestJS):** estrutura modular robusta com injeção de dependências e decorators.

Como a superfície da API possui apenas duas rotas de leitura sem parâmetros complexos de URL ou parsing de corpos de requisição, a adoção de um framework externo adicionaria overhead de inicialização, dependências transitivas e acoplamento estrutural sem ganho proporcional.

## Decisão

Adotar o módulo nativo **`node:http`** (`createServer`) para implementar o adaptador `HttpApiServer` da PulseWatch API, seguindo a filosofia _Small Core_ e superfícies mínimas de módulo.

O `HttpApiServer` atuará exclusivamente como adaptador de entrada da camada de infraestrutura, obedecendo às seguintes regras:

- **Roteamento explícito e restrito:** atender apenas `GET /api/status`, `GET /api/status/:id`, `GET /health` e `OPTIONS *`, respondendo com payloads JSON padronizados para `404 Not Found` e `405 Method Not Allowed`.

* **Injeção de contrato:** receber apenas uma instância compatível com `StatusRepository` para leitura dos snapshots, sem conhecer o motor `HealthMonitor` ou o sistema de arquivos.
* **Encerramento gracioso (_Graceful Shutdown_):** expor método de fechamento (`server.close()`) coordenado com os sinais `SIGINT` e `SIGTERM` do processo.
* **Gatilho de revisão:** esta decisão deverá ser reavaliada caso o escopo evolua para mais de 5 rotas, exija autenticação/autorização complexa por rota ou operações de escrita (`POST`/`PUT`/`DELETE`) com parsing de múltiplos formatos.

## Consequencias

### Positivas

- **Zero dependências de terceiros na camada HTTP:** elimina riscos de vulnerabilidades na cadeia de suprimentos (_supply chain_) e quebras por atualização de frameworks.
- **Desempenho previsível:** ausência de camadas intermediárias de middleware mantém o tempo de resposta `p95` bem abaixo da meta de 10 ms.
- **Controle total do protocolo:** manipulação direta de headers (`Content-Type`, `Cache-Control: no-store`, CORS) e códigos de status HTTP.

### Negativas e Trade-offs

- **Roteamento e tratamento de erros manuais:** exige funções utilitárias próprias para serializar respostas JSON, injetar headers CORS e capturar exceções não tratadas nos handlers.
- **Menor ergonomia para expansão futura:** se o projeto passar a exigir validação declarativa de payloads de entrada ou middlewares encadeados, será necessário escrever infraestrutura própria ou migrar para Fastify/Express.

## Conformidade

A conformidade com esta decisão será verificada por meio de três mecanismos:

1. **Auditoria de dependências (`package.json`):** o bloco `dependencies` não deve conter frameworks HTTP externos (`express`, `fastify`, `koa`, `@nestjs/core`).
2. **Testes automatizados de contrato HTTP (`node:test` + `fetch` nativo):**
   - Verificar que `GET /api/status` retorna status `200`, header `Content-Type: application/json` e corpo aprovado pelo _Type Guard_ `isStatusResponse`.
   - Verificar que `OPTIONS /api/status` retorna status `204` com headers CORS válidos.
   - Verificar que rotas desconhecidas retornam `404` e métodos inválidos (`POST /api/status`) retornam `405` em JSON estruturado (nunca HTML ou stack trace).
3. **Revisão de código (_Code Review_):** bloquear qualquer importação de `node:fs` ou lógica de agendamento dentro de `HttpApiServer`.

## notas

- **Referências técnicas:** _Node.js Design Patterns_ (Capítulo 1 — filosofia _small core_ e módulos focados; Capítulo 7 — baixo acoplamento e integração _Request/Reply_ sobre HTTP).

* **Artefatos relacionados:** `PRODUCT_VISION.md` (Visão de Produto), `API.md` (Especificação de Endpoints) e `RISK_MATRIX.md`.
