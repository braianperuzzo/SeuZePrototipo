# Seu Zé v2: implementação da segunda versão do protótipo

## 0. Como trabalhar

Você vai evoluir o protótipo do repositório braianperuzzo/SeuZePrototipo, que já está clonado nesta pasta. Este texto é a especificação completa e definitiva. Não existe outro documento a consultar.

- Autorização: execute todas as etapas da seção 11, em sequência, sem pedir confirmação entre elas. Só pare para perguntar se algo for impossível ou contradizer estas regras.
- Decisões menores não cobertas: escolha a opção mais simples e coerente com esta especificação e registre em docs/decisoes-v2.md (decisão, motivo, alternativa descartada).
- Git: confirme `git status` limpo e a main atualizada (commit base ddf25f9 ou posterior). Crie a branch `v2-conversa-whatsapp`. Faça commits pequenos por etapa, em português. Não faça commit nem push na main, não use force push e não publique no PythonAnywhere.
- Mantenha uma lista de tarefas com as etapas e marque cada uma ao concluir.
- Rode os testes ao fim de cada etapa. Ao final, gere capturas de tela com Playwright dos estados-chave em 375 x 812 e 1280 x 860, examine-as e corrija o que estiver visualmente errado antes de entregar.
- Aproveite o código existente. Reescreva só o que esta especificação exige. Não apague testes atuais sem justificar no commit.
- Escreva todos os textos da interface e da documentação em português do Brasil, sem travessão longo.

## 1. Produto e premissa

O Seu Zé é a solução comercial do projeto acadêmico ZeTech. É uma conta comercial que atende dentro do WhatsApp: a pessoa descreve um problema de casa e recebe até três profissionais compatíveis de hidráulica, eletricidade ou pequenos reparos; escolhe um, envia a solicitação, o profissional aceita e o cliente confirma. O profissional também conversa com o Seu Zé pelo WhatsApp.

O protótipo roda no navegador, mas deve parecer e se comportar como o WhatsApp no Android, visual e comportamentalmente. Não é site, landing page, app próprio, catálogo, dashboard, portal de prestadores ou marketplace. Não use formulários convencionais nem componentes que não existiriam no WhatsApp. A única exceção são os controles de demonstração (seção 8.10), discretos e fora da interface da conversa.

O que já existe e deve ser preservado: abertura direta numa conversa vazia; primeira mensagem livre ("Oi" ou o problema); duas perspectivas (Cliente e Profissional) sobre o mesmo pedido; controles Cliente, Profissional, Cenários e Reiniciar; modelo de pedido imutável com funções puras; recusa exclui o profissional das próximas opções; renderização segura de texto; fontes locais; caminhos relativos; abertura por file:// e por subdiretório HTTP; testes de regras e de navegação.

Problemas da v1 que esta versão resolve: só 3 de 24 combinações de busca tinham oferta; a etapa de descrição aceitava qualquer texto ("Como funciona?" virava descrição); dados da primeira mensagem eram descartados; horários começavam em 09:41 fixo; a conversa do profissional era um painel com bloco acadêmico; perguntas frequentes, correções, erros de digitação, risco e serviços não atendidos não eram tratados; tiques já nasciam azuis; "digitando" durava 235 ms; foto só em hidráulica; perfil simplificado; README apontava publicação em /seuze/, mas o site real está na raiz.

## 2. Contexto acadêmico e limites de evidência

- Projeto do MBA em Gestão de TI da FIAP, disciplina Startup One, Parcial 4. O professor pediu protótipo funcional de alta fidelidade, com o fluxo principal navegável, para testes com pessoas do público-alvo (cerca de 5 por rodada), registrando conclusão, tempo, onde travou e nota de 1 a 5.
- Premissas do Business Plan: comissão de 15% sobre serviço concluído; ticket de referência de R$ 190 (comissão de R$ 28,50); Plano Pro opcional de R$ 39,90 por profissional ao mês, sem influência na ordenação. São propostas a validar, não fatos de mercado.
- Profissionais, agenda, avaliações, verificações, respostas e valores são fictícios. Testes automatizados verificam o software, não o negócio. Nenhum texto da interface, do README ou de docs/ pode apresentar esses elementos, nem as metas de usabilidade, como evidência de demanda, aceitação de preço ou viabilidade comercial.
- O repositório é público. Não adicione documentos acadêmicos, gravações, transcrições, respostas de pesquisa, nomes reais de participantes ou credenciais.

## 3. Restrições técnicas

- HTML, CSS e JavaScript puro. Sem build, sem framework, sem dependência em execução. Playwright só para testes, instalado como hoje (sem package.json obrigatório).
- NÃO use módulos ES (import/export, type="module"). A página precisa funcionar abrindo public/index.html diretamente por file://, e o Chrome bloqueia módulos nesse modo. Use scripts clássicos com defer, em ordem de dependência, cada arquivo registrando seu conteúdo em globalThis.SeuZe e exportando com module.exports quando executado no Node (padrão atual de model.js).
- Hospedagem estática no PythonAnywhere. Sem backend, banco, IA em execução, APIs externas, mapas, geocodificação, pagamentos ou integração com a Meta.
- Nenhuma requisição de rede depois da carga. Proibidos fetch, XMLHttpRequest, WebSocket, sendBeacon, localStorage, sessionStorage, IndexedDB e cookies.
- Texto vindo do usuário, dos dados ou de mensagens vai ao DOM só por textContent ou createTextNode. innerHTML apenas com strings constantes (ícones SVG).
- CSP por meta tag: default-src 'self'; img-src 'self' blob: data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'. Não use scripts nem handlers inline.
- Navegadores-alvo: Chrome e Samsung Internet no Android, Safari no iOS 16 ou mais novo, Chrome, Edge e Firefox no desktop.

## 4. Tempo, configuração e agenda

### 4.1 Relógio

- Toda leitura de data e hora passa por SeuZe.clock.agora(). Nenhum new Date() sem argumento ou Date.now() fora de clock.js.
- Modos: real (padrão, hora do aparelho); fixo por URL com ?relogio=AAAA-MM-DDTHH:MM (começa nesse ponto e avança em tempo real); fixo por cenário (o cenário define o ponto de partida e vale até Reiniciar ou outro cenário). Reiniciar volta ao modo da URL: real, se não houver parâmetro. Parâmetro inválido é ignorado e o modo real é usado.
- O controle "Avançar para depois do serviço" soma um deslocamento ao relógio até 2 horas depois do início do horário reservado. Funciona em qualquer modo e só afeta a sessão atual.
- Sempre que o relógio não for o real, os controles de demonstração mostram discretamente "Relógio simulado: qua 03/12 10:00".
- Cada mensagem guarda o carimbo de tempo do envio e mostra HH:MM (24 h, fuso do aparelho). O horário nunca muda depois.
- Separador de data antes da primeira mensagem de cada dia: "Hoje", "Ontem", nome do dia da semana até 6 dias atrás, depois data completa ("28 de novembro de 2026"). Nenhum separador com a conversa vazia.
- Remova a função clock(index) da v1, que começava em 09:41.

### 4.2 Configuração (public/js/config.js)

Um objeto congelado SeuZe.config, com comentários explicando que são parâmetros da simulação, não regras comerciais validadas:

- ANTECEDENCIA_MINIMA_MIN: 90 (uma vaga só é oferecida se começar pelo menos 90 min depois de agora)
- DIAS_AGENDA: 7
- PERIODOS: Manhã 08:00 a 12:00; Tarde 13:00 a 18:00
- MAX_OPCOES: 3; MAX_FOTOS: 3; LIMITE_MENSAGEM: 1000 caracteres
- DIGITACAO_MS: mínimo 800, mais 25 por caractere, máximo 2000
- TIMEOUT_LOCALIZACAO_MS: 10000
- COMISSAO: 0.15; PLANO_PRO_MENSAL: 39.90; TICKET_REFERENCIA: 190
- AVATAR: "monograma" (alternativa: "personagem", ver 8.9)
- ENDERECO_DEMONSTRACAO: "Rua das Demonstrações, 100"

As funções puras recebem a configuração por parâmetro, para que os testes possam injetar outros valores.

### 4.3 Regiões, profissionais e agenda

Regiões fictícias de uma cidade sem nome: Centro, Zona Norte, Zona Sul, Zona Leste. Sinônimos: "centro", "centrinho", "norte", "zona norte", "zn", "sul", "zona sul", "zs", "leste", "zona leste", "zl". Bairro desconhecido recebe: "Nesta demonstração eu atendo quatro regiões de exemplo. Qual delas fica mais perto de você?" com lista.

Profissionais: 18 ativos e 1 inativo, 6 por categoria. Mantenha os nomes que já existem:

- Hidráulica: Ana Ribeiro, Joana Prado, Rui Avelar, Lia Nunes, Bento Reis, Paulo Viana. Inativo: Nilo Vaz.
- Eletricidade: Nina Valim, Ivo Melo, Caio Duarte, Rita Souto, Davi Lacerda, Lúcia Faria.
- Pequenos reparos: Dora Lima, Téo Brandão, Marta Siqueira, Hugo Paiva, Sara Toledo, Elias Rocha.

Campos de cada profissional: id, nome, categoria, especialidades (palavras que casam com problemas do catálogo), tipos (reparo, instalação, diagnóstico), regiões (2 cada), agenda semanal (dia da semana para lista de horários de início), precoReferencia (inteiro entre 150 e 230, média perto de 190), avaliacaoSimulada (4,5 a 4,9), servicosSimulados (20 a 120), anosExperiencia, verificacaoSimulada ("Identidade verificada pela equipe (simulado)"), tempoRespostaSimulado ("poucos minutos"), respostaSimulada ("aceita", "recusa" ou "outro_horario"), ativo.

Respostas simuladas: Rui, Ivo e Hugo recusam; Bento, Davi e Sara propõem outro horário; os demais aceitam.

Agenda, gerada para os próximos DIAS_AGENDA dias a partir de agora(), descartando vagas que começam antes de agora + ANTECEDENCIA_MINIMA_MIN:

- Segunda a sexta: cada profissional tem pelo menos um horário de manhã (entre 08:00 e 11:00) e um à tarde (entre 13:30 e 17:00), variando entre profissionais e entre dias.
- Sábado: 3 profissionais por categoria de manhã e 1 à tarde.
- Domingo: ninguém.
- Distribuição de regiões tal que cada região tenha 3 profissionais por categoria.

Metas de cobertura (verificadas por teste): com o relógio em qualquer dia útil às 07:00, toda combinação de categoria, região e período nos próximos 5 dias úteis tem pelo menos 2 opções; sábado de manhã tem pelo menos 1 por categoria e região; domingo tem 0.

### 4.4 Seleção

- Filtro: ativo, categoria, região, vaga compatível com a preferência (dia, período, depois de, antes de, horário exato), fora das recusas do pedido.
- Preferência para quem tem especialidade compatível com o problema.
- Ordem: pedido urgente pelo horário mais cedo; demais pela proximidade do horário preferido (ou o mais cedo do período), depois avaliação, depois id. Máximo MAX_OPCOES. O Plano Pro nunca influencia.
- Cada opção leva um motivo curto: "Atende a Zona Sul e tem horário amanhã à tarde."
- Sem opção: "Não encontrei ninguém livre [período pedido]." seguido de até 3 alternativas reais da agenda (mesmo dia em outro período, próximo dia no mesmo período, próxima vaga) como lista ou botões, e a possibilidade de digitar outro dia. A ausência de oferta deve aparecer só em situações previstas: domingo, horário pedido fora dos períodos (por exemplo, depois das 18h), horário exato sem vaga e o cenário próprio.

## 5. Pedido e regras de negócio

### 5.1 Campos do pedido

id, versao (inteiro, sobe a cada alteração material), categoria, problema (texto do cliente), tipo (reparo, instalação, diagnóstico), contexto (resposta à pergunta de contexto), urgencia ("urgente", "normal" ou null), preferencia { dia, periodo, depoisDe, antesDe, horario }, regiao, localizacaoCompartilhada (booleano; as coordenadas ficam fora do pedido, ver 7.1), fotos (até 3 referências), profissionalId, vaga (data e hora), recusas, estimativa, valorFinal, avaliacao, problemaRelatado, estado.

A sessão pode ter vários pedidos, mas só um em andamento (estado diferente de reserved, completed e cancelled). Pedidos reservados continuam consultáveis e canceláveis.

### 5.2 Estados e transições

- draft: coletando dados, resumo, opções.
- selected: cliente escolheu um profissional; nada foi enviado.
- pending: cliente enviou a solicitação; aguardando o profissional.
- countered: profissional propôs outro horário; aguardando o cliente.
- accepted: profissional aceitou; aguardando a confirmação do cliente.
- declined: profissional recusou; opções restantes disponíveis.
- reserved: cliente confirmou.
- completed: serviço concluído, com valor final.
- cancelled.

Transições: draft para selected (escolher); selected para pending (enviar) ou draft (ver outras); pending para accepted, declined ou countered; countered para reserved (o cliente aceita o novo horário, que já foi oferecido pelo profissional) ou draft (ver outras opções); accepted para reserved (confirmar); declined para selected (outra opção) ou draft; reserved para completed; qualquer estado antes de completed para cancelled. Solicitação, aceite e confirmação são sempre passos distintos, com mensagens próprias nas duas conversas. Transição inválida devolve o mesmo pedido, como hoje.

### 5.3 Urgência, preferência de horário e emergência

São três coisas diferentes:

- Preferência de horário: quando a pessoa quer o serviço ("hoje à tarde", "amanhã cedo", "sexta depois das 16h"). Pedir para hoje não torna o pedido urgente.
- Urgência: a pessoa precisa do primeiro horário possível. Só é marcada por expressão explícita ("urgente", "o quanto antes", "assim que puder", "agora", "não pode esperar") ou pelo botão. Sinais de contexto (água escorrendo sem parar, casa toda sem energia, alagando) não marcam urgência sozinhos: o Seu Zé pergunta "Isso parece precisar de atendimento rápido. Quer que eu procure o horário mais cedo possível?" com [Sim, o quanto antes] [Pode agendar]. Urgente busca a vaga mais cedo em qualquer período, avisa "Vou procurar o horário mais cedo possível." e aparece como "Urgente" para o profissional. Urgência não cria disponibilidade.
- Emergência: risco imediato a pessoas ou ao imóvel. Não é agendada (5.4).
- Sem urgência nem preferência, o Seu Zé pergunta: "Tem dia e horário de preferência, ou precisa o quanto antes?" com [O quanto antes] [Escolher dia].

### 5.4 Emergências

Avaliada antes de tudo, em qualquer etapa e nas duas perspectivas. Gatilhos: cheiro ou vazamento de gás; fogo, chamas, fumaça, "pegando fogo"; faíscas ou estalos com cheiro de queimado; alguém levou choque ou está ferido; água ou alagamento perto de tomadas, fios ou quadro de energia. Não são gatilhos: "chuveiro queimou", "lâmpada queimou", "tomada sem energia", "disjuntor caindo" sem fogo ou faísca.

Respostas. Nunca oriente a pessoa a mexer em registro, disjuntor, fiação, nem a tentar consertar ou apagar algo:

- Gás: "Cheiro de gás pode ser perigoso. Não acenda fogo e não ligue nem desligue interruptores ou aparelhos. Saia do local com as pessoas e, já do lado de fora, ligue para o Corpo de Bombeiros (193) ou para o atendimento de emergência da distribuidora de gás."
- Fogo, fumaça ou faíscas: "Afaste-se e afaste as pessoas do local e ligue agora para o Corpo de Bombeiros (193)."
- Choque ou pessoa ferida: "Não toque na pessoa enquanto ela puder estar em contato com a energia. Ligue agora para o SAMU (192) ou para o Corpo de Bombeiros (193)."
- Água perto da energia: "Mantenha as pessoas longe da água perto de tomadas, fios e aparelhos. Se houver risco, ligue para o Corpo de Bombeiros (193)."

Em todos os casos, uma segunda mensagem: "Eu não faço atendimento de emergência. Quando o local estiver seguro, posso procurar um profissional para o reparo." com [Já está seguro]. Enquanto esse botão não for usado (ou a pessoa não escrever que está seguro), nenhuma busca nem agendamento acontece. Na perspectiva do profissional, a mesma regra vale para mensagens de risco.

### 5.5 Alterações e invalidação

Campos materiais: categoria, tipo, região, dia, período, horário, urgência e profissional. Não materiais: foto adicionada e detalhe de texto que não muda categoria nem tipo.

- draft: atualiza e confirma ("Certo, mudei para amanhã.").
- selected: alteração material desfaz a escolha e refaz a busca.
- pending, countered ou accepted: alteração material incrementa a versão, volta a draft e refaz a busca. O cliente recebe "Como você mudou [campo], o pedido anterior para a [nome] foi cancelado. Vou buscar de novo." O profissional recebe "O cliente alterou o pedido e esta solicitação foi cancelada." Se o mesmo profissional continuar compatível, aparece primeiro, com o motivo "Mesmo profissional, novo horário".
- reserved: antes de mudar, o Seu Zé pede confirmação: "Mudar isso cancela a confirmação atual com a [nome] e preciso pedir de novo. Quer continuar?" com [Sim, mudar] [Manter como está]. Se sim: mudança só de dia, período ou horário com o mesmo profissional disponível vira remarcação (nova versão, estado pending, template "Remarcação" ao profissional, novo aceite e nova confirmação do cliente); qualquer outra mudança material vira nova busca.
- Alteração não material: não invalida nada; se já houver profissional, ele recebe aviso ("O cliente enviou uma foto.").
- completed e cancelled: não aceitam alteração; o Seu Zé oferece abrir um novo pedido.

### 5.6 Valores

- Estimativa: precoReferencia do profissional, mão de obra, ilustrativa. Aparece igual nos balões de opção, na lista, no resumo da escolha, no template ao profissional e no aceite: "Estimativa de mão de obra: R$ 180 (ilustrativa). Materiais à parte."
- Valor final simulado: definido na conclusão pelo profissional, com [Manter R$ 180] [Outro valor] (inteiro entre 50 e 2000, digitado). No controle "Simular resposta" e nos cenários, é igual à estimativa. O cliente vê: "Valor final de mão de obra informado pela [nome]: R$ 200 (simulado). Materiais, se houver, são combinados diretamente."
- Comissão: 15% do valor final, arredondada a centavos, mostrada só ao profissional, com o valor líquido.
- Uma única função calcularValores(pedido, config) devolve { estimativa, valorFinal, comissao, liquido }. Todo texto com valor usa essa função e o mesmo formatador de moeda pt-BR.
- Para o cliente: "Fazer o pedido não tem custo." O cliente não vê comissão.

### 5.7 Versões e ações vencidas

- Toda mensagem interativa registra { pedidoId, versao, estadosValidos }, e cada botão ou linha de lista, uma ação.
- Ao tocar, a ação só vale se o pedido existir, a versão for a atual e o estado estiver em estadosValidos. Caso contrário, nada muda no pedido, o botão fica inativo e o Seu Zé responde "Essa opção era de uma mensagem anterior e não vale mais." seguido do estado atual em uma frase.
- Botão usado fica visível e inativo, mostrando qual foi escolhido. Toque duplo não duplica nada.
- Texto digitado é sempre interpretado contra o estado atual.
- Respostas do profissional para versão vencida recebem "Esse pedido foi alterado ou cancelado pelo cliente."
- Cancelar com mais de um pedido ativo ou reservado pergunta qual, por lista.

## 6. Conversa

### 6.1 Motor de conversa

Funções puras, sem DOM, em nlu.js e dialog.js. dialog.responder(sessao, entrada, contexto) devolve a nova sessão e a lista de mensagens a emitir nas duas conversas.

1. Normalizar: minúsculas, sem acento, pontuação vira espaço, letras repetidas reduzidas ("oiii" para "oi"), abreviações (vc, hj, amn, ta, tá, pq, q, tb, tbm, blz).
2. Corrigir palavras desconhecidas contra o vocabulário do catálogo: distância de edição até 1 para 5 a 7 letras, até 2 para 8 ou mais; palavras com menos de 5 letras não são corrigidas.
3. Intenções globais, na ordem de 6.2. Intenção global nunca vira dado do pedido.
4. Extratores independentes aplicados a toda mensagem: categoria, problema, tipo, urgência, região, dia (hoje, amanhã, depois de amanhã, dias da semana e abreviações, "dia 5", 05/12, "fim de semana"), período, depoisDe e antesDe ("depois das 16h", "antes das 10"), horário ("16h30", "às 4 da tarde", "meio-dia"), escolha de profissional (nome, "a primeira", "a segunda", "o mais cedo", "o mais barato", "o melhor avaliado").
5. Correção explícita ("na verdade", "não é", "muda pra", "troca pra", "prefiro") sobrescreve o campo; sem ela, campo já preenchido só muda na etapa dele.
6. A descrição só é aceita como problema se não for intenção global, tiver ao menos 3 palavras ou um termo de serviço, e não for apenas uma pergunta.
7. Ambiguidade: "chuveiro" sem pista pergunta "O chuveiro não esquenta ou está vazando?" com [Não esquenta] [Está vazando]. "Tomada" e "interruptor" são eletricidade; "porta", "fechadura", "prateleira", "móvel" são pequenos reparos.
8. Não entendido: primeira vez, reformula a pergunta pendente com exemplo; segunda vez seguida, reenvia os botões ou a lista da etapa. Nunca repete a mesma frase duas vezes seguidas.

### 6.2 Intenções globais (ordem de prioridade)

1. Emergência (5.4).
2. Cancelar: "quero cancelar", "cancela", "cancela tudo", "desisto", "não quero mais". Com solicitação enviada ou reserva: confirmar com [Sim, cancelar] [Não]. Sem: "Tudo bem, cancelei. Se precisar, é só chamar."
3. Trocar profissional: opções restantes ou nova busca; avisa o profissional anterior.
4. Alterar ou reagendar (5.5).
5. Status: "e aí?", "ela respondeu?", "como está meu pedido?": estado atual em uma frase.
6. Como funciona: três balões curtos ("Você me conta o que precisa.", "Eu indico até 3 profissionais disponíveis na sua região e horário.", "Você escolhe, o profissional aceita e você confirma. Fazer o pedido não tem custo.") e volta à pergunta pendente.
7. Preço: antes da busca, "O valor é combinado com o profissional. Nas opções eu mostro uma estimativa de mão de obra de cada um."; depois da busca, "mais barato" reordena por estimativa e diz isso.
8. Novo pedido: com pedido em andamento, "É um pedido novo ou quer mudar o atual?" [Pedido novo] [Mudar o atual]; com pedido reservado, abre outro e mantém o reservado.
9. Atendente humano: "Nesta demonstração não tenho atendente. Posso continuar te ajudando por aqui."
10. Serviço não atendido (pintor, diarista, jardineiro, ar-condicionado, dedetização, mudança): "Por enquanto eu atendo só hidráulica, eletricidade e pequenos reparos. Quer pedir algum desses?"
11. Saudação, agradecimento e despedida: resposta curta; na primeira mensagem, a abertura de 6.3.
12. Dados do pedido (extração).

### 6.3 Fluxo do cliente

1. Abertura: conversa vazia, cabeçalho completo, campo de mensagem. Nada é pedido ao abrir.
2. Saudação pura: "Oi! Eu sou o Seu Zé 👋" e "Te ajudo a encontrar encanador, eletricista ou alguém para pequenos reparos. Me conta o que está acontecendo aí." com lista "Ver serviços" (seções Hidráulica, Eletricidade, Pequenos reparos; linhas com problemas comuns e descrição curta).
3. Primeira mensagem com problema: "Oi! Sou o Seu Zé. Entendi: [problema], serviço de [categoria]." Guarda tudo o que veio (problema, tipo, preferência, urgência, região) e pergunta só o que falta, nesta ordem: problema; contexto (opcional, uma vez); urgência ou preferência (5.3); região; dia e período, se agendável e ainda vazios; foto (opcional, uma vez).
4. Contexto: uma pergunta por categoria com até 3 botões. Hidráulica: "Está pingando ou escorrendo sem parar?" [Pingando] [Escorrendo] [Não sei]. Eletricidade: "É só nesse ponto ou em mais lugares da casa?" [Só nesse ponto] [Em vários] [Não sei]. Pequenos reparos: "Você já tem a peça ou o material?" [Já tenho] [Não tenho] [Não sei].
5. Região: mensagem de pedido de localização: "Em qual região é o serviço? Pode digitar o bairro ou a região, ou tocar em Enviar localização." (7.1).
6. Dia e período: lista "Escolher dia" só com dias que têm vaga (até 6 linhas: "Hoje" se houver vaga, "Amanhã", "Sex, 05/12"), depois botões só com os períodos que têm vaga naquele dia. Texto livre preenche tudo de uma vez.
7. Foto: "Se tiver uma foto do problema, pode mandar. Ajuda o profissional a entender antes de ir." com [Seguir sem foto].
8. Resumo: mensagem com *Serviço*, *Urgência* ou *Preferência*, *Região*, *Quando* e *Fotos*, e botões [Buscar profissionais] [Corrigir]. Corrigir abre lista dos campos. Correção digitada também funciona.
9. Busca: "digitando" e "Encontrei 3 profissionais para [quando] na região [região]:", depois um balão por profissional, com avatar de iniciais:
   *Ana Ribeiro* · Hidráulica
   ⭐ 4,8 · 52 serviços (simulado)
   Amanhã às 14:00 · atende a Zona Sul
   Estimativa de mão de obra: R$ 180 (ilustrativa)
   Faz: reparo de torneiras, registros e sifões
   Identidade verificada pela equipe (simulado)
   Por que indiquei: [motivo]
   Em seguida, mensagem com lista "Escolher" (linha: nome; descrição "Amanhã 14:00 · R$ 180 · ⭐ 4,8"). Também aceita texto (nome, "a primeira", "o mais barato").
10. Escolha (selected): "Você escolheu a Ana: amanhã às 14:00, estimativa de R$ 180 (ilustrativa). Posso enviar o pedido para ela? Nada fica reservado ainda." [Enviar pedido] [Ver outras opções].
11. Enviado (pending): "Pedido enviado para a Ana. Ela costuma responder em poucos minutos (simulado). Te aviso aqui assim que ela responder."
12. Aceite (accepted): "Boa notícia: a Ana aceitou. Amanhã às 14:00, na Zona Sul. Estimativa de mão de obra: R$ 180 (ilustrativa). Posso confirmar?" [Confirmar] [Trocar profissional] [Cancelar].
13. Outro horário (countered): "A Ana não consegue às 14:00, mas pode amanhã às 16:30. Serve?" [Serve, confirmar] [Ver outras opções].
14. Recusa (declined): "A Ana não vai conseguir atender. Separei outras opções para você:" e as opções restantes, ou nova busca.
15. Confirmado (reserved): "Pronto, está confirmado ✅ Ana Ribeiro, amanhã às 14:00." e "Nesta demonstração, uso um endereço fictício: Rua das Demonstrações, 100, Zona Sul. Se precisar remarcar ou cancelar, é só me escrever aqui." O Seu Zé nunca pede endereço, nome, telefone ou documento.
16. Depois do serviço: "Oi! A Ana marcou o serviço como concluído.", o valor final (5.6) e "Deu tudo certo?" [Deu certo] [Tive um problema]. Deu certo: lista "Avaliar" (5 Excelente, 4 Bom, 3 Regular, 2 Ruim, 1 Muito ruim) e "Obrigado! Quando precisar de outro serviço, é só mandar mensagem." Tive um problema: "Sinto muito. Me conta o que aconteceu que eu passo para a equipe (simulado)." e registra o texto no pedido.
17. A qualquer momento: status, cancelar, trocar, alterar, novo pedido, como funciona e preço (6.2).

### 6.4 Fluxo do profissional

A perspectiva Profissional mostra a conversa entre o profissional do pedido mais recente e o Seu Zé. O cabeçalho é o do Seu Zé. Sem pedido, a conversa fica vazia e uma mensagem do profissional recebe: "Por aqui eu te aviso quando chegar um pedido na sua região."

1. Template "Novo pedido" (ou "Remarcação"): cabeçalho com a primeira foto, se houver; corpo com "*Novo pedido* 🔧", serviço, problema, tipo, região (sem endereço), dia e hora, urgência, resposta de contexto e estimativa ("Sua estimativa cadastrada: R$ 180"); rodapé "Responda em até 15 min (simulado)"; botões [Aceitar] [Recusar] [Outro horário].
2. Perguntas digitadas: "qual o endereço?" recebe "O endereço vai para você depois que o cliente confirmar. Por enquanto: região [região]."; "tem foto?" reenvia a foto ou diz que não há; "quanto paga?" explica a estimativa e a comissão de 15% sobre serviço concluído; outras perguntas recebem "Vou perguntar ao cliente.", são repassadas ao cliente como "A Ana perguntou: [texto]", e a próxima mensagem livre do cliente volta à Ana como "O cliente respondeu: [texto]".
3. Outro horário: lista com as vagas livres desse profissional nos próximos dias; escolhida, o pedido vai para countered.
4. Recusa: lista opcional de motivo (Sem agenda, Fora da minha região, Não faço esse serviço, Outro).
5. Após a confirmação do cliente: "Confirmado ✅ Cliente de demonstração. Endereço fictício: Rua das Demonstrações, 100, [região]. [dia] às [hora]."
6. Conclusão, disponível depois do início do horário (use o controle de demonstração para avançar): "Conseguiu finalizar o serviço?" [Concluí]; depois o valor final (5.6); depois "Registrado. Valor final: R$ 180,00. Comissão do Seu Zé (15%): R$ 27,00. Você recebe: R$ 153,00. Nesta demonstração nada é cobrado."
7. Plano Pro, só depois da primeira conclusão e uma única vez: "Estamos estudando um plano opcional para profissionais, com perfil e agenda, por R$ 39,90 ao mês. Ele não muda a ordem em que você aparece para os clientes. Quer saber mais?" [Saber mais] [Agora não]. "Saber mais" responde com dois balões curtos e deixa claro que é uma proposta em estudo. Nada de cobrança ou assinatura.
8. Nenhum painel de status, resumo em lista de campos ou bloco "Hipóteses de monetização" na conversa.
9. Ações do profissional aparecem na conversa do cliente na hora certa, e ações do cliente aparecem na conversa do profissional.

### 6.5 Tom e linguagem

Cordial, direto, frases curtas, tratamento por "você". No máximo um emoji por mensagem e só quando natural. Respostas com mais de duas ideias viram 2 ou 3 balões em sequência. "(simulado)" e "(ilustrativa)" só junto de números e atributos fictícios. Nenhuma explicação acadêmica dentro da conversa: o aviso geral fica no perfil e nos controles de demonstração.

## 7. Localização, fotos e dados pessoais

### 7.1 Localização

- A pessoa pode digitar a região ou o bairro, escolher uma região de demonstração ou compartilhar a localização do aparelho.
- O botão "Enviar localização" da mensagem do Seu Zé e o item Localização da folha de anexos abrem uma folha com "Enviar sua localização atual" e "Regiões de demonstração".
- Nunca pedir permissão ao abrir a página. navigator.geolocation.getCurrentPosition só é chamado no toque em "Enviar sua localização atual", com timeout TIMEOUT_LOCALIZACAO_MS e enableHighAccuracy false.
- Sucesso: balão do cliente com mapa desenhado localmente (SVG genérico de ruas, sem tiles nem serviço externo), pino, "Localização atual" e "Precisão de cerca de N m". Sem endereço, bairro ou coordenadas visíveis. Resposta: "Recebi sua localização. Nesta demonstração os profissionais são fictícios e eu atendo quatro regiões de exemplo. Qual delas fica mais perto de você?" com lista. Nunca deduzir bairro, endereço ou região a partir das coordenadas.
- Região de demonstração: balão igual, com o nome da região e "Região de demonstração"; a região é preenchida.
- Permissão negada, recurso indisponível, contexto inseguro ou tempo esgotado: "Não consegui pegar sua localização. Pode digitar a região ou escolher uma região de demonstração." Sem nova tentativa automática.
- Coordenadas só numa variável em memória, fora do pedido. Nunca em URL, armazenamento, console ou rede. Apagadas no Reiniciar, ao trocar de cenário e na recarga.

### 7.2 Fotos

- Válidas nas três categorias, até MAX_FOTOS por pedido.
- Folha de anexos, item Galeria: grade com 3 imagens de exemplo por categoria (9 no total) e o item "Escolher do aparelho". As imagens de exemplo são ilustrações criadas por você no repositório (SVG, ou WebP gerado localmente), sem pessoas, sem marcas e sem imagens de terceiros, com texto alternativo começando por "Imagem ilustrativa:". A torneira.webp atual pode continuar como uma das imagens de hidráulica.
- "Escolher do aparelho": input type="file" accept="image/*", sem capture. A imagem é lida com URL.createObjectURL, nunca enviada nem gravada, e a URL é revogada no Reiniciar e ao trocar de cenário. Rejeitar arquivos que não sejam imagem e arquivos acima de 15 MB, com mensagem clara.
- Antes de enviar: prévia em tela escura com campo de legenda, X para cancelar e botão enviar.
- No chat: miniatura com legenda e horário; o toque abre visualizador em tela cheia, que fecha pelo botão ou por Esc.
- A primeira foto vira cabeçalho do template do profissional. Foto enviada depois da solicitação gera aviso ao profissional (alteração não material).

### 7.3 Dados pessoais

O Seu Zé não pede nome, telefone, e-mail, documento nem endereço. O endereço usado é sempre o fictício da configuração. Se a pessoa digitar dados pessoais por conta própria, eles só existem na memória da conversa e somem no Reiniciar e na recarga. Nada é registrado em console, URL ou armazenamento.

## 8. Interface fiel ao WhatsApp

### 8.1 Referências e níveis de confiança

Crie docs/referencias-whatsapp.md com cada padrão usado e seu nível:

- Nível A, confirmado pela documentação da Meta (WhatsApp Business Platform): botões de resposta com no máximo 3 botões e título de até 20 caracteres; mensagem de lista com botão de até 20 caracteres, até 10 linhas no total, título de linha até 24 e descrição até 72; pedido de localização com botão "Enviar localização"; mensagens de imagem com legenda; templates para mensagens iniciadas pela empresa fora da janela de 24 horas; marcação de leitura e indicador de digitação enviados pela empresa; campos do perfil comercial (descrição, categoria, endereço, e-mail, sites, foto). Links: https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-reply-buttons-messages, https://developers.secure.facebook.com/documentation/business-messaging/whatsapp/messages/location-request-messages/, https://developers.facebook.com/docs/whatsapp/cloud-api/messages/image-messages/, https://developers.facebook.com/docs/whatsapp/guides/interactive-messages?locale=pt_BR
- Nível B, aproximação baseada em guias de terceiros: cores, medidas, raios e tipografia de 8.3.
- Nível C, a conferir em captura de tela de Android atualizado: texto da linha secundária do cabeçalho de conta comercial, ordem e ícones da folha de anexos, itens do perfil comercial e do menu.

Os limites do nível A são regra de implementação e têm teste automático. Os níveis B e C ficam centralizados em variáveis CSS e textos fáceis de ajustar.

### 8.2 Estrutura da tela

Tela de conversa: cabeçalho, área de mensagens com fundo de padrão próprio, campo de mensagem. Telas auxiliares: lista de conversas (8.7), perfil (8.7), visualizador de imagem e folhas inferiores (lista, anexos, emojis, localização, prévia de foto).

### 8.3 Visual (tema claro)

- Cabeçalho branco: voltar, avatar de 40 px, "Seu Zé" em 17 px, linha secundária em 13 px ("digitando…" durante respostas; fora disso, "Conta comercial", nível C), ícones de vídeo, ligação e menu.
- Fundo: bege claro com padrão próprio de baixo contraste (pode manter assets/padrao.png). Não copie o padrão original do WhatsApp.
- Balões: enviado #d9fdd3, recebido #ffffff, texto #111b21, hora #667781 em 11 px, raio de 8 px, cauda só na primeira mensagem de uma sequência do mesmo autor, sombra sutil, largura máxima de cerca de 80% da área.
- Tiques em SVG próprio: um tique cinza (enviada), dois cinzas (entregue, logo depois), dois azuis #53bdeb (lida, quando o Seu Zé começa a digitar).
- Botões de resposta abaixo do balão, largura total, separados por linha fina, texto #008069 centralizado.
- Lista: rodapé do balão com ícone de lista e rótulo; abre folha inferior com título, seções, linhas com título e descrição, seleção única e botão Enviar.
- Tipografia: fonte do sistema (system-ui, Roboto no Android), 15 a 16 px no corpo. A Inter local pode continuar como alternativa.
- Perguntas do Seu Zé são balões comuns. Negrito só com *texto* do WhatsApp e no cabeçalho de template.

### 8.4 Ritmo

- Ao enviar, a mensagem do cliente aparece na hora com um tique; dois cinzas logo depois; azuis quando o Seu Zé começa a responder.
- Antes de cada mensagem do Seu Zé: "digitando…" no cabeçalho por DIGITACAO_MS.
- Enquanto o Seu Zé responde, o campo continua aceitando texto e a nova mensagem entra na fila.
- A rolagem vai ao fim só se a pessoa estava perto do fim; senão aparece o botão circular de ir para o fim, com contador de novas mensagens.
- prefers-reduced-motion desliga animações, mas mantém a ordem e os atrasos.

### 8.5 Componentes de mensagem permitidos

Texto, imagem com legenda, localização, botões de resposta, lista, pedido de localização e template. No máximo um componente interativo por mensagem. O campo de texto continua disponível sempre.

### 8.6 Campo de mensagem e anexos

- Pílula branca com botão de emoji, área de texto (até LIMITE_MENSAGEM, crescendo até 5 linhas), clipe e câmera; botão redondo verde #00a884 com microfone quando vazio e enviar quando há texto. Enter envia; Shift+Enter quebra linha.
- Emoji: folha simples com cerca de 30 emojis comuns, inseridos no texto.
- Folha de anexos em grade: Documento, Câmera, Galeria, Áudio, Localização, Contato.

### 8.7 Lista de conversas e perfil

- Voltar no cabeçalho abre uma lista de conversas simples, com uma única conversa (Seu Zé, última mensagem e horário). Tocar nela volta à conversa sem perder nada.
- Perfil (toque no avatar ou no nome): tela cheia no celular, com voltar; avatar grande que amplia ao toque; "Seu Zé"; "Conta comercial"; ações Áudio, Vídeo e Pesquisar; descrição "Te ajudo a contratar encanador, eletricista e pequenos reparos pelo WhatsApp."; categoria "Serviços domésticos" (nível C); bloco "Sobre esta conta: Conta de demonstração do projeto acadêmico ZeTech (MBA FIAP). Profissionais, valores, avaliações e respostas são fictícios. Nenhuma contratação real."; "Mídia, links e docs" com as fotos da sessão; "Silenciar notificações". Sem endereço, telefone, e-mail, site, horário de funcionamento ou selo de verificação.

### 8.8 Nenhum controle visível sem resposta

Todo controle visível funciona de verdade, tem comportamento simulado coerente ou mostra um aviso discreto (barra inferior por cerca de 3 segundos, anunciada a leitores de tela):

| Controle | Comportamento |
| --- | --- |
| Voltar (cabeçalho) | Abre a lista de conversas |
| Avatar e nome | Abrem o perfil |
| Vídeo, ligação | Aviso "Chamadas não estão disponíveis nesta demonstração." |
| Menu (três pontos) | Menu com "Dados da empresa" (abre o perfil), "Pesquisar" (aviso de indisponibilidade) e "Limpar conversa" (pede confirmação e equivale a Reiniciar) |
| Emoji | Abre a folha de emojis |
| Clipe | Abre a folha de anexos |
| Câmera | Aviso "Câmera indisponível nesta demonstração. Use a Galeria." e abre a Galeria |
| Microfone | Aviso "Mensagens de voz não estão disponíveis nesta demonstração. Digite sua mensagem." |
| Documento, Áudio, Contato (anexos) | Aviso de indisponibilidade |
| Galeria, Localização (anexos) | Funcionam (7.1, 7.2) |
| Áudio, Vídeo, Pesquisar (perfil) | Aviso de indisponibilidade |
| Silenciar notificações (perfil) | Alterna e mostra o estado; nada mais muda |
| Avatar no perfil | Amplia |
| Botão usado ou vencido | Fica inativo e visivelmente marcado |

Não inclua controles que não estejam nesta tabela, além dos componentes de mensagem e dos controles de demonstração.

### 8.9 Avatar e identidade

- Avatar padrão (AVATAR = "monograma"): círculo verde #0e705b com "Z" branco, como no Pitch Investor da ZeTech. Desenhe o "Z" como path SVG (sem depender de fonte) e gere também PNG de 192 e 512 px em public/assets/avatar/. Use no cabeçalho, no perfil, na lista de conversas e como ícone da página. Substitua o marca.png atual.
- Personagem (AVATAR = "personagem"): quando existirem public/assets/avatar/personagem.webp (512 px) e personagem-1024.webp, essa configuração troca o avatar em todos os lugares por esses arquivos. Implemente o ponto de troca, mas não crie nem baixe imagem de personagem. Se a configuração pedir o personagem e os arquivos não existirem, use o monograma sem erro.
- Cores da identidade ZeTech para os elementos de marca (avatar, perfil): verde #0e705b, azul petróleo #132d3d, verde claro #d8f0e8. A interface da conversa continua com as cores do WhatsApp.
- Avatares dos profissionais: iniciais sobre cor sólida, sem fotos de pessoas.

### 8.10 Controles de demonstração

- Fora da moldura da conversa, discretos. No desktop, uma barra acima da moldura. No celular, um botão flutuante pequeno ("Demo") que abre uma folha.
- Conteúdo: Cliente e Profissional; Cenários; Reiniciar; "Simular resposta do profissional" (ativo com pedido pending, quando usa a respostaSimulada, e com pedido reserved cujo horário já passou, quando conclui o serviço com o valor final igual à estimativa); "Avançar para depois do serviço" (ativo só com pedido reserved; avança o relógio e envia ao profissional a pergunta "Conseguiu finalizar o serviço?"); indicador de relógio simulado (4.1); versão (globalThis.SEUZE_VERSAO, ver 10.6; sem ela, "local"); texto "Protótipo acadêmico · dados fictícios".
- Trocar de perspectiva preserva as duas conversas e o pedido.

### 8.11 Responsividade e acessibilidade

- Celular de 320 a 430 px em tela cheia, com 100dvh e ajuste ao teclado virtual (mantenha a lógica atual com visualViewport). Acima de 768 px, moldura centralizada de até 480 px de largura, com a altura da janela.
- Lista de mensagens com role="log" e aria-live="polite"; cada balão informa autor e horário a leitores de tela; tiques com texto alternativo ("enviada", "entregue", "lida").
- Folhas e telas como dialog, com foco inicial, Esc para fechar e foco devolvido ao campo de mensagem ou ao controle de origem.
- Alvos de toque de pelo menos 44 px, contraste AA, navegação completa por teclado.

## 9. Cenários de demonstração

A folha Cenários lista os cenários com uma linha de descrição. Cada um apaga a sessão, define o relógio indicado e prepara o estado. O histórico pré-carregado usa as mesmas mensagens que o fluxo real geraria, com horários coerentes. Os dias da semana indicados devem ser datas concretas definidas no código (por exemplo, quarta-feira 03/12/2026).

1. Conversa livre: relógio real, conversa vazia (é também o estado ao abrir).
2. Pedido pronto para buscar: quarta 10:00; hidráulica, torneira pingando, Zona Sul, amanhã à tarde; no resumo.
3. Recusa: quarta 10:00; solicitação enviada ao Rui (pending).
4. Outro horário: quarta 10:00; solicitação enviada ao Bento (pending).
5. Sem profissionais: domingo 10:00; pedido de eletricidade para hoje; a busca mostra ausência e alternativas.
6. Cancelamento: quarta 10:00; pedido reservado com a Lia; o campo vem preenchido com "Quero cancelar" (não enviado).
7. Remarcação: quarta 10:00; pedido reservado com a Lia; o campo vem preenchido com "Na verdade prefiro sexta de manhã" (não enviado).
8. Pedido urgente à noite: terça 21:30; conversa vazia; campo com "É urgente, o cano da pia estourou e está escorrendo".
9. Emergência: relógio real; conversa vazia; campo com "Estou sentindo cheiro de gás na cozinha".
10. Serviço não atendido: relógio real; conversa vazia; campo com "Preciso de um pintor".
11. Profissional com pedido recebido: quarta 10:00; perspectiva Profissional; template de um pedido de hidráulica (torneira pingando, Centro, hoje à tarde) enviado à Lia.
12. Pós-serviço: quarta 16:00; pedido reservado com a Lia para quarta 13:30, horário já passado; pronto para conclusão e avaliação.

Uma recarga da página sempre volta à conversa livre, com relógio real ou o da URL.

## 10. Arquitetura e qualidade

### 10.1 Arquivos

| Arquivo | Responsabilidade |
| --- | --- |
| public/js/config.js | 4.2 |
| public/js/clock.js | 4.1, formatação de hora, datas e separadores |
| public/js/data/catalogo.js | categorias, problemas, sinônimos, tipos, perguntas de contexto, serviços não atendidos, gatilhos de emergência, regiões |
| public/js/data/profissionais.js | 4.3 |
| public/js/data/imagens.js | imagens de exemplo por categoria |
| public/js/agenda.js | geração de vagas, 4.3 e 4.4 |
| public/js/model.js | pedido, estados, versões, invalidação, calcularValores (manter e ampliar o atual) |
| public/js/nlu.js | 6.1 e 6.2 (substitui replies.js) |
| public/js/dialog.js | responder(sessao, entrada, contexto), fluxos 6.3 e 6.4 |
| public/js/store.js | sessão em memória, pedidos, duas conversas, eventos |
| public/js/ui/mensagens.js | criação e acréscimo de balões, tiques, botões usados |
| public/js/ui/telas.js | cabeçalho, lista de conversas, perfil, visualizador |
| public/js/ui/folhas.js | lista, anexos, emojis, localização, prévia de foto, avisos |
| public/js/ui/demo.js | controles de demonstração e cenários |
| public/js/app.js | inicialização e fila de saída com digitação |

### 10.2 Mensagem

{ id, conversa: "cliente" | "profissional", autor: "ze" | "cliente" | "profissional", tipo: "texto" | "imagem" | "localizacao" | "botoes" | "lista" | "pedido_localizacao" | "template", texto, em, status: "enviando" | "enviada" | "entregue" | "lida", acoes, vinculo: { pedidoId, versao, estadosValidos }, usada, escolhida }

### 10.3 Renderização

Substitua a re-renderização total do #app por acréscimo: mensagem já exibida não é recriada; só status, usada e escolhida são atualizados no elemento existente. *negrito* vira strong criado por DOM.

### 10.4 Segurança e privacidade

As regras das seções 3 e 7.3 valem integralmente. Testes estáticos devem falhar se aparecer: import ou export de módulo; fetch, XMLHttpRequest, WebSocket, sendBeacon, localStorage, sessionStorage, indexedDB, document.cookie; new Date() sem argumento ou Date.now() fora de clock.js; innerHTML recebendo valor não constante.

### 10.5 Compatibilidade

Evite recursos posteriores a 2022 sem alternativa. Rode os testes de navegação em Chromium e, quando disponíveis, em Firefox e WebKit do Playwright.

### 10.6 Publicação (README)

Atualize a seção de publicação para o endereço real https://zetech.pythonanywhere.com/ (raiz do domínio, não /seuze/), preservando a atualização por git pull:

1. Depois que a branch for aprovada e unida à main no GitHub, abrir um console Bash no PythonAnywhere.
2. `cd ~/SeuZePrototipo && git pull --ff-only origin main`
3. `echo "globalThis.SEUZE_VERSAO='$(git rev-parse --short HEAD)';" > public/js/versao.js`
4. Na aba Web, conferir que Static files mapeia a URL / para o diretório public do repositório e clicar em Reload.
5. Abrir https://zetech.pythonanywhere.com/ e conferir a versão nos controles de demonstração. Recarregar sem cache se necessário.

Inclua public/js/versao.js no .gitignore. A ausência do arquivo não pode gerar erro de console; se carregar um script inexistente gerar 404 no console, adote outra solução sem erro e registre em docs/decisoes-v2.md.

### 10.7 Documentação

- README: o que é o protótipo, como abrir (file:// e servidor local), parâmetro ?relogio=, cenários, testes, publicação, navegadores, e a tabela do que é real no navegador, do que é simulado por regras e dados fictícios e do que exigiria implementação comercial futura.
- docs/validacao-usabilidade.md: tarefas novas (12.7), com as metas descritas como metas de usabilidade das rodadas, não como evidência comercial.
- docs/referencias-whatsapp.md (8.1) e docs/decisoes-v2.md.

## 11. Etapas de implementação

Execute todas, em ordem, testando ao fim de cada uma.

0. Preparação: ler todo o código, rodar os testes atuais e registrar a linha de base em docs/decisoes-v2.md; criar a branch.
1. Fundação: config.js, clock.js, catálogo, profissionais, agenda e model.js (estados, versões, invalidação, valores), com testes unitários.
2. Motor de conversa: nlu.js, dialog.js e o corpus de frases, com testes.
3. Interface de mensagens: renderização por acréscimo, balões, tiques, digitação, botões, listas, campo de mensagem, avisos, cabeçalho.
4. Fluxos completos do cliente e do profissional, sincronização entre conversas, ações vencidas.
5. Localização, fotos e imagens de exemplo, perfil, lista de conversas, avatar com ponto de troca.
6. Controles de demonstração, cenários, responsividade e acessibilidade.
7. Documentação (10.6 e 10.7).
8. Tema escuro (complementar): só depois de tudo acima completo e com testes passando. Seguir prefers-color-scheme, com fundo #0b141a, balão enviado #005c4b, recebido #202c33, texto #e9edef (nível B). Se comprometer a qualidade do restante, não implemente e registre o motivo.
9. Verificação final: suíte completa, capturas de tela, correções e revisão dos critérios da seção 13, um a um.

## 12. Testes

Tudo com relógio fixo, exceto os testes que verificam o modo real.

### 12.1 Unitários (node --test)

- clock: formatação; separadores Hoje, Ontem, dia da semana e data completa; ?relogio= válido e inválido; deslocamento; virada de dia; Reiniciar volta ao modo da URL.
- agenda: relógio em terça 07:00, 11:55, 16:00 e 21:30, sábado 10:00 e domingo 15:00; nada antes de agora + ANTECEDENCIA_MINIMA_MIN; trocar o parâmetro para 0 e para 180 muda o resultado como esperado; inativo nunca aparece; máximo 3; metas de cobertura de 4.3; ausência só nos casos previstos.
- seleção: especialidade primeiro; urgente pelo mais cedo; preferências depoisDe e antesDe; mais barato; recusas excluídas; Plano Pro sem efeito.
- model: todas as transições válidas e inválidas; tabela de invalidação de 5.5, campo por campo e estado por estado; versão incrementa só em alteração material.
- valores: estimativa e valor final; 190 dá comissão 28,50 e líquido 161,50; 180 dá 27,00 e 153,00; 200 dá 30,00 e 170,00; arredondamento.
- emergência: todos os gatilhos disparam; "chuveiro queimou", "lâmpada queimou", "tomada sem energia" e "disjuntor caindo" não disparam; nenhum texto de emergência contém instrução para mexer em registro, disjuntor ou fiação.
- urgência: "hoje à tarde" não é urgente; "urgente" e "o quanto antes" são; sinal de contexto gera pergunta.

### 12.2 Corpus de frases

tests/corpus.json com pelo menos 100 frases, cada uma com etapa, intenção e campos esperados, incluindo variações sem acento, com erro de digitação e informais. Obrigatórias: "Oi, preciso de ajuda"; "Minha torneira está vazando"; "Preciso de um encanador hoje à tarde" (preferência, não urgente); "Estou no Centro e quero instalar uma luminária amanhã"; "Tem alguém disponível depois das 16h?"; "Quanto custa?"; "Tem alguém mais barato?"; "Quero trocar o profissional"; "Como funciona?" (também na etapa de descrição); "Quero cancelar"; "cancela tudo" (também na etapa de descrição); "Quero pedir outro serviço"; "preciso de encanadro, a torniera ta pingano"; "meu chuveiro queimou"; "o chuveiro tá pingando"; "chuveiro"; "na verdade é amanhã"; "muda pra zona sul"; "é urgente, tá alagando"; "sexta de manhã"; "depois de amanhã cedo"; "às 4 da tarde"; "estou sentindo cheiro de gás"; "a tomada soltou faísca e está com cheiro de queimado"; "meu filho levou choque"; "preciso de um pintor"; "quero a Lia"; "a primeira"; "o mais cedo"; "e aí, ela respondeu?"; "obrigado"; "<img src=x onerror=alert(1)>". Meta: 90% de acerto no total e 100% nas frases de emergência, de cancelar e nos falsos positivos de emergência.

### 12.3 Integração (dialog e store, sem navegador)

Jornada completa só por texto; alteração em cada estado conforme 5.5, com as mensagens nas duas conversas; remarcação exige novo aceite e nova confirmação; ação vencida não muda nada; pergunta do profissional chega ao cliente e a resposta volta; mesmos valores nas duas conversas; segundo pedido com o primeiro reservado; cancelar com dois pedidos pergunta qual; todas as mensagens interativas geradas respeitam os limites do nível A.

### 12.4 Navegação (Playwright, com page.clock para relógio e fila)

1. Abertura vazia sem pedido de permissão, sem erro de console, sem requisição externa e sem violação de CSP (verifique isso em todos os testes).
2. Jornada completa só digitando, da saudação à avaliação.
3. Jornada completa só com botões e listas.
4. Primeira mensagem com vários dados; o Seu Zé pergunta só o que falta.
5. "Como funciona?" e "Quanto custa?" na etapa de descrição.
6. Recusa, outro horário, troca de profissional.
7. Sem profissionais e recuperação por alternativa.
8. Alteração após aceite e após confirmação; botão antigo tocado depois não altera o pedido.
9. Emergência bloqueia agendamento até "Já está seguro".
10. Localização concedida (grantPermissions e setGeolocation), negada e região de demonstração.
11. Foto de exemplo em cada categoria; foto do aparelho com setInputFiles; cancelar na prévia; visualizador.
12. Perfil, ampliação do avatar, lista de conversas e retorno sem perder nada.
13. Cada controle da tabela de 8.8 produz o comportamento previsto.
14. Cada cenário da seção 9 carrega o estado e o relógio previstos; Reiniciar volta ao relógio real.
15. Relógio real: a hora exibida na primeira mensagem é a do relógio do teste no modo real.
16. Tiques em três estágios e "digitando" antes das respostas.
17. Navegação só por teclado.
18. Larguras 320, 375, 430 e 1280 px; teclado virtual simulado por redução da altura; última mensagem visível.
19. Abertura por file:// e por subdiretório HTTP.
20. Texto com HTML aparece como texto.
21. Tema escuro, se implementado: contraste e leitura das mensagens.

### 12.5 Testes estáticos

Os de 10.4, mais: nenhum texto de interface com travessão longo; nenhum controle visível sem ação (todo botão com handler).

### 12.6 Verificação visual

Capturas com Playwright, em 375 x 812 e 1280 x 860, de: conversa vazia, abertura, lista aberta, opções de profissionais, aceite, confirmação, localização enviada, foto e visualizador, perfil, template do profissional, aviso de indisponibilidade, folha de anexos, controles de demonstração no celular e tema escuro. Examine cada uma, corrija problemas e gere de novo. Não faça commit das capturas.

### 12.7 Roteiro para validação com usuários (atualizar docs/validacao-usabilidade.md)

- Rodadas: 5 contratantes; correções; mais 5 contratantes; 5 ou 6 profissionais autônomos; todos fora da turma.
- Preparação: mesma versão (commit), link com ?relogio= fixo da rodada (por exemplo, uma quarta às 10:00), Reiniciar entre participantes, aviso de que tudo é fictício e de que não devem informar dados pessoais.
- Tarefas do cliente: pedir conserto de torneira pingando para amanhã à tarde; comparar as opções e escolher, dizendo o que pesou; dizer em que situação está o pedido em cada momento (enviado, aceito, confirmado); remarcar para sexta de manhã; contar como foi o serviço.
- Tarefa do profissional: decidir se atende um pedido recebido e dizer o que mais precisaria saber.
- Registro por tarefa: concluiu sem ajuda, tempo, onde travou, primeira ajuda, falas, nota de 1 a 5; códigos como C01 e P01; registros fora do repositório.
- Leitura: metas do Business Deck (80% de conclusão sem ajuda, mediana de até 3 minutos até as opções, 70% de escolha aderente, 80% de relevância da verificação, 70% dos profissionais decidindo sem pedir dados básicos) como indícios de usabilidade com amostra pequena, nunca como validação comercial; sempre informar o tamanho do grupo.

## 13. Critérios de aceite

A entrega só está pronta quando todos forem verdadeiros:

1. Todos os testes de 12.1 a 12.5 passam; os testes da v1 passam ou foram ajustados com justificativa.
2. Corpus com pelo menos 100 frases e metas de acerto atingidas.
3. Abre por file:// e por HTTP sem erro de console, sem requisição externa e sem violação de CSP.
4. Nenhuma permissão é pedida sem toque do usuário; coordenadas e imagens ficam só em memória.
5. Horários reais no modo normal; cenários e ?relogio= reproduzíveis; Reiniciar volta ao relógio real.
6. Metas de cobertura da agenda atingidas; ausência de oferta só nos casos previstos.
7. Solicitação, aceite e confirmação são três passos distintos e visíveis nas duas conversas.
8. Alterações invalidam aceites e confirmações conforme 5.5; ações vencidas não mudam pedidos.
9. Valores iguais em todas as mensagens; comissão calculada sobre o valor final.
10. Emergências sem instruções arriscadas e sem agendamento até a confirmação de segurança.
11. Todo controle visível funciona, simula ou avisa; nenhum outro controle existe.
12. Limites do nível A respeitados em todas as mensagens interativas.
13. Nenhum bloco acadêmico, painel ou formulário dentro da conversa.
14. Avatar monograma em todos os lugares, com o ponto de troca para o personagem funcionando.
15. Leitor de tela anuncia mensagens novas; navegação completa por teclado.
16. Layout correto de 320 a 1280 px, verificado nas capturas.
17. README e docs/ atualizados, sem apresentar simulação como evidência comercial, com publicação em https://zetech.pythonanywhere.com/ por git pull.
18. Nenhum material acadêmico privado, dado pessoal ou credencial no repositório.

## 14. Entrega

- Faça push da branch v2-conversa-whatsapp e abra um pull request para main (com gh, se estiver autenticado; caso contrário, deixe a branch pronta e o texto do PR em docs/decisoes-v2.md).
- Descrição do PR: o que mudou por etapa; resultado de todos os testes, com números; critérios da seção 13 com a situação de cada um; o que não foi feito e por quê; pontos que precisam de conferência em celular real (teclado virtual, permissão de localização, seletor de imagem, TalkBack e VoiceOver) e em captura de tela do WhatsApp (itens de nível C).
- Não publique no PythonAnywhere. A publicação será feita depois da revisão.
