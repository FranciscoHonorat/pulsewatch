# API Specification: PulseWatch API

**Versão:** `1.0.0`
**Base URL:** `http://localhost:3333`
**Content-Type:** `application/json; charset=utf-8`

A **PulseWatch API** expõe uma superfície HTTP minimalista construída sobre o módulo nativo `node:http`. Para sustentar a latência de leitura $p_{95} < 10\text{ ms}$, os endpoints de consulta leem _snapshots_ consolidados diretamente **da memória**, sem disparar verificações síncronas nem ler `snapshots.json` do disco a cada requisição. O disco é utilizado apenas para persistência assíncrona atômica e recuperação de estado no _startup_.

---

## 1. Visão Geral dos Endpoints

| Método    | Rota              | Descrição                                                                                            | Latência Alvo ($p_{95}$) |
| :-------- | :---------------- | :--------------------------------------------------------------------------------------------------- | :----------------------- |
| `GET`     | `/api/status`     | Retorna a lista completa de serviços monitorados e seus respectivos estados consolidados em memória. | $< 10\text{ ms}$         |
| `GET`     | `/api/status/:id` | Retorna o _snapshot_ detalhado de um serviço específico pelo seu identificador único.                | $< 10\text{ ms}$         |
| `GET`     | `/health`         | Verifica a saúde do próprio processo da PulseWatch API (uptime, memória e tamanho da fila).          | $< 5\text{ ms}$          |
| `OPTIONS` | `/*`              | Responde a requisições _preflight_ de CORS para clientes Web.                                        | $< 2\text{ ms}$          |

---

## 2. Contratos de Dados (Schemas)

### 2.1. `CheckStatus` (_Discriminated Union_)

O campo `status` utiliza a propriedade discriminante `state` para garantir que nenhum cliente receba estados impossíveis ou combinações ambíguas de booleanos. Sondagens em andamento não sobrescrevem o último estado consolidado — enquanto uma nova checagem ocorre em segundo plano (ou enquanto falhas isoladas ainda não atingiram o `failureThreshold`), o cliente continua vendo o último resultado confiável (`up` ou `down`). O contador `consecutiveFailures` é mantido apenas no estado interno do motor/store e não é exposto no JSON público.

- **Estado `idle`** (Aguardando primeira execução):

  ```json
  {
    "state": "idle"
  }
  ```

- **Estado `up`** (Serviço saudável e validado pela _Strategy_ configurada):

  ```json
  {
    "state": "up",
    "latencyMs": 142,
    "checkedAt": "2026-12-06T15:30:01.142Z"
  }
  ```

- **Estado `down`** (Falha de rede, _timeout_, status HTTP inválido ou erro de schema JSON após atingir o limiar de falhas consecutivas):

  ```json
  {
    "state": "down",
    "reason": "HTTP_503_SERVICE_UNAVAILABLE",
    "checkedAt": "2026-12-06T15:30:05.000Z"
  }
  ```

### 2.2. `ServiceSnapshot`

Objeto raiz de cada item retornado pela API:

| Campo      | Tipo                             | Obrigatório | Descrição                                                            |
| :--------- | :------------------------------- | :---------- | :------------------------------------------------------------------- |
| `id`       | `string`                         | Sim         | Identificador único e imutável do alvo (slug).                       |
| `name`     | `string`                         | Sim         | Nome legível do serviço para exibição em painéis.                    |
| `url`      | `string`                         | Sim         | Endpoint alvo monitorado (sanitizado, sem _query tokens_ sensíveis). |
| `strategy` | `"http-status" \| "json-health"` | Sim         | Estratégia de validação aplicada ao alvo.                            |
| `status`   | `CheckStatus`                    | Sim         | União discriminada representando o último estado consolidado.        |

---

## 3. Especificação Detalhada das Rotas

### 3.1. `GET /api/status`

Retorna o estado consolidado em memória de todos os alvos configurados.

- **Headers de Resposta:**
  - `Content-Type: application/json; charset=utf-8`
  - `Access-Control-Allow-Origin: *` (ou origem configurada)
  - `Cache-Control: no-store`

- **Resposta `200 OK`:**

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
          "state": "idle"
        }
      }
    ]
  }
  ```

---

### 3.2. `GET /api/status/:id`

Consulta o _snapshot_ individual de um alvo a partir do cache em memória.

- **Parâmetros de Rota:**
  - `id` (`string`): Identificador do alvo (ex.: `auth-service`).

- **Resposta `200 OK`:** Retorna um único objeto `ServiceSnapshot`.
- **Resposta `404 Not Found`:**

  ```json
  {
    "error": "TARGET_NOT_FOUND",
    "message": "Nenhum serviço monitorado foi encontrado com o id informado."
  }
  ```

---

### 3.3. `GET /health`

Endpoint de diagnóstico interno da própria PulseWatch API (_self-health_).

- **Resposta `200 OK`:**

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

| Código HTTP                 | Código Interno (`error`)               | Cenário                                                                 |
| :-------------------------- | :------------------------------------- | :---------------------------------------------------------------------- |
| `404 Not Found`             | `ROUTE_NOT_FOUND` / `TARGET_NOT_FOUND` | Rota inexistente ou ID de serviço não cadastrado.                       |
| `405 Method Not Allowed`    | `METHOD_NOT_ALLOWED`                   | Tentativa de executar `POST`, `PUT` ou `DELETE` na API somente-leitura. |
| `500 Internal Server Error` | `REPOSITORY_READ_FAILURE`              | Falha inesperada ao ler o _snapshot_ no adaptador de armazenamento.     |

---

## 5. Evento Interno de Transição (`EventEmitter`)

No MVP, o motor de monitoramento utiliza um `EventEmitter` nativo de forma minimalista — sem introduzir abstrações de barramento interno — com o objetivo imediato de alimentar um _listener_ de log estruturado em `stdout`/`stderr` e permitir acoplamento futuro caso surja um segundo consumidor real:

- **Evento:** `'statusChanged'`
- **Gatilho:** Emitido **exclusivamente** quando há transição efetiva entre estados estáveis (`up` $\rightarrow$ `down` ou `down` $\rightarrow$ `up`). A primeira coleta saindo de `idle` não gera alerta de transição.
- **Payload mínimo:**

  ```ts
  interface StatusChangedEvent {
    readonly targetId: string;
    readonly targetName: string;
    readonly previousState: "up" | "down";
    readonly currentStatus: Extract<CheckStatus, { state: "up" | "down" }>;
  }
  ```
