# Validação de usabilidade

## Objetivo e escopo

O protótipo permite observar se uma conversa centralizada ajuda o cliente a encontrar e reservar um serviço residencial e se o pedido dá ao profissional informação suficiente para decidir. A jornada passa pela descrição, localização e disponibilidade, revisão, comparação, solicitação, decisão do profissional, confirmação pelo cliente e conclusão simulada. O roteiro também cobre correção de dados, ausência de oferta, recusa e cancelamento.

A página abre na conversa vazia do cliente. A pessoa inicia o atendimento com uma saudação ou com a descrição da necessidade. Respostas rápidas, listas de opções e o campo de mensagem permitem progredir no pedido. A lista curta permite comparar horário, mão de obra, escopo e verificação simulada. Na conversa do profissional, a pessoa lê o pedido e responde. Os passos separados de solicitação, aceite e confirmação permitem verificar quando cada participante entende que a reserva ocorreu. A fotografia é opcional e pode ser enviada pelo botão de anexo usando uma imagem local de demonstração.

Agenda, verificação, resposta automática, reserva e conclusão são simuladas. A agenda fixa facilita repetir as tarefas. O campo de mensagem aceita texto em todas as etapas. Regras locais reconhecem expressões comuns conforme a etapa e pedem esclarecimento quando necessário. O perfil do Seu Zé usa um avatar provisório, contém a identificação acadêmica e pode ser fechado sem perder a conversa. A aplicação não mede oferta real, qualidade do atendimento, intenção de pagamento ou viabilidade comercial. Os dados duram até recarregar a página. Os registros de pesquisa ficam fora da aplicação e do repositório público.

## Hipóteses a avaliar

- **Cliente.** Quando preciso resolver um problema em casa, quero encontrar um profissional compatível e confiável sem precisar contatar várias pessoas, para contratar com menos esforço e insegurança.
- **Profissional.** Quando recebo uma oportunidade de serviço, quero ter informações suficientes sobre o pedido e suas condições, para decidir rapidamente se consigo atendê-lo.

As observações das tarefas podem confirmar dificuldades ou sugerir ajustes no protótipo. Uma tarefa simulada, sozinha, não valida a operação comercial ou as hipóteses de receita.

## Planejamento das rodadas

Previsão de 10 potenciais contratantes e 6 profissionais, distribuídos em rodadas sugeridas de 5, 5 e 6 participantes. Uma distribuição possível é 3 contratantes e 2 profissionais na primeira rodada, 3 e 2 na segunda, 4 e 2 na terceira. Registre o commit testado em cada sessão. Use o mesmo modelo para acompanhar, separadamente, os participantes da operação assistida quando essa etapa for organizada.

Reinicie a demonstração entre participantes e informe que o cenário, as pessoas e os valores são fictícios. Peça que a pessoa use apenas dados do cenário. Para as tarefas do cliente, comece na conversa vazia e observe como a pessoa inicia o atendimento. Para testar a conversa do profissional isoladamente, prepare o exemplo de Lia nos cenários de demonstração. Leia o objetivo de cada tarefa sem explicar onde clicar. Registre a primeira ajuda e o momento em que ocorreu. Se for necessário intervir para prosseguir, preserve o resultado da tentativa inicial.

Ao fim de cada rodada, agrupe problemas com contexto semelhante. Priorize bloqueios e confusões de maior impacto, estimando o esforço de correção. Anote a decisão e o próximo teste no histórico de melhorias. Compare resultados por versão e informe o tamanho de cada grupo.

## Tarefas

| Papel | Enunciado ao participante | Observação do moderador |
| --- | --- | --- |
| Cliente | Uma torneira está pingando em uma residência no Centro. Você pode receber um profissional hoje à tarde. Encontre alguém para atender. | Cronometre do início da tarefa até a primeira lista correta, com Joana, Rui e Lia. Observe a primeira mensagem, a escolha entre digitação e opções, as dúvidas sobre foto e os pedidos de ajuda. |
| Cliente | Compare os atendimentos. Escolha uma opção que sirva para você e explique o que pesou na decisão. | Registre opção, aderência às condições e leitura de horário, preço, escopo e verificação. Após a decisão, pergunte quão relevante foi a verificação e por quê. |
| Cliente | Solicite o atendimento. Diga o que já aconteceu e se você considera o horário reservado. Depois de receber a resposta, finalize a reserva se quiser prosseguir. | Aceite o pedido pela perspectiva do profissional. Pergunte pelo estado antes da resposta, após o aceite e após a confirmação. Observe se o cliente distingue os três momentos. |
| Cliente | O reparo foi realizado. Registre que o atendimento terminou. | Continue da reserva confirmada. Observe se a pessoa identifica a conclusão e entende que os valores são simulados. |
| Cliente | O profissional escolhido não poderá atender. Continue procurando para o mesmo serviço. | Prepare outro pedido pendente e recuse pela perspectiva profissional. Observe se a pessoa encontra outra opção e mantém as informações. |
| Cliente | Você procura uma troca de luminária na Vila Nova hoje pela manhã. Se a busca não der certo, considere amanhã no mesmo período. | Reinicie antes desta tarefa. Observe se a pessoa entende a ausência de oferta e muda apenas o dia, mantendo a descrição. |
| Profissional | Chegou um pedido para hoje. Leia as informações e decida se pode atender. Explique quais dados usou e o que ainda precisaria perguntar. | Use o pedido de Lia, ou o pedido enviado por um cliente. Registre decisão, tempo, campos ausentes e perguntas básicas. |

## Indicadores e metas planejadas

| Indicador | Como registrar | Meta |
| --- | --- | --- |
| Pedido guiado sem ajuda | Contratantes que chegam à reserva confirmada com os dados do enunciado sem orientação sobre o uso da interface, entre os que iniciaram a tarefa. A decisão do profissional é parte do cenário. | Pelo menos 80% |
| Tempo até a lista correta | Mediana do tempo dos contratantes que chegaram à primeira lista correta. Informe também quantos não chegaram. | Até 3 minutos |
| Escolha aderente | Contratantes que escolhem uma oferta compatível com as condições do enunciado, entre os que iniciaram a tarefa de comparação. | Pelo menos 70% |
| Relevância da verificação | Pergunta após a escolha, em escala de 1 a 5. Registre respostas 4 e 5 como relevantes, o denominador com respostas válidas e os casos sem resposta. | Pelo menos 80% |
| Decisão com dados suficientes | Profissionais que aceitam ou recusam sem precisar pedir categoria, descrição, região, disponibilidade, horário, preço ou escopo, entre os que iniciaram a tarefa. | Pelo menos 70% |

## Registro e histórico

Use o [modelo de registro](modelo-registro.md) para preencher as sessões depois da coleta. A tabela abaixo registra a linha de base e serve para acompanhar futuras mudanças.

| Versão ou commit | Origem | Observação | Decisão ou melhoria | Próxima verificação |
| --- | --- | --- | --- | --- |
| Primeira entrega | Escopo inicial | Avaliar o entendimento do pedido e a transição entre solicitação, aceite e reserva. | Implementados os dois pontos de vista, estados explícitos, revisão e recuperação de exceções. | Observar a primeira rodada com participantes. |
| Primeira entrega | Revisão do escopo | A conversa deve começar assim que a página abre e preservar as formas de interação de um atendimento por mensagem. | Abertura direta no chat, composição de mensagens, opções dentro da conversa, decisão do profissional no chat e controles acadêmicos externos. | Observar se o cliente identifica a primeira ação e se o profissional identifica onde responder. |
| Refinamento da conversa | Revisão do escopo | O cliente deve iniciar o atendimento espontaneamente e continuar podendo digitar. | Conversa inicial vazia, mais respostas digitadas, foto enviada pelo cliente e identificação acadêmica no perfil. | Observar como o cliente inicia o atendimento, como reage a pedidos de esclarecimento e se identifica o anexo. |
| | | | | |

As sessões com participantes estão previstas para rodadas futuras. As metas acima ainda precisam ser avaliadas.
