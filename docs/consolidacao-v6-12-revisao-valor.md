# Seu Zé · V6-12 · Corretiva da revisão do valor final

Registro da corretiva pontual que separa a confirmação da realização do aceite dos novos valores e abre a solicitação de revisão direto no formulário. Complementa a [consolidação V6-12](consolidacao-v6-12.md#tm01--saldo-após-mudança-da-composição-de-bruno-e-elias), que permanece como registro da correção TM01.

## Problema observado

Num percurso manual com Bruno e Joana, o valor combinado era R$ 150 e o sinal de R$ 30 foi confirmado. Joana concluiu com R$ 300 de mão de obra e R$ 150 de materiais, fora das condições acordadas. A conversa de Bruno oferecia **Está certo** com o texto "Ao aprovar, você também confirma que o serviço foi realizado". O toque registrava a realização, mas não aceitava os R$ 450: a política financeira continuava bloqueando a cobrança. O rótulo sugeria aprovação de valor, e a mensagem seguinte pedia para **Solicitar revisão**.

**Solicitar revisão** levava a um segundo cartão, **Contestar valor**, e só esse cartão abria o formulário. As mensagens trocadas usavam o vocabulário da contestação, sem dizer quem devia agir em seguida.

O percurso financeiro foi completado manualmente: revisão justificada por Joana, aceite de Bruno, saldo de R$ 420, comissão de R$ 45 e repasse de R$ 405. Os identificadores observados naquela rodada (`RC-TX-C0010`, `RP-R0013`) são evidência histórica do percurso. Eles não constam no código nem nas expectativas dos testes, que derivam os identificadores do próprio estado.

## Alteração

| Momento | Antes | Depois |
|---|---|---|
| Fechamento fora do acordo, visto pelo cliente | "… Está certo? Ao aprovar, você também confirma que o serviço foi realizado." · **Está certo** | "O valor apresentado ficou fora do combinado e precisa de revisão antes do pagamento. Confirmar a realização registra que o serviço foi feito. O aceite dos novos valores acontece depois da revisão." · **Confirmar realização** |
| Fechamento dentro do acordo | **Está certo** | Sem mudança |
| Depois da confirmação | Mensagem com **Solicitar revisão**, que gerava o cartão **Contestar valor** | "Realização confirmada ✅ … Nenhuma cobrança do saldo foi criada. O sinal … continua registrado no recibo …" · **Solicitar revisão** já é o formulário |
| Formulário | "Contestar valor", final **Enviar** | "Solicitar revisão do valor", resumo com combinado e valor apresentado, quem recebe e o que acontece depois, final **Enviar solicitação**, sem **Voltar** |
| Fechar sem enviar | Sem retorno | "A solicitação não foi enviada e a Joana não foi avisada. Quando quiser, toque em Solicitar revisão." O cartão continua disponível |
| Envio | Mensagem de contestação | "Solicitação de revisão enviada à Joana ✅ Agora a Joana precisa corrigir ou justificar os valores …" |
| Profissional, ao receber | Mensagem de contestação | "Bruno confirmou a realização e solicitou a revisão do valor." e a explicação de **Corrigir valor** e **Justificar valor**, com conferência antes do envio |
| Formulário do profissional | Campos sem explicação ao manter os valores | Aviso de que os valores serão mantidos com a justificativa escolhida e nota de que o cliente só recebe depois de **Enviar revisão** |
| Aceite pelo cliente | Composição revisada e total | Combinado original, composição revisada, diferença do combinado, justificativa, total, sinal, **Saldo a pagar após o aceite** e efeito de **Aceitar condições** |

A contestação antes da confirmação (**Tem algo errado**, **Serviço incompleto**) mantém o vocabulário e o percurso anteriores. O registro de domínio continua o mesmo: a solicitação gera a mesma ocorrência `divergencia_valor` e o mesmo evento de contestação. Muda a apresentação ao cliente e ao profissional.

**Abertura direta para o profissional.** **Abrir revisão** continua em duas etapas. A abertura direta pularia a verificação de sessão feita no toque, coberta pelo teste de sessão vencida da V6-08. O cartão de formulário também comporta uma única ação, e o profissional escolhe entre corrigir, justificar e pedir ajuda. Os textos do cartão foram ajustados para nomear a escolha e o efeito.

### Arquivos

| Arquivo | Mudança |
|---|---|
| `public/js/data/flows.js` | Tela `revisao` no formulário `contestacao_valor`. Textos de apoio em `revisao_valor`. |
| `public/js/dialog.js` | `abrirContestacao` aceita o texto da mensagem e abre a tela de revisão quando o fechamento aguarda solicitação. `fecharFlow` avisa uma vez que nada foi enviado. Cartão do profissional com escolha e efeito. |
| `public/js/conversa/pagamento.js` | `aguardaSolicitacaoRevisao`, textos de confirmação, solicitação, resposta, aceite e retomada. Os valores exibidos vêm das funções financeiras existentes. |
| `tests/dialog.test.js`, `tests/percursos.test.js` | Quatro testes novos e ajuste de rótulos em dois existentes. |
| `tests/browser/navegacao.test.js` | Teste de navegador em desktop claro e 360 × 640 escuro. |

## Garantias preservadas

- Nenhuma cobrança do saldo antes do aceite válido da revisão vigente. A confirmação da realização não aprova valores.
- O acordo original, o sinal e seu recibo não mudam. O sinal não é cobrado de novo nem descontado duas vezes.
- Abrir e fechar o formulário não cria ocorrência, evento, aviso ao profissional, aceite ou cobrança.
- Um segundo envio, um toque repetido ou um aceite de revisão substituída não duplica ocorrência, obrigação, pagamento, comissão ou repasse.
- A interface não calcula valores próprios. Saldo, comissão e repasse continuam derivados do domínio.
- Nenhum tratamento especial para nomes, pedidos ou valores do percurso de referência.

## Testes preparados

| Teste | Cobre |
|---|---|
| `V6-12 revisão: fechamento igual aos R$ 150 acordados mantém o caminho simples` | **Está certo** permanece no fechamento regular. |
| `V6-12 revisão: confirmar realização não aceita os novos valores e Solicitar revisão já é o formulário` | Confirmação sem aceite, formulário direto, fechamento sem efeitos, erro de campo, recarga, envio único, recebimento pela profissional e reenvio sem duplicidade. |
| `V6-12 revisão: Joana justifica R$ 450, Bruno aceita, paga R$ 420 e a Joana recebe R$ 405` | Percurso de referência com sinal de R$ 30, comissão de R$ 45, aceite repetido e contagem de eventos. |
| `V6-12 revisão: Tem algo errado continua sendo contestação antes da confirmação` | Contestação anterior à confirmação. |
| `D1: fechamento com material guarda a composição sem criar cobrança ou comissão` | Ajustado ao novo rótulo e à nova mensagem. |
| `V6-12 revisão (motor, desktop claro / 360 × 640 escuro): …`, em Chromium, Firefox e WebKit | Foco inicial e devolvido, ausência de **Voltar**, fechamento, reabertura e envio pelo teclado, erro acessível, recarga, resposta da profissional, aceite e cobrança. O cenário de navegador não tem sinal; o caso com sinal está no teste Node. |

Na preparação, as rodadas dirigidas Node e a do navegador Chromium passaram no ambiente local. A suíte Node completa teve uma única falha esperada, `tests/publicar.test.js`, porque o manifesto V6 ainda descreve os bytes públicos anteriores. A correspondência volta com a regeneração do manifesto depois do commit, pelo gerador existente. Suítes completas, outros motores, matriz, verificador e inspeção manual ficam com Braian. No fechamento D12c, o teste de navegador passou a cobrir os três motores, sem execução nesta preparação.

## Critérios de aceite

- O fechamento fora do acordo oferece **Confirmar realização**, e a mensagem diz que o aceite dos valores vem depois.
- **Solicitar revisão** abre o formulário com foco no primeiro campo. Fechar não envia nada e o cartão continua disponível.
- **Enviar solicitação** gera uma ocorrência e um aviso à profissional, que vê **Justificar valor**, **Corrigir valor** e **Pedir ajuda à ZeTech**.
- A tela de aceite mostra combinado, composição revisada, diferença, justificativa, total, sinal, saldo e efeito.
- No percurso de referência: R$ 450 aceitos, saldo de R$ 420, comissão de R$ 45, repasse de R$ 405, sinal de R$ 30 com o recibo original e nenhuma duplicidade.
- Recarregar ou trocar de perfil em cada etapa retoma o mesmo ponto, sem abrir formulário sozinho.

## Roteiro manual

Use janela privada e uma rodada própria. O avanço de horário usa o relógio da demonstração, não a hora real.

1. **Menu de Demonstração → Recursos avançados → Cenários de teste**, carregue **Cliente novo com cadastro** e use o modo **Moderado**.
2. Envie "Minha descarga está com defeito, em Caxias do Sul, amanhã à tarde". Escolha **Pedir à Joana** e conclua o cadastro fictício de Bruno.
3. Pelo **⇄**, aceite como Joana. Como Bruno, **Negociar valor** com "Meu orçamento é de R$ 150." e **Enviar proposta**. Como Joana, **Aceitar R$ 150**. Como Bruno, **Seguir com a reserva**, **Ver pagamento** e pague o Pix de teste de **R$ 30**.
4. **Recursos avançados → Sessão e relógio → Avançar para depois do serviço**.
5. Como Joana, **Concluí → Outro valor**, R$ 300 de mão de obra, **Teve material** com R$ 150.
6. Como Bruno, leia a mensagem e toque em **Confirmar realização**. Confira que nenhuma cobrança foi criada e que o sinal continua no recibo.
7. Toque em **Solicitar revisão**. O formulário abre direto. Feche e confira a mensagem. Recarregue e reabra pelo mesmo cartão.
8. Tente enviar sem motivo, confira o erro. Escolha o motivo e toque em **Enviar solicitação**.
9. Como Joana, confira a mensagem, toque em **Justificar valor → Abrir revisão**, escolha a justificativa, **Conferir revisão** e **Enviar revisão**.
10. Como Bruno, confira combinado de R$ 150, composição de R$ 450, diferença, justificativa, sinal de R$ 30 e saldo de **R$ 420**. Toque em **Aceitar condições**.
11. **Ver pagamento**, pague R$ 420, acompanhe a liquidação e confira o repasse de **R$ 405** e a comissão de **R$ 45** na Operação e na conversa de Joana. Avalie.
12. Recarregue em 6, 8, 9 e 10 e troque de perfil entre as etapas. Repita em tela pequena, tema escuro e só com teclado (Tab, Shift+Tab, Enter, Esc).

## Publicação e manifesto

Nada foi publicado. A versão pública continua a referência `1454d91`, com TM01. A corretiva muda bytes públicos e só deve ser publicada depois da validação e da autorização de Braian.

A corretiva foi registrada em `37d9ed6104545bd7017a8f1d119f5dc231dde926`. O manifesto gerado para esse commit entrou em `c2545eb4161cf6f544416c320d81f746245bf90b`, com 71 arquivos, 1.763.943 bytes e candidato `local-sha256-5341e9a82104aadee70bafc0333fad375c4a416b8e8b7473a12adba168fc181a`. Uma nova geração estática para `37d9ed6` reproduziu o arquivo byte a byte.

A correção D12c muda outros quatro arquivos públicos e substitui esse candidato antes da homologação. A homologação e a publicação valem para o candidato final, que reúne a corretiva e a D12c. Registro, manifesto, publicação e restauração estão em [Candidato final e situação da publicação](consolidacao-v6-12.md#candidato-final-e-situação-da-publicação). Para publicar, nenhum comando usa `37d9ed6`: o SHA vem do manifesto vigente.

## Pendências

- Execução das suítes completas, do navegador nos três motores, da matriz e do verificador, no candidato final.
- Inspeção manual em aparelhos e com tecnologia assistiva.
- Decisão sobre a abertura direta para o profissional, mantida em duas etapas.

Implementação, testes e este registro foram preparados com assistência do Claude (Anthropic), sob revisão de Braian.
