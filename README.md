# PulseWatch

Serviço minimalista e extensível de monitoramento sintético de APIs construído em **Node.js** e **TypeScript**, focado em concorrência controlada, contratos de estado estritamente previsíveis e simplicidade alinhada à filosofia _Small Core_.

> **Status do projeto:** Em desenvolvimento ativo (**Fase 1 — Núcleo Puro**). A base de engenharia, as regras arquiteturais enxutas, os contratos da API, a matriz de riscos e o módulo de estado ([`src/status.ts`](src/status.ts)) já estão implementados; o motor assíncrono, a persistência e o servidor HTTP seguem o [Roadmap de Engenharia](project_engineering_roadmap_pulsewatch.md).

---

## Visão Geral

Soluções improvisadas de _health-check_ costumam disparar requisições simultâneas sem controle (saturando _sockets_ e degradando o _Event Loop_) e retornar estados ambíguos para os clientes. O **PulseWatch** resolve esses problemas aplicando:

- **Estados mutuamente exclusivos (_Discriminated Unions_):** cada serviço monitorado encontra-se em um único estado consolidado (`idle`, `up` ou `down`), preservando o último resultado conhecido enquanto novas sondagens ocorrem em segundo plano.
- **Concorrência controlada:** fila assíncrona (`TaskQueue`) com limite estrito de execuções simultâneas e `AbortSignal.timeout()` por requisição para evitar falsos _timeouts_ por contenção local.
- **Leituras rápidas por _snapshot_ em memória:** `GET /api/status` e `GET /api/status/:id` servem o último estado consolidado diretamente da memória (meta de latência p95 < 10 ms), usando o disco apenas para persistência assíncrona atômica e recuperação no _startup_.
- **Alertas sem ruído e anti-_flapping_:** contador interno de falhas consecutivas (`consecutiveFailures`, mantido no estado interno do monitor/store sem poluir o JSON público) para aplicar o `failureThreshold` antes de transitar para `down` (preservando o MTTD < 60 s), e emissão mínima de `'statusChanged'` via `EventEmitter` apenas em transições reais (`up` ↔ `down`) para log estruturado em `stdout`/`stderr`.
- **Filosofia _Small Core_:** uso de APIs nativas do Node.js (`node:http`, `node:test`, execução nativa de TypeScript) com módulos pequenos e composição explícita de funções.

---

## Arquitetura

O projeto adota uma estrutura plana de **módulos pequenos e coesos** (_Small Modules_), sem camadas intermediárias de passagem, priorizando clareza de fluxo e isolamento da lógica pura:

```text
pulsewatch/
├── docs/                            # Visão de produto, especificação da API, ADRs e matriz de riscos
├── src/
│   ├── status.ts                    # Tipos de estado (CheckStatus) e fábricas puras [implementado]
│   ├── queue.ts                     # Fila assíncrona com limite de concorrência (planejado)
│   ├── prober.ts                    # Sondagem HTTP/JSON com AbortSignal e limite de 64 KB (planejado)
│   ├── store.ts                     # Snapshot em memória + escrita atômica .tmp/rename (planejado)
│   ├── server.ts                    # Servidor HTTP nativo com node:http (planejado)
│   └── index.ts                     # Composição e inicialização do processo (planejado)
└── tests/
    ├── unit/
    │   └── status.test.ts           # Testes unitários do módulo de estado [implementado]
    ├── integration/                 # Testes de integração HTTP e persistência
    └── sinkhole/                    # Testes de resiliência de rede (conexões travadas)
```

### Regras de Fronteira (`dependency-cruiser`)

Verificadas automaticamente por `npm run arch` ([`.dependency-cruiser.cjs`](.dependency-cruiser.cjs)):

1. **Sem dependências circulares** em toda a base `src/`.
2. **Módulos puros sem I/O:** módulos de núcleo puro (`src/status.ts`, `src/queue.ts`, `src/type-guards.ts` e qualquer futuro `src/domain/`) não podem importar módulos de I/O do Node (`fs`, `http`, `https`, `net`, `dgram`, `child_process`) nem adaptadores de rede/persistência (`server.ts`, `store.ts`, `prober.ts`, `index.ts`).

### Salvaguardas de Engenharia

Principais decisões de resiliência detalhadas na [Matriz de Riscos](docs/RISK_MATRIX.md):

- **Prevenção de _Zalgo_:** contratos de sondagem e armazenamento sempre retornam `Promise` consistentemente.
- **Proteção do _Event Loop_:** leitura limitada a **64 KB** por resposta antes de `JSON.parse`, evitando travamentos por payloads gigantes.
- **Persistência atômica e degradação graciosa:** gravações serializadas via `.tmp` + `fs.rename`; se o disco falhar, a API continua servindo o último estado válido em memória e registra erro em `stderr`.
- **Segurança na fronteira:** entradas externas tratadas como `unknown` e validadas com _Type Guards_; alvos restritos a `targets.json` estático (`http:`/`https:`) no MVP, com requisito de bloqueio de faixas de IP privadas após resolução DNS caso a configuração passe a ser externa.

---

## Superfície da API (Especificação)

A especificação completa dos contratos, payloads e códigos de erro está documentada em [docs/API.md](docs/API.md).

| Método    | Rota              | Descrição                                                                        | Latência alvo (p95) |
| :-------- | :---------------- | :------------------------------------------------------------------------------- | :------------------ |
| `GET`     | `/api/status`     | Lista todos os serviços monitorados e seus respectivos `CheckStatus` em memória. | < 10 ms             |
| `GET`     | `/api/status/:id` | Retorna o _snapshot_ consolidado de um serviço específico.                       | < 10 ms             |
| `GET`     | `/health`         | Diagnóstico interno do processo (uptime, memória e métricas da fila).            | < 5 ms              |
| `OPTIONS` | `/*`              | Resposta _preflight_ de CORS para consumo por clientes Web.                      | < 2 ms              |

### Contrato `CheckStatus`

```ts
export type CheckStatus =
  | { readonly state: "idle" }
  | { readonly state: "up"; readonly latencyMs: number; readonly checkedAt: string }
  | { readonly state: "down"; readonly reason: string; readonly checkedAt: string };
```

---

## Pré-requisitos

- **Node.js** `>= 22.18` (recomendado **Node.js 24+**, com suporte nativo à execução de TypeScript e `node:test`)
- **npm** `>= 10`

---

## Como Começar

```bash
# Clonar o repositório
git clone <url-do-repositorio>
cd pulsewatch

# Instalar dependências de desenvolvimento e configurar os hooks do Husky
npm install

# Executar a suíte de testes
npm test
```

---

## Scripts Disponíveis

| Comando                 | Descrição                                                                 |
| :---------------------- | :------------------------------------------------------------------------ |
| `npm test`              | Executa a suíte de testes usando o runner nativo `node --test`.           |
| `npm run test:coverage` | Executa os testes com coleta de cobertura experimental nativa do Node.js. |
| `npm run typecheck`     | Valida tipos em modo estrito com TypeScript (`tsc --noEmit`).             |
| `npm run lint`          | Executa ESLint (TypeScript/JavaScript, JSON e Markdown).                  |
| `npm run format`        | Formata os arquivos do projeto com Prettier.                              |
| `npm run format:check`  | Verifica a aderência à formatação do Prettier sem modificar arquivos.     |
| `npm run arch`          | Valida ausência de ciclos e isolamento de I/O com `dependency-cruiser`.   |

---

## Qualidade e Convenções de Commit

O repositório utiliza **Husky** para garantir os _quality gates_ localmente:

- **`pre-commit`:** executa `npm run lint`, `npm run typecheck` e `npm run arch`.
- **`pre-push`:** executa `npm test`.
- **`commit-msg`:** valida o padrão **Conventional Commits** no formato `<type>(<optional-scope>): <description>`.

Tipos aceitos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

Exemplo:

```text
feat(status): add exhaustive check status union
```

---

## Roadmap

A evolução planejada do projeto está documentada em [project_engineering_roadmap_pulsewatch.md](project_engineering_roadmap_pulsewatch.md):

1. **Fase 1 — Pure Core (_Em andamento_):** núcleo de domínio puro (`src/status.ts`), invariantes, _type guards_ de fronteira e `TaskQueue` com concorrência controlada.
2. **Fase 2 — Native Engine:** sondagem HTTP/JSON, persistência atômica em disco, servidor `node:http` com _graceful shutdown_ e testes _Sinkhole_ / integração.
3. **Fase 3 — Cross-Platform UI:** painel Web (React) e aplicativo mobile (React Native / Expo) compartilhando contratos e componentes _stateless_.
4. **Fase 4 — Production Scale:** evolução de persistência, mensageria e operação em escala conforme o roadmap de engenharia.

---

## Documentação

- [Visão de Produto](docs/PRODUCT_VISION.md) — problema, impacto, métricas de sucesso e _user stories_.
- [Especificação da API](docs/API.md) — rotas, contratos `CheckStatus` / `ServiceSnapshot`, leitura em memória, erros e evento `statusChanged`.
- [ADR 001 — Camada HTTP Nativa](docs/adr/001-architecture.md) — decisão arquitetural pelo uso de `node:http`.
- [Matriz de Riscos](docs/RISK_MATRIX.md) — riscos do motor Node.js, salvaguardas e plano de contingência.
- [Roadmap de Engenharia](project_engineering_roadmap_pulsewatch.md) — marcos e critérios de conclusão por fase.

---

## Licença

Este projeto está licenciado sob a licença **ISC**. Consulte o arquivo [package.json](package.json) para mais detalhes.
