# Seu Zé v4: refinamento final antes da validação com usuários

> Para o responsável, antes de entregar este arquivo ao Claude Code: revise o quadro da seção 2.2. Cada decisão pendente vem com a opção recomendada marcada com [x]. Troque a marca se preferir outra opção. O Claude Code implementa exatamente o que estiver marcado.

## 0. Como trabalhar

Você vai refinar o protótipo do repositório braianperuzzo/SeuZePrototipo, já clonado nesta pasta, a partir da versão 3 (commit `088f0dc` ou posterior na `main`). Este documento é a especificação completa da versão 4. As especificações anteriores (`PROMPT-CLAUDE-CODE-SEUZE-V2.md` na raiz e, se existir, `PROMPT-CLAUDE-CODE-SEUZE-V3.md`), o README e `docs/decisoes-v3.md` continuam valendo, exceto onde este documento diz o contrário. Em caso de conflito, este documento vence.

- Objetivo: deixar o protótipo maduro, natural, estável e visualmente convincente para a validação com usuários e para a apresentação acadêmica. Não é para aumentar o escopo. Não reescreva o que funciona.
- Autorização: execute todas as etapas da seção 13, em sequência, sem pedir confirmação entre elas. Só pare para perguntar se algo for impossível, contradizer estas regras, ou se uma decisão da seção 2.2 estiver sem marca.
- Decisões menores não cobertas: escolha a opção mais simples e coerente e registre em `docs/decisoes-v4.md` (decisão, motivo, alternativa descartada).
- Git: confirme `git status` limpo e a `main` atualizada. Crie a branch `v4-refinamento`. Commits pequenos por etapa, em português. Não faça commit nem push na `main`, não use force push, não publique no PythonAnywhere e não execute `scripts/publicar.sh`.
- Mantenha uma lista de tarefas com as etapas e marque cada uma ao concluir. Rode os testes ao fim de cada etapa.
- Textos da interface e da documentação em português do Brasil, sem travessão longo.
- Nunca relate um teste como aprovado sem tê-lo executado. O que não puder ser testado no seu ambiente vai para o PR como "não verificado".
- Não crie nem baixe imagens. As imagens de personagem são fornecidas pelo responsável (seção 8.3).

## 1. Contexto

### 1.1 Produto

O Seu Zé (projeto acadêmico ZeTech, MBA em Gestão de TI da FIAP, disciplina Startup One) é uma conta comercial de WhatsApp que conecta quem precisa de um reparo residencial (hidráulica, eletricidade, pequenos reparos) a até três profissionais compatíveis. O cliente escolhe e pede, o profissional aceita e o cliente confirma. A ZeTech cobraria 15% sobre o serviço concluído (ticket de referência R$ 190); o Plano Pro opcional de R$ 39,90 por mês é uma proposta em estudo e nunca influencia a ordem das indicações. O protótipo roda no navegador, mas deve parecer e se comportar como o WhatsApp no Android.

### 1.2 Por que a v4

A auditoria da v3 (commit `088f0dc`, idêntico ao site publicado em 29/11/2026) encontrou:

- Falhas que comprometem o uso: a conversa quebra em mensagens com duas necessidades que incluem chuveiro (a mensagem some sem resposta); pedidos enviados a profissionais sem perfil de demonstração não aparecem na perspectiva Profissional; "Caxias do Sul" vira Zona Sul; "pintar" vira "pingar".
- Problemas de experiência: controles de demonstração ocupam muito espaço e misturam funções de teste com a experiência; avisos de simulação repetidos; cadastro com listas em vez de campos digitáveis; sem escolha manual de tema; fundo da conversa distante do WhatsApp; perguntas comuns sem resposta (preço, confiança, cobertura, tempo de resposta); sessão de 24 h força PIN em quase toda demonstração que avança o relógio.
- Testes: 131 unitários aprovados; navegação com 35 aprovados, 1 falha (opções e saudação não cabem juntas em 375 x 812) e 1 pulado (Firefox e WebKit indisponíveis no ambiente da auditoria); métricas com 3 aprovados. Os testes não cobriam as falhas acima.

### 1.3 Limites acadêmicos

- Tudo é fictício e simulado: profissionais, agenda, avaliações, valores, PINs, contas e respostas. Nada pode ser apresentado como evidência de validação comercial.
- A experiência inteligente é simulada por regras locais. Nenhum texto de interface ou documentação pode dizer ou insinuar que há um modelo de IA em execução.
- O repositório é público: nada de material acadêmico privado, gravações, respostas de pesquisa, dados pessoais reais ou credenciais.

### 1.4 O que continua valendo (não regredir)

- Abertura numa conversa vazia; primeira mensagem livre; duas perspectivas.
- Relógio real, parâmetro `?relogio=AAAA-MM-DDTHH:MM`, cenários com relógio controlado.
- Agenda dinâmica, antecedência mínima, vagas ocupadas por outros pedidos saem da agenda.
- Estados do pedido, versões, ações vencidas em mensagens antigas, invalidação por alteração, chave de idempotência.
- D1 a D3 da v3: tocar no nome envia o pedido (com o texto que diz isso); sem resumo quando a mensagem já está completa; foto nunca bloqueia.
- Confirmação explícita do cliente depois do aceite do profissional.
- Recusa, contraproposta, pergunta do profissional, remarcação, cancelamento, conclusão e avaliação; histórico registrado na conclusão, com ou sem avaliação.
- Estimativa de mão de obra distinta de valor final; nunca "a partir de"; `calcularValores` como fonte única.
- Emergências conservadoras antes de qualquer interpretação.
- Guarda único de sessão (`contas.exigirSessao`) para todas as operações protegidas, por qualquer caminho; comando pendente executado depois do cadastro ou do acesso, com revalidação.
- Profissional novo fica em análise até a aprovação simulada; verificação de identidade só depois dela.
- Persistência só em `armazenamento.js`; mensagens livres, coordenadas e fotos nunca persistidas; retomada depois de recarregar.
- CSP, texto só por `textContent`, abertura por `file://`, sem rede depois da carga, acessibilidade por teclado e leitor de tela.
- Camada de interpretação separada (`interpretacao.js`, `interpretacao-regras.js`, `esquema-interpretacao.js`), com saída validada.

## 2. Decisões

### 2.1 Já aprovadas pelo responsável

- A1. A tela principal é praticamente só o WhatsApp. Os controles de demonstração ficam recolhidos num único acesso discreto, fora da interface do WhatsApp (seção 6).
- A2. Avisos de protótipo concentrados no perfil comercial, no painel de demonstração, na orientação aos participantes e na documentação. Repetições nas mensagens e telas saem (seção 7).
- A3. Tema manual: claro, escuro ou automático, valendo para toda a aplicação (seção 8.1).
- A4. Fundo da conversa muito próximo do WhatsApp, com padrão gráfico próprio, sem copiar recursos proprietários (seção 8.2).
- A5. Cadastro e acesso continuam em WhatsApp Flows, agora com campos digitáveis, validação e comportamento natural de teclado, sem senha real e sem exigir dados pessoais verdadeiros (seção 9).
- A6. Alternância direta entre as duas partes de um mesmo atendimento, sem mudar identidade, sessão ou estado sem que a pessoa peça (seção 5).
- A7. O avatar do Seu Zé passa a ser o personagem fornecido pelo responsável (seção 8.3).
- A8. Experiência inteligente continua simulada por regras locais; a interpretação nunca inventa profissionais, horários, avaliações, preços ou estados (seção 10).

### 2.2 Pendentes (implemente a opção marcada com [x])

N1. O que é guardado no navegador do que for digitado no cadastro:
- [x] Recomendado: nome e região são guardados; e-mail e ponto de referência do endereço ficam só na memória da aba e somem ao recarregar. O painel Demo ganha "Encerrar teste", que apaga tudo antes do próximo participante.
- [ ] Guardar tudo o que for digitado, com o mesmo "Encerrar teste".
- [ ] Não guardar nada digitado; depois de recarregar, a conta volta com o nome do perfil de demonstração.

N2. Duração da sessão:
- [x] Recomendado: 30 dias (`SESSAO_DIAS: 30`), encerrada por "Encerrar sessão" ou pelo painel Demo. "Excluir meus dados" sempre pede o PIN, mesmo com sessão ativa.
- [ ] Manter 24 h (v3).

N3. Quem pode ser usado na perspectiva Profissional:
- [x] Recomendado: qualquer profissional do catálogo. Cada um tem uma conta de demonstração aprovada, com PIN público no painel e sessão ativa, criada quando é aberta pela primeira vez.
- [ ] Só Lia e Carlos, como na v3, com a Lia sempre entre as opções do cenário principal.

N4. Papel da Alice:
- [x] Recomendado: Alice é a pessoa da equipe Seu Zé que entra na conversa em situações que pedem gente (problema com o serviço, verificação do cadastro do profissional, caso que o Seu Zé não resolve), sempre identificada como equipe e, no protótipo, simulada (seção 8.4).
- [ ] Alice não aparece no protótipo agora; o papel é definido só na documentação.
- [ ] Alice é a assistente do canal de profissionais (um segundo número de WhatsApp, "Seu Zé Parceiros"), e o Seu Zé fica só com clientes.

## 3. Restrições técnicas

Iguais às da v3. Em especial: HTML, CSS e JavaScript puro, sem build, sem módulos ES, scripts clássicos `defer` em `globalThis.SeuZe` com `module.exports` no Node; sem rede depois da carga; `localStorage` só em `armazenamento.js`; `sessionStorage`, cookies e IndexedDB proibidos; texto só por `textContent`; CSP como na v3. A preferência de tema (seção 8.1) é guardada pelo `armazenamento.js`, numa chave do mesmo esquema.

## 4. Correções críticas (P0)

Cada item vira teste de regressão. Relógio fixo em quarta-feira 02/12/2026 10:00, salvo indicação.

| # | Reprodução | Observado na v3 | Esperado |
| --- | --- | --- | --- |
| C1 | Cliente novo: "preciso consertar o chuveiro e instalar uma prateleira, centro, sexta" | Exceção em `oferecerDuasNecessidades` (categoria indefinida para chuveiro). Na interface, a mensagem do cliente some e nada é respondido. Em 630 combinações geradas de duas necessidades, 84 (13%) quebram, todas com chuveiro | Para a necessidade de categoria ambígua, perguntar a pista antes ("No chuveiro, a água sai fria ou está vazando?") e seguir com os dois pedidos. Nenhuma exceção em todas as combinações do teste de 14.3 |
| C2 | Qualquer exceção no motor | A mensagem digitada é perdida em silêncio | Barreira de erro em `store.entrada`: se `dialog.responder` lançar exceção, a mensagem do cliente aparece, o Seu Zé responde "Não consegui entender essa. Pode me dizer de outro jeito?" e o erro vai ao console. A sessão anterior é preservada |
| C3 | Cliente envia pedido para Joana, Rui ou outro profissional sem perfil; abre a perspectiva Profissional | Só Lia e Carlos existem como perfis; o pedido para Joana não aparece em lugar nenhum e só pode ser respondido por "Simular resposta" | Seção 5 |
| C4 | "moro em Caxias do Sul" | Vira "mudei para a Zona Sul" | Nome de cidade não é região. Responder que a demonstração atende quatro regiões fictícias e listá-las (10.4) |
| C5 | "quero pintar a sala" | A correção de digitação troca por "pingar" e pergunta sobre torneira | Serviço não atendido (pintura). Proteja verbos de serviços não atendidos da correção de digitação |
| C6 | "preciso de eletricista amanhã às 10", resposta "tomada" | "Certo, deixei o pedido anterior de lado." e perde o horário | Resposta à pergunta do próprio Seu Zé nunca é mudança de assunto. Mantém "amanhã às 10" |
| C7 | "zona oeste" quando o Seu Zé pede a região | Repete a mesma pergunta | Dizer que a demonstração não tem Zona Oeste e oferecer as quatro regiões como lista |
| C8 | Perspectiva Profissional (Lia), "tenho algum pedido novo?" sem pedidos | "Esse pedido já foi encerrado." | "Nenhum pedido novo agora. Te aviso aqui quando chegar." Com pedidos pendentes, listar |
| C9 | Depois do cadastro do cliente novo | Painel ainda descreve o perfil como "Cliente novo, sem conta"; o botão "Fazer cadastro" continua ativo | Descrição atualizada pelo estado real; botão do Flow concluído fica marcado como usado |
| C10 | Aceite do profissional | "Combinado, avisei Ana." | "Combinado, avisei a Ana." (artigo pelo gênero, como já é feito para profissionais) |
| C11 | Teste de navegação "opções e saudação cabem juntas em 375 x 812" | Falha | Passa (seção 10.6 reduz a mensagem de opções) |
| C12 | Site publicado | `versao.js` publicado com o marcador `$Format:%h$`, ou seja, o site é servido direto do repositório e não pela cópia do script; o painel mostra "Versão local" | Sem mudança de código. README e PR explicam o passo pendente de publicação (11.2) |

## 5. Alternância entre cliente e profissional

### 5.1 Causa do problema

Na v3, a perspectiva Profissional mostra a conversa do perfil profissional ativo (Lia ou Carlos). Um pedido enviado a qualquer outro profissional do catálogo fica guardado, mas não tem perfil que o exiba. Além disso, a interface não diz quem está ativo, o cliente novo se chama Ana Souza e há uma profissional chamada Ana Ribeiro.

### 5.2 Comportamento da v4

- Contas de profissional (conforme N3): com [x] em N3, todo profissional do catálogo pode ser aberto na perspectiva Profissional. A conta de demonstração dele nasce aprovada, com identidade verificada (simulado), PIN público no painel e sessão ativa, na primeira vez que é aberto.
- Atendimento atual: o painel Demo mostra, no topo, um cartão "Atendimento atual" com o último pedido ativo: cliente, profissional, serviço, horário e estado em linguagem simples ("Bruno Lima pediu para a Joana Prado · torneira, amanhã 14:00 · esperando a Joana"). Botões:
  - na perspectiva Cliente: "Abrir conversa da Joana" (abre a perspectiva Profissional já com a Joana ativa);
  - na perspectiva Profissional: "Voltar para o Bruno" (abre a perspectiva Cliente com o Bruno ativo);
  - "Simular resposta da Joana" continua disponível, como alternativa rápida.
- Atalho sem abrir o painel: na faixa de identificação (6.2), um botão de troca "⇄" faz a mesma coisa que "Abrir conversa de..." ou "Voltar para...", quando há atendimento atual. Sem atendimento, abre o painel.
- Identificação discreta do perfil ativo, fora da interface do WhatsApp: "Cliente · Bruno Lima" ou "Profissional · Joana Prado" (6.2).
- Trocar de perspectiva nunca altera sessão, estado de pedido ou perfil do outro lado. Abrir a conversa do destinatário só muda o profissional ativo.
- Ao entrar na perspectiva Profissional pelo atalho, a conversa rola até o pedido mais recente para aquele profissional.
- Seleção manual de contas continua no painel (grupo "Quem está usando"), para testar isolamento e cenários: clientes (Bruno Lima, Mariana Alves) e profissionais (Carlos Mendes como novo; os demais do catálogo, conforme N3, numa lista com busca por nome e filtro por área).
- Renomeie o perfil de cliente novo para Bruno Lima (nome fictício que não coincide com o primeiro nome de nenhum profissional). Atualize a lista de nomes do cadastro para não conter primeiros nomes de profissionais do catálogo.

### 5.3 Fluxo de demonstração que precisa funcionar com poucos toques

1. Cliente envia a mensagem de referência.
2. Escolhe qualquer um dos três profissionais.
3. Pedido enviado (cadastro, se cliente novo).
4. Toca no atalho "⇄" e cai na conversa do profissional escolhido, já com o pedido visível.
5. Toca em Aceitar.
6. Toca no atalho "⇄" e volta à conversa do cliente, já com o aceite.
7. Toca em Confirmar.
8. Painel: "Avançar para depois do serviço"; atalho para o profissional; "Concluí"; valor; atalho de volta; avaliação.

Sem nenhum outro controle. Teste automatizado com três clientes diferentes (Bruno novo, Mariana com sessão, Mariana com sessão encerrada), três profissionais de áreas diferentes e o fluxo completo até a avaliação (14.4).

## 6. Controles de demonstração

### 6.1 Princípios

- A interface do WhatsApp não muda de tamanho nem fica coberta pelos controles.
- Uma linha só, fina, fora da moldura do WhatsApp, com a identificação do perfil e um botão.
- Controles frequentes separados dos técnicos.

### 6.2 Celular (abaixo de 720 px)

- Faixa fixa de 32 px acima do cabeçalho do WhatsApp, fundo neutro escuro (diferente do cabeçalho do WhatsApp nos dois temas): à esquerda, ícone de pessoa e "Cliente · Bruno" ou "Profissional · Joana"; à direita, o botão "⇄" (quando houver atendimento atual, 5.2) e o botão "Demo ▾". Área de toque de pelo menos 32 x 32 px. Nada de texto de aviso nessa faixa.
- "Demo ▾" abre uma folha inferior com os grupos de 6.4.

### 6.3 Desktop

- Linha única acima da moldura, com a mesma identificação, o "⇄" e o botão "Demo ▾". O painel abre como folha lateral à direita da moldura, sem cobrir o WhatsApp, e fecha por "Fechar", Esc ou clique fora.
- A barra de três linhas da v3 deixa de existir.

### 6.4 Organização do painel

Ordem e conteúdo:

1. Atendimento atual (5.2): cartão com estado e atalhos; "Simular resposta"; "Avançar para depois do serviço".
2. Perspectiva e conta: Cliente ou Profissional; "Quem está usando" com nome, papel e PIN.
3. Aparência: Tema (Claro, Escuro, Automático).
4. Cenários: lista dos cenários da seção 12, com uma linha de descrição.
5. Avançado (recolhido por padrão, com "Mostrar opções de teste"):
   - Sessão: "Expirar sessão agora", "Avançar 24 h", "Desbloquear PIN".
   - Profissionais: "Aprovar cadastro (simulado)", "Ocupar o horário escolhido (simulado)".
   - Mais cenários: os da v3 que não estão entre os 8 da seção 12.
   - Dados: "Reiniciar interface", "Encerrar teste" (apaga tudo e volta ao início; nome para uso entre participantes), "Restaurar demonstração".
   - Informações: relógio simulado, versão, perfil ativo, aviso fixo "Protótipo acadêmico · dados fictícios · entendimento simulado por regras".

Botões indisponíveis no estado atual ficam ocultos no grupo Avançado e desabilitados com explicação curta nos demais.

## 7. Avisos de simulação

### 7.1 Onde ficam

| Lugar | Texto |
| --- | --- |
| Perfil comercial, "Sobre esta conta" | Mantém o bloco da v3 (protótipo acadêmico, dados fictícios, nenhuma contratação real, dados guardados só neste navegador, como apagar) |
| Painel Demo, grupo Informações | "Protótipo acadêmico · dados fictícios · entendimento simulado por regras" |
| Termos do Flow de cadastro (EmbeddedLink) | Mantém, com o texto de privacidade (9.4) |
| Primeira abertura do protótipo em cada navegador | Um aviso de sistema no estilo do aviso de criptografia do WhatsApp, centralizado e amarelo claro, no topo da conversa vazia: "Esta é uma demonstração acadêmica. Profissionais, valores e avaliações são fictícios. Toque para saber mais." Tocar abre o perfil comercial. Fica no topo da conversa como os avisos de sistema do WhatsApp |
| Rodapé da mensagem de opções | "Valores e avaliações simulados" (único lugar das mensagens) |
| Documentação e roteiro de testes | Como já está |

### 7.2 O que sai

- "(simulado)" depois de "identidade verificada" na mensagem de opções e nos detalhes (o rodapé já cobre).
- "(ilustrativa)" depois da estimativa no aceite: fica "Estimativa de mão de obra: R$ 190".
- "(fictício)" depois do WhatsApp no Flow: fica só o número fictício.
- "Valores simulados." no fim dos ganhos do profissional (o painel e o perfil cobrem).
- "Responda em até 15 min (simulado)" no pedido ao profissional vira "Responda em até 15 min".
- Faixa "Demonstração · dados fictícios" do celular (substituída pela identificação de 6.2).
- No Flow de cadastro, o texto longo do PIN vira uma linha (9.2).

### 7.3 O que nunca sai

Termos e privacidade no cadastro; o aviso de primeira abertura; o rodapé das opções; o perfil comercial; a frase "Nada fica reservado até a pessoa aceitar e você confirmar"; avisos de emergência.

## 8. Aparência

### 8.1 Tema

- Opções: Claro, Escuro, Automático (padrão). Escolha no painel Demo, grupo Aparência, guardada pelo `armazenamento.js`.
- Implementação: atributo `data-tema` no elemento `html` com `claro`, `escuro` ou ausente (automático). Todo o CSS escuro hoje em `@media (prefers-color-scheme: dark)` passa a valer também para `[data-tema="escuro"]`, e o claro para `[data-tema="claro"]` mesmo com o sistema escuro. Evite duplicar regras: use variáveis.
- Vale para conversa, lista de conversas, perfil, folhas, listas, anexos, prévia de foto, Flows (cadastro, acesso, conta), diálogos, painel Demo e aviso de sistema.
- Teste: cada tela nos três modos, com o sistema claro e escuro.

### 8.2 Fundo da conversa

Referência (nível C, observação visual): o WhatsApp para Android usa, no tema claro, fundo bege claro (`#efeae2`) com o padrão "doodle", formado por muitos desenhos de linha fina, monocromáticos, pequenos e próximos entre si; no tema escuro, fundo quase preto (`#0b141a`) com o mesmo padrão em tom bem discreto. Não copie a imagem nem os desenhos do WhatsApp.

Crie `public/assets/fundo/padrao-claro.svg` e `padrao-escuro.svg`, próprios:

- Ladrilho de 360 x 360 px, repetido sem emenda visível.
- 40 a 55 desenhos de linha (traço de 1,2 a 1,5 px, cantos arredondados, sem preenchimento), de 14 a 26 px, girados de forma variada, com espaçamento médio de 12 a 18 px entre eles. Tema dos desenhos: casa e conversa (chave inglesa, gota, lâmpada, tomada, torneira, martelo, parafuso, fita métrica, balão de conversa, coração, estrela, folha, xícara, relógio, casa).
- Cor do traço no claro: `#d9d2c5` sobre `#efeae2` (contraste muito baixo, sem disputar com os balões). No escuro: `#1b252c` sobre `#0b141a`.
- Densidade e escala próximas da referência: na tela de 375 px de largura, os desenhos ocupam toda a área, sem regiões vazias e sem formar linhas ou colunas visíveis.
- O fundo fica fixo enquanto as mensagens rolam (como no WhatsApp).
- Substitui `assets/padrao.png`.
- Registre em `docs/referencias-whatsapp.md` como aproximação própria (nível C).

### 8.3 Avatar do Seu Zé

O responsável fornece a imagem do personagem (ilustração 3D de um senhor sorridente, cabelo e barba grisalhos, camisa polo verde, fundo verde-menta). Use-a assim:

- Arquivos esperados, que o responsável coloca em `public/assets/avatar/`: `seu-ze-1024.webp` (1024 x 1024, para a foto ampliada do perfil), `seu-ze-512.webp` e `seu-ze-192.webp` (cabeçalho, lista de conversas, Flows). Se só existir o PNG original, gere as versões com o script `scripts/gerar-avatar.js` existente (adapte para aceitar a imagem de entrada), sem alterar o enquadramento.
- Enquadramento: o original já funciona em círculo; mantenha-o centrado, sem recorte extra. A camisa verde deve continuar visível no círculo de 40 px.
- `AVATAR: "personagem"` passa a ser o padrão; o monograma fica como fallback se o arquivo não existir.
- Onde aparece: cabeçalho da conversa, lista de conversas, perfil comercial (foto grande), rodapé "Gerenciado por Seu Zé" dos Flows, ícone da aba (favicon 32 e 192 px). Não use o personagem em balões, botões, mensagens ou telas onde o WhatsApp não mostra foto.
- Texto alternativo: decorativo onde o nome aparece ao lado; na foto ampliada do perfil, "Seu Zé, personagem da ZeTech: senhor sorridente de barba grisalha e camisa polo verde".

### 8.4 Alice (só se N4 estiver marcado com a opção recomendada)

- Quem é: pessoa da equipe Seu Zé (operação assistida), que entra na mesma conversa quando o caso pede atendimento humano. No protótipo, as mensagens dela são roteirizadas e simuladas.
- Quando aparece (só nestes três momentos):
  1. "Tive um problema" depois de um serviço: o Seu Zé registra e diz "Vou chamar a Alice, da nossa equipe." A Alice responde em seguida com uma mensagem curta e o próximo passo.
  2. Cadastro de profissional em análise: a mensagem de aprovação (hoje "Seu cadastro foi aprovado...") passa a vir assinada pela Alice.
  3. Pedido que o Seu Zé não consegue resolver depois de duas tentativas de entendimento (10.5): "Se preferir, a Alice, da nossa equipe, continua com você." com o botão [Falar com a equipe], que gera uma resposta simulada da Alice.
- Como aparece, fiel ao WhatsApp Business: a conversa continua sendo com o Seu Zé (mesmo cabeçalho e mesmo avatar da conta). A mensagem da Alice traz, na primeira linha, o nome em negrito: "*Alice · equipe Seu Zé*". Sem foto da Alice dentro do balão.
- Perfil comercial: na seção "Sobre esta conta", acrescente "Quando precisar, a Alice, da nossa equipe, entra na conversa." e, se o responsável fornecer `public/assets/avatar/alice-192.webp`, mostre a foto pequena da Alice ao lado dessa frase. Sem arquivo, sem foto.
- Honestidade: o perfil comercial e o painel deixam claro que, nesta demonstração, as mensagens da equipe também são simuladas.

## 9. Cadastro e acesso

### 9.1 O que o WhatsApp já entrega e o que precisa ser pedido

- O WhatsApp entrega à empresa o identificador do usuário e o nome do perfil, e muitas vezes o número. Não peça telefone: mostre-o só para leitura.
- Peça só o que o atendimento usa: nome (para o profissional saber quem atende) e região (para indicar profissionais). Endereço completo só seria necessário depois da confirmação; no protótipo, o endereço continua o de demonstração, com um campo opcional de ponto de referência.
- E-mail é opcional (recibo e recuperação de acesso no produto).
- Nenhuma senha. O acesso continua por PIN de demonstração atribuído (D7 da v3), mostrado no Flow e no painel.

### 9.2 Flow de cadastro do cliente (tela única)

- TextBody "WhatsApp: (11) 9 0000-0005".
- TextInput `text` "Nome" (obrigatório, pré-preenchido com o nome do perfil, 2 a 60 caracteres, só letras, espaços, apóstrofo e hífen; erro "Digite seu nome").
- TextInput `email` "E-mail (opcional)" (validação de formato; erro "E-mail inválido"; ajuda "Use um e-mail fictício nesta demonstração").
- Dropdown "Região" (pré-selecionada com a do pedido).
- TextInput `text` "Ponto de referência (opcional)" (até 60 caracteres; ajuda "Ex.: portão verde, casa 2. Use dados fictícios").
- TextBody "Endereço de demonstração: Rua das Demonstrações, 100".
- TextCaption "Seu PIN de demonstração: 4 7 2 1".
- OptIn obrigatório (desmarcado) "Li e aceito os termos e a privacidade da demonstração", EmbeddedLink "Ler termos".
- OptIn opcional (desmarcado) "Lembrar minhas preferências nos próximos pedidos".
- Footer "Criar conta e enviar pedido".

Comportamento dos campos: foco abre o teclado certo (`inputmode`, `autocomplete="off"`, `autocapitalize="words"` no nome, `type="email"` no e-mail); Enter avança para o próximo campo; o rodapé fica fixo acima do teclado virtual (use `visualViewport`); erros aparecem ao sair do campo e ao tocar no Footer, com o foco indo para o primeiro campo inválido; editar um campo depois do erro limpa o erro.

### 9.3 Flow de cadastro do profissional (4 telas, como na v3, com campos digitáveis)

- "Seus dados": WhatsApp (só leitura); TextInput "Nome" (obrigatório); TextInput `email` "E-mail (opcional)".
- "O que você faz": CheckboxGroup de áreas; ChipsSelector de especialidades.
- "Onde e quando": CheckboxGroup de regiões; CheckboxGroup de dias; CheckboxGroup de períodos.
- "Valor e termos": TextInput `number` "Valor base de mão de obra (R$)" (80 a 400); TextCaption com o PIN; TextBody "Depois do envio, a equipe confere seus documentos antes de liberar pedidos."; OptIn obrigatório da comissão e dos termos; Footer "Enviar cadastro".
- Não peça CPF, documento ou foto.

### 9.4 Persistência do que foi digitado

Conforme N1. Com a opção recomendada:

| Campo | Pode ser digitado | Guardado no navegador |
| --- | --- | --- |
| Nome | Sim | Sim |
| Região | Lista | Sim |
| E-mail | Sim | Não: só na memória da aba |
| Ponto de referência | Sim | Não: só na memória da aba |
| PIN | Atribuído | Sim (público na demonstração) |
| Mensagens livres, fotos, localização | Sim | Não |

- O texto dos termos diz exatamente isso.
- Depois de recarregar, "Meus dados" mostra "E-mail: não guardado nesta demonstração" quando ele existia.
- "Encerrar teste" (6.4) apaga a chave inteira e volta ao estado inicial, para usar entre participantes.
- Testes garantem que e-mail e referência nunca chegam ao `localStorage`.

### 9.5 Sessão

Conforme N2. Com a opção recomendada: sessão de 30 dias a partir do cadastro ou do último acesso; "Encerrar sessão" e "Expirar sessão agora" continuam; "Excluir meus dados" sempre abre o Flow de acesso. O texto do PIN no cadastro deixa de citar 24 h. A regra continua num único lugar (`contas.exigirSessao`).

## 10. Conversa e experiência inteligente

### 10.1 Princípios (continuam os da v3, seção 5.1)

Responder ao que a pessoa perguntou antes de seguir o fluxo; perguntas específicas; sem jargão; sem repetir a frase do cliente; confiança e estimativa sempre visíveis; clareza antes de contagem de mensagens.

### 10.2 Perguntas que hoje ficam sem resposta

Crie a intenção "pergunta" com respostas curtas e honestas, e depois retome o ponto da conversa ("Quer que eu procure alguém para a torneira?"). Nenhuma resposta inventa números que não estejam nos dados fictícios.

| Exemplos | Resposta esperada (ideia) |
| --- | --- |
| "quanto custa trocar uma torneira?", "e quanto vai custar?" | Faixa das estimativas de mão de obra dos profissionais desse serviço nos dados da demonstração ("Para torneira, as estimativas de mão de obra vão de R$ 175 a R$ 205, sem materiais. O valor final você combina com o profissional.") |
| "os profissionais são de confiança?", "como vocês escolhem?" | Critérios de indicação (área, região, horário, avaliações) e verificação de identidade feita pela equipe antes de liberar pedidos |
| "vocês atendem em Porto Alegre?", "moro em Caxias do Sul" | Nesta demonstração há quatro regiões fictícias: Centro, Zona Norte, Zona Sul e Zona Leste. Lista para escolher |
| "quanto tempo demora pra eles responderem?" | Pede-se resposta em até 15 minutos; o horário só fica garantido depois do aceite e da sua confirmação |
| "tem que pagar alguma coisa?", "como pago?" | Pedir não tem custo; o valor é combinado com o profissional; pagamento não faz parte desta demonstração |
| "ela é boa?", "qual você recomenda?" com opções na tela | Responde com os dados do profissional citado ou explica que a ordem segue horário e avaliação, sem eleger um "melhor" |
| "obrigado", "valeu", "👍" no meio do atendimento | Resposta curta e coerente com o estado ("Por nada! Te aviso quando a Lia responder."), sem reiniciar a conversa |

### 10.3 Lacunas de interpretação a corrigir

| Entrada | Hoje | Esperado |
| --- | --- | --- |
| "só consigo sábado de manhã ou em algum dia depois das 17h" | Junta as duas condições ("sábado depois das 17:00") | Entende alternativas ("ou"): busca sábado de manhã; se não houver, depois das 17:00 nos outros dias. Fora do horário de atendimento, explica o horário |
| "quero amanhã de manhã, mas só posso à tarde" | Mostra manhã | A última restrição vence ("mas só posso"); se houver dúvida, pergunta com botões |
| "a tomada tá derretida", "tomada esquentando", "cheiro de queimado" | Pergunta de contexto comum | Orientação de segurança conservadora (desligar o disjuntor daquele circuito se der para fazer com segurança, não usar a tomada) e prioridade de urgência; fumaça ou fogo seguem a emergência |
| "mancha de umidade na parede" | "Está escorrendo sem parar ou só pingando?" | Pergunta adequada ("A mancha está molhada ou só manchada?") e encaminha para hidráulica (vazamento oculto) |
| "cano estourado" | Pergunta se escorre sem parar | Assume vazamento forte, orienta fechar o registro e oferece o horário mais cedo |
| "hoje à noite", "depois das 19h" | Diz que não há ninguém | Diz que o atendimento da demonstração vai até 18:00 e oferece o próximo horário |
| "instalar fogão a gás" | "Conserto de eletrodomésticos eu não faço" | Instalação de gás não é atendida nesta demonstração, por segurança; texto correto |

### 10.4 Regiões

- Gazetteer de bairros fictícios por região em `data/catalogo.js` (por exemplo, 3 por região), para que a pessoa possa responder com um bairro.
- Cidades reais citadas não viram região; resposta de 10.2.
- "Zona Oeste" e regiões inexistentes: resposta de C7.

### 10.5 Recuperação quando não entender

- Primeira vez: pergunta com as duas ou três interpretações mais prováveis (como na v3).
- Segunda vez seguida: oferece a lista "Ver serviços" e um exemplo de frase; com N4 recomendado, oferece também [Falar com a equipe].
- Nunca repete a mesma frase duas vezes seguidas.

### 10.6 Mensagem de opções mais curta

Mantém todas as informações de confiança, mas cabe junto com a saudação em 375 x 812:

```
Achei 3 encanadores para a torneira, no Centro, amanhã à tarde. Todos com identidade verificada:

*Joana Prado* ⭐ 4,7 (64) · 11 anos
14:00 · R$ 175 · torneiras e sifões

*Rui Avelar* ⭐ 4,6 (38) · 7 anos
14:30 · R$ 205

*Lia Nunes* ⭐ 4,9 (87) · 13 anos
15:00 · R$ 190

Valores: estimativa de mão de obra, sem materiais. Tocar no nome envia o pedido; nada fica reservado até a pessoa aceitar e você confirmar.
```

Rodapé "Valores e avaliações simulados". O dia sai da linha quando é o mesmo da primeira frase. Especialidade só quando difere entre eles ou explica a indicação. "(64)" significa serviços: o detalhe do profissional ("me fala mais da Joana") diz "64 serviços".

### 10.7 Lado do profissional

- O pedido mostra o primeiro nome do cliente ("Novo pedido de Bruno").
- Mensagens ao profissional sem jargão: "O cliente alterou o pedido e este pedido foi cancelado." vira "O Bruno mudou o horário e cancelou este pedido. Nada a fazer por aqui."
- Perguntas livres do profissional: "tenho pedido?", "qual o endereço?", "quanto ganhei?", "como funciona a comissão?", "quero mudar minha agenda" (já existem, revisar textos).

### 10.8 Arquitetura de interpretação

Mantém a da v3. Acrescente em `docs/arquitetura-ia.md` as alternativas de evolução (sem implementar): interpretação por modelo de linguagem com saída validada pelo mesmo esquema; avaliação offline de frases reais anonimizadas dos testes com participantes para ampliar regras; e por que nada disso roda no protótipo (rede proibida, custo, privacidade e estabilidade da demonstração).

## 11. Documentação e publicação

### 11.1 Documentação

- README: o que mudou na v4; como demonstrar o fluxo principal com o atalho "⇄"; perfis e PINs; o que é guardado; temas; avatar e Alice; publicação.
- `docs/decisoes-v4.md`: linha de base, decisões, resultados dos testes e métricas.
- `docs/roteiro-demonstracao.md`: roteiro principal de 30 a 40 segundos e complementar (fornecido no relatório da auditoria; copie e ajuste aos textos finais).
- `docs/validacao-usabilidade.md`: roteiro atualizado (fornecido no relatório; copie e ajuste).
- `docs/mapa-de-telas.md`: cada tela do fluxo principal com uma frase de explicação (o professor pediu "tela e cada tela com uma explicação").
- `docs/referencias-whatsapp.md`: fundo e temas (nível C).

### 11.2 Publicação

O script da v3 está correto, mas o site publicado ainda é servido direto da pasta `public` do repositório (o `versao.js` publicado contém o marcador `$Format:%h$`). Não altere o script. No README e no PR, descreva o passo único que falta, feito pelo responsável: rodar `bash scripts/publicar.sh` no console do PythonAnywhere e, na aba Web, apontar Static files para a pasta criada pelo script, depois Reload.

## 12. Cenários

A lista do grupo Cenários mostra só estes 8, nesta ordem. Os 18 cenários da v3 continuam existindo, ajustados aos novos nomes, numa lista "Mais cenários" dentro do grupo Avançado; os que coincidirem com os 8 abaixo não se repetem.

1. Demonstração principal: Mariana com sessão ativa, mensagem de referência no campo (30 a 40 segundos, roteiro em `docs/roteiro-demonstracao.md`).
2. Cliente novo com cadastro (Bruno), mensagem de referência no campo.
3. Mesmo profissional da última vez (Mariana).
4. Sessão encerrada e volta ao ponto (Mariana).
5. Duas necessidades, uma delas chuveiro (Bruno).
6. Profissional com pedido recebido, aberto pelo atalho (qualquer profissional).
7. Pergunta de preço e de confiança antes do pedido (Bruno).
8. Pós-serviço com avaliação e "Tive um problema" (com Alice, se N4 recomendado).

Cada cenário substitui os dados da demonstração, como na v3, e diz isso na lista.

## 13. Etapas

0. Preparação: ler código, README, `docs/decisoes-v3.md` e este documento; rodar a suíte; registrar a linha de base em `docs/decisoes-v4.md`; criar a branch; conferir o quadro 2.2.
1. P0: C1 a C11 com testes; barreira de erro (C2); teste combinatório (14.3).
2. Perfis e alternância (seção 5).
3. Controles de demonstração (seção 6) e avisos (seção 7).
4. Tema, fundo e avatar (8.1 a 8.3); Alice (8.4) conforme N4.
5. Cadastro e acesso (seção 9) conforme N1 e N2.
6. Conversa (seção 10).
7. Cenários (seção 12) e documentação (seção 11).
8. Verificação final: suíte completa, métricas, capturas, critérios da seção 15 um a um.

## 14. Testes

### 14.1 Mantidos

Toda a suíte da v3, ajustada aos novos nomes e textos, com justificativa no commit para cada teste alterado.

### 14.2 Unitários e de integração novos

- C1 a C11, cada um com a reprodução da tabela da seção 4.
- Alternância: pedido para cada profissional do catálogo aparece na conversa dele; atalho "⇄" leva ao destinatário e volta ao cliente; trocar de perspectiva não muda sessão, estado nem perfil do outro lado.
- Perguntas de 10.2 e lacunas de 10.3, cada exemplo.
- Campos digitáveis: validação de nome e e-mail; e-mail e referência nunca no `localStorage` (com N1 recomendado); "Encerrar teste" apaga tudo.
- Sessão conforme N2 (antes, no limite e depois); "Excluir meus dados" sempre pede PIN.
- Tema: preferência gravada e lida; ausência de preferência segue o sistema.
- Alice (se N4 recomendado): só nos três momentos de 8.4, sempre com a assinatura.

### 14.3 Robustez

- Teste combinatório: todas as combinações de 2 entre pelo menos 15 objetos do catálogo, com 4 verbos e 3 sufixos de região e quando, mais o primeiro toque disponível. Nenhuma exceção.
- Teste de barreira de erro: um motor que lança exceção não perde a mensagem nem a sessão.
- Conjunto exploratório novo, `tests/exploratorio-v4.json`, com pelo menos 60 frases escritas antes da etapa 6 e commitadas nesse momento, cobrindo os grupos de 10.2 e 10.3, cidades e regiões inexistentes, horários fora do atendimento, contradições, alternativas com "ou" e conversas iniciadas pelo profissional. Relatório de acerto por grupo; referência 85%, sem falhar o teste, mas com análise de cada falha em `docs/decisoes-v4.md`.

### 14.4 Navegação (Playwright)

- Fluxo de 5.3 com três clientes e três profissionais de áreas diferentes, até a avaliação, contando ações.
- Celular em 360 x 640, 375 x 812 e 412 x 915: a faixa de 6.2 não intersecta cabeçalho, mensagens nem campo; o painel não cobre o WhatsApp no desktop.
- Cadastro com digitação real (preencher, apagar, erro, corrigir), teclado e Enter; Flow no celular com o Footer visível.
- Tema nos três modos, em todas as telas listadas em 8.1.
- Recarregar em cada estado de pedido, nas duas perspectivas.
- Nenhum erro de console, requisição externa ou violação de CSP; abertura por `file://`.

### 14.5 Métricas

Repita as métricas da v3 (ações e mensagens até a confirmação) e acrescente a jornada completa de 5.3 em toques, incluindo os da demonstração. Imprima e compare com a v3.

### 14.6 Verificação visual

Capturas em 360 x 640, 375 x 812 e 1280 x 860, nos temas claro e escuro: conversa vazia com o aviso de primeira abertura, opções, Flow de cadastro com teclado, painel Demo (fechado e aberto), atalho para o profissional, pedido recebido, aceite, confirmação, perfil comercial com o avatar, fundo da conversa. Compare lado a lado com as capturas da v3 e corrija sobreposições, contraste e espaços desperdiçados. Não faça commit das capturas.

## 15. Critérios de aceite

1. Testes de 14.1 a 14.4 passam; nenhum teste da v3 removido sem justificativa.
2. Nenhuma exceção no teste combinatório; barreira de erro funcionando.
3. C1 a C12 resolvidos conforme a seção 4.
4. O fluxo de 5.3 funciona com qualquer profissional escolhido, usando só o atalho "⇄", o Aceitar, o Confirmar e o painel para avançar o relógio.
5. A identificação do perfil ativo está sempre visível fora da interface do WhatsApp, sem cobrir nada.
6. Painel organizado como em 6.4; desktop sem a barra de três linhas.
7. Avisos conforme a seção 7: nenhum "(simulado)", "(ilustrativa)" ou "(fictício)" nas mensagens, fora o rodapé das opções; aviso de primeira abertura e perfil comercial presentes.
8. Tema claro, escuro e automático funcionando em todas as telas de 8.1.
9. Fundo próprio, nos dois temas, conforme 8.2.
10. Avatar do personagem em todos os lugares de 8.3, com fallback; Alice conforme N4.
11. Cadastro com campos digitáveis e validação; persistência conforme N1; sessão conforme N2.
12. Perguntas de 10.2 respondidas; lacunas de 10.3 corrigidas; recuperação de 10.5.
13. Opções e saudação cabem juntas em 375 x 812.
14. Interpretação continua separada das regras de negócio e nunca inventa profissional, horário, avaliação, preço ou estado.
15. README e `docs/` atualizados, com roteiro de demonstração, roteiro de validação e mapa de telas; nada publicado.
16. Nenhum material acadêmico privado, dado pessoal real ou credencial no repositório.

## 16. Entrega

- Push da branch `v4-refinamento` e pull request para `main` (com `gh`, se autenticado; senão, branch pronta e texto do PR em `docs/decisoes-v4.md`).
- Descrição do PR: o que mudou por etapa; decisões de 2.2 implementadas; resultados de todos os testes com números; métricas comparadas com a v3; relatório do conjunto exploratório; situação de cada critério da seção 15; o que não foi feito e por quê; o passo de publicação de 11.2; pontos a conferir em celular real (teclado virtual nos Flows, tema automático, TalkBack, seletor de imagem, localização).
- Não publique no PythonAnywhere.
