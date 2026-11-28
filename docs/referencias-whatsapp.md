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

## Nível B: aproximação baseada em guias de terceiros

| Elemento | Valor usado | Variável |
| --- | --- | --- |
| Fundo da conversa | `#efeae2` com padrão próprio de baixo contraste (`assets/padrao.png`) | `--wa-fundo` |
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
| Tema escuro | Fundo `#0b141a`, enviado `#005c4b`, recebido `#202c33`, texto `#e9edef` | bloco `prefers-color-scheme: dark` |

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
| Rótulos dos períodos nos botões | "Manhã, 8h às 12h" e "Tarde, 13h às 18h" | `dialog.js`, `rotuloPeriodo` |
