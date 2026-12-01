# V6-10 | Eventos e indicadores do protótipo Seu Zé

## Entrega para aceite

Os blocos 0 a 6 estão concluídos. A rodada local `r-20261201232642419-a954` testou a V6-10 sobre a V6-09 já versionada em `11e0eff1f4b8f6f416207e0d8b33614808bce4ec`. A árvore começou limpa. Na homologação havia 23 arquivos rastreados modificados e quatro novos. Entre a homologação e a conferência final, surgiu o commit `76cd6346d57d2375f3c939a4b2a1a6c4476a4ed3` (“concluido”), com os 27 arquivos. As referências locais `main` e `origin/main` apontam para ele. O fechamento deste relatório ficou fora do commit. Também apareceu o arquivo independente `docs/consolidacao-v6-refinamento-experiencia.md`, preservado fora da entrega V6-10. Esta execução não realizou commit, push ou publicação. O aceite formal cabe ao responsável.

| Verificação | V6-09 aceita | V6-10 final | Saída do candidato |
| --- | --- | --- | --- |
| Domínio e estáticos | 232/232 | 240/240 | 0 |
| Navegadores | 81/81 + 1/1 | 82/82 | 0 |
| Corpus | 225/225 | 225/225 frases e 7/7 testes | 0 |
| Verificador do kit | 21 aprovados, 1 skip | 21 aprovados, 1 skip de link simbólico no Windows | 0 |
| Bateria completa | 80 aprovadas e 40 parciais | Chromium 40/40, Firefox 40/40 e WebKit 40 parciais. Zero falhas e zero bloqueios | 2, por resultados parciais |
| Verificações dos roteiros | 371 por motor | 371 históricas + 40 de contrato por motor, 1.233/1.233 no total | Nenhuma alteração no nome ou resultado das 1.113 históricas |
| Exportação | 120 CSVs, 27 só com cabeçalho, 990 eventos | 120 CSVs, 15 só com cabeçalho, 1.230 eventos | 120 contratos aprovados |
| Console e rede | 367 recusas de estilo por CSP no WebKit | 368 da mesma classe. O roteiro WebKit de falha e estorno passou de 13 para 14. Zero outros erros | Compatibilidade de estilos segue na V6-11 |

O kit preservou os 40 identificadores de roteiro. Dos 27 CSVs originalmente vazios, seis passaram a registrar cadastro ou habilitação e seis passaram a registrar exposição à oferta Pro. Os 15 restantes correspondem aos cinco roteiros de descoberta ou orientação nos três motores. A matriz e os CSVs confirmaram zero eventos esperados ausentes, zero duplicidades nas transições auditadas e zero divergências com o domínio. A leitura independente conferiu valores e referências de 471 linhas monetárias aplicáveis. Os 21 eventos de comissão recebida mantiveram seus valores. SIM-C02 e SIM-O01 passaram nos três motores, com sinal e saldo distintos, uma conclusão física e um repasse por jornada.

### Evidências da rodada final

- [Relatório HTML](../SeuZeValidacaoV2/resultados/r-20261201232642419-a954/relatorio.html), [resultados JSON](../SeuZeValidacaoV2/resultados/r-20261201232642419-a954/resultados.json) e [CSVs por cenário](../SeuZeValidacaoV2/resultados/r-20261201232642419-a954/casos/).
- [Análise comparativa](../test-results/v6-10/analise-comparativa.json), [logs brutos das suítes](../test-results/v6-10/) e [conferência de integridade](../test-results/v6-10/integridade-kit.txt). O comparador terminou com saída 0.
- [ZIP integral](../SeuZeValidacaoV2/resultados/r-20261201232642419-a954.zip) e [inventário SHA-256](../SeuZeValidacaoV2/resultados/r-20261201232642419-a954/inventario-sha256.txt). Os 1.710 arquivos inventariados conferem no disco e no ZIP, que também contém o próprio inventário. SHA-256 do ZIP: `73193ada12f61c535b1fef6b456a8c246b8eb6623b39e9c4408d04410fb401e9`.
- Os 71 arquivos de `public` e a rota raiz coincidiram antes e depois. O SHA-256 de cada um dos dois inventários HTTP foi `1852df54331efa793dc62e3bc22bb1b2651f45baab17c55e65405d7b1ab80e9d`. O CSV informa build desconhecido. Logs, capturas e pacotes permanecem nos diretórios locais ignorados pelo Git.

A evidência descreve jornadas de script com dados fictícios. A homologação complementar em aparelhos físicos e a observação de participantes humanos ficam para a V6-12. Nesta rodada não houve contratação comercial ou recebimento real.

## Bloco 0 | Diagnóstico e matriz

A árvore inicial estava limpa na main em 11e0eff, com referência local origin/main no mesmo ponto. O commit contém a V6-09 aceita (31 arquivos). Foram consultadas as consolidações V6-08/09, a arquitetura V5, os módulos e testes, as definições do kit, o comparativo anterior e os 120 CSVs de r-20261201193630311-9a6e. A consulta web inicial não retornou conteúdo. Na conferência final, o conector Google Docs permitiu ler [B03](https://docs.google.com/document/d/1_qD5zUzokyXYKG6MX2H6zgYQ6iAeULI5NmWaNUcwOM4/edit), [C07 em F26](https://docs.google.com/document/d/1cvLKabK9uaYnzVDEtY4pi5bIgsd0tcvmSvjfmRLNziU/edit) e [F21](https://docs.google.com/document/d/1IcvmfSIbF2dGdAKPOtz8GewdYZulptTA81kM_fJh_ts/edit).

A coluna V6-09 conta linhas no Chromium. Os mesmos nove roteiros ficaram vazios em cada motor. Cinco roteiros de orientação admitem CSV vazio (15 arquivos). Duas submissões sem instrumentação respondem por seis vazios, incluindo a aprovação pelo atalho técnico. P03 e P04 consultam e adiam uma oferta Pro elegível (seis vazios de exposição, nenhuma compra esperada). Os handlers de submissão, aprovação técnica e oferta não chamavam o registrador. O coletor baixa o CSV da rodada ativa depois da jornada. Ações e código explicam os vazios sem evidência de truncamento, filtro ou perda durante a gravação nesses casos.

| Roteiro nos três motores | V6-09 | Eventos mínimos | Ação comprovada |
| --- | ---: | --- | --- |
| cadastro-descoberta-sem-cidade | 0 | Vazio esperado | Encontrar o cadastro profissional a partir da conversa inicial |
| cadastro-descoberta-com-cidade | 0 | Vazio esperado | Abrir o cadastro profissional informando a cidade no modo moderado |
| cadastro-descoberta-individual | 0 | Vazio esperado | Encontrar o cadastro profissional no modo individual |
| cadastro-profissional-completo | 0 | cadastro_profissional habilitacao | Cadastrar um profissional novo e aplicar a aprovação simulada |
| pro-perspectiva-cliente | 0 | Vazio esperado | Pedir informações do Pro na perspectiva cliente |
| pro-sem-cadastro-profissional | 0 | Vazio esperado | Tentar conhecer o Pro sem cadastro e seguir a orientação |
| pro-profissional-habilitado | 10 | pro_oferta pro_ativacao liquidacao | Ativar o Pro com pagamento de teste e conferir após recarregar |
| jornada-bruno-lia | 26 | pedido_criado reserva sinal_confirmado valor_aprovado repasse avaliacao | Atendimento completo de Bruno com Lia: R$ 190, repasse e avaliação |
| contestacao-valor-operacao | 21 | valor_contestado mediacao_proposta mediacao_aceita_prestador valor_aprovado | Mediar uma contestação com aceite do prestador e do cliente |
| persona-c01-bruno | 25 | pedido_criado reserva valor_aprovado repasse avaliacao | SIM-C01 · Primeira contratação até pagamento e avaliação |
| persona-c02-mariana | 25 | pedido_criado sinal_confirmado pagamento_confirmado repasse | SIM-C02 · Contratação recorrente e hipótese financeira na reserva |
| persona-c03-helena | 2 | pedido_criado oferta_exibida | SIM-C03 · Canal e atendimento em Timbó depois das 15h |
| persona-c04-otavio | 5 | pedido_criado sem_oferta pedido_enviado | SIM-C04 · Cobertura de Curitiba sem herança por proximidade |
| persona-c05-neusa | 4 | cancelamento oferta_exibida | SIM-C05 · Mensagem fragmentada com correção de tomada para torneira |
| persona-c06-diego | 2 | pedido_criado oferta_exibida | SIM-C06 · Urgência com limite de horário em Farroupilha |
| persona-c07-renata | 2 | pedido_criado oferta_exibida | SIM-C07 · Imagem antes da descrição de reparo em Indaial |
| persona-c08-julia | 14 | proposta_enviada proposta_respondida reserva | SIM-C08 · Negociação de preço e horário em Bento Gonçalves |
| persona-c09-eduardo | 2 | pedido_criado oferta_exibida | SIM-C09 · Bairro Centro sem confundir Pinhais com Curitiba |
| persona-c10-luciana | 5 | sem_oferta oferta_exibida | SIM-C10 · Município reconhecido sem encanador disponível |
| persona-x01-daniela | 2 | pedido_criado oferta_exibida | SIM-X01 · Exploração dos canais e navegação por teclado |
| persona-x02-paulo | 1 | pedido_criado | SIM-X02 · Cidade e categoria fora do escopo |
| persona-p01-carlos | 0 | cadastro_profissional | SIM-P01 · Cadastro profissional desde a entrada inicial |
| persona-p02-lia | 11 | pro_ativacao pro_cancelamento | SIM-P02 · Ativar e cancelar Pro preservando a operação básica |
| persona-p03-joana | 0 | pro_oferta | SIM-P03 · Encontrar o Pro a partir de Minha conta |
| persona-p04-ana | 0 | pro_oferta | SIM-P04 · Conhecer o Pro ao tentar um recurso extra |
| persona-p05-nina | 12 | reserva disponibilidade_alterada | SIM-P05 · Alterar agenda com compromisso em Pomerode |
| persona-p06-rita | 5 | pedido_enviado recusa | SIM-P06 · Recusar pedido sem criar receita |
| persona-o01-camila | 29 | valor_contestado valor_revisado sinal_confirmado pagamento_confirmado repasse | SIM-O01 · Jornada integral com valor contestado e corrigido |
| persona-o02-felipe | 6 | cadastro_profissional habilitacao | SIM-O02 · Revisão e habilitação de um cadastro recebido |
| persona-o03-aline | 21 | repasse_falhou repasse_reenviado repasse | SIM-O03 · Falha de repasse e reenvio sem duplicidade |
| reg-cliente-validacao-retomada | 3 | cadastro_cliente pedido_enviado | Cadastro cliente: consentimento, fechar sem enviar e retomar |
| reg-acesso-bloqueio-recuperacao | 3 | acesso pedido_enviado | Acesso: cinco erros, bloqueio, recuperação e código descartável |
| reg-negociacao-revisao-recusa | 9 | proposta_enviada proposta_respondida reserva | Negociação: R$ 175 às 14h, proposta de R$ 155 às 16h e revisão de R$ 165 |
| reg-agenda-reserva-cancelamento | 7 | cancelamento | Alterar a agenda preserva reserva; cancelamento explícito comunica às partes |
| reg-vaga-ocupada-durante-cadastro | 2 | cadastro_cliente oferta_exibida | Revalidar a vaga quando ela é ocupada durante o cadastro |
| reg-proposta-expirada | 5 | proposta_respondida | Proposta vencida mantém as condições originais e não movimenta caixa |
| reg-pagamento-duas-abas | 18 | pagamento_confirmado liquidacao repasse | Pagar a mesma cobrança em duas abas sem duplicar pagamento ou repasse |
| reg-provedor-falha-estorno | 32 | pagamento_falhou estorno repasse | Falha de pagamento, nova tentativa, repasse reenviado e estorno posterior |
| reg-suporte-reabertura | 18 | ocorrencia_reaberta valor_contestado | Reabrir uma ocorrência resolvida preservando o protocolo e o histórico |
| reg-teclado-foco-formulario | 3 | cadastro_cliente pedido_enviado | Teclado: lista, Escape, foco e correção de formulário |

O catálogo e a exportação residem em negocio/eventos.js. O diálogo e os módulos conversa/{negociacao,pagamento,operacao,pro} emitem os fatos. A projeção da store guarda a rodada, os eventos e os registros de domínio em uma transação IndexedDB com revisão otimista. O limite de 4.000 removia eventos silenciosamente. O exportador usava o sal ativo para todo o histórico. O saneamento atribuía humano/participante na ausência de metadados. A exportação lia o estado em memória sem esperar a fila. O áudio marcava qualificação independentemente dos dados. O relógio de duração atravessava documentos. O funil usava aprovação financeira para indicar realização. O painel contava ciclos futuros como assinantes. As referências de lançamentos, estornos e repasses estavam incompletas em caminhos históricos ainda acessíveis.

Git e leitura CSV por cabeçalho conferidos. Evidências em test-results/v6-10/git-inicial.txt e baseline.json. Próximo bloco trata contrato e persistência.

## Bloco 1 | Contrato e persistência

Eventos de cadastro, acesso, habilitação, seleção, qualificação, proposta, remarcação e exposição à oferta Pro agora acompanham as ações aceitas pelo motor. A qualificação exige dados para busca. Contas e ciclos usam referências estruturadas. O registro preserva participante e origem desconhecidos, o contador de perda e o documento do relógio. A store invalida gravações dependentes de transação abortada e restaura a revisão confirmada. O teste do primeiro acesso passou a exigir classificação desconhecida, preservando a verificação de identidade após recarga. Arquivos envolvidos em public/js/{dialog,store,armazenamento,app,negocio/eventos,conversa,ui/demo} e no executor do kit. 57/57 testes de armazenamento, eventos e percursos, saída 0. git diff HEAD --check passou. Próximo bloco concilia os efeitos financeiros.

## Bloco 2 | Conciliação

Os módulos financeiro, pagamento, Pro e Operação vinculam confirmação, comissão recebida, estorno, reversão e repasse aos lançamentos ou efeitos correspondentes. O repasse com várias origens guarda a lista de cobranças. Revisão e lançamento original identificam o ajuste. Os testes da V6-09 e a ramificação independente da redução de R$ 40,00 passaram em `tests/negocio.test.js` e `tests/percursos.test.js` (13/13, saída 0). Caso A fecha em 3.800 + 15.200 com comissão de 2.850 e repasse de 16.150 centavos. B fecha em 4.800 + 25.200, comissão de 3.600 e repasse de 26.400. C ajusta o total para 26.000, a comissão para 3.000 e registra 3.400 a recuperar. D mantém a comissão no estorno de materiais. A devolução só reduz o caixa ao ser confirmada. git diff HEAD --check passou. Próximo bloco verifica CSV, isolamento e privacidade.

## Bloco 3 | Exportação

CSV UTF-8 com BOM, cabeçalho compatível até fimVigencia, schemaCsv 2 e versaoEvento vazia nos legados. Colunas novas separam agente, ambiente, classificação, relógio, escopo de duração, perdas, vínculos e conjunto de tentativas do repasse. São pseudônimos por rodada de origem, para correlação dentro da amostra. O arquivo da Demonstração representa a rodada coordenada. O filtro opcional de conta respeita a titularidade do pedido. A interface aguarda a fila e exporta a projeção confirmada. Identificadores pessoais e conteúdo livre não fazem parte da projeção CSV. Testes de CSV, origem e persistência passaram (4/4, saída 0). A regressão A11 passou a exigir pseudônimo também para persona, com teste direto de fórmula e do negativo numérico. git diff HEAD --check passou. Próximo bloco implementa as agregações.

## Bloco 4 | Indicadores

O funil usa a chave rodada/pedido e a coorte da entrada. Aceita janela [início, fim), data de corte e prazo de maturação, com contagens separadas de janelas incompletas e datas ausentes. Reserva/oferta inclui todas as etapas intermediárias. Realização exige confirmação física. Quitação histórica e repasse elegível usam fatos próprios. Taxas retornam numerador, denominador e N/A para base vazia. A série padrão é humana simulada e a técnica exige seleção de participante. A apuração operacional conta ocorrências por tipo, motivo e classe de data e quantidade de avaliações. A série financeira usa a primeira composição aprovada do pedido para GMV e a última revisão aprovada para posição econômica. O caixa usa lançamentos assinados. O Pro separa coorte mensal elegível e exposta, ciclos pagos, vigências, expiração e MRR indicativo. Coorte de elegibilidade histórica não fornecida retorna N/A. A fixture conferiu 48/100 e 1/2 frente a 1/1 entre expostos. M08 preserva sábado/domingo e identifica o feriado fictício. 48/48 testes de agenda, negócio e eventos, saída 0. git diff HEAD --check passou. Próximo bloco integra interface e kit.

P05 salva a agenda semanal. A matriz exige disponibilidade_alterada para a mudança dos dias/turnos. agenda_datas_especiais agora exige mudança de regra de sábado, domingo ou feriado e carrega classe, estados e acréscimo quando aplicável.

## Bloco 5 | Interface e kit

A Operação mostra coorte mensal, realização física, MRR indicativo e caixa próprio simulado. Ganhos e extratos usam pedido e profissional, distinguindo estimativa, aprovação e repasse confirmado. A conta com ciclo futuro só conta uma vez na vigência efetiva. O kit interpreta registros CSV com campos citados, exporta a matriz de expectativas por roteiro e confere origem, versão, cardinalidade, valores, vínculos e conciliação com os registros do domínio. O relatório individual identifica ausência legítima, eventos ausentes, duplicados, inválidos e divergentes. Os nomes e critérios funcionais anteriores foram preservados. As regressões focadas passaram (115/115, mais 74/74 após integração final). Os casos de saldo menor ou igual ao sinal estão em teste versionado. No Chromium, quatro jornadas em r-20261201201928869-1846 e cinco em r-20261201202106571-a8f5 passaram. git diff HEAD --check passou. Próximo bloco homologa o candidato sem commit.

## Bloco 6 | Homologação integrada

A primeira execução integrada, `r-20261201202324933-d742`, produziu 80 aprovações e 40 parciais. Uma regressão complementar reproduziu a exposição, no CSV de uma conta, de um evento antigo cujo pedido tinha o mesmo identificador local que um pedido da rodada atual. A reprodução está em `test-results/v6-10/isolamento-repro.txt`. O exportador de conta passou a exigir a rodada da sessão e a titularidade do pedido. A exportação coordenada ainda permite analisar várias rodadas, com pseudônimos calculados no escopo original.

A conferência com C07 separou realização física de conclusão com composição aprovada. A coorte Pro passou a guardar elegíveis ativos, expostos e primeiras adesões observadas por mês, rodada e participante. As vagas livres no horizonte da agenda são contadas por profissional e horário. A mesma vaga oferecida em duas cidades conta uma vez. A regressão de isolamento e os percursos relacionados passaram em 105/105 verificações. Coorte e capacidade passaram na seleção de 31/31. O kit confirmou Pro, SIM-C02 e SIM-O01 no Chromium antes da repetição integral necessária ao candidato corrigido.

### Dicionário de leitura do candidato

| Série e unidade | Numerador e denominador | Janela, fonte e exclusões |
| --- | --- | --- |
| Cobertura, reserva e realização (%) | Pedidos distintos com oferta / iniciados, com reserva e oferta / com oferta, com realização confirmada e reserva / reservados | Mesmo runId e pedidoId. Entrada pelo evento de criação. Janela comercial e maturação configuráveis. Em aberto e fora da maturação são identificados. O painel usa o mês de entrada até o horário atual da simulação. |
| Acordo, sinal e conclusão do pagamento (pedidos) | Acordo bilateral demonstrado por resposta aceita, pré-reserva ou reserva. Sinal exige confirmação válida. Quitação exige obrigação atendida para total positivo | Origem de criação selecionada na coorte. Resultados do provedor podem completar um pedido de um participante humano. Fatos de seed ficam fora da série observada. |
| Conclusão C07 (%) | Reservas com realização confirmada e composição final aprovada / pedidos reservados | Mesma coorte de entrada e corte da realização. Uma revisão monetária pode completar esta etapa sem registrar uma segunda execução do serviço. |
| Capacidade (vagas e profissionais) | Horários livres distintos por profissional e quantidade de profissionais ativos com vaga | Posição no relógio simulado e horizonte configurado da agenda. Admite recorte por categoria e município e desconta bloqueios e ocupações conhecidos. |
| Repasse (%) | Pedidos com repasse confirmado e elegível / pedidos com repasse positivo liberado e solicitado | Falhas e reenvios conservam a unidade pedido. Ausência de repasse elegível produz N/A. |
| Operação (eventos) | Contagem por tipo, motivos de ausência declarada, cancelamento, falta de oferta e abandono, etapa anterior do cancelamento, remarcações, mediações e reaberturas | Origem e janela explícitas. O fato de um pedido permanecer aberto não indica abandono. Atividade da Operação em ms exige intervalo efetivamente medido. |
| Avaliação (estrelas) | Soma das notas conhecidas / notas conhecidas, acompanhada da contagem de respostas | Sem nota registrada a média fica N/A. A série técnica descreve respostas fictícias. |
| GMV e ticket (centavos) | Primeira composição aprovada por pedido. Bruto inclui desconto antes da dedução. GMV aprovado usa total líquido do desconto. Ticket usa total aprovado / pedidos aprovados | Coorte mensal da primeira aprovação, posição atual ajustada pela última composição aprovada. Sinal, saldo, liquidação e repasse acompanham o mesmo pedido. |
| Pagamento líquido, ticket quitado e comissão | Recebimentos válidos menos devoluções confirmadas. Ticket quitado usa apenas pedidos positivos quitados na posição atual. Comissão reconhecida e recebida incluem as respectivas reversões | Obrigações de sinal e saldo, lançamentos, fechamento e estornos. A quitação histórica permanece distinguível após revisão ou devolução. Devolução de materiais conserva a base de serviços. |
| Obrigação, repasse e recuperação (centavos) | Obrigação reconhecida líquida de reversões. Repasse efetivamente transferido. Posição da recuperação pela última apuração do pedido | A posição de recuperação posterior ao repasse é um saldo pendente. Valores solicitados e futuros ficam identificados por estado. |
| Caixa próprio simulado (centavos) | Comissão recebida líquida mais mensalidades recebidas, descontadas as devoluções aplicáveis | Competência dos lançamentos do mês. Custos de PSP, CAC, LTV, margem e contribuição comercial ficam N/A. |
| Pro (%) | Profissionais com primeiro ciclo pago / profissionais ativos elegíveis ainda não assinantes na coorte mensal fornecida. Diagnóstico usa a interseção dessa coorte com os expostos | Inclui os elegíveis sem exposição na série principal. A aplicação não reconstrói retroativamente uma população mensal ausente. Ciclos pagos futuros, reativações, cancelamentos e novas adesões são distintos. |
| MRR indicativo (centavos/mês) | Profissionais distintos com início ≤ corte < fim × 3.990 | Posição na data simulada. Requer período pago. A renovação manual pode não acontecer. |
| M08 | Regras alteradas por classe, disponibilidade semanal e acréscimo aceito quando informado | Sábado e domingo têm flags próprias. O feriado demonstrativo prevalece na classe única. Fora dessa amostra, a situação do feriado é desconhecida. Acréscimos finais só são atribuíveis à data quando discriminados. |

Os CSVs anteriores continuam com o cabeçalho e as definições originais. As relações pedido, revisão, protocolo, transação, ciclo e lançamento podem ser seguidas por pseudônimos dentro da rodada. Valores de estorno confirmado no CSV são positivos e o lançamento correspondente é negativo. Reversões mantêm o sinal do lançamento. O relógio de negócio pode avançar na simulação. O de ocorrência vem do dispositivo ou do kit. A duração de uma jornada automática não mede tempo humano. Executar um cenário nos três motores produz três observações técnicas.

### Eventos e arquivos da implementação

O catálogo ganhou seis tipos. `cadastro_profissional` marca a submissão, `pro_oferta` registra a apresentação da oferta elegível e `disponibilidade_alterada` registra uma alteração semanal. `remarcacao` identifica a mudança aceita, `devolucao_pedida` identifica a solicitação e `quitacao` registra a obrigação satisfeita do pedido. Foram reaproveitados os eventos do cadastro de cliente, acesso, habilitação, negociação, conclusão física, valor aprovado, M08, pagamentos, comissão, ciclos e repasses. O conjunto de campos novos preserva a ordem das colunas históricas. A lista de frequências observadas para cada versão está em `baseline.frequencias` e `candidato.frequencias` no comparativo.

| Área | Arquivos modificados ou criados |
| --- | --- |
| Persistência, coleta e fluxos | `public/js/app.js`, `armazenamento.js`, `store.js`, `dialog.js`, `pedidos.js`, `retomada.js`, `agenda.js` no mesmo diretório |
| Domínio | `public/js/negocio/eventos.js`, `financeiro.js`, `assinaturas.js` |
| Conversa e apresentação | `public/js/conversa/negociacao.js`, `operacao.js`, `pagamento.js`, `pro.js`, `public/js/ui/demo.js`, `public/js/ui/operacao.js` |
| Kit | `SeuZeValidacaoV2/expectativas-eventos.json`, `lib/eventos.cjs`, `lib/browser.cjs`, `run.cjs`, `verify.cjs`, `LEIA-ME.md` |
| Regressões e consolidação | `tests/eventos-v6-10.test.js`, `agenda.test.js`, `armazenamento.test.js`, `negocio.test.js`, `docs/consolidacao-v6-10.md` |

### Reconciliações por caso

Valores em reais simulados. A, C02 e O01 também têm conciliação independente nos CSVs do kit. As variações B–F usam o domínio e os percursos de regressão indicados nos logs.

| Caso | Resultado conferido |
| --- | --- |
| A · serviço | 190,00 = 38,00 de sinal + 152,00 de saldo. Comissão de 28,50 e repasse único de 161,50. |
| B · composição mista | 310,00 brutos menos 10,00 de desconto = 300,00 de GMV. Serviços de 240,00 e materiais de 60,00. Sinal de 48,00, saldo de 252,00, comissão de 36,00 (12% do GMV) e obrigação de 264,00. |
| C · redução de serviço após repasse | Total ajustado de 260,00, base de 200,00, comissão de 30,00 após reversão de 6,00 e obrigação de 230,00. Os 34,00 a recuperar ficam pendentes. O pagamento líquido cai para 260,00 com a devolução confirmada. |
| D · materiais | A devolução de 20,00 exclusivamente em materiais conserva a comissão de 36,00. |
| E · saldo sem nova cobrança | Para totais finais de 30,00, 38,00 e zero, as devoluções do sinal são respectivamente 8,00, zero e 38,00. O total zero produz zero repasses e zero vendas pagas. |
| F · tentativas e revisões | Os testes exercitam Pix/cartão concorrentes em duas abas, confirmação repetida e tardia, falha e reenvio de repasse, devoluções sucessivas, contestação e reabertura. Os lançamentos e a execução física conservam identidade nas revisões. |

### Validação complementar em PowerShell

Executar a partir da cópia local em PowerShell 7. Os comandos abaixo usam os motores Playwright já instalados. A primeira janela mantém o servidor disponível apenas na interface de loopback. Nesta máquina, o executável Python usado para servir e verificar a rodada foi o seguinte.

```powershell
Set-Location 'C:\Users\brper\OneDrive\Documentos\GitHub\SeuZePrototipo'
$pythonLocal = 'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-1169-0_26.1130.1169.0_x64__3k8sg7r9htsxt\dependencies\python\python.exe'
& $pythonLocal -m http.server 8186 --bind 127.0.0.1 --directory public
```

Na segunda janela, os quatro primeiros comandos de teste reproduzem as suítes. O comando do kit gera uma nova rodada. Cada caso inclui sua verificação de contrato no relatório. Para preservar os logs brutos desta entrega, a reprodução abaixo escreve no diretório de uma nova rodada do kit.

```powershell
Set-Location 'C:\Users\brper\OneDrive\Documentos\GitHub\SeuZePrototipo'
$env:TZ = 'America/Sao_Paulo'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $env:LOCALAPPDATA 'ms-playwright'
node --test (Get-ChildItem tests -File -Filter '*.test.js').FullName
node --test (Get-ChildItem tests/browser -File -Filter '*.test.js').FullName
node --test tests/interpretacao.test.js
node SeuZeValidacaoV2/verify.cjs
node SeuZeValidacaoV2/run.cjs --url http://127.0.0.1:8186/ --suite completa --browser all --headless --skip-build
git diff HEAD --check
git status -sb
```

O script local `test-results/v6-10/kit-final.ps1` contém o comando do kit com a conferência adicional HTTP/SHA-256 antes e depois e grava nos arquivos fixos da homologação. O uso de `--skip-build` dispensou a comparação com uma publicação remota. A comparação local abrange os bytes de cada arquivo de `public` e da rota `/`.

Para conferir novamente a rodada entregue, executar na segunda janela. A comparação lê o inventário, verifica cada arquivo no disco e dentro do ZIP, confere as duas cópias do inventário e compara as verificações funcionais por nome e resultado com a V6-09.

```powershell
$pythonLocal = 'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-1169-0_26.1130.1169.0_x64__3k8sg7r9htsxt\dependencies\python\python.exe'
$base = 'SeuZeValidacaoV2/resultados/r-20261201193630311-9a6e'
$candidato = 'SeuZeValidacaoV2/resultados/r-20261201232642419-a954'
& $pythonLocal -X utf8 test-results/v6-10/comparar-kit.py $base $candidato test-results/v6-10/analise-conferencia.json
Get-FileHash -Algorithm SHA256 -LiteralPath ($candidato + '.zip')
```
