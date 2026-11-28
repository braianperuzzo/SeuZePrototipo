# Seu Zé

Protótipo navegável da ZeTech para a Parcial 4 do Startup One (MBA em Gestão de TI da FIAP). O Seu Zé é uma conta comercial que atende dentro do WhatsApp: a pessoa descreve um problema de casa e recebe até três profissionais compatíveis de hidráulica, eletricidade ou pequenos reparos; escolhe um, envia a solicitação, o profissional aceita e o cliente confirma.

Este protótipo roda no navegador e imita a conversa do WhatsApp no Android, com as duas perspectivas do mesmo pedido: a do **cliente** e a do **profissional**.

> Protótipo acadêmico. Profissionais, agenda, avaliações, verificações, respostas e valores são fictícios. Nenhuma contratação real acontece.

## Como abrir

- **Direto no navegador:** abra `public/index.html` (funciona por `file://`, sem instalação e sem servidor). Mantenha a pasta `public` completa.
- **Servidor local (opcional):** na pasta `public`, rode `python -m http.server 8000` e acesse `http://localhost:8000/`. O protótipo também funciona em subdiretórios, porque usa só caminhos relativos.

A página abre numa conversa vazia. Escreva **Oi** ou já conte o problema, por exemplo **Minha torneira está pingando, preciso para amanhã à tarde na Zona Sul**. O Seu Zé guarda tudo o que veio na primeira mensagem e pergunta só o que falta.

### Relógio da demonstração

Por padrão o relógio é o do aparelho. Para reproduzir uma rodada de testes com o mesmo horário, use o parâmetro `?relogio=AAAA-MM-DDTHH:MM`, por exemplo:

```
public/index.html?relogio=2026-12-02T10:00
```

O relógio começa nesse ponto e avança em tempo real. Parâmetro inválido é ignorado. Sempre que o relógio não for o real, os controles de demonstração mostram "Relógio simulado: qua 02/12 10:00".

### Controles de demonstração

No computador ficam numa barra acima da conversa; no celular, no botão flutuante **Demo**. Eles ficam fora da conversa e permitem:

- alternar entre **Cliente** e **Profissional** sem perder as conversas nem o pedido;
- abrir **Cenários** prontos;
- **Reiniciar** (volta ao relógio real ou ao da URL e apaga a conversa, as fotos e a localização);
- **Simular resposta do profissional** (aceita, recusa ou propõe outro horário, conforme o profissional; depois do horário do serviço, conclui com o valor da estimativa);
- **Avançar para depois do serviço** (adianta o relógio para 2 horas depois do início do horário reservado e envia ao profissional a pergunta "Conseguiu finalizar o serviço?").

### Cenários

| Cenário | Relógio | Estado preparado |
| --- | --- | --- |
| Conversa livre | real | Conversa vazia, como ao abrir a página |
| Pedido pronto para buscar | qua 02/12/2026 10:00 | Torneira pingando, Zona Sul, amanhã à tarde, no resumo |
| Recusa | qua 02/12/2026 10:00 | Solicitação enviada ao Rui, que recusa |
| Outro horário | qua 02/12/2026 10:00 | Solicitação enviada ao Bento, que propõe outro horário |
| Sem profissionais | dom 06/12/2026 10:00 | Eletricidade para hoje: ausência e alternativas |
| Cancelamento | qua 02/12/2026 10:00 | Reserva com a Lia; campo com "Quero cancelar" |
| Remarcação | qua 02/12/2026 10:00 | Reserva com a Lia; campo com "Na verdade prefiro sexta de manhã" |
| Pedido urgente à noite | ter 01/12/2026 21:30 | Conversa vazia; campo com um pedido urgente |
| Emergência | real | Conversa vazia; campo com "Estou sentindo cheiro de gás na cozinha" |
| Serviço não atendido | real | Conversa vazia; campo com "Preciso de um pintor" |
| Profissional com pedido recebido | qua 02/12/2026 10:00 | Perspectiva Profissional com o pedido da Lia |
| Pós-serviço | qua 02/12/2026 16:00 | Reserva com a Lia às 13:30, pronta para conclusão e avaliação |

Uma recarga da página sempre volta à conversa livre.

## O que é real, o que é simulado e o que seria futuro

| Real no navegador | Simulado por regras e dados fictícios | Exigiria implementação comercial futura |
| --- | --- | --- |
| Interface de conversa, digitação, botões, listas, folhas e perfil | Profissionais, agenda, avaliações, verificações e tempos de resposta | Integração com a API do WhatsApp Business (Meta) |
| Leitura de texto livre por regras locais (sem IA em execução) | Respostas dos profissionais (aceite, recusa, outro horário) | Cadastro, verificação e agenda real de profissionais |
| Relógio do aparelho, separadores de data e horários das mensagens | Estimativas, valor final, comissão de 15% e Plano Pro de R$ 39,90 | Pagamentos, cobrança da comissão e emissão de recibos |
| Localização do aparelho (só a precisão é exibida; nunca vira endereço) | Quatro regiões de exemplo e endereço fictício | Geocodificação, endereços e mapas reais |
| Fotos do aparelho (só em memória, nunca enviadas) | Imagens de exemplo criadas para o repositório | Armazenamento e moderação de imagens |
| Regras de pedido, versões, alterações e ações vencidas | Notificações e avisos entre cliente e profissional | Atendimento humano, suporte e mediação de problemas |

As premissas do Business Plan (comissão de 15% sobre serviço concluído, ticket de referência de R$ 190 e Plano Pro opcional de R$ 39,90 por mês) aparecem como **parâmetros da simulação** em `public/js/config.js`. Elas são propostas a validar. Nada neste protótipo, nos testes ou nos documentos é evidência de demanda, aceitação de preço ou viabilidade comercial.

## Privacidade e segurança

- Sem backend, banco, IA em execução, APIs externas, mapas, pagamentos ou integração com a Meta.
- Nenhuma requisição de rede depois da carga: o código não usa `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `localStorage`, `sessionStorage`, `IndexedDB` nem cookies.
- Política de segurança de conteúdo (CSP) por meta tag; nenhum script ou handler inline.
- O Seu Zé não pede nome, telefone, e-mail, documento nem endereço. Tudo o que a pessoa digita fica só na memória da página e some no Reiniciar ou na recarga.
- A permissão de localização só é pedida no toque em "Enviar sua localização atual". As coordenadas ficam numa variável em memória e nunca aparecem na tela, na URL, no console ou na rede.

## Estrutura

| Arquivo | Responsabilidade |
| --- | --- |
| `public/js/config.js` | Parâmetros da simulação |
| `public/js/clock.js` | Relógio (real, URL e cenário), horários e separadores |
| `public/js/data/` | Catálogo, profissionais fictícios e imagens de exemplo |
| `public/js/agenda.js` | Vagas, seleção, ordenação e alternativas |
| `public/js/model.js` | Pedido, estados, versões, invalidação e `calcularValores` |
| `public/js/nlu.js` | Normalização, correção de digitação, extratores e intenções |
| `public/js/dialog.js` | Fluxos do cliente e do profissional |
| `public/js/cenarios.js` | Cenários gerados pelo próprio motor de conversa |
| `public/js/store.js` | Sessão em memória |
| `public/js/ui/` | Balões, folhas, telas, ícones e controles de demonstração |
| `public/js/app.js` | Inicialização e fila de saída com "digitando…" |

Decisões de implementação estão em [docs/decisoes-v2.md](docs/decisoes-v2.md) e as referências visuais em [docs/referencias-whatsapp.md](docs/referencias-whatsapp.md).

## Testes

Requer Node.js 20 ou superior. No Windows com PowerShell, use `npm.cmd` e `npx.cmd` se a execução de scripts `.ps1` estiver bloqueada.

Testes de regras, conversa, corpus de frases e verificações estáticas:

```bash
node --test tests/*.test.js
```

Testes de navegação (Playwright, instalado só para os testes):

```bash
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium firefox webkit
node --test tests/browser/navegacao.test.js
```

A suíte abre a página por `file://` e por um subdiretório HTTP local, com relógio controlado, e verifica em todos os testes que não há erro de console, violação de CSP, requisição externa nem pedido de permissão sem toque. Firefox e WebKit são usados quando estão instalados.

## Navegadores

Chrome e Samsung Internet no Android, Safari no iOS 16 ou mais novo, Chrome, Edge e Firefox no computador. Teclado virtual, permissão de localização, seletor de imagens, TalkBack e VoiceOver precisam de conferência em aparelho real.

## Publicação no PythonAnywhere

O site publicado fica na raiz do domínio: <https://zetech.pythonanywhere.com/>. A atualização é feita por `git pull`.

1. Depois que a branch for aprovada e unida à `main` no GitHub, abra um console **Bash** no PythonAnywhere.
2. Atualize o repositório:

   ```bash
   cd ~/SeuZePrototipo && git pull --ff-only origin main
   ```

3. Grave a versão publicada, que aparece nos controles de demonstração:

   ```bash
   echo "globalThis.SEUZE_VERSAO='$(git rev-parse --short HEAD)';" > public/js/versao.js
   ```

4. Na aba **Web**, confira que **Static files** mapeia a URL `/` para o diretório `public` do repositório (por exemplo `/home/SEU_USUARIO/SeuZePrototipo/public`) e clique em **Reload**.
5. Abra <https://zetech.pythonanywhere.com/> e confira a versão nos controles de demonstração. Recarregue sem cache se necessário.

O arquivo `public/js/versao.js` fica no repositório com o valor `local`, para que a página nunca tente carregar um arquivo inexistente. O passo 3 o sobrescreve só no servidor; não faça commit dessa alteração. Se algum dia o `git pull` reclamar desse arquivo, rode `git checkout -- public/js/versao.js` e repita os passos 2 e 3.

## Versionamento e materiais

Trabalhe em branches e abra pull requests para a `main`. Use o commit testado para identificar a versão nas rodadas de usabilidade.

O repositório é público. Documentos acadêmicos, gravações, transcrições, respostas de pesquisa, nomes reais de participantes e credenciais ficam fora dele. O roteiro de testes com usuários está em [docs/validacao-usabilidade.md](docs/validacao-usabilidade.md) e o modelo de registro em [docs/modelo-registro.md](docs/modelo-registro.md).
