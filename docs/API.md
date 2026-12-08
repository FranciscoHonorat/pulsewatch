# API Specification: PulseWatch API

**Versão:** `1.0.0`  
**Base URL:** `http://localhost:3333`  
**Content-Type:** `application/json; charset=utf-8`

A **PulseWatch API** expõe uma superfície HTTP minimalista construída sobre o módulo nativo `node:http`, garantindo latência de leitura $p_{95} < 10\text{ ms}$ ao servir *snapshots* pré-processados pelo motor assíncrono, sem disparar verificações síncronas sob demanda.

---

## 1. Visão Geral dos Endpoints

| Método | Rota | Descrição | Latência Alvo ($p_{95}$) |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/status` | Retorna a lista completa de serviços monitorados e seus respectivos estados mutuamente exclusivos. | $< 10\text{ ms}$ |
| `GET` | `/api/status/:id` | Retorna o *snapshot* detalhado de um serviço específico pelo seu identificador único. | $< 10\text{ ms}$ |
| `GET` | `/health` | Verifica a saúde do próprio processo da PulseWatch API (uptime, memória e tamanho da fila). | $< 5\text{ ms}$ |
| `OPTIONS` | `/*` | Responde a requisições *preflight* de CORS para clientes Web (React). | $< 2\text{ ms}$ |

---

## 2. Contratos de Dados (Schemas)

### 2.1. `CheckStatus` (*Discriminated Union*)
O campo `status` utiliza a propriedade discriminante `state` para garantir que nenhum cliente receba estados impossíveis ou combinações ambíguas de booleanos:

* **Estado `idle`** (Aguardando primeira execução):
  ```json
  {
    "state": "idle"
  }
  ```
* **Estado `checking`** (Sondagem em andamento na `TaskQueue`):
  ```json
  {
    "state": "checking",
    "startedAt": "2026-12-06T15:30:00.000Z"
  }
  ```
* **Estado `up`** (Serviço saudável e validado pela *Strategy* configurada):
  ```json
  {
    "state": "up",
    "latencyMs": 142,
    "checkedAt": "2026-12-06T15:30:01.142Z"
  }
  ```
* **Estado `down`** (Falha de rede, *timeout*, status HTTP inválido ou erro de schema JSON):
  ```json
  {
    "state": "down",
    "reason": "HTTP_503_SERVICE_UNAVAILABLE",
    "checkedAt": "2026-12-06T15:30:05.000Z"
  }
  ```

### 2.2. `ServiceSnapshot`
Objeto raiz de cada item retornado pela API:

| Campo | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `id` | `string` | Sim | Identificador único e imutável do alvo (slug). |
| `name` | `string` | Sim | Nome legível do serviço para exibição em painéis. |
| `url` | `string` | Sim | Endpoint alvo monitorado (sanitizado, sem *query tokens* sensíveis). |
| `strategy` | `"http-status" \| "json-health"` | Sim | Estratégia de validação aplicada ao alvo. |
| `status` | `CheckStatus` | Sim | União discriminada representando o estado atual exclusivo. |

---

## 3. Especificação Detalhada das Rotas

### 3.1. `GET /api/status`
Retorna o estado consolidado de todos os alvos configurados.

* **Headers de Resposta:**
  * `Content-Type: application/json; charset=utf-8`
  * `Access-Control-Allow-Origin: *` (ou origem configurada)
  * `Cache-Control: no-store`

* **Resposta `200 OK`:**
  ```json
  {
    "timestamp": "2026-12-06T15:30:10.000Z",
    "total": 3,
    "services": [
      {
        "id": "auth-service",
        "name": "Serviço de Autenticação",
        "url": "https://auth.exemplo.com/health",
        "strategy": "json-health",
        "status": {
          "state": "up",
          "latencyMs": 84,
          "checkedAt": "2026-12-06T15:30:08.084Z"
        }
      },
      {
        "id": "payments-gateway",
        "name": "Gateway de Pagamentos",
        "url": "https://pagamentos.exemplo.com/ping",
        "strategy": "http-status",
        "status": {
          "state": "down",
          "reason": "TIMEOUT_EXCEEDED_5000MS",
          "checkedAt": "2026-12-06T15:30:09.500Z"
        }
      },
      {
        "id": "notifications-worker",
        "name": "Worker de Notificações",
        "url": "https://notify.exemplo.com/status",
        "strategy": "json-health",
        "status": {
          "state": "checking",
          "startedAt": "2026-12-06T15:30:09.900Z"
        }
      }
    ]
  }
  ```

---

### 3.2. `GET /api/status/:id`
Consulta o *snapshot* individual de um alvo.

* **Parâmetros de Rota:**
  * `id` (`string`): Identificador do alvo (ex.: `auth-service`).

* **Resposta `200 OK`:** Retorna um único objeto `ServiceSnapshot`.
* **Resposta `404 Not Found`:**
  ```json
  {
    "error": "TARGET_NOT_FOUND",
    "message": "Nenhum serviço monitorado foi encontrado com o id informado."
  }
  ```

---

### 3.3. `GET /health`
Endpoint de diagnóstico interno da própria PulseWatch API (*self-health*).

* **Resposta `200 OK`:**
  ```json
  {
    "status": "ok",
    "uptimeSeconds": 3642,
    "queue": {
      "concurrencyLimit": 2,
      "activeTasks": 1,
      "pendingTasks": 4
    }
  }
  ```

---

## 4. Tratamento Padronizado de Erros HTTP

Todas as respostas de erro seguem um envelope único e previsível:

| Código HTTP | Código Interno (`error`) | Cenário |
| :--- | :--- | :--- |
| `404 Not Found` | `ROUTE_NOT_FOUND` / `TARGET_NOT_FOUND` | Rota inexistente ou ID de serviço não cadastrado. |
| `405 Method Not Allowed` | `METHOD_NOT_ALLOWED` | Tentativa de executar `POST`, `PUT` ou `DELETE` na API somente-leitura. |
| `500 Internal Server Error` | `REPOSITORY_READ_FAILURE` | Falha inesperada ao ler o *snapshot* no adaptador de persistência. |

---

## 5. Contrato de Eventos Internos (*Observer Pattern*)

Embora não seja uma rota HTTP, o núcleo `HealthMonitor` (que estende `EventEmitter`) expõe o seguinte contrato de eventos para acoplamento de adaptadores externos (logs, webhooks, alertas):

* **Evento:** `'statusChanged'`
* **Gatilho:** Emitido **exclusivamente** quando há transição efetiva entre estados estáveis (`up` $\rightarrow$ `down` ou `down` $\rightarrow$ `up`). Transições envolvendo `idle` ou `checking` não disparam este evento.
* **Payload do Evento:**
  ```ts
  interface StatusChangedEvent {
    readonly targetId: string;
    readonly targetName: string;
    readonly previousState: 'up' | 'down';
    readonly currentStatus: Extract<CheckStatus, { state: 'up' | 'down' }>;
  }
  ```