# Seu Zé | Consolidação técnica da V6-08

**Base de implementação.** `main` em `296b57f`, alinhada a `origin/main` e com árvore de trabalho limpa no início. A homologação da V6-07 usou a rodada `r-20261201145853951-e865`. A implementação da V6-08 está na árvore de trabalho local, pendente de homologação integral.

## Diagnóstico e implementação

- A correção operacional chamava a declaração de término pela segunda vez, encerrava a ocorrência antes do aceite e reconstruía a composição a partir de mão de obra e materiais. O histórico da ocorrência também perdia a ação registrada ao passar pela filtragem do IndexedDB.
- O primeiro fechamento declara o término. Revisões se vinculam à anterior e ao acordo aceito, preservam as rubricas em centavos e registram autoria, justificativa e aceite. O estado do pedido representa a confirmação da execução pelo cliente. Cobrança, recebimento, liquidação e repasse seguem os registros financeiros próprios. Eventos anteriores à V6-08 foram preservados.
- O cliente escolhe o motivo ao contestar pelo chat e pode pedir ajuda desde a abertura. O prestador pode corrigir, justificar o valor ou pedir ajuda. Depois da revisão, a titular confirma a composição vigente ou encaminha a divergência. O fluxo de serviço incompleto abre suporte sem confirmar a realização ou aprovar o valor.
- O prestador pode propor um ajuste da reserva pelo mecanismo de propostas antes de executar o adicional. A proposta identifica o pedido e só integra o acordo com aceite do cliente. O fechamento apresenta o combinado, os itens, o total e a diferença. O aceite comercial de itens sujeitos à D1 fica registrado, com cobrança e comissão impedidas pela política vigente.
- A Operação pode orientar a revisão, solicitar esclarecimentos, registrar manifestação, propor outra composição ou encaminhar a situação do pagamento. Uma proposta mediada exige a resposta do prestador antes de ser reapresentada ao cliente. Divergência persistente segue em acompanhamento. Se o pagamento já ocorreu e as partes aceitarem uma composição diferente, o aceite é preservado e o caso segue em tratamento financeiro.
- A reabertura pede motivo e conserva protocolo, decisões, revisões, aceites e lançamentos. Uma tentativa antiga ainda não solicitada pode ser cancelada. Uma tentativa solicitada conserva o estado pendente até o retorno ou vencimento, e confirmações da tentativa invalidada seguem para conciliação. Após pagamento, o bloqueio se restringe ao repasse ainda controlável do pedido. A aprovação repetida da mesma composição reaproveita a obrigação, enquanto a substituição de obrigação ainda não paga preserva o original com reversão vinculada.
- Lembretes reutilizam `PRAZOS.RESPOSTA_PEDIDO_MIN` de 15 minutos, usados no acompanhamento de fechamento. O registro de etapa e revisão impede nova emissão após recarga. O caso continua pendente e aparece em acompanhamento na Operação.
- O IndexedDB guarda motivos e justificativas por opções estruturadas, o que permite reapresentá-los depois de recarregar. O detalhe opcional digitado pela cliente aparece à Operação enquanto existir na memória da aba. Revisão e protocolo compõem a exportação de eventos, sem incluir conta, descrição livre ou texto da conversa. O bloqueio, as revisões, o histórico e os eventos são gravados na mesma revisão transacional. A validação reavalia titularidade, perspectiva, sessão, pedido, revisão e etapa após autenticação e nos comandos retomados.

## Arquivos modificados

| Área | Arquivos |
| --- | --- |
| Financeiro, ocorrências e eventos | `public/js/negocio/financeiro.js`, `public/js/negocio/ocorrencias.js`, `public/js/negocio/eventos.js` |
| Conversas e Operação | `public/js/conversa/pagamento.js`, `public/js/conversa/negociacao.js`, `public/js/conversa/operacao.js`, `public/js/dialog.js` |
| Persistência e retomada | `public/js/armazenamento.js`, `public/js/retomada.js` |
| Aplicação, formulários e telas | `public/js/app.js`, `public/js/flows.js`, `public/js/data/flows.js`, `public/js/ui/flow.js`, `public/js/ui/folhas.js`, `public/js/ui/operacao.js`, `public/css/styles.css` |
| Testes | `tests/negocio.test.js`, `tests/percursos.test.js`, `tests/flows.test.js`, `tests/browser/navegacao.test.js` |
| Kit | `SeuZeValidacaoV2/lib/browser.cjs`, `SeuZeValidacaoV2/scenarios-personas.cjs`, `SeuZeValidacaoV2/scenarios.cjs`, `SeuZeValidacaoV2/scenarios-regression.cjs` |

## Domínio, persistência e corpus

Passaram **47 testes direcionados** de domínio, persistência e regras estáticas. A cobertura inclui valores iguais e inferiores, autorização de adicional, serviço incompleto, preservação de rubricas e da política D1, revisão e lembretes após recarga, mediação, concorrência na persistência, confirmação tardia, reabertura antes e depois do repasse e a jornada normal. O corpus ficou em **225/225**. `git diff --check` terminou sem erros. [Log de domínio](../test-results/v6-08/dominio.txt).

## Testes de navegador

Passaram **12 testes direcionados** no Chromium, incluindo concorrência entre abas, aceite e recusa da mesma revisão após recarga, sessão vencida e titularidade, cliques históricos, pagamento concorrente, falha, recarga, estorno e repasse, além da navegação na Operação em 200%. A regressão de devolução anterior ao repasse confirmou que o vínculo do estorno ativo pela cobrança conserva o bloqueio até a confirmação do provedor. [Log final de navegador](../test-results/v6-08/navegador-final.txt).

## Verificador do kit

O comando `verify.cjs` conferiu a sintaxe e o catálogo e aprovou 21 testes. Um teste de links simbólicos foi pulado pela limitação conhecida do Windows. [Log do verificador](../test-results/v6-08/kit-verificador.txt).

## Kit de validação

O kit foi executado por HTTP local com `--skip-build`. Foram **10 jornadas aprovadas e uma parcial**, com **159/159 verificações funcionais**. Os resultados retratam a árvore local da V6-08. A comparação com a publicação ficou dispensada na rodada.

| Cenário | Motor e modo | Resultado | Verificações |
| --- | --- | --- | ---: |
| `persona-o01-camila` | Chromium, 360 px, claro | Aprovado | 22/22 |
| `persona-o01-camila` | Firefox, 360 px, claro | Aprovado | 22/22 |
| `persona-o01-camila` | WebKit, 360 px, claro | Parcial por mensagens conhecidas de CSP em estilos | 22/22 |
| `contestacao-valor-operacao` | Chromium, 1280 px, escuro | Aprovado | 10/10 |
| `reg-suporte-reabertura` | Chromium, 1280 px, escuro | Aprovado | 8/8 |
| `persona-c04-otavio` | Chromium, 1280 px, escuro | Aprovado | 19/19 |
| `persona-x01-daniela` | Chromium, 1280 px, escuro | Aprovado | 10/10 |
| `reg-proposta-expirada` | Chromium, 1280 px, escuro | Aprovado | 6/6 |
| `reg-vaga-ocupada-durante-cadastro` | Chromium, 375 px, claro | Aprovado | 11/11 |
| `reg-provedor-falha-estorno` | Chromium, 375 px, claro | Aprovado | 14/14 |
| `jornada-bruno-lia` | Chromium, 375 px, claro | Aprovado | 15/15 |

O SIM-O01 enviou R$ 230, registrou a contestação e corrigiu o valor para R$ 190 no canal da prestadora. As verificações comprovaram autoria, revisão anterior, justificativa, aceite explícito da cliente, resolução no mesmo protocolo e uma conclusão física. Cada motor verificou uma cobrança de R$ 190, recebimento único, comissão de R$ 28,50 e repasse de R$ 161,50. A mediação partiu de uma justificativa da prestadora, seguiu para a Operação e registrou proposta de R$ 185 com aceite separado de cada parte.

- [Relatório SIM-O01](../SeuZeValidacaoV2/resultados/r-20261201155124880-ae87/relatorio.html), [ZIP SIM-O01](../SeuZeValidacaoV2/resultados/r-20261201155124880-ae87.zip), [log do kit](../test-results/v6-08/kit-camila.txt), [eventos CSV em Chromium](../SeuZeValidacaoV2/resultados/r-20261201155124880-ae87/casos/001-persona-o01-camila-chr-360-light/eventos.csv) e [avisos em WebKit](../SeuZeValidacaoV2/resultados/r-20261201155124880-ae87/casos/003-persona-o01-camila-web-360-light/logs.json).
- [Relatório de mediação, reabertura e regressões](../SeuZeValidacaoV2/resultados/r-20261201155125292-ec71/relatorio.html), [ZIP da rodada](../SeuZeValidacaoV2/resultados/r-20261201155125292-ec71.zip) e [log do kit](../test-results/v6-08/kit-operacao.txt).
- [Relatório de vaga ocupada, falha e jornada normal](../SeuZeValidacaoV2/resultados/r-20261201155800957-c4cc/relatorio.html), [ZIP das regressões](../SeuZeValidacaoV2/resultados/r-20261201155800957-c4cc.zip) e [log do kit](../test-results/v6-08/kit-regressoes.txt).
- Inspeção visual em 360 px claro e 1280 px escuro. [Conferência da prestadora](../SeuZeValidacaoV2/resultados/r-20261201155124880-ae87/casos/001-persona-o01-camila-chr-360-light/11-prestadora-confere-a-composicao-antes-do-envio.png), [aceite no canal da cliente](../SeuZeValidacaoV2/resultados/r-20261201155124880-ae87/casos/001-persona-o01-camila-chr-360-light/12-nova-composicao-aguardando-aprovacao.png) e [proposta mediada na Operação](../SeuZeValidacaoV2/resultados/r-20261201155125292-ec71/casos/001-contestacao-valor-operacao-chr-1280-dark/07-operacao-registra-proposta-inicio.png).

## Homologação integral

As suítes completas do projeto e as 120 jornadas ficam para a homologação do responsável. O WebKit desktop mantém a ocorrência de CSP sob análise na V6-11. O repasse e o Pix são simulados e as verificações visuais foram feitas no Windows desktop com viewports controlados.

Na raiz do repositório, use o cache local do Playwright e execute as suítes completas.

```powershell
Set-Location 'C:\Users\brper\OneDrive\Documentos\GitHub\SeuZePrototipo'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $env:LOCALAPPDATA 'ms-playwright'
node --test (Get-ChildItem tests -File -Filter '*.test.js').FullName
node --test (Get-ChildItem tests/browser -File -Filter '*.test.js').FullName
node SeuZeValidacaoV2/verify.cjs
git diff --check
```

Use o servidor HTTP local de [consolidação da V6-07](consolidacao-v6-07.md#servidor-local-do-kit), com a pasta `public` da árvore atual. Com o servidor rodando em outro terminal, os comandos abaixo repetem as jornadas prioritárias e depois executam a bateria completa.

```powershell
$kitLocal = @('--url', 'http://127.0.0.1:8174', '--skip-build', '--headless')
node SeuZeValidacaoV2/run.cjs @kitLocal --browser all --scenario persona-o01-camila
node SeuZeValidacaoV2/run.cjs @kitLocal --browser chromium --desktop --theme dark --scenario contestacao-valor-operacao,reg-suporte-reabertura
node SeuZeValidacaoV2/run.cjs @kitLocal --browser all --suite completa
```
