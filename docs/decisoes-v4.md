# Decisões da versão 4

Registro da linha de base, das decisões (as da seção 2.2 com os ajustes do responsável e as menores que a especificação não cobre por completo), dos resultados dos testes e das métricas. Cada decisão traz o motivo e a alternativa descartada.

## Linha de base (etapa 0)

- Commit base: `ae1b14f` na `main` (posterior ao merge `088f0dc` do PR #4; acrescenta a especificação da v4 e a imagem do personagem), branch `v4-refinamento`.
- Node.js 26.13.1, Playwright 1.62.1, com Chromium, Firefox e WebKit instalados.
- Testes da v3 antes de qualquer mudança, nesta máquina:
  - `node --test tests/*.test.js`: 131 testes, 131 aprovados.
  - `node --test tests/browser/navegacao.test.js`: 37 testes, 37 aprovados, nenhum pulado. A auditoria registrou 35 aprovados, 1 falha ("opções e saudação cabem juntas em 375 x 812") e 1 pulado (Firefox e WebKit indisponíveis no ambiente dela); aqui o teste de altura passou, provavelmente por diferença de fonte entre os ambientes, e os outros navegadores estavam instalados.
  - `node --test tests/browser/metricas.test.js`: 3 aprovados (3 ações e 4 mensagens; 6 e 5; 6 e 6).

### Documentos que não estavam acessíveis

- `PROMPT-CLAUDE-CODE-SEUZE-V3.md` não está no repositório (só a especificação da v4 está na raiz, e o commit `ae1b14f` apagou a da v2). A v3 foi implementada nesta mesma linha de trabalho, e o que ela decidiu está no código e em `docs/decisoes-v3.md`, que continuam valendo.
- O relatório da auditoria, citado como fonte do roteiro de demonstração e do roteiro de validação, não estava disponível. Os dois documentos foram escritos a partir da especificação e dos textos finais do protótipo, sem inventar o conteúdo do relatório; cada um registra essa limitação no topo.

## Decisões da seção 2.2, com os ajustes do responsável

| Decisão | O que foi implementado | Alternativa descartada |
| --- | --- | --- |
| N1, com ajuste | Nome, e-mail e ponto de referência são campos digitáveis, com validação. Nenhum deles é guardado no navegador: ficam só na memória da aba (`sessao.digitados`), que o armazenamento nunca lê. A conta guarda o nome do perfil de demonstração e só um indicador (`dadosDigitados`) de que houve dados digitados, para "Meus dados" dizer "E-mail: não guardado nesta demonstração" depois de recarregar. Região, preferências e PIN, que vêm de listas ou são atribuídos, são guardados. | Guardar nome e região, como na opção recomendada: o responsável pediu que dados pessoais digitados livremente não fossem guardados |
| N2, com ajuste | A sessão continua de 24 h (`SESSAO_HORAS: 24`), num único lugar (`contas.exigirSessao`). Os cenários abrem com sessão ativa, e a expiração continua por controles explícitos (Expirar sessão agora, Avançar 24 h). "Excluir meus dados" segue a regra da v3 (pede o PIN quando a sessão não está ativa). Consequência: no fluxo da 5.3, depois de "Avançar para depois do serviço" (mais de 24 h depois), a próxima ação de cada lado pede o PIN de demonstração, que aparece no painel; os toques do PIN entram nas métricas. | Sessão de 30 dias, ou um avanço de relógio que preservasse sessões: mudaria a regra de autenticação só para simplificar a demonstração |
| N3 | Todo profissional do catálogo tem um perfil de demonstração (identificador pelo primeiro nome, como `joana`), aprovado, com identidade verificada (simulado), PIN público e fixo e sessão criada ativa na primeira vez que o perfil é aberto. A Lia mantém o número 0004 e o PIN 1357. | Só Lia e Carlos |
| N4, com ajuste | Não há Alice. Nos três momentos da seção 8.4 (relato de problema depois do serviço, aprovação do cadastro do profissional e segundo "não entendi" seguido de **Falar com a equipe**), a conversa mostra uma mensagem assinada "*Equipe ZeTech*", na mesma conversa e com o mesmo cabeçalho do Seu Zé. O perfil comercial diz que, nesta demonstração, as mensagens da equipe também são simuladas. Pedir "atendente" também chama a equipe. | Alice como personagem |

## Decisões menores

| Decisão | Motivo | Alternativa descartada |
| --- | --- | --- |
| O conjunto exploratório da v4 foi escrito e versionado (`1edc71f`) antes de qualquer mudança nas regras, inclusive C1 a C7 | Pedido do responsável; a especificação só exigia antes da etapa 6 | Escrever as frases depois das correções P0 |
| Parte do conjunto exploratório é conferida na conversa inteira, com expressão regular sobre a resposta | Perguntas, respostas às perguntas do Seu Zé e mensagens do profissional dependem do contexto e do texto final | Conferir só a camada de interpretação |
| Chave `seuze.v4`, apagando a `seuze.v3` na carga | Os perfis mudaram de nome (Bruno no lugar de Ana; "ana" agora é a Ana Ribeiro, profissional) | Migrar os dados da v3 |
| A preferência de tema fica em `aparelho.tema`, no mesmo objeto | Seção 3: chave do mesmo esquema | Outra chave |
| "Restaurar demonstração" mantém o tema; "Encerrar teste" apaga tudo e recarrega a página | Duas operações com efeitos distintos; recarregar limpa a memória da aba (o que foi digitado) | Uma só operação |
| Cheiro de queimado continua emergência (regra da v3), com orientação elétrica no texto (desligar o disjuntor geral, se der para fazer com segurança) | O responsável pediu manter as regras conservadoras de segurança da v3; a seção 10.3 sugeria tratar como urgência | Rebaixar para urgência |
| Tomada, interruptor ou fio esquentando ou derretendo: urgência, orientação para desligar o disjuntor do circuito e não usar o ponto; a pergunta "só nesse ponto ou na casa toda?" sai | Seção 10.3 | Pergunta de contexto comum |
| "Mancha de umidade" pergunta se a mancha está molhada e fica em hidráulica (vazamento); "cano estourado" vira vazamento forte, com a orientação do registro e o horário mais cedo | Seção 10.3 | Pergunta de vazão para as duas |
| Horário fora do atendimento (noite, depois das 18:00, antes das 08:00) explica o horário da demonstração e já procura o próximo período possível, que a pessoa pode mudar | Seção 10.3: "oferece o próximo horário" sem uma etapa a mais | Só explicar e perguntar de novo |
| Alternativas com "ou": a primeira vale para a busca; se não houver vaga nela, o Seu Zé tenta a próxima e diz que trocou | Seção 10.3 | Perguntar qual das duas |
| Contradições ("mas só posso à tarde", "aliás", "quer dizer", "pensando bem"): cada campo citado depois vence o de antes | Seção 10.3 | Juntar as condições |
| Cidade real tira a região, mesmo com "centro de Curitiba"; bairros fictícios (três por região) viram a região | C4 e 10.4 | Aceitar "centro" de qualquer cidade |
| Palavras de serviços não atendidos, bairros e cidades ficam protegidos da correção de digitação | C5 (pintar virava pingar) e para "Jardim do Lago" não virar jardinagem | Lista só de verbos |
| Duas necessidades com chuveiro: a pergunta de pista vem antes; se as duas acabarem na mesma área, viram um pedido só | C1 | Assumir uma categoria |
| Mensagem de opções no formato exato da seção 10.6; a especialidade só aparece quando muda entre as opções | C11 e 10.6 | Manter a especialidade em todas |
| Painel no desktop como diálogo não modal, dentro do mesmo palco da moldura, que se desloca para a esquerda | Seção 6.3: não cobrir o WhatsApp | Folha sobreposta |
| No celular, toda ação do painel (menos o tema) fecha a folha | A pessoa vê o resultado na conversa; a folha é modal | Manter a folha aberta |
| Atendimento atual: o escolhido no painel, se envolve o perfil ativo; senão, o mais recente do perfil ativo. A lista inclui pedidos enviados e concluídos há menos de um dia | O atalho ⇄ precisa ir para a outra parte do atendimento que está na tela, também no pós-serviço | Sempre o mais recente de todos |
| Escolher outro atendimento no painel também mostra o lado dele na perspectiva atual | Mantém a regra acima sem trocar a perspectiva | Só marcar o atendimento |
| O aviso de demonstração fica sempre no topo de cada conversa, como o aviso de criptografia do WhatsApp | Seção 7.1 ("fica no topo da conversa como os avisos de sistema"); simples e sem estado guardado | Mostrar só na primeira abertura |
| Moldura no desktop com até 600 px de largura e a altura toda | Pedido do responsável: a conversa deve ocupar o máximo da tela | Moldura de 480 px da v3 |
| Fundo: 55 desenhos de 20 a 26 px por ladrilho de 360 px, sem linhas nem regiões vazias | Seção 8.2; com o teto de 55 desenhos, o espaçamento médio fica maior que os 12 a 18 px pedidos, e a especificação não permite os dois ao mesmo tempo | Mais de 55 desenhos |
| Avatar gerado por redução em etapas no canvas do Chromium, sem recorte; ícones da aba em PNG | Seção 8.3: o original já é quadrado e funciona em círculo; PNG é o formato de ícone mais compatível | Recortar o rosto |
| Nome com ajuda de texto ("Como o profissional vai te chamar") e erro no lugar da ajuda | Sem isso, o erro que aparece ao sair do campo empurrava a tela e o toque seguinte podia cair em outro lugar | Erro numa linha nova |
| Relógio: com `?relogio=` na URL e um cenário carregado, recarregar continua no instante do cenário | Achado pelos testes: o relógio voltava ao ponto da URL e sessões criadas depois contavam como expiradas | Comportamento da v3 |
| O artigo do nome do cliente segue o gênero do perfil; com nome digitado, vale o gênero do perfil | C10; o nome digitado não diz o gênero | Gênero pelo nome |
| Barreira de erro: `store` recebe o motor por parâmetro (`opcoes.motor`), e `dialog.respostaDeFalha` mostra a mensagem e responde sem interpretar | C2, com teste que injeta um motor que falha | Tratar no próprio `dialog` |
| "Avançar para depois do serviço" nunca volta o relógio | Mantém a regra da v3 de não voltar no tempo | Pular para o horário exato |
| O cenário principal "Pós-serviço" já vem com o serviço concluído pela Lia (avaliação e "Tive um problema" na tela); o estado da v3, antes do "Concluí", virou o cenário "Serviço passou, falta concluir", em "Mais cenários" | Seção 12, item 8 | Manter só o estado da v3 |

## Resultados

### Conjunto exploratório da v4 (14.3)

- Commit do conjunto: `1edc71f`, antes de qualquer mudança nas regras. Frases e expectativas não foram editadas depois.
- 76 frases em 10 grupos: perguntas (13), lacunas (15), horário fora do atendimento (4), regiões e cidades (11), contradições (5), alternativas com "ou" (4), profissional (8), duas necessidades (6), respostas às perguntas do Seu Zé (6) e correções (4).
- Primeira execução, ainda com as regras da v3: 20 de 76 (26,3%). Três frases lançavam exceção (C1).
- Depois das primeiras mudanças de interpretação (antes das mudanças da conversa): 41 de 76 (53,9%).
- Final: **74 de 76 (97,4%)**; referência 85%. 100% em todos os grupos, menos lacunas (13 de 15).
- Falhas analisadas:
  - V27 "quero pintar a sala" e V28 "preciso pintar o portão, zona sul": a interpretação está certa (serviço não atendido, sem palpite de problema) e a resposta diz "Pintura eu não faço", mas cita "torneira" como exemplo de serviço atendido, e a expectativa proibia a palavra "torneira" na resposta. Falha da expectativa, não do comportamento; ficou registrada em vez de ajustar o texto só para passar.
- Leitura honesta: a mesma pessoa que escreveu o conjunto escreveu as regras depois, conhecendo as frases. O número mostra que as frases previstas funcionam, não que qualquer frase real funcionará. A medida que vale é a das rodadas com participantes.

### Outros conjuntos

- Corpus de desenvolvimento: 225 de 225. Durante a v4, uma frase do corpus ("tem custo pra pedir?") passou a cair na pergunta de pagamento; o padrão foi estreitado e ela voltou à intenção de preço.
- Conjunto exploratório da v3: 91 de 91.

### Testes (executados nesta máquina)

| Suíte | Resultado |
| --- | --- |
| `node --test tests/*.test.js` | 140 de 140 aprovados (inclui o teste combinatório de 1.836 combinações, a barreira de erro e a recuperação da 10.5) |
| `node --test tests/browser/navegacao.test.js` | 49 de 49 aprovados, nenhum pulado (Chromium; Firefox e WebKit no teste de compatibilidade) |
| `node --test tests/browser/metricas.test.js` | 4 de 4 aprovados |

Nenhum teste da v3 foi removido. Os alterados estão listados, com o motivo, nas mensagens dos commits `009f44a`, `c74d2a8` e `a0b1cc2`.

### Métricas (14.5), comparadas com a v3 e a v2

| Jornada até a confirmação | Ações | Mensagens do Seu Zé | v3 | v2 |
| --- | --- | --- | --- | --- |
| Recorrente, sessão válida | 3 | 4 | 3 e 4 | 8 e 13 (jornada única) |
| Recorrente, sessão expirada | 6 | 5 | 6 e 5 | |
| Novo | 6 | 6 | 6 e 6 | |

| Jornada completa da seção 5.3, até a avaliação | Toques | Cliente | Profissional | Demonstração |
| --- | --- | --- | --- | --- |
| Bruno (novo) com a Joana | 25 | 13 | 6 | 6 |
| Mariana (sessão ativa) com a Lia | 22 | 10 | 6 | 6 |

Os toques incluem o PIN de cada lado depois de avançar o relógio (N2). Na v3, a troca de lado era só pelo painel ("Quem está usando") e existia só para a Lia e o Carlos; os pedidos para os outros profissionais não apareciam em lugar nenhum (C3).

### Revisão visual (14.6)

Capturas em 360 x 640, 375 x 812 e 1280 x 860, nos temas claro e escuro, de: conversa vazia com o aviso, opções, Flow de cadastro (com erro de campo), pedido enviado, painel fechado e aberto, atalho para o profissional, pedido recebido, aceite, confirmação, perfil comercial com o avatar, lista de conversas e fundo. Não foram versionadas. Problemas encontrados e corrigidos:

- No desktop, com o grupo Avançado aberto, o painel crescia além da tela e a conversa saía de vista.
- Ao trocar de conversa, todos os balões repetiam a animação de chegada e apareciam transparentes por um instante.
- O fundo da primeira versão estava esparso; os desenhos foram aumentados até o limite da seção 8.2.
- Perfis de fábrica ainda não abertos apareciam como "sem conta" (agora "sessão ativa ao abrir").
- "Simular resposta" desabilitado sem explicação.
- O erro de um campo do Flow empurrava a tela (achado pelo teste de digitação real).

Comparação com a v3 (mesma mensagem, mesma tela): no desktop, a barra de controles da v3 ocupava cerca de metade da altura e a conversa ficava com uns 420 px; na v4, a faixa tem 40 px e a conversa usa quase toda a altura. No celular, a faixa "Demonstração · dados fictícios" virou a identificação "Cliente · Bruno", com a mesma altura.

## Critérios de aceite (seção 15)

| # | Situação |
| --- | --- |
| 1 | Atendido: 14.1 a 14.4 passam; nenhum teste da v3 removido; os alterados têm justificativa nos commits |
| 2 | Atendido: nenhuma exceção em 1.836 combinações com o primeiro toque; barreira de erro testada |
| 3 | Atendido: C1 a C11 com teste; C12 é documentação (README e PR) |
| 4 | Atendido, com uma ressalva da decisão N2: além do ⇄, do Aceitar, do Confirmar e do painel, depois de avançar o relógio cada lado digita o PIN de demonstração. Testado com três clientes e três profissionais de áreas diferentes |
| 5 | Atendido: faixa de identificação sempre visível e fora do WhatsApp, testada em 360, 375 e 412 px |
| 6 | Atendido: painel na ordem da 6.4; a barra de três linhas não existe mais |
| 7 | Atendido: teste estático sem "(simulado)", "(ilustrativa)" ou "(fictício)" nas mensagens; aviso de primeira abertura e perfil comercial presentes |
| 8 | Atendido: teste dos três modos com o sistema claro e escuro, na conversa, no cabeçalho, no aviso, no painel, no Flow, no perfil e na lista |
| 9 | Atendido: fundo próprio nos dois temas; ressalva do espaçamento registrada acima |
| 10 | Atendido: personagem em todos os lugares da 8.3, com o monograma como reserva; Alice substituída pela equipe ZeTech (N4 ajustada) |
| 11 | Atendido: campos digitáveis com validação; persistência conforme N1 ajustada (nada digitado é guardado); sessão de 24 h (N2 ajustada) |
| 12 | Atendido: perguntas da 10.2, lacunas da 10.3 e recuperação da 10.5, com testes |
| 13 | Atendido: teste "opções e saudação cabem juntas em 375 x 812" passa |
| 14 | Atendido: interpretação separada; a saída validada não traz profissionais, horários, avaliações, preços nem estados, que vêm sempre dos serviços |
| 15 | Atendido: README e `docs/` atualizados, com roteiro de demonstração, roteiro de validação e mapa de telas; nada publicado |
| 16 | Atendido: nenhum material acadêmico privado, dado pessoal real ou credencial; a imagem do personagem é a fornecida pelo responsável |

## Não verificado

- Em celular real: teclado virtual nos Flows (o rodapé acompanha o `visualViewport`, mas isso só se confere num aparelho), tema automático trocando com o sistema, TalkBack e VoiceOver, seletor de imagem e permissão de localização.
- Aparência dos Flows e do fundo comparada com capturas atuais de Android (nível C).
