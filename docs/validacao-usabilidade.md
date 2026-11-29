# Validação de usabilidade

## Objetivo e limites

As rodadas observam se pessoas do público-alvo conseguem usar a conversa do Seu Zé para pedir um reparo, entender o que aconteceu com o pedido e se o profissional recebe informação suficiente para decidir. O protótipo simula profissionais, agenda, avaliações, verificações, contas, PINs, respostas e valores, e o entendimento das mensagens é feito por regras locais. Por isso, os resultados mostram **indícios de usabilidade com amostra pequena**. Eles não validam demanda, preço, comissão, Plano Pro nem viabilidade comercial.

## Rodadas

| Rodada | Participantes | Observação |
| --- | --- | --- |
| 1 | 5 contratantes | Primeira leitura da jornada do cliente, com cadastro e acesso |
| Correções | | Ajustes priorizados a partir da rodada 1 |
| 2 | 5 contratantes | Verifica se as correções funcionaram |
| 3 | 5 profissionais autônomos | Tarefas do profissional |

Todos os participantes devem ser de fora da turma. Informe sempre o tamanho do grupo ao relatar qualquer número.

## Preparação

1. Use a mesma versão em toda a rodada: anote o commit, que aparece como "Versão" nos controles de demonstração.
2. Use um link com relógio fixo, igual para todos, por exemplo `https://zetech.pythonanywhere.com/?relogio=2026-12-02T10:00` (quarta-feira, 10:00).
3. Antes de cada participante, toque em **Restaurar demonstração** e escolha o perfil indicado na tarefa em **Quem está usando**.
4. Avise que tudo é fictício (profissionais, valores, contas, PINs e respostas) e que a pessoa não deve informar dados pessoais reais. Os PINs de demonstração estão no painel Demo.
5. Leia o objetivo de cada tarefa sem explicar onde tocar. Registre a primeira ajuda e o momento em que ela aconteceu.

## Tarefas do cliente

| Tarefa | Perfil | Enunciado ao participante | Observação do moderador |
| --- | --- | --- | --- |
| C1 | Cliente novo (Ana) | "A torneira da cozinha está pingando. Peça ajuda para amanhã à tarde, do jeito que você escreveria para alguém." | Registre a primeira mensagem, o tempo até as opções e as perguntas que o Seu Zé fez. |
| C2 | Cliente novo (Ana) | "Escolha um profissional e diga o que pesou." | Registre a escolha, o motivo, a confiança de 1 a 5 e se a pessoa entendeu que o toque enviava um pedido. |
| C3 | Cliente novo (Ana) | "Complete o pedido." (inclui o cadastro) | Registre o tempo no Flow de cadastro, desistência e comentários. |
| C4 | Cliente novo (Ana) | "O que já aconteceu com seu pedido? O horário está garantido?" | Pergunte antes e depois do aceite (use **Simular resposta do profissional**). Registre se a pessoa distingue enviado, aceito e confirmado. |
| C5 | Mariana, sessão expirada | "A torneira voltou a pingar. Chame o mesmo profissional da última vez." | Prepare com **Expirar sessão agora**. Registre as ações até o envio, se o pedido de PIN pareceu justificado e a nota de 1 a 5 para "parece que ele lembra de mim". |
| C6 | Mariana | "Recarregue a página e responda: o que está pendente?" | Registre se a pessoa entende o aviso de retomada e encontra o pedido. |
| C7 | Mariana | "Troque para sexta de manhã." | Registre se a pessoa entende que precisa de novo aceite e nova confirmação. |

## Tarefas do profissional

| Tarefa | Perfil | Enunciado ao participante | Observação do moderador |
| --- | --- | --- | --- |
| P1 | Lia | "Chegou um pedido. Decida se atende e diga o que mais precisaria saber." | Use o cenário **Lia recebe pedido com sessão expirada** ou envie um pedido como Mariana. Registre a decisão, o tempo, as perguntas e se a pessoa pediu dados básicos (serviço, problema, região, dia, horário, valor). |
| P2 | Carlos | "Cadastre-se para receber pedidos." | Registre o tempo nas 4 telas, dúvidas e desistência. Aprove pelo painel no fim. |
| P3 | Lia | "Quanto você ganhou com o Seu Zé este mês?" | Registre se a pessoa encontra os ganhos e entende comissão e líquido. |

## Fechamento

- "Da última vez que teve esse problema, o que fez?"
- "Usaria isso? Por quê?"

## Registro por tarefa

Para cada tarefa, registre: concluiu sem ajuda (sim ou não), tempo, onde travou, primeira ajuda, falas relevantes e nota de 1 a 5. Use códigos anônimos como `C01` e `P01` e o [modelo de registro](modelo-registro.md). Os registros preenchidos, gravações e transcrições ficam **fora do repositório público**.

## Leitura dos resultados

As metas do Business Deck servem como referência de usabilidade para cada rodada:

| Indicador | Meta de usabilidade da rodada |
| --- | --- |
| Clientes que concluem o pedido sem ajuda | 80% |
| Mediana de tempo até ver as opções | até 3 minutos |
| Escolha aderente ao enunciado | 70% |
| Verificação considerada relevante (nota 4 ou 5) | 80% |
| Profissionais que decidem sem pedir dados básicos | 70% |

Leia esses números como indícios com amostra pequena (5 pessoas por grupo), sempre com o tamanho do grupo ao lado. Eles indicam onde a conversa confunde ou funciona; não são validação comercial nem evidência de demanda.

## Histórico

| Versão ou commit | Origem | Observação | Decisão ou melhoria | Próxima verificação |
| --- | --- | --- | --- | --- |
| v1 | Escopo inicial | Conversa guiada com dados fixos | Base para a v2 | |
| v2 | Revisão do protótipo | Conversa livre no padrão do WhatsApp | Base para a v3 | |
| v3 | Revisão do protótipo | Conversa mais curta, cadastro e acesso por Flows, retomada e entendimento mais amplo | Rodada 1 com contratantes | Observar C1 a C7 |
| | | | | |

As sessões com participantes ainda não aconteceram. As metas acima ainda precisam ser observadas.
