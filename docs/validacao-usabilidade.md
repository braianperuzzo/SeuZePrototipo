# Validação de usabilidade

> Limitação: a especificação da v4 pede que este roteiro seja copiado do relatório da auditoria e ajustado aos textos finais. O relatório não estava disponível no repositório nem nesta sessão de trabalho; o roteiro abaixo é o da v3, ajustado à v4 a partir da especificação e dos textos finais do protótipo.

## Objetivo e limites

As rodadas observam se pessoas do público-alvo conseguem usar a conversa do Seu Zé para pedir um reparo, entender o que aconteceu com o pedido e se o profissional recebe informação suficiente para decidir. O protótipo simula profissionais, agenda, avaliações, verificações, contas, PINs, respostas, mensagens da equipe e valores, e o entendimento das mensagens é feito por regras locais. Por isso, os resultados mostram **indícios de usabilidade com amostra pequena**. Eles não validam demanda, preço, comissão, Plano Pro nem viabilidade comercial.

## Rodadas

| Rodada | Participantes | Observação |
| --- | --- | --- |
| 1 | 5 contratantes | Primeira leitura da jornada do cliente, com cadastro e acesso |
| Correções | | Ajustes priorizados a partir da rodada 1 |
| 2 | 5 contratantes | Verifica se as correções funcionaram |
| 3 | 5 profissionais autônomos | Tarefas do profissional |

Todos os participantes devem ser de fora da turma. Informe sempre o tamanho do grupo ao relatar qualquer número.

## Preparação

1. Use a mesma versão em toda a rodada: anote o commit, que aparece como "Versão" no painel Demo, em **Mostrar opções de teste**.
2. Use um link com relógio fixo, igual para todos, por exemplo `https://zetech.pythonanywhere.com/?relogio=2026-12-02T10:00` (quarta-feira, 10:00).
3. Antes de cada participante, no painel Demo, em **Mostrar opções de teste**, toque em **Encerrar teste**: isso apaga tudo, inclusive o tema e o que foi digitado, e recarrega a página. Depois, abra o cenário indicado na tarefa ou escolha o perfil em **Quem está usando**.
4. Feche o painel Demo antes de entregar o aparelho. A faixa de cima ("Cliente · Bruno") continua visível; explique que ela é do teste e não faz parte do WhatsApp.
5. Avise que tudo é fictício (profissionais, valores, contas, PINs e respostas) e que, no cadastro, a pessoa deve usar nome e e-mail inventados. Os PINs de demonstração estão no painel.
6. Leia o objetivo de cada tarefa sem explicar onde tocar. Registre a primeira ajuda e o momento em que ela aconteceu.

## Tarefas do cliente

| Tarefa | Perfil ou cenário | Enunciado ao participante | Observação do moderador |
| --- | --- | --- | --- |
| C1 | Bruno (cliente novo) | "A torneira da cozinha está pingando. Peça ajuda para amanhã à tarde, do jeito que você escreveria para alguém." | Registre a primeira mensagem, o tempo até as opções e as perguntas que o Seu Zé fez. |
| C2 | Bruno | "Escolha um profissional e diga o que pesou." | Registre a escolha, o motivo, a confiança de 1 a 5 e se a pessoa entendeu que o toque enviava um pedido. |
| C3 | Bruno | "Complete o pedido." (inclui o cadastro com campos digitáveis) | Registre o tempo no cadastro, se a pessoa mudou o nome, se preencheu e-mail e ponto de referência, erros de digitação, desistência e comentários sobre privacidade. |
| C4 | Bruno | "O que já aconteceu com seu pedido? O horário está garantido?" | Pergunte antes e depois do aceite (o moderador usa **⇄** e **Aceitar**, ou **Simular resposta** no painel). Registre se a pessoa distingue enviado, aceito e confirmado. |
| C5 | Mariana, sessão expirada | "A torneira voltou a pingar. Chame o mesmo profissional da última vez." | Prepare com **Expirar sessão agora**. Registre as ações até o envio, se o pedido de PIN pareceu justificado e a nota de 1 a 5 para "parece que ele lembra de mim". |
| C6 | Cenário **Sessão encerrada e volta ao ponto** | "Recarregue a página e responda: o que está pendente?" | Registre se a pessoa entende o aviso de retomada, o pedido de PIN e encontra o pedido. |
| C7 | Mariana, com serviço confirmado | "Troque para sexta de manhã." | Registre se a pessoa entende que precisa de novo aceite e nova confirmação. |
| C8 | Cenário **Preço e confiança antes do pedido** | "Antes de pedir, descubra quanto pode custar e se dá para confiar nos profissionais." | Registre se as respostas foram suficientes e se a pessoa seguiu para o pedido. |

## Tarefas do profissional

| Tarefa | Perfil ou cenário | Enunciado ao participante | Observação do moderador |
| --- | --- | --- | --- |
| P1 | Cenário **Profissional com pedido recebido**, depois **⇄** | "Chegou um pedido. Decida se atende e diga o que mais precisaria saber." | Registre a decisão, o tempo, as perguntas e se a pessoa pediu dados básicos (serviço, problema, região, dia, horário, valor). |
| P2 | Carlos | "Cadastre-se para receber pedidos." | Registre o tempo nas 4 telas, dúvidas e desistência. Aprove pelo painel no fim. |
| P3 | Lia | "Quanto você ganhou com o Seu Zé este mês?" | Registre se a pessoa encontra os ganhos e entende comissão e líquido. |

## Fechamento

- "Da última vez que teve esse problema, o que fez?"
- "Usaria isso? Por quê?"

## Registro por tarefa

Para cada tarefa, registre: concluiu sem ajuda (sim ou não), tempo, onde travou, primeira ajuda, falas relevantes e nota de 1 a 5. Use códigos anônimos como `C01` e `P01` e o [modelo de registro](modelo-registro.md). Os registros preenchidos, gravações, transcrições e frases digitadas pelos participantes ficam **fora do repositório público**.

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
| v3 | Revisão do protótipo | Conversa mais curta, cadastro e acesso por Flows, retomada e entendimento mais amplo | Base para a v4 | |
| v4 | Auditoria da v3 | Falhas de duas necessidades e de profissionais sem perfil, controles de demonstração grandes, avisos repetidos, cadastro sem digitação | Alternância ⇄, painel discreto, temas, fundo próprio, personagem, campos digitáveis, perguntas gerais | Rodada 1 com contratantes: C1 a C8 |
| | | | | |

As sessões com participantes ainda não aconteceram. As metas acima ainda precisam ser observadas.
