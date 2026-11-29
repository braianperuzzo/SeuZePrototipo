# Referências do WhatsApp usadas no protótipo

Cada padrão de interface do protótipo foi classificado por nível de confiança. Os limites do nível A são regras de implementação e têm teste automático (`dialog.violacoesNivelA`, verificado em `tests/dialog.test.js` sobre todas as mensagens interativas dos cenários e das jornadas). Os níveis B e C ficam centralizados em variáveis CSS (`public/css/styles.css`, bloco `:root`) e em textos fáceis de ajustar.

## Nível A: confirmado pela documentação da Meta (WhatsApp Business Platform)

| Padrão | Regra aplicada no protótipo | Onde |
| --- | --- | --- |
| Botões de resposta | No máximo 3 botões por mensagem, título de até 20 caracteres | `dialog.js` (`zeBotoes`, `proBotoes`, template) |
| Mensagem de lista | Botão de até 20 caracteres, até 10 linhas no total, título da linha até 24 e descrição até 72 | `dialog.js` (`zeLista`), `ui/folhas.js` (`abrirLista`) |
| Pedido de localização | Mensagem com o botão "Enviar localização" | `dialog.js` (etapa `regiao`) |
| Mensagem de imagem | Imagem com legenda opcional | `ui/mensagens.js`, `ui/folhas.js` (`previa`) |
| Templates | Mensagens iniciadas pela empresa, com cabeçalho (imagem), corpo, rodapé e botões; usadas no "Novo pedido" e na "Remarcação" ao profissional | `dialog.js` (`enviarTemplate`) |
| Leitura e digitação | A empresa marca a mensagem como lida e mostra o indicador de digitação | `app.js` (fila de saída e tiques) |
| Perfil comercial | Campos disponíveis: descrição, categoria, endereço, e-mail, sites e foto. O protótipo usa só descrição, categoria e foto | `ui/telas.js` (`abrirPerfil`) |

Fontes:

- Botões de resposta: <https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-reply-buttons-messages>
- Pedido de localização: <https://developers.secure.facebook.com/documentation/business-messaging/whatsapp/messages/location-request-messages/>
- Mensagens de imagem: <https://developers.facebook.com/docs/whatsapp/cloud-api/messages/image-messages/>
- Mensagens interativas (listas e botões): <https://developers.facebook.com/docs/whatsapp/guides/interactive-messages?locale=pt_BR>

Regra adicional do protótipo: no máximo um componente interativo por mensagem, e o campo de texto fica sempre disponível.

### WhatsApp Flows (nível A)

| Padrão | Regra aplicada no protótipo | Onde |
| --- | --- | --- |
| Identidade do usuário | A empresa recebe em cada mensagem o identificador do usuário (BSUID em `user_id`; o número pode não vir quando a pessoa usa nome de usuário) e o nome do perfil. No protótipo, o perfil de demonstração ativo faz esse papel e o identificador da conta vem do número fictício | `data/contas-demo.js`, `contas.js` |
| Mensagem de abertura | Mensagem interativa do tipo `flow`, com botão de chamada de até 20 caracteres, sem emoji, e dados iniciais | `dialog.js` (`abrirFlow`), validado em `violacoesNivelA` |
| Componentes | TextHeading, TextBody, TextCaption, TextInput (text, email, number e passcode), Dropdown, RadioButtonsGroup, CheckboxGroup, ChipsSelector, OptIn, EmbeddedLink, NavigationList e Footer. Na v4, nome, e-mail e ponto de referência são TextInput de texto, sempre com formato de validação (nome, e-mail ou texto curto); nenhum TextArea | `data/flows.js` |
| Limites | Um Footer por tela, rótulo até 35; TextInput com rótulo até 20, ajuda até 80 e erro até 30; OptIn até 120, no máximo 5 por tela; EmbeddedLink até 25, no máximo 2 por tela; até 50 componentes por tela; até 10 opções | `flows.js` (`errosDaDefinicao`), com teste |
| Dados do usuário | O WhatsApp entrega à empresa o identificador e o nome do perfil; o número pode vir ou não. Por isso o cadastro não pede telefone: mostra o número fictício só para leitura e pré-preenche o nome | `data/flows.js` (seção 9.1 da especificação) |
| Ações | `navigate`, `complete` e `data_exchange` (simulado por funções locais, sem rede). Na conclusão, uma resposta volta ao chat; o PIN não aparece nela | `flows.js`, `dialog.js` (`concluirFlow`) |
| Boas práticas | Uma tarefa por tela, até 10 opções, login só quando necessário e depois que a pessoa viu o benefício: descoberta livre, cadastro no primeiro envio de pedido | `contas.js` (`OPERACOES`) |
| Limitações | Flows não funcionam no WhatsApp Web; templates de autenticação (código de verificação) servem para apps externos e não são usados aqui | |
| No produto | Cadastro, acesso e PIN precisariam de endpoint próprio, com PIN protegido no servidor e limite de tentativas | |

Fontes:

- Componentes do Flow JSON: <https://developers.secure.facebook.com/docs/whatsapp/flows/reference/flowjson/components/>
- Boas práticas de Flows: <https://developers.facebook.com/documentation/business-messaging/whatsapp/flows/guides/bestpractices>
- Mensagens interativas de Flow: <https://developers.secure.facebook.com/docs/whatsapp/cloud-api/messages/interactive-flow-messages/>
- Identificadores de usuário por empresa: <https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids>
- Webhook de mensagens: <https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages>

## Nível B: aproximação baseada em guias de terceiros

| Elemento | Valor usado | Variável |
| --- | --- | --- |
| Fundo da conversa | `#efeae2` com o padrão próprio `assets/fundo/padrao-claro.svg` (traço `#d9d2c5`); no escuro, `#0b141a` com `padrao-escuro.svg` (traço `#1b252c`) | `--wa-fundo`, `--wa-padrao` |
| Balão enviado | `#d9fdd3` | `--wa-enviado` |
| Balão recebido | `#ffffff` | `--wa-recebido` |
| Texto | `#111b21` | `--wa-texto` |
| Hora | `#667781` em 11 px; no balão enviado, `#5f6f79` para atingir contraste AA | `--wa-hora`, `--wa-hora-enviado` |
| Tique lido | `#53bdeb` | `--wa-tique-lido` |
| Texto dos botões de resposta | `#008069`, centralizado | `--wa-verde` |
| Botão de enviar | Círculo `#00a884` | `--wa-verde-botao` |
| Raio do balão | 8 px, com cauda só na primeira mensagem da sequência | `--raio-balao` |
| Cabeçalho | Branco, avatar de 40 px, nome em 17 px, linha secundária em 13 px | `.cabecalho` |
| Tipografia | Fonte do sistema (`system-ui`, Roboto no Android), corpo de 15,5 px; Inter local como alternativa | `--fonte`, `--fonte-corpo` |
| Tema escuro | Fundo `#0b141a`, enviado `#005c4b`, recebido `#202c33`, texto `#e9edef` | `:root[data-tema="escuro"]` e o mesmo bloco dentro de `prefers-color-scheme: dark` para o modo automático |

O padrão do fundo é próprio do projeto e não copia o padrão original do WhatsApp. Os ícones são SVGs desenhados para o protótipo (`public/js/ui/icones.js`).

## Nível C: a conferir em captura de tela de Android atualizado

| Item | Escolha atual | Como ajustar |
| --- | --- | --- |
| Linha secundária do cabeçalho de conta comercial | "Conta comercial" (e "digitando…" durante respostas) | `app.js`, função `atualizarDigitando` |
| Ordem e ícones da folha de anexos | Documento, Câmera, Galeria, Áudio, Localização, Contato, em grade de 3 colunas | `ui/folhas.js`, `abrirAnexos` |
| Itens do perfil comercial | Avatar, nome, "Conta comercial", ações Áudio, Vídeo e Pesquisar, descrição, categoria "Serviços domésticos", mídia e silenciar | `ui/telas.js`, `abrirPerfil` |
| Itens do menu (três pontos) | Dados da empresa, Pesquisar, Limpar conversa | `index.html`, `#menu` |
| Balão de profissional com avatar de iniciais | Mensagem de texto com avatar de iniciais ao lado (não é um componente oficial; aproxima um cartão) | `ui/mensagens.js` |
| Lista de conversas | Uma conversa, com última mensagem e horário | `ui/telas.js`, `mostrarLista` |
| Rótulos dos períodos | "Manhã (8h às 12h)" e "Tarde (13h às 18h)" nos Flows | `data/flows.js` |
| Aparência das telas de Flow | Folha em tela cheia entrando de baixo; barra com X (ou seta de voltar) à esquerda, título e menu de três pontos com Ajuda; campos com rótulo flutuante e contorno discreto; radio e checkbox nativos; Footer fixo com botão de largura total e "Gerenciado por Seu Zé" com o avatar | `ui/flow.js`, bloco "Telas de Flow" em `css/styles.css` |
| Bolha de abertura de Flow | Mesmo estilo dos botões de resposta, com ícone de abrir | `ui/mensagens.js`, `.botao-flow` |
| Resposta do Flow no chat | Balão do cliente com o resumo ("Cadastro enviado ✓" e, em linha menor, "Bruno Lima · Centro"); no acesso, "Acesso confirmado ✓", sem o PIN | `dialog.js` (`respostaDeFlow`) |
| Aviso de retomada | Aviso central amarelo, no estilo dos avisos de sistema | `.aviso-sistema` |
| Aviso de demonstração no topo da conversa (v4) | Aviso central amarelo claro, como o aviso de criptografia do WhatsApp, sempre no topo; tocar abre o perfil comercial | `app.js` (`avisoDemonstracao`), `.aviso-demo` |
| Mensagem da equipe (v4) | Na mesma conversa e com o mesmo cabeçalho do Seu Zé, primeira linha em negrito "*Equipe ZeTech*"; sem foto no balão, como os atendentes no WhatsApp Business | `dialog.js` (`falarComEquipe`) |
| Faixa de identificação (v4) | Linha de 32 px no celular (40 px no computador) acima do WhatsApp, com fundo neutro escuro diferente do cabeçalho nos dois temas; não faz parte do WhatsApp | `.barra-demo` |

## Fundo e temas (nível C, observação visual; v4)

Referência observada no WhatsApp para Android: no tema claro, fundo bege claro (`#efeae2`) com um padrão de muitos desenhos de linha fina, monocromáticos, pequenos e próximos entre si; no escuro, fundo quase preto (`#0b141a`) com o mesmo padrão bem discreto. Nenhuma imagem ou desenho do WhatsApp foi copiado.

| Elemento | Aproximação própria | Onde |
| --- | --- | --- |
| Ladrilho | 360 x 360 px, repetido sem emenda (desenhos que cruzam a borda aparecem do outro lado) | `scripts/gerar-fundo.js` |
| Desenhos | 55 desenhos de 16 tipos (chave inglesa, gota, lâmpada, tomada, torneira, martelo, parafuso, fita métrica, balão de conversa, coração, estrela, folha, xícara, relógio, casa e chave de fenda), de 20 a 26 px, traço de cerca de 1,35 px, cantos arredondados, sem preenchimento, girados de forma variada | `public/assets/fundo/` |
| Distribuição | Amostragem de "melhor candidato" num toro: sem linhas, colunas nem regiões vazias. Com 55 desenhos por ladrilho, a distância média entre centros fica perto de 48 px, maior que a do WhatsApp; aumentar a densidade exigiria passar do limite de 55 desenhos da especificação | `scripts/gerar-fundo.js` |
| Comportamento | O fundo fica fixo enquanto as mensagens rolam | `.area-mensagens::before` |
| Temas | Claro, Escuro ou Automático (padrão, segue o sistema), no painel Demo; a escolha fica no mesmo objeto do armazenamento | `app.js` (`aplicarTema`), `armazenamento.js` |
