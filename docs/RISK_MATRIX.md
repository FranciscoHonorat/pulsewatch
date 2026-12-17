# Risk Matrix: PulseWatch API

Este documento mapeia os riscos técnicos, operacionais, de segurança e de modelagem do motor da **PulseWatch API**, conectando cada ameaça às salvaguardas arquiteturais definidas nos pilares do projeto (_Node.js Design Patterns_ e _Effective TypeScript_).

> **Escopo:** esta matriz concentra-se no núcleo e na API Node.js (Fases 1 e 2). Riscos específicos de clientes Web e Mobile (como _race conditions_ de UI e acoplamento ao DOM) serão documentados quando a Fase 3 for iniciada.

---

## 1. Escala de Avaliação

- **Probabilidade:** Baixa ($1$), Média ($2$), Alta ($3$)
- **Impacto:** Baixo ($1$), Médio ($2$), Alto ($3$), Crítico ($4$)
- **Severidade ($\text{Probabilidade} \times \text{Impacto}$):**
  - **1 a 2:** Baixo (Monitorar)
  - **3 a 4:** Moderado (Mitigar no design)
  - **6 a 8:** Alto (Mitigação obrigatória no MVP)
  - **9 a 12:** Crítico (Bloqueador de produção)

---

## 2. Matriz Consolidada de Riscos

| ID       | Categoria               | Risco Identificado                                                                                                                                                                | Prob. | Imp. |       Sev.       | Estratégia de Mitigação                                                                                                                                                                                                                                                                                                                                 |
| :------- | :---------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---: | :--: | :--------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **R-01** | **Performance / Rede**  | **Exaustão de Sockets e Falsos Timeouts:** Disparar checagens simultâneas para dezenas de APIs satura a rede local e atrasa o _Event Loop_, marcando alvos saudáveis como `down`. |   3   |  4   | **12 (Crítico)** | Implementar `TaskQueue` com limite estrito de concorrência ($K = 2$ tarefas simultâneas) e `AbortSignal.timeout()` por requisição.                                                                                                                                                                                                                      |
| **R-02** | **Tipagem / Runtime**   | **Falha por _Type Erasure_ na Fronteira:** Configurações inválidas em `targets.json` ou payloads malformados de APIs externas causarem exceções (`TypeError`) em runtime.         |   3   |  3   | **9 (Crítico)**  | Tratar toda entrada externa como `unknown` e validar com _Custom Type Guards_ (`isTargetConfig`, `isStatusResponse`) antes de promover ao domínio. Proibir `any` e `as`.                                                                                                                                                                                |
| **R-03** | **Persistência / I/O**  | **Corrupção de Arquivo de Snapshot:** Escritas concorrentes em `snapshots.json` via `fs/promises` truncarem ou corromperem o JSON durante reinicializações ou picos de checagem.  |   2   |  4   |   **8 (Alto)**   | Serializar gravações em fila única e utilizar escrita atômica (gravar em arquivo temporário `.tmp` e executar `fs.rename`). Leituras HTTP servem diretamente do estado em memória.                                                                                                                                                                      |
| **R-04** | **Operação / Alertas**  | **Fadiga de Alertas (_Alert Storm_) e _Flapping_:** Emissão repetida de eventos a cada ciclo de polling ou oscilações momentâneas de rede gerando alertas falsos.                 |   3   |  2   |   **6 (Alto)**   | Emitir `'statusChanged'` apenas quando `previousState !== currentState` entre estados finais (`up` $\leftrightarrow$ `down`) e aplicar contador de falhas consecutivas (ex.: exigir 2 ou 3 falhas seguidas antes de transitar para `down`).                                                                                                             |
| **R-05** | **Assincronia Node.js** | **Comportamento Imprevisível (_Zalgo_):** Funções de repositório ou estratégia responderem de forma síncrona em cache e assíncrona em I/O, quebrando a ordem de execução.         |   2   |  3   |   **6 (Alto)**   | Garantir que todas as assinaturas de armazenamento e sondagem retornem `Promise` consistentemente (sempre assíncronas).                                                                                                                                                                                                                                 |
| **R-06** | **Segurança / LGPD**    | **Vazamento de Segredos ou PII:** Persistir ou expor na API tokens presentes em URLs monitoradas ou corpos de resposta de serviços terceiros.                                     |   2   |  3   |   **6 (Alto)**   | Descartar o corpo bruto das respostas após a validação da estratégia, persistir apenas metadados (`state`, `latencyMs`, `reason`) e sanitizar _query strings_ das URLs exibidas.                                                                                                                                                                        |
| **R-07** | **Segurança / Rede**    | **SSRF (_Server-Side Request Forgery_):** Configuração maliciosa de alvos apontando para endereços internos de infraestrutura (`127.0.0.1`, `169.254.169.254`, rede privada).     |   1   |  4   | **4 (Moderado)** | No MVP, restringir a configuração a `targets.json` estático controlado pela engenharia e validar protocolo (`http:` / `https:`). Caso alvos passem a vir de entrada externa no futuro, bloquear faixas privadas (`127.0.0.0/8`, `169.254.0.0/16`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` e loopback/link-local IPv6) **após a resolução DNS**. |
| **R-08** | **Disponibilidade**     | **Bloqueio de _Event Loop_ por JSON Gigante:** Uma API monitorada retornar um payload de dezenas de megabytes para a estratégia JSON.                                             |   2   |  2   | **4 (Moderado)** | Limitar o tamanho máximo de leitura do _stream_ de resposta (máximo de $64\text{ KB}$) antes de executar `JSON.parse`.                                                                                                                                                                                                                                  |

---

## 3. Plano de Contingência e Resposta a Incidentes

1. **Se a persistência em disco falhar por permissão ou disco cheio:**
   O processo mantém o último estado válido em memória e registra erro estruturado em `stderr`, permitindo que `GET /api/status` e `GET /api/status/:id` continuem operando em modo degradado sem interromper o serviço.
2. **Se um alvo monitorado entrar em _flapping_ (oscilação rápida `up`/`down`):**
   Ajustar o limiar de **falhas consecutivas** (`failureThreshold`, ex.: 2 ou 3 falhas seguidas) antes de efetivar a transição para `down`. Isso absorve falhas transitórias sem aumentar o intervalo de sondagem nem comprometer a meta de MTTD $< 60\text{ segundos}$.
