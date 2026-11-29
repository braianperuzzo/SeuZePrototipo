# Seu Zé

Protótipo navegável da ZeTech para o Startup One (MBA em Gestão de TI da FIAP). O Seu Zé é uma conta comercial que atende dentro do WhatsApp: a pessoa descreve um problema de casa e recebe até três profissionais compatíveis de hidráulica, eletricidade ou pequenos reparos; toca no nome de um deles para pedir, o profissional aceita e o cliente confirma.

O protótipo roda no navegador e imita a conversa do WhatsApp no Android, com as duas perspectivas do mesmo pedido: a do **cliente** e a do **profissional**.

> Protótipo acadêmico. Profissionais, agenda, avaliações, verificações, contas, PINs, respostas e valores são fictícios. Nenhuma contratação real acontece.

## O que mudou na versão 3

- **Conversa mais curta e natural.** Quando a primeira mensagem já traz o problema, o bairro e o "quando", o Seu Zé responde direto com as opções. Tocar em "Pedir à Lia" já envia o pedido; pedido, aceite do profissional e confirmação do cliente continuam três momentos distintos. A foto nunca bloqueia a busca.
- **Cadastro e acesso por WhatsApp Flows.** O primeiro envio de pedido abre um cadastro de uma tela, já preenchido. Depois de 24 h (ou de encerrar a sessão), as operações da conta pedem um PIN de demonstração. Ao concluir, a conversa volta ao ponto exato em que estava.
- **Continuidade.** Contas, pedidos, reservas e histórico fictícios ficam guardados neste navegador. Depois de recarregar, as mensagens somem, mas o Seu Zé retoma os pedidos em andamento.
- **Entendimento mais amplo.** Erros de digitação, abreviações, horários por extenso, correções ("na verdade é sexta"), duas necessidades na mesma mensagem e referências ao histórico ("o mesmo encanador da última vez").
- **Profissionais.** Cadastro em quatro telas, análise e aprovação simulada, agenda, ganhos do mês e respostas às perguntas que o próprio pedido já responde.

## Como abrir

- **Direto no navegador:** abra `public/index.html` (funciona por `file://`, sem instalação e sem servidor). Mantenha a pasta `public` completa.
- **Servidor local (opcional):** na pasta `public`, rode `python -m http.server 8000` e acesse `http://localhost:8000/`.

Escreva, por exemplo: **Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro e queria amanhã à tarde.**

### Relógio da demonstração

Por padrão o relógio é o do aparelho. Para reproduzir uma rodada de testes, use `?relogio=AAAA-MM-DDTHH:MM`, por exemplo `public/index.html?relogio=2026-12-02T10:00`. O relógio começa nesse ponto e avança em tempo real. Depois de recarregar com o mesmo parâmetro, ele continua de onde estava, sem voltar no tempo. Parâmetro inválido é ignorado.

## Perfis de demonstração

No painel Demo, em **Quem está usando**:

| Perfil | Tipo | Situação inicial | PIN de demonstração |
| --- | --- | --- | --- |
| Ana Souza | Cliente | Sem conta; o cadastro aparece no primeiro pedido | atribuído no cadastro e mostrado na tela |
| Mariana Alves | Cliente | Conta com sessão ativa, região Centro, prefere tarde; histórico com dois serviços (torneira com a Joana há 16 dias, avaliada com 5; prateleira com a Dora há 39 dias, sem avaliação) | 2580 |
| Carlos Mendes | Profissional | Sem cadastro | atribuído no cadastro |
| Lia Nunes | Profissional | Cadastro aprovado, identidade verificada (simulado), 3 serviços concluídos neste mês | 1357 |

Os PINs são fictícios e públicos de propósito: ninguém digita um PIN que usa de verdade. No produto, cada pessoa criaria o próprio PIN, guardado com proteção no servidor e com limite de tentativas. Nenhum campo aceita texto livre de dado pessoal: o nome vem de uma lista de nomes fictícios e o endereço é sempre o de demonstração.

## Como mostrar numa apresentação

O painel Demo fica numa barra acima do aparelho no computador e, no celular, no botão **Demo** da faixa "Demonstração · dados fictícios", que tem espaço próprio e nunca cobre a conversa.

1. **Cadastro (cerca de 30 s):** cenário **Cliente novo até o cadastro**, envie a mensagem que já está no campo, toque em **Pedir à Lia**, **Fazer cadastro**, marque os termos e **Criar conta e enviar pedido**.
2. **Acesso com PIN:** cenário **Mariana com sessão expirada**, envie a mensagem, toque em **Pedir à Lia**, **Entrar** e digite **2580**. Também dá para usar **Expirar sessão agora** ou **Avançar 24 h** a qualquer momento.
3. **Retomada:** cenário **Retomada depois de recarregar** e recarregue a página.
4. **Revalidação:** com um cadastro ou acesso aberto, use **Ocupar o horário escolhido (simulado)** e conclua o Flow.
5. **Profissional:** cenário **Profissional novo se cadastra** e depois **Aprovar cadastro (simulado)**; ou **Lia recebe pedido com sessão expirada**.

Controles: Perspectiva; Quem está usando (com o PIN); Sessão (Expirar sessão agora, Avançar 24 h, Desbloquear PIN); Cenários (e Ocupar o horário escolhido); Profissionais (Aprovar cadastro, Simular resposta do profissional); Relógio (Avançar para depois do serviço); Dados (Reiniciar interface, Restaurar demonstração).

### Cenários

| Cenário | Relógio | Estado preparado |
| --- | --- | --- |
| Conversa livre | real | Perfil atual, conversa vazia |
| Cliente novo até o cadastro | qua 02/12/2026 10:00 | Ana; mensagem de referência no campo |
| Mariana pede o mesmo profissional | qua 10:00 | Sessão ativa; pedido do mesmo encanador no campo |
| Mariana com sessão expirada | qua 10:00 | Sessão criada há 25 h; mensagem de referência no campo |
| Duas necessidades | qua 10:00 | Tomada e descarga na mesma mensagem |
| Recusa | qua 10:00 | Pedido enviado ao Rui, que recusa ao simular |
| Outro horário | qua 10:00 | Pedido enviado ao Bento, que propõe outro horário |
| Sem profissionais | dom 06/12/2026 10:00 | Eletricidade para hoje: ninguém livre e alternativas |
| Cancelamento | qua 10:00 | Serviço confirmado com a Lia; "Quero cancelar" no campo |
| Remarcação | qua 10:00 | Serviço confirmado com a Lia; "Na verdade prefiro sexta de manhã" no campo |
| Urgente à noite | ter 01/12/2026 21:30 | Pedido urgente no campo |
| Emergência | real | "Estou sentindo cheiro de gás na cozinha" no campo |
| Serviço não atendido | real | "Preciso de um pintor" no campo |
| Retomada depois de recarregar | qua 10:00 | Mariana com pedido aguardando a Lia |
| Profissional novo se cadastra | qua 10:00 | Carlos; "quero trabalhar com vocês" no campo |
| Lia recebe pedido com sessão expirada | qua 10:00 | Aceitar abre o acesso |
| Mudança de agenda com reserva | qua 10:00 | Lia com serviço confirmado amanhã à tarde |
| Pós-serviço | qua 16:00 | Serviço das 13:30 com a Lia já passou |

Abrir um cenário substitui os dados da demonstração.

## O que fica guardado no navegador

Um único arquivo, `public/js/armazenamento.js`, usa o `localStorage`, na chave `seuze.v3`. Ele guarda só dados estruturados e fictícios: contas de demonstração (nome da lista fictícia, região, preferências, PIN de demonstração, sessão), pedidos (problema por código, região, horário, estado, valores, quantidade de fotos, eventos), ajustes de agenda e o estado do aparelho (perfil ativo, relógio da demonstração).

Nunca são guardados: mensagens da conversa, texto digitado, fotos ou endereços `blob:`, coordenadas e qualquer dado real. Se o navegador não permitir guardar (modo privado, `file://` restrito), o protótipo funciona só em memória e avisa uma vez. Se a demonstração for aberta em outra aba, a primeira avisa e para de gravar.

| Operação | Onde | O que muda | O que fica |
| --- | --- | --- | --- |
| Reiniciar interface | Painel Demo | Limpa as mensagens da tela e refaz a retomada | Contas, sessões, pedidos, histórico |
| Cancelar pedido | Conversa ou Minha conta | O pedido é cancelado, o horário é liberado e o profissional é avisado | Conta, sessão, outros pedidos; o cancelado fica no histórico |
| Encerrar sessão | Minha conta ou Conta do profissional | A próxima operação da conta pede o PIN | Conta, pedidos, histórico |
| Excluir meus dados | Minha conta ou Conta do profissional | Cancela os pedidos ativos (avisando a outra parte), apaga a conta, as preferências e o histórico; para a outra parte, o nome vira "cliente removido" ou "profissional removido" | Dados das outras contas |
| Restaurar demonstração | Painel Demo, com confirmação | Apaga a chave `seuze.v3` inteira e volta aos perfis de fábrica | Nada |

## Entendimento das mensagens e arquitetura do produto

No protótipo, o entendimento das mensagens é simulado por regras locais. No produto, essa camada poderia usar um modelo de linguagem com salvaguardas (veja [docs/arquitetura-ia.md](docs/arquitetura-ia.md)).

As camadas são separadas: regras de risco (emergências) antes de tudo; interpretador por regras, que devolve um objeto estruturado; validador de esquema; orquestração da conversa; e serviços determinísticos (agenda, valores, estados do pedido, contas e armazenamento), os únicos que mudam estado. Toda operação protegida passa por um guarda único, que confere a sessão e se a conta é parte do pedido.

## O que é real, o que é simulado e o que seria futuro

| Real no navegador | Simulado por regras e dados fictícios | Exigiria implementação comercial futura |
| --- | --- | --- |
| Interface de conversa, digitação, botões, listas, folhas e telas de Flow | Profissionais, agenda, avaliações, verificações e tempos de resposta | Integração com a API do WhatsApp Business e com WhatsApp Flows reais (Meta) |
| Leitura de texto por regras locais, com esquema validado | Respostas dos profissionais (aceite, recusa, outro horário) | Endpoint próprio para cadastro, acesso e PIN, com limite de tentativas |
| Contas, sessão de 24 h, PIN e bloqueio de demonstração, guardados neste navegador | Identidade do WhatsApp (perfil de demonstração), aprovação de cadastro | Verificação de identidade e documentos pela equipe |
| Relógio do aparelho, separadores de data e horários | Estimativas, valor final, comissão de 15% e Plano Pro de R$ 39,90 | Pagamentos, cobrança da comissão e recibos |
| Localização do aparelho (só a precisão aparece) e fotos do aparelho (só na memória) | Quatro regiões de exemplo e endereço fictício | Geocodificação, armazenamento e moderação de imagens |

As premissas do Business Plan (comissão de 15% sobre serviço concluído, ticket de referência de R$ 190 e Plano Pro opcional de R$ 39,90 por mês, que nunca muda a ordem das indicações) aparecem como **parâmetros da simulação** em `public/js/config.js`. Nada neste protótipo, nos testes ou nos documentos é evidência de demanda, aceitação de preço ou viabilidade comercial.

## Privacidade e segurança

- Sem backend, banco, APIs externas, mapas, pagamentos ou integração com a Meta. Nenhuma requisição de rede depois da carga.
- `localStorage` só em `armazenamento.js`; sem `sessionStorage`, IndexedDB ou cookies.
- Política de segurança de conteúdo (CSP) por meta tag; nenhum script ou handler inline. Texto de qualquer origem entra na tela só como texto.
- O Seu Zé não pede telefone, e-mail, documento nem endereço. As coordenadas ficam numa variável em memória e nunca aparecem na tela, na URL, no armazenamento, no console ou na rede.
- As emergências (gás, fogo, choque, água perto de eletricidade) são avaliadas antes de qualquer interpretação e bloqueiam a busca até a pessoa dizer que está seguro.

## Estrutura

| Arquivo | Responsabilidade |
| --- | --- |
| `public/js/config.js` | Parâmetros da simulação, ritmo da conversa, sessão e confiança mínima |
| `public/js/clock.js` | Relógio (real, URL e cenário), horários e separadores |
| `public/js/data/` | Catálogo (léxico por conceito), profissionais, perfis de demonstração, Flows e imagens |
| `public/js/nlu.js`, `interpretacao-regras.js`, `esquema-interpretacao.js`, `interpretacao.js` | Interpretação por regras, validação de esquema e regras de risco |
| `public/js/agenda.js` | Vagas, vagas ocupadas, seleção, ordenação, profissionais aprovados e agenda |
| `public/js/model.js`, `pedidos.js` | Estados e versões do pedido; repositório filtrado por conta |
| `public/js/contas.js` | Contas, sessão, PIN e o guarda único `exigirSessao` |
| `public/js/flows.js` | Motor de Flows: limites, validação e revalidação |
| `public/js/retomada.js` | Retomada depois de recarregar e dados das telas de conta |
| `public/js/armazenamento.js` | Único módulo com `localStorage` |
| `public/js/dialog.js` | Orquestração da conversa do cliente e do profissional |
| `public/js/cenarios.js`, `store.js`, `app.js`, `ui/` | Cenários, sessão da página, interface e telas de Flow |

Decisões de implementação estão em [docs/decisoes-v3.md](docs/decisoes-v3.md) e as referências visuais em [docs/referencias-whatsapp.md](docs/referencias-whatsapp.md).

## Avatar

O avatar padrão é o monograma (`public/assets/avatar/monograma.svg`). Para trocar pelo personagem definitivo:

1. Salve a imagem em `public/assets/avatar/personagem.webp`, quadrada, de preferência com 512 x 512 px, em WebP. Para a foto ampliada do perfil, salve também `public/assets/avatar/personagem-1024.webp` (1024 x 1024 px).
2. Em `public/js/config.js`, mude `AVATAR: "monograma"` para `AVATAR: "personagem"`.
3. Texto alternativo: o avatar é decorativo (`alt=""`), porque o nome "Seu Zé" aparece sempre ao lado; o botão de ampliar se chama "Ampliar foto do perfil". Se o personagem tiver detalhes que importem para quem usa leitor de tela, descreva-os no perfil, em `public/js/ui/telas.js`.

Se o arquivo não existir, o protótipo continua com o monograma.

## Testes

Requer Node.js 20 ou superior. No Windows com PowerShell, use `npm.cmd` e `npx.cmd` se a execução de scripts `.ps1` estiver bloqueada.

Regras, interpretação (corpus e conjunto exploratório), contas, armazenamento, Flows, conversa, verificações estáticas e script de publicação:

```bash
node --test tests/*.test.js
```

Navegação e métricas de fluxo (Playwright, instalado só para os testes):

```bash
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium firefox webkit
node --test tests/browser/navegacao.test.js tests/browser/metricas.test.js
```

## Navegadores

Chrome e Samsung Internet no Android, Safari no iOS 16 ou mais novo, Chrome, Edge e Firefox no computador. Teclado virtual, Flow em tela cheia, permissão de localização, seletor de imagens, TalkBack e VoiceOver precisam de conferência em aparelho real.

## Publicação no PythonAnywhere

O script `scripts/publicar.sh` copia uma versão limpa da `origin/main` para uma pasta separada (`~/seuze-publicado`). Ele não altera o repositório no servidor (não faz `pull`, `merge`, `checkout` nem `reset`), recusa se houver alteração local em arquivo rastreado, se o repositório não estiver na `main` ou se a `main` local tiver commits que não estão na `origin/main`, e só substitui ou apaga pastas que ele mesmo criou, conferidas pelo caminho e por uma marca. A versão publicada aparece nos controles de demonstração.

Passo a passo para a pessoa responsável pela publicação:

1. **Primeira vez**, no console Bash do PythonAnywhere, dentro de `~/SeuZePrototipo`, rode `git status`. Se `public/js/versao.js` aparecer como modificado (acontece se o passo de versão do README da v2 tiver sido usado), confira com `git diff public/js/versao.js` que a única diferença é a linha da versão e, só então, descarte essa alteração com `git checkout -- public/js/versao.js`. Se aparecer qualquer outra alteração, não siga e verifique antes. Depois, rode `git pull --ff-only origin main` para trazer a v3.
2. Rode `bash scripts/publicar.sh`.
3. Na aba **Web**, em **Static files**, anote o caminho configurado hoje para o site (provavelmente a pasta `public` do repositório) e troque pelo caminho absoluto de `~/seuze-publicado` mostrado pelo script. Clique em **Reload**.
4. **Nas próximas vezes**, só o passo 2 (e **Reload**, se necessário).
5. **Para voltar à versão anterior**, troque de nome as pastas `seuze-publicado` e `seuze-publicado.anterior` e clique em **Reload**.

## Versionamento e materiais

Trabalhe em branches e abra pull requests para a `main`. Use o commit testado para identificar a versão nas rodadas de usabilidade.

O repositório é público. Documentos acadêmicos, gravações, transcrições, respostas de pesquisa, nomes reais de participantes e credenciais ficam fora dele. O roteiro de testes com usuários está em [docs/validacao-usabilidade.md](docs/validacao-usabilidade.md) e o modelo de registro em [docs/modelo-registro.md](docs/modelo-registro.md).
