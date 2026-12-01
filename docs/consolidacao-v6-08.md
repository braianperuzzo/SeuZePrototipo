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

## Correção do A05 e homologação final

O trabalho partiu de `1a2141d46ca458fbe270293f68f204724f181003`, na `main`, com árvore limpa e alinhada à referência local `origin/main`. A comparação usa a rodada integral anterior `r-20261201161450007-e123`. [Relatório anterior](../SeuZeValidacaoV2/resultados/r-20261201161450007-e123/relatorio.html) e [ZIP anterior](../SeuZeValidacaoV2/resultados/r-20261201161450007-e123.zip).

### Reprodução e causa

A execução isolada de `node --test --test-reporter=spec --test-name-pattern="A05: falha, expiração e nova tentativa" .\tests\negocio.test.js` falhou na linha 77 do arquivo original. A segunda chamada omitia o `fechamentoId`. A V6-08 passou a validar a revisão vigente e aprovada antes de reaproveitar uma tentativa. Para o comando incompleto, a função devolvia `{ ok: false, motivo: "fechamento_invalido" }`, por isso `.existente` era `undefined`. Com o comando completo, retornava `{ ok: true, cobranca: atual, existente: true }` e havia um único ID no estado. A etapa seguinte do teste também precisava refletir a regra de conciliação, que pausa nova emissão após confirmação tardia até a Operação resolver a divergência. [Reprodução com a base](../test-results/v6-08-final/a05-base.txt).

A investigação encontrou um defeito de prazo no domínio. Ao receber uma emissão válida no vencimento ou depois dele, `criarCobranca` podia devolver a tentativa anterior ainda marcada como pendente. Isso ocorria quando a rotina de expiração ou a ação de pagar ainda não havia atualizado o estado. A regressão nova, executada com o domínio de `1a2141d`, recebeu de volta o mesmo ID e falhou. [Reprodução do vencimento com a base](../test-results/v6-08-final/vencimento-base.txt).

### Correção e regressões

| Arquivo | Alteração |
| --- | --- |
| `public/js/negocio/financeiro.js` | Valida os dados da emissão e registra a expiração da tentativa pendente ao alcançar o prazo, antes de decidir pelo reaproveitamento. Emite uma tentativa com novo ID e guarda o registro anterior. Uma tentativa invalidada dentro do prazo continua a aguardar o provedor, e uma divergência aberta continua a impedir nova emissão. |
| `tests/negocio.test.js` | O A05 verifica a recusa sem revisão, o reaproveitamento com ID único, o histórico de três tentativas e o bloqueio até a conciliação. Verifica também o valor divergente, as confirmações repetidas e os lançamentos únicos vinculados à tentativa liquidada. As novas regressões cobrem emissão no vencimento e isolamento dos bloqueios de cobrança e repasse entre dois pedidos. |
| `tests/percursos.test.js` | Exercita uma revisão aceita enquanto o Pix anterior aguarda retorno. O comando histórico fica impedido, a confirmação tardia abre conciliação e a emissão só volta a ficar disponível após a ação da Operação. |
| `docs/consolidacao-v6-08.md` | Acrescenta a correção e as evidências de homologação. |

Os dois consumidores de `criarCobranca` foram conferidos. A conversa de serviço passa a revisão aprovada e usa `existente` para emitir o evento apenas na primeira criação. O Plano Pro já atualiza a expiração antes de emitir e usa a cobrança da própria assinatura. Foram preservados os controles de D1, a aceitação bilateral mediada, os vínculos do recebimento e do repasse, os estornos e as regras de persistência e de sessão. Os testes de navegador verificaram a revisão de valor após sessão vencida, o controle histórico rejeitado, o aceite concorrente após recarga, o pagamento em duas abas e a retomada da confirmação, do repasse e do estorno.

### Suítes completas

| Verificação | Rodada anterior | Após a correção | Saída |
| --- | ---: | ---: | ---: |
| Domínio | 220/221 | 223/223 | 0 |
| Navegador | 81/81 | 81/81 | 0 |
| Corpus de interpretação | 225/225 | 225/225 | 0 |
| Verificador do kit | 21 aprovados, 1 pulado | 21 aprovados, 1 pulado | 0 |

O único skip foi o teste de links simbólicos, pela restrição do Windows. A primeira execução de domínio após a correção encontrou uma restrição de escrita no repositório temporário dos testes de publicação. A execução com acesso a essa pasta passou, incluindo os testes de publicação simulada em uma origem temporária local. [Domínio final](../test-results/v6-08-final/dominio-homologacao.txt), [primeira execução de domínio](../test-results/v6-08-final/dominio.txt), [A05 isolado](../test-results/v6-08-final/a05.txt), [navegador](../test-results/v6-08-final/navegador.txt), [corpus](../test-results/v6-08-final/corpus.txt) e [verificador](../test-results/v6-08-final/verificador.txt).

### Rodada integral `r-20261201171452016-5db1`

O servidor HTTP local em Node.js serviu a pasta `public` em `127.0.0.1:8000`. A conferência por SHA-256 comparou os 71 arquivos e a rota raiz HTTP com a árvore corrigida, antes e depois da execução. O kit foi executado com `--suite completa --browser all --headless --skip-build`. A conferência local de conteúdo identifica a árvore usada no teste. [Log do kit e conferência HTTP](../test-results/v6-08-final/kit-completo.txt).

| Motor | Jornadas | Aprovadas | Parciais | Reprovadas | Bloqueadas | Verificações |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chromium | 40 | 39 | 1 | 0 | 0 | 358/358 |
| Firefox | 40 | 39 | 1 | 0 | 0 | 358/358 |
| WebKit | 40 | 0 | 40 | 0 | 0 | 358/358 |
| **Total** | **120** | **78** | **42** | **0** | **0** | **1.074/1.074** |

Os 120 IDs, as classificações e as verificações por cenário coincidem com a rodada anterior. O executável do kit devolveu código 2 pela presença de jornadas parciais. Os 40 casos no WebKit registraram, ao todo, 359 recusas de folha de estilo pela CSP, a ocorrência conhecida da V6-11. A SIM-C02 registrou o achado M01 nos três motores, incluindo sua sobreposição com a CSP no WebKit. A hipótese de garantia na reserva permanece na V6-09. Os logs de todos os casos registraram zero outros erros de console, exceções de página ou erros de rede. A exportação preserva as duas pendências da V6-10 observadas também na rodada anterior, com 27 CSVs somente com cabeçalho e 21 eventos `comissao_recebida` com o campo de valor em centavos vazio. [Comparação por jornada e eventos](../test-results/v6-08-final/analise-comparativa.json) e [conferência das causas dos parciais](../test-results/v6-08-final/cenarios-prioritarios.txt).

### Evidências financeiras e de persistência

- A SIM-O01 teve 22/22 verificações em cada motor. O mesmo pedido teve uma conclusão física de R$ 230,00, contestação na revisão original e aprovação expressa da revisão de R$ 190,00, com autoria, justificativa e protocolo preservados. A cobrança referenciou a revisão aprovada. O estado financeiro demonstrou um Pix simulado de R$ 190,00, uma comissão de R$ 28,50 e um repasse de R$ 161,50. [Eventos Chromium](../SeuZeValidacaoV2/resultados/r-20261201171452016-5db1/casos/028-persona-o01-camila-chr-1280-light/eventos.csv), [eventos Firefox](../SeuZeValidacaoV2/resultados/r-20261201171452016-5db1/casos/068-persona-o01-camila-fir-1280-light/eventos.csv), [eventos WebKit](../SeuZeValidacaoV2/resultados/r-20261201171452016-5db1/casos/108-persona-o01-camila-web-1280-light/eventos.csv) e [captura do recibo de teste](../SeuZeValidacaoV2/resultados/r-20261201171452016-5db1/casos/028-persona-o01-camila-chr-1280-light/15-pagamento-confirmado-e-recibo-demonstrativo.png).
- A mediação vinculou proposta, concordância da prestadora e aceite da cliente ao mesmo protocolo. O Pix de R$ 185,00 surgiu após os dois aceites. A reabertura conservou ID, protocolo e histórico e cancelou a cobrança ainda não solicitada. Nenhum novo recebimento, estorno ou repasse foi registrado ao reabrir. [Resultados dos 15 cenários prioritários](../test-results/v6-08-final/cenarios-prioritarios.txt).
- O pagamento repetido em duas abas resultou em uma cobrança, um recebimento, uma comissão e um repasse após recarga. No cenário de falha e estorno, cada motor registrou duas emissões sucessivas, uma confirmação, uma comissão, um repasse após reenvio e um estorno de R$ 190,00 em conciliação. Os testes de domínio e navegador complementam a evidência com a expiração, a invalidação ainda pendente, a tentativa de valor divergente e o estorno anterior ao repasse. [Navegador](../test-results/v6-08-final/navegador.txt) e [domínio](../test-results/v6-08-final/dominio-homologacao.txt).
- Os CSVs registraram 27 conclusões físicas, 27 reconhecimentos de comissão e 21 eventos de cada etapa de pagamento confirmado, liquidação, comissão recebida e repasse. A inspeção por jornada e pedido encontrou zero duplicidades nessas etapas. As únicas emissões repetidas no mesmo pedido correspondem à substituição depois da falha, exercitada nos três motores. Os vínculos por ID de tentativa, pedido e repasse foram verificados no estado financeiro dos testes, e o CSV foi usado para conferir frequência, sequência, revisão e protocolo. [Análise dos eventos](../test-results/v6-08-final/analise-comparativa.json).

### Artefatos e aceite técnico

O inventário confirmou o SHA-256 de 1.685 arquivos na nova rodada, incluindo 1.079 capturas, e os status e verificações do JSON consolidado coincidem com o checkpoint. Os 120 registros do CSV consolidado e as 1.686 entradas do ZIP foram conferidos. [Relatório HTML](../SeuZeValidacaoV2/resultados/r-20261201171452016-5db1/relatorio.html), [ZIP](../SeuZeValidacaoV2/resultados/r-20261201171452016-5db1.zip), [resultados JSON](../SeuZeValidacaoV2/resultados/r-20261201171452016-5db1/resultados.json), [resultados CSV](../SeuZeValidacaoV2/resultados/r-20261201171452016-5db1/resultados.csv), [inventário SHA-256](../SeuZeValidacaoV2/resultados/r-20261201171452016-5db1/inventario-sha256.txt) e [conferência do ZIP](../test-results/v6-08-final/integridade-zip.txt).

**Todos os critérios de aceite técnico da V6-08 foram atendidos.** O A05 foi reproduzido, corrigido e reforçado. As suítes passaram e as 42 jornadas parciais conservam as causas já conhecidas e verificadas. `git diff HEAD --check` terminou com código 0. `HEAD` e a referência local `origin/main` permanecem em `1a2141d`, com os quatro arquivos listados nesta seção modificados localmente na `main`. Os artefatos de teste foram gravados em diretórios ignorados pelo Git. [Estado final do Git](../test-results/v6-08-final/git-final.txt).
