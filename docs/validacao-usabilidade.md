# Validação de usabilidade

## Objetivo e limites

As rodadas observam se pessoas do público-alvo conseguem usar a conversa do Seu Zé para pedir um reparo e se o profissional recebe informação suficiente para decidir. O protótipo simula profissionais, agenda, avaliações, verificações, respostas e valores. Por isso, os resultados mostram **indícios de usabilidade com amostra pequena**. Eles não validam demanda, preço, comissão, Plano Pro nem viabilidade comercial.

## Rodadas

| Rodada | Participantes | Observação |
| --- | --- | --- |
| 1 | 5 contratantes | Primeira leitura da jornada do cliente |
| Correções | | Ajustes priorizados a partir da rodada 1 |
| 2 | 5 contratantes | Verifica se as correções funcionaram |
| 3 | 5 ou 6 profissionais autônomos | Tarefa do profissional |

Todos os participantes devem ser de fora da turma. Informe sempre o tamanho do grupo ao relatar qualquer número.

## Preparação

1. Use a mesma versão em toda a rodada: anote o commit (aparece como "Versão" nos controles de demonstração).
2. Use um link com relógio fixo, igual para todos, por exemplo `https://zetech.pythonanywhere.com/?relogio=2026-12-02T10:00` (uma quarta-feira às 10:00).
3. Toque em **Reiniciar** entre participantes.
4. Antes de começar, avise que tudo é fictício (profissionais, valores e respostas) e que a pessoa não deve informar dados pessoais reais.
5. Leia o objetivo de cada tarefa sem explicar onde tocar. Registre a primeira ajuda e o momento em que ela aconteceu.

## Tarefas do cliente

| Tarefa | Enunciado ao participante | Observação do moderador |
| --- | --- | --- |
| C1 | Você mora na Zona Sul e a torneira da cozinha está pingando. Peça um conserto para amanhã à tarde. | Cronometre do início até a lista de opções. Observe a primeira mensagem, a escolha entre digitar e tocar e as dúvidas. |
| C2 | Compare as opções e escolha uma. Diga em voz alta o que pesou na sua decisão. | Registre a opção, a aderência ao enunciado e a leitura de horário, estimativa, avaliação e verificação. Depois, pergunte quão relevante foi a verificação (1 a 5). |
| C3 | Diga em que situação está o seu pedido em cada momento. | Pergunte depois do envio, depois do aceite e depois da confirmação. Use **Simular resposta do profissional** ou a perspectiva Profissional para responder. Observe se a pessoa distingue enviado, aceito e confirmado. |
| C4 | Mudou o plano: remarque para sexta de manhã. | Observe se a pessoa entende que precisa de nova confirmação. |
| C5 | O serviço aconteceu. Conte como foi. | Use **Avançar para depois do serviço** e **Simular resposta do profissional**. Observe a leitura do valor final e a avaliação. |

## Tarefa do profissional

| Tarefa | Enunciado ao participante | Observação do moderador |
| --- | --- | --- |
| P1 | Você recebeu um pedido pelo WhatsApp. Decida se atende e diga o que mais precisaria saber. | Use o cenário **Profissional com pedido recebido**. Registre a decisão, o tempo, as perguntas feitas e se a pessoa pediu dados básicos (serviço, problema, região, dia, horário, valor). |

## Registro por tarefa

Para cada tarefa, registre: concluiu sem ajuda (sim ou não), tempo, onde travou, primeira ajuda, falas relevantes e nota de 1 a 5. Use códigos como `C01` e `P01` e o [modelo de registro](modelo-registro.md). Os registros preenchidos, gravações e transcrições ficam **fora do repositório público**.

## Leitura dos resultados

As metas do Business Deck servem como referência de usabilidade para cada rodada:

| Indicador | Meta de usabilidade da rodada |
| --- | --- |
| Clientes que concluem o pedido sem ajuda | 80% |
| Mediana de tempo até ver as opções | até 3 minutos |
| Escolha aderente ao enunciado | 70% |
| Verificação considerada relevante (nota 4 ou 5) | 80% |
| Profissionais que decidem sem pedir dados básicos | 70% |

Leia esses números como indícios com amostra pequena (5 ou 6 pessoas por grupo), sempre com o tamanho do grupo ao lado. Eles indicam onde a conversa confunde ou funciona; não são validação comercial nem evidência de demanda.

## Histórico

| Versão ou commit | Origem | Observação | Decisão ou melhoria | Próxima verificação |
| --- | --- | --- | --- | --- |
| v1 | Escopo inicial | Conversa guiada com dados fixos | Base para a v2 | |
| v2 | Revisão do protótipo | Conversa livre no padrão do WhatsApp, agenda com cobertura ampla, relógio real e reprodutível, alterações e emergências tratadas | Rodada 1 com contratantes | Observar C1 a C5 |
| | | | | |

As sessões com participantes ainda não aconteceram. As metas acima ainda precisam ser observadas.
