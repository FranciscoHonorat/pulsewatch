# Risk Matrix: PulseWatch API

Este documento mapeia os riscos técnicos, operacionais, de segurança e de modelagem de software da **PulseWatch API**, conectando cada ameaça às salvaguardas arquiteturais definidas nos pilares do projeto (*Node.js Design Patterns*, *Effective TypeScript* e *React and React Native*).

---

## 1. Escala de Avaliação

* **Probabilidade:** Baixa ($1$), Média ($2$), Alta ($3$)
* **Impacto:** Baixo ($1$), Médio ($2$), Alto ($3$), Crítico ($4$)
* **Severidade ($\text{Probabilidade} \times \text{Impacto}$):**
  * **1 a 2:** Baixo (Monitorar)
  * **3 a 4:** Moderado (Mitigar no design)
  * **6 a 8:** Alto (Mitigação obrigatória no MVP)
  * **9 a 12:** Crítico (Bloqueador de produção)

---

## 2. Matriz Consolidada de Riscos

| ID | Categoria | Risco Identificado | Prob. | Imp. | Sev. | Estratégia de Mitigação |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **R-01** | **Performance / Rede** | **Exaustão de Sockets e Falsos Timeouts:** Disparar checagens simultâneas para dezenas de APIs satura a rede local e atrasa o *Event Loop*, marcando serviços saudáveis como `down`. | 3 | 4 | **12 (Crítico)** | Implementar `TaskQueue` com limite estrito de concorrência ($K = 2$ tarefas simultâneas) e `AbortSignal.timeout()` por requisição. |
| **R-02** | **Tipagem / Runtime** | **Falha por *Type Erasure* na Fronteira:** Configurações inválidas em `targets.json` ou payloads malformados de APIs externas causarem exceções não tratadas (`TypeError`) em runtime. | 3 | 3 | **9 (Crítico)** | Tratar toda entrada externa como `unknown` e validar com *Custom Type Guards* (`isTargetConfig`, `isStatusResponse`) antes de promover ao domínio. Proibir `any` e `as`. |
| **R-03** | **Persistência / I/O** | **Corrupção de Arquivo de Snapshot:** Escritas concorrentes em `snapshots.json` via `fs/promises` truncarem ou corromperem o JSON durante reinicializações ou picos de checagem. | 2 | 4 | **8 (Alto)** | Serializar gravações em fila única e utilizar escrita atômica (gravar em arquivo temporário `.tmp` e executar `fs.rename`). |
| **R-04** | **Operação / Alertas** | **Fadiga de Alertas (*Alert Storm*):** Emissão repetida de eventos a cada ciclo de polling enquanto um serviço permanece fora do ar. | 3 | 2 | **6 (Alto)** | Emitir o evento `'statusChanged'` no `HealthMonitor` apenas quando `previousState !== currentState` entre estados finais (`up` $\leftrightarrow$ `down`). |
| **R-05** | **Frontend / Memória** | **Vazamento de Memória e *Race Condition* na UI:** Respostas lentas de polling chegarem fora de ordem ou tentarem atualizar estado após desmontagem do componente React. | 2 | 3 | **6 (Alto)** | Encapsular efeitos no `MonitorContainer` usando `AbortController` na função de *cleanup* do `useEffect` e gerenciar transições via `useReducer`. |
| **R-06** | **Assincronia Node.js** | **Comportamento Imprevisível (*Zalgo*):** Funções de repositório ou estratégia responderem de forma síncrona em cache e assíncrona em I/O, quebrando a ordem de execução. | 2 | 3 | **6 (Alto)** | Garantir que todas as assinaturas de `StatusRepository` e `HealthCheckStrategy` retornem `Promise` consistentemente (sempre assíncronas). |
| **R-07** | **Segurança / LGPD** | **Vazamento de Segredos ou PII:** Persistir ou expor na API tokens presentes em URLs monitoradas ou corpos de resposta de serviços terceiros. | 2 | 3 | **6 (Alto)** | Descartar o corpo bruto das respostas após a validação da *Strategy*, persistir apenas metadados (`state`, `latencyMs`, `reason`) e sanitizar *query strings* das URLs exibidas. |
| **R-08** | **Segurança / Rede** | **SSRF (*Server-Side Request Forgery*):** Configuração maliciosa de alvos apontando para endereços internos de infraestrutura (`127.0.0.1`, `169.254.169.254`). | 1 | 4 | **4 (Moderado)** | Restringir a origem de configuração a arquivo estático controlado pela equipe de engenharia e validar protocolo (`http:` / `https:`) no *Type Guard*. |
| **R-09** | **Disponibilidade** | **Bloqueio de *Event Loop* por JSON Gigante:** Uma API monitorada retornar um payload de dezenas de megabytes para a `JsonHealthStrategy`. | 2 | 2 | **4 (Moderado)** | Limitar o tamanho máximo de leitura do *stream* de resposta (ex.: máximo de $64\text{ KB}$) antes de executar `JSON.parse`. |
| **R-10** | **Arquitetura / UI** | **Acoplamento Web-Only:** Uso de APIs exclusivas do DOM (`window`, `div`, `localStorage`) dentro dos componentes de apresentação, inviabilizando reuso em React Native. | 2 | 2 | **4 (Moderado)** | Isolar efeitos de navegador no `MonitorContainer` e manter `ServiceList` e `ServiceCard` como componentes *stateless* puros orientados apenas a `props`. |

---

## 3. Plano de Contingência e Resposta a Incidentes

1. **Se o `FileSystemStatusRepository` falhar por permissão ou disco cheio:**  
   O `HealthMonitor` mantém o último estado válido em memória e registra erro estruturado em `stderr`, permitindo que `GET /api/status` continue operando em modo degradado sem interromper o processo.
2. **Se um alvo monitorado entrar em *flapping* (oscilação rápida `up`/`down` a cada segundo):**  
   Aumentar o intervalo de agendamento do alvo específico em `targets.json` e configurar *timeout* conservador para estabilizar as leituras.
3. **Se o cliente React receber um payload incompatível após atualização de versão:**  
   O *Type Guard* na fronteira do `MonitorContainer` rejeita o payload inválido sem quebrar a árvore de componentes, despachando uma ação explícita de erro de contrato para o `useReducer`.