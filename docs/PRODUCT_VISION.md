# Product Vision: PulseWatch API

> **Visão do Produto:**  
> Para desenvolvedores e equipes enxutas de engenharia que precisam acompanhar a disponibilidade e a latência de APIs críticas sem a sobrecarga operacional de plataformas pesadas de observabilidade, a **PulseWatch API** é um serviço minimalista e extensível de monitoramento sintético que executa checagens assíncronas com concorrência controlada e expõe o estado dos serviços por meio de contratos estritamente previsíveis. Diferente de _health-checks_ improvisados que saturam a rede ou retornam estados ambíguos, ela garante isolamento de falhas, notificação orientada a transições reais de estado e consumo seguro por clientes web e mobile.

---

## 1. The Problem

### Quem sofre hoje e como?

- **Squads internos de engenharia (backend/fullstack):** dependem de scripts improvisados (_cron jobs_ com `curl` ou chamadas paralelas sem controle) para verificar dependências externas e acabam descobrindo falhas de forma reativa.
- **Operação e suporte técnico:** não possuem uma visão única e confiável da saúde das integrações, precisando acionar desenvolvedores para checar logs manuais a cada chamado de cliente.
- **Cliente final:** enfrenta lentidão ou erros silenciosos em fluxos críticos quando uma API parceira degrada antes que a equipe técnica perceba.

### Qual o sintoma mensurável?

- **Falsos negativos por saturação local:** disparos simultâneos irrestritos esgotam _sockets_ e degradam o _Event Loop_, gerando _timeouts_ artificiais de $3.000$ a $5.000\text{ ms}$ mesmo quando o alvo está saudável.
- **Ambiguidade de estado nos clientes:** respostas sem contrato rígido permitem estados inconsistentes (ex.: `isLoading: true` simultâneo a `error: "timeout"`), causando falhas de renderização em painéis.
- **Tempo Médio de Detecção (MTTD) elevado:** entre $15$ e $30\text{ minutos}$ para identificar indisponibilidade de dependências externas.

### Qual o custo de não resolver?

- **Retrabalho operacional:** horas de engenharia desperdiçadas investigando falsos alarmes causados pelo próprio script de verificação.
- **Risco de quebra de SLA e _churn_:** indisponibilidade não mitigada de integrações afeta diretamente a conversão e a retenção dos usuários finais.
- **Dívida técnica:** acoplamento forte entre lógica de rede, regras de validação e persistência impede testes unitários isolados e inviabiliza o reaproveitamento da camada visual entre web e mobile.

---

## 2. The Impact

### O que o cliente passa a poder fazer que hoje não pode?

- Consultar um endpoint REST determinístico (`GET /api/status`) com garantia em tempo de compilação e execução de que cada alvo monitorado encontra-se em um único estado consolidado mutuamente exclusivo (`idle`, `up` ou `down`).
- Plugar novas regras de verificação (status HTTP ou validação estrutural de payload JSON) e novos backends de armazenamento sem modificar o motor central de agendamento.
- Reutilizar componentes visuais puros entre o dashboard web (React) e aplicativos de plantão mobile (React Native).

### Que métrica muda (e para quanto)?

- **Latência p95 de leitura (`GET /api/status`):** de $\approx 250\text{ ms}$ (varredura síncrona sob demanda) para **$< 10\text{ ms}$** (leitura direta de _snapshot_ em memória, com persistência assíncrona em disco).
- **Taxa de falsos negativos por contenção de rede local:** redução de $\approx 12\%$ para **$< 1\%$** por meio de fila assíncrona com limite estrito de concorrência ($K$ tarefas simultâneas).
- **Bugs por estados inválidos na UI:** redução para **$0\%$** com uso de _Discriminated Unions_ e validação na fronteira de rede.

### Qual o critério de sucesso em 3–6 meses?

- $100\%$ dos endpoints críticos externos monitorados continuamente pela PulseWatch API com **MTTD inferior a $60\text{ segundos}$**.
- Zero bloqueios de _Event Loop_ sob carga.
- Redução de pelo menos **$70\%$ no ruído de alertas** (notificando apenas transições reais `up` $\leftrightarrow$ `down`).
- Cobertura de testes automatizados acima de **$90\%$** no núcleo de domínio.

---

## 3. Não-Objetivos (Escopo Negativo)

- **Não** é um sistema de APM (rastreamento distribuído de código) ou agregador de logs.
- **Não** retém séries temporais históricas de longo prazo (foco no estado atual e última transição).
- **Não** envia alertas diretamente por e-mail, Slack ou SMS (expõe eventos internos para que adaptadores externos façam esse papel).

---

## 4. Key User Stories

1. **Consumidor da API (Desenvolvedor Interno/Externo):**  
   _Como_ desenvolvedor que consome a PulseWatch API em aplicações web ou mobile, _quero_ consultar `GET /api/status` e receber uma lista de serviços tipada por estados mutuamente exclusivos (`idle`, `up`, `down`), _para_ implementar a renderização e o tratamento de erros sem precisar lidar com combinações ambíguas de booleanos.

2. **Usuário Final do Produto:**  
   _Como_ usuário final da plataforma principal, _quero_ que quedas ou lentidões em serviços terceiros sejam detectadas rapidamente pela equipe técnica antes que comprometam minhas transações, _para_ ter uma experiência contínua e confiável.

3. **Operador / Suporte / Analista:**  
   _Como_ analista de suporte técnico, _quero_ visualizar em um painel limpo quais APIs estão fora do ar, sua latência atual em milissegundos, o horário da última verificação e o motivo exato da falha (`reason`), _para_ responder chamados com precisão e escalar incidentes sem depender de acesso a terminal.

4. **Stakeholder de Compliance / Segurança / Financeiro:**  
   _Como_ gestor de segurança e custos operacionais, _quero_ que o serviço opere com pegada mínima de infraestrutura (sem dependências pesadas ou bancos complexos no MVP) e persista apenas metadados técnicos de disponibilidade — nunca dados sensíveis de negócio dos payloads inspecionados, _para_ atender requisitos de privacidade (LGPD) e manter o custo operacional próximo de zero.

5. **Operador de Infraestrutura / SRE:**  
   _Como_ engenheiro de SRE, _quero_ definir um teto máximo de requisições simultâneas na fila de checagem e emitir eventos internos (`statusChanged`) somente quando ocorrer transição real de estado, _para_ evitar exaustão de sockets e fadiga de alertas durante oscilações momentâneas de rede.
