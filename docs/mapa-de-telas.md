# Mapa de telas

Cada tela do fluxo principal, na ordem em que aparece, com uma frase de explicação. Os nomes entre parênteses são os do roteiro de capturas (seção 14.6 da especificação).

## Cliente

| # | Tela | Explicação |
| --- | --- | --- |
| 1 | Conversa vazia com o aviso de demonstração (`vazia`) | Abertura do WhatsApp com o Seu Zé: um aviso amarelo no topo diz que é uma demonstração acadêmica e leva ao perfil comercial. |
| 2 | Mensagem do cliente | A pessoa escreve o problema, o lugar e o horário do jeito dela, numa mensagem só. |
| 3 | Opções de profissionais (`opcoes`) | O Seu Zé responde com até três profissionais compatíveis, com avaliação, experiência, horário e estimativa de mão de obra; tocar no nome envia o pedido. |
| 4 | Pedido de cadastro | Na primeira vez, o Seu Zé explica que precisa criar a conta e oferece o botão **Fazer cadastro**. |
| 5 | Flow de cadastro (`flow-cadastro`) | Uma tela do WhatsApp Flows com nome já preenchido, e-mail opcional, região, ponto de referência opcional, o PIN atribuído e os termos. |
| 6 | Pedido enviado (`enviado`) | Confirmação de que o pedido foi para o profissional, lembrando que nada fica reservado antes do aceite e da confirmação. |
| 7 | Aceite (`aceite`) | O Seu Zé avisa que o profissional aceitou, mostra a estimativa e pede a confirmação. |
| 8 | Confirmação (`confirmacao`) | Atendimento confirmado, com nome, dia, hora e endereço de demonstração. |
| 9 | Pós-serviço | Depois do horário, o Seu Zé pergunta se deu certo e oferece a avaliação de 1 a 5 ou o relato de um problema. |
| 10 | Perfil comercial (`perfil`) | Foto do personagem, descrição do serviço e o bloco "Sobre esta conta", com os avisos da demonstração e de privacidade. |
| 11 | Lista de conversas (`lista`) | A conversa do Seu Zé na lista, com a prévia do estado do pedido. |
| 12 | Minha conta | Flow com pedidos em andamento, histórico, dados, preferências, encerrar sessão e excluir dados. |
| 13 | Acesso com PIN | Flow que pede o PIN de demonstração quando a sessão terminou, e depois volta ao ponto exato da conversa. |

## Profissional

| # | Tela | Explicação |
| --- | --- | --- |
| 1 | Pedido recebido (`pedido-recebido`) | Mensagem modelo "Novo pedido de Mariana" com o problema, a região, o horário, a urgência, as fotos, a estimativa e os botões Aceitar, Outro horário e Recusar. |
| 2 | Aceite enviado | O Seu Zé confirma que avisou o cliente e que o serviço fica garantido quando chegar a confirmação. |
| 3 | Serviço confirmado | Aviso com o nome do cliente, o horário e a região; o endereço vem quando o profissional pergunta. |
| 4 | Conclusão e valor | Depois do horário, **Concluí** e o valor final; o Seu Zé mostra a comissão e o valor líquido. |
| 5 | Cadastro do profissional | Quatro telas de Flow: seus dados, o que você faz, onde e quando, e valor e termos; depois, análise e aprovação pela equipe. |
| 6 | Conta do profissional | Flow com pedidos, agenda, ganhos do mês, perfil e Plano Pro (proposta em estudo). |

## Demonstração (fora do WhatsApp)

| # | Tela | Explicação |
| --- | --- | --- |
| 1 | Faixa de identificação | Linha fina acima do WhatsApp com quem está usando, o atalho ⇄ para o outro lado do atendimento e o botão Demo. |
| 2 | Painel Demo (`painel`) | Atendimento atual, perspectiva e conta, aparência, cenários e opções de teste recolhidas; no celular é uma folha inferior, no computador fica ao lado da conversa. |
