# Decisões da versão 3

Registro da linha de base, das decisões menores que a especificação da v3 não cobre por completo e dos resultados. Cada decisão traz o motivo e a alternativa descartada.

## Linha de base (etapa 0)

- Commit base: `f7761c2` (merge do PR #3 na `main`, posterior a `4727035`), branch `v3-conversa-flows`.
- Node.js 26.13.1, Playwright 1.62.1 (instalado só para os testes).
- Testes da v2 antes de qualquer mudança:
  - `node --test tests/*.test.js`: 99 testes, 99 aprovados, 0 falhas.
  - `node --test tests/browser/navegacao.test.js`: 30 testes, 30 aprovados, 0 falhas (Chromium).
- Medição da v2 pelo critério da seção 5.10, com a mensagem de referência ("Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro e queria amanhã à tarde."), relógio em quarta 02/12/2026 10:00, na interface a 375 x 812:

| Jornada da v2 até a confirmação | Ações do cliente | Mensagens do Seu Zé |
| --- | --- | --- |
| Única (a v2 não tem contas) | 8: enviar mensagem, Seguir sem foto, Buscar profissionais, abrir a lista Escolher, marcar a linha, Enviar na lista, Enviar pedido, Confirmar | 13 |

A resposta do profissional foi simulada pelo painel Demo, que não conta como ação do cliente.

## Conjunto exploratório

`tests/exploratorio.json` foi escrito e versionado antes de qualquer mudança nas regras de interpretação, inclusive antes das correções B1 a B5. O commit que o criou está registrado abaixo, na seção de resultados. As frases e expectativas não são editadas depois desse commit; frases novas só podem ser acrescentadas ao fim.

Composição (91 frases): 15 com erros de digitação ou abreviações, 10 ambíguas, 10 correções, 10 com duas necessidades, 10 referências ao histórico, 10 mudanças de contexto, 15 descrições indiretas, 7 de risco (5 emergências e 2 falsos positivos) e 4 de urgência (3 falsos positivos com "agora" e 1 urgência real).

## Decisões

| Decisão | Motivo | Alternativa descartada |
| --- | --- | --- |
| O conjunto exploratório veio antes de qualquer regra nova, inclusive B1 a B5 | Pedido explícito do responsável e da seção 13.3 | Escrever as frases depois das regras |
| Problemas genéricos por área (`hidraulica_geral` e similares) | O pedido não guarda texto livre; "categoria com problema genérico" precisa de um código | Guardar a descrição digitada |
| Pergunta de contexto só para vazamento e registro (vazão) e para tomada, interruptor e disjuntor (alcance) | Seção 5.6: só quando muda urgência ou especialidade | Uma pergunta por área, como na v2 |
| "Sem parar" e "Casa toda" marcam urgência; vazamento orienta fechar o registro de água "se der para fazer com segurança"; falta de luz orienta não mexer no quadro nem na fiação | Seção 5.6, mantendo a regra conservadora da v2 para eletricidade | Orientar mexer no quadro |
| Dois problemas de áreas diferentes viram dois pedidos; da mesma área, um pedido com o segundo nos detalhes (`mais:`) | Um profissional da mesma área resolve os dois numa visita | Sempre dois pedidos |
| Região e período salvos só completam o pedido sozinhos com "Lembrar minhas preferências" ligado; sem isso, a pergunta de região oferece [Usar meu endereço] | Concilia 5.3 (perfil salvo completa os campos) e 5.5 (botão de endereço) | Usar sempre a região salva |
| Correção só existe quando o campo já tinha valor | Responder a uma pergunta não é corrigir | Tratar todo campo novo como correção |
| Regras de risco também sobre o texto sem correção de digitação | A correção podia trocar "ferido" por outra palavra e esconder um gatilho; vale o mais conservador | Avaliar só o texto corrigido |
| Linha em branco nas mensagens vira um respiro de 6 px | A mensagem de opções no formato da seção 5.4 não cabia com a saudação em 375 x 812 | Tirar as linhas em branco do formato |
| A regra de no máximo um emoji não se aplica à mensagem de opções | O próprio formato da seção 5.4 usa uma estrela por profissional | Tirar as estrelas |
| Vagas ocupadas por outros pedidos saem da agenda | Com várias contas, dois clientes não podem reservar o mesmo horário | Ignorar ocupação, como na v2 |
| O relógio da demonstração é guardado e retomado sem voltar no tempo; sessão com data no futuro conta como expirada | Recarregar ou trocar de relógio não pode renovar sessões nem bagunçar pedidos | Voltar ao início do `?relogio=` a cada carga |
| Abrir um cenário substitui todos os dados da demonstração (com o aviso na lista de cenários) | Cada cenário fica coerente: contas, sessões, pedidos e relógio juntos | Somar o cenário aos dados existentes |
| Trocar de perfil ou de perspectiva nunca mexe em sessões; a conta de fábrica de Mariana e Lia nasce só na primeira carga do perfil | Seção 6.4 e o pedido de não renovar sessões sem querer | Recriar a conta de fábrica a cada troca |
| Rascunho só é guardado depois da escolha (estado `selected`) | Seção 6.8; rascunhos sem escolha são só da conversa atual | Guardar todo rascunho |
| Comando pendente com texto livre (resposta ao profissional, pergunta ao cliente) fica só na memória | Texto livre nunca é guardado | Guardar o texto |
| O comando pendente fica em `aparelho.pendentes`, por conta | O cliente novo ainda não tem conta onde guardá-lo | Criar chave fora do esquema |
| O guarda único também confere se a conta é parte do pedido (`sem_permissao`) | Pedido do responsável: sessão e autorização sobre o pedido | Conferir só a sessão |
| Profissional novo recebe a agenda 09:00, 11:00, 14:00 e 16:00 nos dias e períodos marcados | O cadastro não pede horários exatos | Pedir horários no Flow |
| Excluir a conta de um profissional do catálogo (Lia) deixa o cadastro dela inativo nas buscas | O perfil volta a ser novo e os registros dos clientes mostram "profissional removido" | Manter a Lia nas buscas |
| Ganhos "do mês" contam os serviços concluídos no mês do relógio da demonstração; o histórico de fábrica da Lia fica entre o início do mês e a primeira carga | Seção 6.4 pede serviços "neste mês" | Datas fixas |
| Telas de conta mostram preferências com botões de opção, não OptIn | OptIns começam desmarcados; a tela precisa mostrar o valor atual | OptIn pré-marcado |
| O texto do relato "Tive um problema" não é guardado; o pedido guarda só que houve relato | Nenhum texto livre persistido | Guardar o relato |
| A foto nunca é analisada; sem descrição, o Seu Zé pede uma frase | Pedido do responsável e honestidade da simulação | Simular reconhecimento da imagem |
| Script de publicação usa `git archive` da `origin/main` e não faz `merge --ff-only` | Pedido do responsável: publicar exatamente a `origin/main`, sem alterar o repositório e sem publicar commits locais; o roteiro da seção 11.2 fazia o merge | Seguir o roteiro com o merge |
| O script valida o destino (absoluto, sem `.` ou `..`, fora do repositório e da pasta pessoal) e a marca com conteúdo conhecido antes de qualquer exclusão, inclusive de `.novo` e `.anterior` | Pedido do responsável | Confiar só na marca do destino |
| `*.sh text eol=lf` no `.gitattributes` | O script precisa de LF para rodar no bash, também em clones no Windows | Depender da configuração de cada máquina |
| B14: o menu fecha com Esc também por um ouvinte no documento | A falha não se reproduziu no Chromium do Playwright 1.62 (o teste da v2 com seta para baixo e Esc passava); o reforço cobre navegadores em que o foco sai do menu | Deixar como estava |
| `tests/dialog.test.js` e o teste de navegação foram reescritos; `tests/nlu.test.js` virou `tests/interpretacao.test.js` e `tests/correcoes.test.js` | As etapas da v2 (resumo, foto obrigatória, Enviar pedido) deixaram de existir; os casos que continuam valendo foram mantidos nos novos arquivos | Manter testes de etapas removidas |

## Reescrita obrigatória (seção 5.1), coberta por teste de regressão

| Situação | v2 ou forma a evitar | Forma da v3 |
| --- | --- | --- |
| Cliente já disse "chuveiro que queimou" | "Para eu buscar, me conta um pouco mais sobre o problema." | Segue direto às opções |
| Problema pouco claro em eletricidade | "Pode descrever melhor o problema elétrico?" | "É uma tomada, um interruptor ou falta luz em algum lugar?" |
| Eco da mensagem | "Você precisa de um encanador para consertar uma torneira que está pingando no Centro amanhã à tarde." | "Achei 3 encanadores para a torneira, no Centro, amanhã à tarde:" |
| Pedido enviado | "Sua solicitação foi enviada ao profissional." | "Pronto, pedi para a Lia: amanhã às 15:00. Nada fica reservado até ela aceitar e você confirmar. Se quiser, mande uma foto do problema para ela ver antes." |
| Recusa | "O profissional recusou a solicitação." | "A Lia não vai conseguir nesse horário. Isso acontece; olha quem tem vaga:" |

O teste "tabela de reescrita da seção 5.1 vira regressão", em `tests/dialog.test.js`, confere esses casos. As mensagens que se repetem (envio, aceite, confirmação, recusa) têm três variações escolhidas pela identificação do pedido.

## Métricas de fluxo (seção 5.10)

Medidas na interface por `tests/browser/metricas.test.js`, a 375 x 812, com a mensagem de referência:

| Jornada até a confirmação | Ações do cliente | Mensagens do Seu Zé | Referência |
| --- | --- | --- | --- |
| Recorrente, sessão válida | 3 | 4 | 3 e até 4 |
| Recorrente, sessão expirada | 6 | 5 | 6 e até 5 |
| Novo | 6 | 6 | 6 e até 6 |
| v2 (jornada única, sem contas) | 8 | 13 | linha de base |

As três jornadas ficaram dentro das referências; não foi preciso registrar justificativa para ações ou mensagens a mais.

## Resultados

- Commit do conjunto exploratório: `b91275f`, antes de qualquer mudança na interpretação. As frases e expectativas não foram editadas depois.
- Conjunto exploratório (91 frases): 91 de 91 frases inteiras corretas (100%), com 100% em todos os grupos e campos, inclusive emergência (5 de 5) e falsos positivos (2 de 2). Na primeira execução da nova camada foram 89 de 91 (97,8%). Falhas analisadas e corrigidas:
  - X29, "não, é de manhã": a negação atravessava a vírgula e apagava "de manhã". A negação deixou de atravessar pausas.
  - X59, "pensando bem, prefiro resolver primeiro a tomada": a correção de digitação trocava "pensando" por "pingando" e criava um vazamento. Palavras comuns passaram a ser protegidas da correção, e sintomas soltos não viram problema quando outro trecho tem objeto.
- Leitura honesta: a mesma pessoa que escreveu o conjunto exploratório escreveu as regras depois, conhecendo as frases; o teste anti-decoreba impede só a cópia literal. O acerto mostra que as frases previstas funcionam, não que qualquer frase de usuário real funcionará. A medida que vale é a das rodadas com participantes (docs/validacao-usabilidade.md).
- Corpus de desenvolvimento: 225 frases, 225 corretas (100%), com 100% em emergência, cancelamento, falsos positivos de emergência e falsos positivos de urgência.
- Testes: `node --test tests/*.test.js` com 131 testes aprovados; navegação com 37 testes aprovados (Chromium, mais Firefox e WebKit no teste de compatibilidade); métricas com 3 testes aprovados.
