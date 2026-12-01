# Seu Zé | Consolidação técnica da V6-09

## Checkpoint do bloco 0 | Preparação

- Estado | concluído tecnicamente.
- Base | `main` em `01b3d7e60283a7978449c9d62d0a1cd129e8a3d9`, alinhada à referência local `origin/main`. A árvore estava limpa. O commit sucede `1a2141d` e contém as quatro alterações da correção A05 descritas na consolidação V6-08.
- Referência de aceite | rodada `r-20261201171452016-5db1`, com 223/223 testes de domínio, 81/81 de navegador, 225/225 no corpus, 21 testes do verificador e um skip de Windows. O relatório registra 78 jornadas aprovadas, 42 parciais e 1.074/1.074 verificações funcionais.
- Reaproveitamento | propostas e fechamentos têm revisões próprias. O módulo `financeiro` mantém tentativas, lançamentos, repasses, devoluções e divergências. `armazenamento.js` filtra os registros e `store.js` grava a rodada por revisão. `pedidos.js` e `agenda.js` determinam ocupação. Os canais conversacionais usam `negociacao.js`, `pagamento.js`, `pro.js` e o atendimento operacional existente.
- Verificação | `git diff HEAD --check` retornou 0. A homologação da base aceita foi consultada em `docs/consolidacao-v6-08.md`. A05 está em `tests/negocio.test.js`. SIM-C02 e SIM-O01 estão em `SeuZeValidacaoV2/scenarios-personas.cjs`.
- Migração prevista | manter propostas, fechamentos e pagamentos históricos. Introduzir o sinal na nova contratação e vincular a obrigação à composição aceita. A ausência desse vínculo identifica as reservas legadas.
- Próximo passo | validar a composição em `public/js/negocio/financeiro.js` e persistir o snapshot de proposta com os campos de rastreio financeiro.

## Checkpoint do bloco 1 | Composição e obrigações

- Estado | concluído tecnicamente para composição, snapshots e vínculo de emissão. As jornadas de sinal e saldo dependem dos blocos 2 e 3.
- Base e HEAD | `01b3d7e60283a7978449c9d62d0a1cd129e8a3d9`, com alterações locais.
- Código | `financeiro.js` centraliza percentuais em centavos, valida limites e vincula novas tentativas a uma obrigação. `propostas.js` guarda a composição da revisão e `armazenamento.js` preserva os novos vínculos. As conversas mostram versão e total e usam a proposta bilateral para verificar rubricas no fechamento.
- Compatibilidade | registros sem snapshot continuam sob a proteção anterior de rubricas. O aceite bilateral de composição valida rubricas cobertas. O teste da revisão autorizada comprova R$ 225,00 de cobrança, R$ 33,75 de comissão reconhecida e R$ 191,25 de obrigação. A cobrança histórica continua acessível sem migração de valor ou criação retroativa de sinal.
- Verificações | `node --test tests/negocio.test.js tests/armazenamento.test.js tests/percursos.test.js` retornou 0, com 68/68 testes, incluindo A05, recarga e composição de R$ 190,00 e R$ 300,00. `git diff HEAD --check` retornou 0. [Log](../test-results/v6-09/bloco-1-final.txt).
- Próximo passo | implementar pré-reserva, sinal e meios de teste no motor existente.

## Checkpoint do bloco 2 | Pré-reserva e sinal

- Estado | pré-reserva e retorno do sinal verificados no domínio e na conversa. A verificação pelo navegador e o roteiro SIM-C02 dependem da integração com saldo e repasse.
- Referências consultadas em 01/12/2026 | revisão de pedido com itens, valor e meios e envio posterior de confirmação. O desenho usa os componentes do protótipo. A consulta à Sinch expirou. Capturas externas ainda não arquivadas. [Meta](https://about.fb.com/br/news/2024/06/novas-ferramentas-de-ia-meta-verified-e-muito-mais-para-empresas-no-whatsapp/amp/), [360dialog](https://docs.360dialog.com/docs/messaging/payments/payments-api-brazil-only/how-to-use-payments-api), [CM.com](https://developers.cm.com/messaging/docs/payments-brazil).
- Código | `financeiro.js`, `armazenamento.js`, `config.js`, `dialog.js`, `conversa/pagamento.js`, `app.js` e `ui/folhas.js`. A nova contratação recebe uma pré-reserva limitada a 15 minutos e ao início da vaga. O sinal tem obrigação própria e o provedor valida a tentativa, a transação, o pagador e a vaga antes de confirmar o pedido. A folha apresenta Pix fictício e cartão à vista de teste.
- Verificações | `node --test --test-name-pattern='pré-reserva|A05' tests/negocio.test.js tests/percursos.test.js` retornou 0, com 4/4 testes. O cenário de cartão comprovou recarga antes da confirmação, R$ 38,00 de sinal e saldo previsto de R$ 152,00. Outro cenário comprovou liberação da vaga no limite e que o retorno tardio mantém o pedido cancelado. [Log](../test-results/v6-09/bloco-2-foco.txt).
- Próximo passo | integrar valor devido, liquidação, ajuste e devolução ao fluxo de fechamento.

## Checkpoint do bloco 3 | Saldo, devoluções e repasse

- Estado | núcleo e jornada focada verificados. A homologação de todos os canais e do kit permanece no bloco 6.
- Código | `financeiro.js` apura saldo pelo caixa aplicável, mantém devoluções vinculadas às transações e recalcula a diferença econômica por composição. A operação mostra devoluções pendentes, falhas e recuperação pós-repasse. A conversa exibe sinal, saldo, recibos e estado da devolução.
- Verificações | `node --test --test-name-pattern='V6-09:|A05|D3:' tests/negocio.test.js tests/percursos.test.js` retornou 0, com 9/9 testes. A jornada de revisão liquidou R$ 38,00 + R$ 152,00 e registrou uma conclusão, R$ 28,50 de comissão recebida e um repasse de R$ 161,50. No cenário misto, ajustes de R$ 20,00 em materiais e R$ 40,00 em serviço resultaram em R$ 60,00 devolvidos, R$ 6,00 de reversão de comissão e R$ 54,00 a recuperar do repasse preservado. [Log](../test-results/v6-09/bloco-3-foco.txt).
- Próximo passo | ampliar o ciclo manual do Pro e verificar vigências adquiridas após cancelamento e recarga.

## Checkpoint do bloco 4 | Plano Pro

- Estado | concluído tecnicamente nos testes focados de domínio e conversa.
- Código | `assinaturas.js`, `conversa/pro.js`, `financeiro.js`, `dialog.js` e `armazenamento.js`. O ciclo futuro pode ser comprado enquanto o atual está ativo. A confirmação verifica a tentativa vinculada ao ciclo e os limites de vigência. Desistência afeta a tentativa pendente. Cancelamento preserva os períodos adquiridos.
- Verificações | `node --test --test-name-pattern='A06|percurso 5|V6-05: confirmar falha|V6-09: Pro' tests/negocio.test.js tests/percursos.test.js` retornou 0, com 4/4 testes. A renovação antecipada por cartão permaneceu registrada após recarga, com apenas um período futuro e continuidade após cancelamento. [Log](../test-results/v6-09/bloco-4-foco.txt).
- Próximo passo | integrar as preferências de sábado, domingo e feriado com agenda e composição.

## Checkpoint do bloco 5 | Datas especiais na agenda

- Estado | configuração, precedência, cálculo e remarcação verificados.
- Código | agenda semanal com preferências separadas para sábado, domingo e feriado, editáveis no mesmo formulário para Gratuito e Pro. A configuração de domingo passa pela seleção dos dias da agenda. O acréscimo entra uma vez nos adicionais do orçamento e segue no snapshot aceito.
- Calendário | um feriado fictício em Timbó/SC (`4218202`), em 05/12/2026, demonstra precedência sobre sábado. Cobertura de feriados reais desconhecida. O protótipo informa essa condição e permite negociar manualmente.
- Verificações | `node --test tests/agenda.test.js tests/flows.test.js` retornou 0, com 35/35 testes. O exemplo de R$ 190,00 de mão de obra, R$ 30,00 de adicional e R$ 60,00 de materiais produziu sinal de R$ 44,00 e comissão de R$ 33,00. [Log](../test-results/v6-09/bloco-5-foco.txt).
- Jornada | a prestadora no Gratuito configurou R$ 30,00 para sábado. A remarcação aceita elevou o total de R$ 190,00 para R$ 220,00, preservou o sinal de R$ 38,00 e emitiu saldo de R$ 182,00. O teste do Pro registrou a opção de sábado a preço normal usando o mesmo formulário. [Log](../test-results/v6-09/foco-integracao.txt).

## Checkpoint do bloco 6 | Eventos e homologação

- Estado | concluído tecnicamente. Aguardando o aceite do responsável.
- Verificação de integração inicial | SIM-C02 e SIM-O01 aprovados no Chromium no servidor local, rodada `r-20261201192235367-28d0`. [Log](../test-results/v6-09/kit-foco-inicial.txt).
- Código | cliente e prestador consultam os estados pelas conversas. A Operação apresenta a trilha de obrigações, tentativas, transações, devoluções e repasse por pedido. A exportação acrescenta referências das novas transições, valores inteiros e vigência dos ciclos. Os cenários gerados que já representam pedidos da V6-08 continuam a exercitar a cobrança única histórica.
- Idempotência | a confirmação de sinal após falha e troca de meio usa nova tentativa na mesma obrigação, com o prazo original. Na corrida de Pix e cartão em duas abas, houve uma transação de R$ 38,00, uma reserva e nenhum repasse. O retorno tardio foi conciliado e devolvido pela transação de origem, com o pedido ainda cancelado. [Regressão de navegador](../test-results/v6-09/navegador-concorrencia-sinal.txt), [testes de fluxo](../test-results/v6-09/foco-integracao.txt).
- Quitação sem emissão | o ensaio de domínio verificou total final de R$ 30,00 com devolução de R$ 8,00, comissão de R$ 4,50 e obrigação de R$ 25,50. Para final de R$ 38,00, verificou R$ 5,70 e R$ 32,30, respectivamente. Para final zero aprovado, confirmou a devolução de R$ 38,00 e nenhum repasse. Os três conservaram só a cobrança de sinal. [Log](../test-results/v6-09/saldo-zero.txt).

## Verificações do candidato

| Verificação | Comando | Resultado | Saída |
| --- | --- | --- | --- |
| Domínio e estáticos | `node --test @testes` com todos os `tests/*.test.js` | 232/232 | 0 |
| Navegador | `node --test @arquivos` com todos os `tests/browser/*.test.js` | 81/81 na suíte, mais 1/1 no teste adicional abaixo | 0 |
| Navegador, concorrência do sinal | `node --test --test-name-pattern='V6-09: Pix e cartão concorrentes' tests/browser/navegacao.test.js` | 1/1, adicionado após o início da suíte completa | 0 |
| Corpus | `node --test tests/interpretacao.test.js` | 225/225 frases, 7/7 testes | 0 |
| Verificador do kit | `node SeuZeValidacaoV2/verify.cjs` | 21 aprovados e 1 skip de links simbólicos no Windows | 0 |
| Integridade do diff | `git diff HEAD --check` | Sem erros | 0 |

- Execução local | `TZ=America/Sao_Paulo`, com o cache existente do Playwright em `%LOCALAPPDATA%\ms-playwright`. O domínio integrou os testes de publicação com repositórios temporários locais. [Domínio](../test-results/v6-09/dominio-candidato.txt), [navegador](../test-results/v6-09/navegador-candidato.txt), [corpus](../test-results/v6-09/corpus.txt), [verificador](../test-results/v6-09/verificador-candidato.txt), [estado Git](../test-results/v6-09/git-final.txt).
- Kit | servidor local `py -m http.server 8174 --bind 127.0.0.1 --directory public`. O comando `node SeuZeValidacaoV2/run.cjs --url http://127.0.0.1:8174/ --suite completa --browser all --headless --skip-build` retornou 2 pelos parciais de CSP. Os SHA-256 dos 71 arquivos públicos e da rota raiz foram conferidos antes e depois da execução, com inventários idênticos. [Log do kit](../test-results/v6-09/kit-final.txt), [SHA-256 antes](../test-results/v6-09/sha256-http-antes.txt), [SHA-256 depois](../test-results/v6-09/sha256-http-depois.txt).
- Primeira rodada integral | a versão intermediária do roteiro de negociação tratou um pedido previamente preparado como novo e esperou pré-reserva. O roteiro legado voltou a comprovar a reserva e ausência de pagamento. O SIM-C08 continua a exercitar a negociação com sinal na nova contratação. [Log intermediário](../test-results/v6-09/kit-completo.txt).

## Rodada final `r-20261201193630311-9a6e`

| Motor | Jornadas | Aprovadas | Parciais | Falhas | Bloqueios | Verificações funcionais |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chromium | 40 | 40 | 0 | 0 | 0 | 371/371 |
| Firefox | 40 | 40 | 0 | 0 | 0 | 371/371 |
| WebKit | 40 | 0 | 40 | 0 | 0 | 371/371 |
| **Total** | **120** | **80** | **40** | **0** | **0** | **1.113/1.113** |

- Comparação com `5db1` | os 120 IDs foram preservados. O SIM-C02 deixou de ser parcial por M01. As 39 verificações adicionais cobrem a pré-reserva, o abatimento, as obrigações distintas, os recibos e a confirmação da reserva pelo provedor em `jornada-bruno-lia`, SIM-C01, SIM-C02, SIM-C08, SIM-O01 e SIM-P05. As 40 jornadas parciais registraram exclusivamente as recusas de estilos por CSP conhecidas do WebKit. Foram 367 recusas de estilos e zero outros erros de console ou rede. [Comparação por jornada](../test-results/v6-09/analise-comparativa.json).
- SIM-C02 e SIM-O01 | o SIM-C02 passou em 19/19 verificações por motor. O SIM-O01 passou em 25/25 por motor. Nos seis CSVs, os pagamentos aplicáveis somaram R$ 190,00 em duas transações e duas obrigações distintas, com uma conclusão física, R$ 28,50 de comissão recebida e um repasse de R$ 161,50. O SIM-O01 registrou o término em R$ 230,00, o aceite explícito de R$ 190,00 em revisão vinculada ao protocolo e a cobrança do saldo referenciada à revisão aprovada. [SIM-C02 no Chromium](../SeuZeValidacaoV2/resultados/r-20261201193630311-9a6e/casos/011-persona-c02-mariana-chr-412-dark/eventos.csv), [SIM-O01 no Chromium](../SeuZeValidacaoV2/resultados/r-20261201193630311-9a6e/casos/028-persona-o01-camila-chr-1280-light/eventos.csv).
- Integridade | 1.707 arquivos verificados por SHA-256 e 1.708 entradas no ZIP, incluindo o inventário. O disco e o ZIP conferiram com o inventário. SHA-256 do ZIP `1264551ece4190f40f2b866db4edc004c95a897644024707a0cc3628bae21061`. [Relatório HTML](../SeuZeValidacaoV2/resultados/r-20261201193630311-9a6e/relatorio.html), [resultados JSON](../SeuZeValidacaoV2/resultados/r-20261201193630311-9a6e/resultados.json), [ZIP](../SeuZeValidacaoV2/resultados/r-20261201193630311-9a6e.zip), [inventário do kit](../SeuZeValidacaoV2/resultados/r-20261201193630311-9a6e/inventario-sha256.txt), [log de integridade](../test-results/v6-09/integridade-kit.txt).

## Limites registrados

- D10 segue com a evolução geral de exportação e indicadores. O kit final teve 27 CSVs só com cabeçalho e os 21 eventos `comissao_recebida` passaram a conter centavos. A trilha completa de cada repasse está no registro financeiro do pedido. O CSV exporta o identificador do repasse, e a junção com a tentativa original continua no domínio. D11 mantém a compatibilidade de estilos no WebKit. D12 inclui a homologação final do projeto e a publicação.
- O calendário usa uma data fictícia identificada. As consultas às referências visuais ficaram registradas por fonte. Capturas externas, dispositivos físicos, observação com pessoas, integrações e publicação não fizeram parte das evidências locais.

## Entrega para aceite

A V6-09 está apta para aceite técnico no protótipo local. O código, os testes e o kit alterados constam no estado Git. `HEAD` e a referência local de `origin/main` permanecem em `01b3d7e60283a7978449c9d62d0a1cd129e8a3d9`, com as alterações na árvore de trabalho. Os logs, capturas e ZIP ficaram nas pastas locais ignoradas pelo Git. O próximo passo é o aceite do responsável antes de versionar. [Estado Git](../test-results/v6-09/git-final.txt).
