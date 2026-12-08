# Engineering & Product Roadmap: PulseWatch

Este roadmap organiza a evolução do **PulseWatch** (monitor sintético e de telemetria para estações de recarga de veículos elétricos — *EV Charge Points / OCPP*) desde o núcleo puro em Node.js + TypeScript até uma arquitetura distribuída pronta para produção, conectando a prática deliberada dos livros base à stack alvo mapeada no dossiê técnico.

---

## Princípios de Execução

* **Monólito Modular com Camadas Fechadas e Abertas:** Evolução incremental sem acoplamento acidental, validada continuamente por testes de arquitetura (`dependency-cruiser`).
* **Quality-First (6 Dimensões de Testes):** Nenhuma funcionalidade avança sem cobertura combinada de **BDD**, **TDD**, **Invariantes (`fast-check`)**, **Arquitetura**, **Sinkhole de Rede** e **E2E**.
* **Padronização Estrita:** Código-fonte, testes, contratos de API e commits (`Conventional Commits`) 100% em inglês.

---

## Fase 1: Núcleo Puro e Camada Aberta (*Domain & Shared Kernel*) — **Em Andamento**

**Objetivo:** Construir o coração de regras de negócio com zero dependências externas e validar propriedades matemáticas invioláveis.

* [] **Setup & Governança DevOps Base:** Configuração de TypeScript estrito (`NodeNext`), ESLint (ESM Flat Config), Vitest, `dependency-cruiser`, Husky e pipeline inicial CI/CD.
* [] **Ciclo TDD 1 — Estados Operacionais (`ChargePointStatus`):** *Discriminated Union* (`uninitialized | probing | online | offline`) com checagem exaustiva via `never`.
* [] **Ciclo TDD 2 — Transições Idempotentes (`state-transition.ts`):** Regra pura que detecta viradas reais (`online` $\leftrightarrow$ `offline`), ignorando *heartbeats* duplicados ou fora de ordem.
* [] **Ciclo TDD 3 — Invariantes de Entidade (`ChargePointTarget`):** *Factory* de domínio com `Object.freeze`, validação de protocolo HTTP/HTTPS e limites de *timeout*.
* [] **Camada Aberta (`src/shared`):**
  * [] *Type Guards* de fronteira (`unknown` $\rightarrow$ tipo seguro) para proteção contra *Type Erasure*.
  * [] `TaskQueue` assíncrona com limite estrito de concorrência ($K$ tarefas simultâneas) e prevenção contra *Zalgo*.

**Critério de Conclusão (Quality Gate):**
* $100\%$ de isolamento da pasta `domain/` comprovado pelo `dependency-cruiser`.
* Cobertura de testes unitários e de invariantes $\ge 95\%$ no núcleo.

---

## Fase 2: Orquestração Assíncrona e Adaptadores Nativos (*Application, Infrastructure & Presentation*)

**Objetivo:** Conectar o domínio ao mundo exterior aplicando a filosofia *Small Core* do Node.js, padrões GoF (*Strategy*, *Observer*, *Factory*) e resiliência contra falhas de rede.

* [ ] **Camada `Application` (Casos de Uso e Portas):**
  * [ ] Portas estreitas (`ProbeStrategyPort`, `StatusRepositoryPort`) guiadas por ISP e tipagem estrutural (*Duck Typing*).
  * [ ] `RunProbeCycleUseCase`: orquestra a `TaskQueue`, executa sondagens e emite o evento `'statusChanged'` via `EventEmitter` apenas em transições efetivas.
  * [ ] `GetSnapshotsUseCase`: leitura rápida e imutável do estado consolidado.
* [ ] **Camada `Infrastructure` (Adaptadores de Saída):**
  * [ ] `HttpStatusStrategy` e `JsonHealthStrategy` (validação de *heartbeat* OCPP/JSON com limite de *stream* de $64\text{ KB}$ e `AbortSignal.timeout()`).
  * [ ] `InMemoryStatusRepository` e `FileSystemStatusRepository` (escrita atômica via `.tmp` + `fs.rename`).
* [ ] **Camada `Presentation` & `Bootstrap`:**
  * [ ] Servidor HTTP nativo (`node:http`) expondo `GET /api/status`, `GET /api/status/:id` e `GET /health` com CORS e *Graceful Shutdown* (`SIGINT`/`SIGTERM`).
* [ ] **Testes de Resiliência:**
  * [ ] **Sinkhole Tests:** Simulação de carregadores com conexão 4G travada (socket TCP aberto que nunca responde), garantindo liberação de slots e zero vazamento de timers.
  * [ ] **E2E Tests:** Testes ponta a ponta sobre sockets TCP reais.

**Critério de Conclusão (Quality Gate):**
* Latência $p_{95} < 10\text{ ms}$ em `GET /api/status`.
* Zero vazamento de *handles* abertos após execução dos testes de *Sinkhole* e *E2E*.

---

## Fase 3: Clientes Multiplataforma (*React Web + React Native / Expo*)

**Objetivo:** Construir a camada de visualização compartilhando lógica de domínio e componentes de apresentação puros entre painel operacional web e aplicativo mobile.

* [ ] **Arquitetura de Componentes (*Container vs. Stateless*):**
  * [ ] `MonitorContainer`: gerenciamento de estado via `useReducer`, *polling* controlado com `AbortController` no *cleanup* do `useEffect` e validação de payload na fronteira de rede.
  * [ ] `ChargePointList` e `ChargePointCard`: componentes 100% puros (*Stateless*) orientados exclusivamente a `props`.
* [ ] **Painel Web (React + TypeScript):**
  * [ ] Dashboard operacional exibindo status em tempo real, latência (ms), último *heartbeat* e motivo de desconexão.
  * [ ] Suporte a temas *White-Label* (tokens visuais desacoplados).
* [ ] **Aplicativo Mobile de Campo (React Native + Expo):**
  * [ ] Reaproveitamento dos contratos de domínio, *Type Guards* e máquina de estados para técnicos de manutenção em campo.

**Critério de Conclusão (Quality Gate):**
* Zero chamadas de rede (`fetch`) ou efeitos colaterais dentro dos componentes visuais puros.
* Zero erros de renderização diante de payloads malformados da API.

---

## Fase 4: Evolução de Stack e Escala Distribuída (*NestJS, Bancos de Dados, Mensageria & Cloud Native*)

**Objetivo:** Evoluir o monólito modular para a arquitetura corporativa completa mapeada no dossiê técnico, preservando as regras de domínio intactas.

* [ ] **Persistência Poliglota & Cache:**
  * [ ] **PostgreSQL:** Implementação de `PostgresStatusRepository` para histórico transacional de estações, conectores e auditoria de transições.
  * [ ] **Redis:** Cache distribuído de leitura rápida para `GET /api/status` e controle de *locks* distribuídos entre réplicas.
  * [ ] **MongoDB:** Armazenamento de logs brutos de telemetria e payloads JSON variáveis de diferentes fabricantes de carregadores.
* [ ] **Desacoplamento por Mensageria (Padrão *Workers / CQRS*):**
  * [ ] Separação entre gateway de ingestão (`ocpp.*`) e *workers* de processamento (`station-write.tasks`).
  * [ ] Adaptadores de publicação/consumo de eventos para **RabbitMQ** e **GCP Pub/Sub** substituindo o `EventEmitter` local em ambiente distribuído.
* [ ] **Migração Estruturada para NestJS:**
  * [ ] Encapsular os casos de uso e o domínio puro em módulos NestJS, aproveitando injeção de dependência nativa sem reescrever regras de negócio.
* [ ] **Containers, Orquestração e Entrega Contínua (DevOps):**
  * [ ] `Dockerfile` *multi-stage* enxuto com usuário não-root e *healthchecks* nativos.
  * [ ] Manifestos **Kubernetes** (`Deployment`, `Service`, `Ingress` com TLS automatizado via `cert-manager`, `HPA` e *probes* de *Liveness/Readiness*).
  * [ ] Pipeline CD completo no **GitHub Actions** com varredura de vulnerabilidades, ambientes de *preview* e deploy automatizado.

---

## Resumo de Marcos (Milestones)

| Milestone | Entregável Principal | Foco Arquitetural |
| :--- | :--- | :--- |
| **M1 — Pure Core** | Camadas `Domain` e `Shared` 100% testadas | *Discriminated Unions*, `never`, `fast-check`, *Architecture Tests* |
| **M2 — Native Engine** | API HTTP nativa + `TaskQueue` + Repositório em Disco | *Reactor Pattern*, *Strategy*, *Observer*, *Sinkhole Tests* |
| **M3 — Cross-Platform UI** | Dashboard React + App React Native / Expo | *Container/Stateless*, `useReducer`, `AbortController` |
| **M4 — Production Scale** | NestJS + PG/Redis/Mongo + RabbitMQ/PubSub + K8s | *CQRS*, Mensageria Assíncrona, *Cloud Native CI/CD* |