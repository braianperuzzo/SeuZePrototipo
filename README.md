# Seu Zé

Protótipo navegável da ZeTech para o Startup One (MBA em Gestão de TI da FIAP). O Seu Zé é uma conta comercial que atende dentro do WhatsApp: a pessoa descreve um problema de casa e recebe até três profissionais compatíveis de hidráulica, eletricidade ou pequenos reparos; toca no nome de um deles para pedir, o profissional aceita e o cliente confirma.

O protótipo roda no navegador e imita a conversa do WhatsApp no Android, com as duas partes do mesmo atendimento: o **cliente** e o **profissional**.

> Protótipo acadêmico. Profissionais, agenda, avaliações, verificações, contas, PINs, respostas e valores são fictícios. O entendimento das mensagens é simulado por regras locais. Nenhuma contratação real acontece.

## O que mudou na versão 4

- **Alternância entre cliente e profissional.** Todo profissional do catálogo tem uma conta de demonstração. Depois de enviar um pedido, o atalho **⇄** abre a conversa do profissional escolhido; dali, o mesmo atalho volta para o cliente. Trocar de lado nunca mexe em sessões, pedidos ou no perfil do outro lado.
- **Controles discretos.** Uma linha fina fora do WhatsApp mostra quem está usando ("Cliente · Bruno") e tem o botão **Demo ▾**. O painel abre ao lado da conversa no computador e como folha inferior no celular. As opções de teste ficam recolhidas.
- **Aparência mais próxima do WhatsApp.** Tema claro, escuro ou automático; fundo com padrão próprio de desenhos de linha; o personagem do Seu Zé como foto da conta.
- **Cadastro com campos digitáveis.** Nome, e-mail e ponto de referência são digitados, com validação e teclado adequado. O que é digitado fica só na memória da aba.
- **Conversa mais completa.** Perguntas sobre preço, confiança, cobertura, tempo de resposta e pagamento; alternativas ("sábado de manhã ou depois das 17h"); correções; horário fora do atendimento; cidades reais e regiões inexistentes; tomada esquentando, mancha de umidade, cano estourado e gás; duas necessidades com o chuveiro; e encaminhamento para a equipe da ZeTech quando o Seu Zé não entende.
- **Menos avisos espalhados.** O aviso de demonstração fica no topo da conversa, no perfil comercial, no rodapé das opções, nos termos do cadastro e no painel.

As decisões, os resultados dos testes e as métricas estão em [docs/decisoes-v4.md](docs/decisoes-v4.md).

## Como abrir

- **Direto no navegador:** abra `public/index.html` (funciona por `file://`, sem instalação e sem servidor). Mantenha a pasta `public` completa.
- **Servidor local (opcional):** na pasta `public`, rode `python -m http.server 8000` e acesse `http://localhost:8000/`.

Escreva, por exemplo: **Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro e queria amanhã à tarde.**

### Relógio da demonstração

Por padrão o relógio é o do aparelho. Para reproduzir uma rodada de testes, use `?relogio=AAAA-MM-DDTHH:MM`, por exemplo `public/index.html?relogio=2026-12-02T10:00`. O relógio começa nesse ponto e avança em tempo real. Depois de recarregar, ele continua de onde estava, sem voltar no tempo (também quando um cenário foi aberto). Parâmetro inválido é ignorado.

## Como demonstrar o fluxo principal com o atalho ⇄

O roteiro completo, de 30 a 40 segundos, está em [docs/roteiro-demonstracao.md](docs/roteiro-demonstracao.md). Em resumo:

1. No painel **Demo ▾**, abra o cenário **Demonstração principal** (Mariana, com sessão ativa) e envie a mensagem que já está no campo.
2. Toque no nome de qualquer um dos três profissionais.
3. Toque em **⇄** na linha de cima: a conversa do profissional abre já com o pedido. Toque em **Aceitar**.
4. Toque em **⇄** de novo: a conversa da Mariana já mostra o aceite. Toque em **Confirmar**.
5. Para mostrar o pós-serviço: no painel, **Avançar para depois do serviço**; **⇄**; **Concluí**; o valor; **⇄**; **Deu certo** e a nota.

Como a sessão dura 24 h (decisão N2), avançar o relógio para depois do serviço faz a próxima ação de cada lado pedir o PIN de demonstração, que aparece no painel.

Com mais de um atendimento, o painel mostra o atual e uma lista **Escolher outro atendimento**.

## Perfis de demonstração

No painel, em **Perspectiva e conta**, grupo **Quem está usando**:

| Perfil | Tipo | Situação inicial | PIN de demonstração |
| --- | --- | --- | --- |
| Bruno Lima | Cliente | Sem conta; o cadastro aparece no primeiro pedido | atribuído no cadastro e mostrado na tela |
| Mariana Alves | Cliente | Conta com sessão ativa, região Centro, prefere tarde; histórico com dois serviços (torneira com a Joana há 16 dias, avaliada com 5; prateleira com a Dora há 39 dias, sem avaliação) | 2580 |
| Carlos Mendes | Profissional | Sem cadastro | atribuído no cadastro |
| Profissionais do catálogo | Profissional | Conta aprovada, identidade verificada (simulado); a sessão nasce ativa na primeira vez que o perfil é aberto | na tabela abaixo |

| Profissional | Área | Regiões | PIN |
| --- | --- | --- | --- |
| Ana Ribeiro | Hidráulica | Zona Sul, Zona Leste | 3816 |
| Joana Prado | Hidráulica | Centro, Zona Norte | 4927 |
| Rui Avelar | Hidráulica | Zona Sul, Centro | 5183 |
| Lia Nunes | Hidráulica | Centro, Zona Norte | 1357 |
| Bento Reis | Hidráulica | Zona Sul, Zona Leste | 7305 |
| Paulo Viana | Hidráulica | Zona Norte, Zona Leste | 8416 |
| Nilo Vaz | Hidráulica | Zona Sul, Centro | 6294 |
| Nina Valim | Eletricidade | Zona Sul, Zona Leste | 9527 |
| Ivo Melo | Eletricidade | Centro, Zona Norte | 2638 |
| Caio Duarte | Eletricidade | Zona Sul, Centro | 3749 |
| Rita Souto | Eletricidade | Centro, Zona Norte | 4851 |
| Davi Lacerda | Eletricidade | Zona Sul, Zona Leste | 5962 |
| Lúcia Faria | Eletricidade | Zona Norte, Zona Leste | 6073 |
| Dora Lima | Pequenos reparos | Zona Sul, Zona Leste | 7184 |
| Téo Brandão | Pequenos reparos | Centro, Zona Norte | 8295 |
| Marta Siqueira | Pequenos reparos | Zona Sul, Centro | 9306 |
| Hugo Paiva | Pequenos reparos | Centro, Zona Norte | 1428 |
| Sara Toledo | Pequenos reparos | Zona Sul, Zona Leste | 2539 |
| Elias Rocha | Pequenos reparos | Zona Norte, Zona Leste | 3640 |

Em **Simular resposta**, Rui, Ivo e Hugo recusam; Bento, Davi e Sara propõem outro horário; os demais aceitam. Abrindo a conversa deles pelo atalho, dá para responder como quiser.

Os PINs são fictícios e públicos de propósito: ninguém digita um PIN que usa de verdade. No produto, cada pessoa criaria o próprio PIN, guardado com proteção no servidor e com limite de tentativas.

## Painel de demonstração

Ordem do painel:

1. **Atendimento atual:** cliente, profissional, serviço, horário e estado; **Abrir conversa da Joana** ou **Voltar para o Bruno**; **Simular resposta**; **Avançar para depois do serviço**.
2. **Perspectiva e conta:** Cliente ou Profissional e **Quem está usando**, com PIN; profissionais com busca por nome e filtro por área.
3. **Aparência:** tema Claro, Escuro ou Automático.
4. **Cenários:** os 8 cenários principais.
5. **Mostrar opções de teste** (recolhido): sessão (Expirar sessão agora, Avançar 24 h, Desbloquear PIN), aprovação de cadastro e horário ocupado (simulados), mais cenários, dados (Reiniciar interface, Encerrar teste, Restaurar demonstração) e informações (relógio, versão, perfil ativo).

### Cenários

| Cenário | Estado preparado |
| --- | --- |
| Demonstração principal | Mariana com sessão ativa, qua 02/12/2026 10:00; mensagem de referência no campo |
| Cliente novo com cadastro | Bruno, qua 10:00; mensagem de referência no campo |
| Mesmo profissional da última vez | Mariana pede de novo quem consertou a torneira dela |
| Sessão encerrada e volta ao ponto | Mariana encerrou a sessão com um pedido esperando a Lia; ao recarregar, o Seu Zé pede o PIN e retoma o pedido |
| Duas necessidades, uma delas o chuveiro | Bruno; chuveiro e prateleira na mesma mensagem |
| Profissional com pedido recebido | Mariana já pediu para a Joana; o atalho ⇄ abre a conversa dela |
| Preço e confiança antes do pedido | Bruno pergunta quanto custa e se os profissionais são de confiança |
| Pós-serviço, avaliação e problema | Mariana, qua 16:00; serviço com a Lia terminou |

Em **Mais cenários** (grupo recolhido) ficam os cenários da v3 que não coincidem com estes: conversa livre, serviço que passou e falta concluir, sessão expirada, duas áreas, recusa, outro horário, sem profissionais, cancelamento, remarcação, urgente à noite, emergência, serviço não atendido, retomada, profissional novo, Lia com sessão expirada e mudança de agenda. Abrir um cenário substitui os dados da demonstração.

## O que fica guardado no navegador

Um único arquivo, `public/js/armazenamento.js`, usa o `localStorage`, na chave `seuze.v4` (a chave `seuze.v3` é apagada na primeira carga, porque os perfis mudaram de nome). Ele guarda só dados estruturados e de demonstração:

| Dado | Pode ser digitado | Guardado no navegador |
| --- | --- | --- |
| Nome | Sim | Não: o nome guardado é o do perfil de demonstração; o digitado fica só na memória da aba |
| E-mail | Sim | Não: só na memória da aba |
| Ponto de referência | Sim | Não: só na memória da aba |
| Região, preferências, áreas, dias e períodos | Listas | Sim |
| PIN | Atribuído | Sim (público na demonstração) |
| Pedidos (problema por código, horário, estado, valores, quantidade de fotos) | Não | Sim |
| Tema escolhido | Botões | Sim |
| Mensagens, fotos, localização | Sim | Não |

Esta regra é um ajuste do responsável à decisão N1 da especificação: dados pessoais digitados livremente não são guardados nem enviados para fora do navegador. Depois de recarregar, **Meus dados** mostra o nome do perfil e diz que o e-mail não foi guardado.

| Operação | Onde | O que muda | O que fica |
| --- | --- | --- | --- |
| Reiniciar interface | Painel, opções de teste | Limpa as mensagens da tela e refaz a retomada | Contas, sessões, pedidos, histórico, tema |
| Cancelar pedido | Conversa ou Minha conta | O pedido é cancelado, o horário é liberado e o profissional é avisado | Conta, sessão, outros pedidos |
| Encerrar sessão | Minha conta ou Conta do profissional | A próxima operação da conta pede o PIN | Conta, pedidos, histórico |
| Excluir meus dados | Minha conta ou Conta do profissional | Cancela os pedidos ativos (avisando a outra parte), apaga a conta, as preferências e o histórico | Dados das outras contas |
| Restaurar demonstração | Painel, com confirmação | Volta aos perfis de fábrica | Só o tema |
| Encerrar teste | Painel, com confirmação | Apaga a chave inteira, inclusive o tema, e recarrega a página | Nada (use entre participantes) |

Se o navegador não permitir guardar, o protótipo funciona só em memória e avisa uma vez. Se a demonstração for aberta em outra aba, a primeira avisa e para de gravar.

## Temas

Claro, Escuro ou Automático (padrão, segue o sistema), no painel, grupo **Aparência**. Vale para a conversa, a lista de conversas, o perfil, as folhas, os Flows, os diálogos, o painel e o aviso de demonstração. O tema escuro troca só variáveis de cor em `public/css/styles.css`.

O fundo da conversa é um padrão próprio (desenhos de casa e conversa em linha fina), em `public/assets/fundo/`, gerado por `node scripts/gerar-fundo.js`. Ele imita a densidade do fundo do WhatsApp, sem copiar a imagem nem os desenhos.

## Avatar e equipe

O avatar é o personagem fornecido pelo responsável (`Retrato 3D de Seu Zé.png`, na raiz). As versões em `public/assets/avatar/` (`seu-ze-1024.webp`, `seu-ze-512.webp`, `seu-ze-192.webp`, `favicon-32.png` e `favicon-192.png`) são geradas sem recorte por:

```bash
node scripts/gerar-avatar.js "Retrato 3D de Seu Zé.png"
```

O personagem aparece no cabeçalho da conversa, na lista de conversas, no perfil comercial (com a foto ampliada), no rodapé "Gerenciado por Seu Zé" dos Flows e no ícone da aba. Se a imagem não carregar, o monograma (`monograma.svg`) entra no lugar. Em `public/js/config.js`, `AVATAR: "monograma"` força o monograma.

Não há Alice nesta versão (decisão N4 ajustada pelo responsável). Quando o caso pede atendimento humano (o relato de um problema com o serviço, a aprovação do cadastro do profissional ou um pedido que o Seu Zé não entende duas vezes), a conversa mostra uma mensagem assinada **Equipe ZeTech**. O perfil comercial diz que, nesta demonstração, essas mensagens também são simuladas.

## Entendimento das mensagens e arquitetura do produto

No protótipo, o entendimento das mensagens é simulado por regras locais. No produto, essa camada poderia usar um modelo de linguagem com salvaguardas (veja [docs/arquitetura-ia.md](docs/arquitetura-ia.md)).

As camadas são separadas: regras de risco (emergências) antes de tudo; interpretador por regras, que devolve um objeto estruturado; validador de esquema; orquestração da conversa; e serviços determinísticos (agenda, valores, estados do pedido, contas e armazenamento), os únicos que mudam estado. A interpretação nunca inventa profissionais, horários, avaliações, preços ou estados. Toda operação protegida passa por um guarda único, que confere a sessão e se a conta é parte do pedido. Se o motor da conversa falhar, uma barreira de erro mostra a mensagem digitada, responde "Não consegui entender essa. Pode me dizer de outro jeito?" e mantém a sessão.

## O que é real, o que é simulado e o que seria futuro

| Real no navegador | Simulado por regras e dados fictícios | Exigiria implementação comercial futura |
| --- | --- | --- |
| Interface de conversa, digitação, botões, listas, folhas e telas de Flow | Profissionais, agenda, avaliações, verificações e tempos de resposta | Integração com a API do WhatsApp Business e com WhatsApp Flows reais (Meta) |
| Leitura de texto por regras locais, com esquema validado | Respostas dos profissionais e mensagens da equipe ZeTech | Endpoint próprio para cadastro, acesso e PIN, com limite de tentativas |
| Contas, sessão de 24 h, PIN e bloqueio de demonstração, guardados neste navegador | Identidade do WhatsApp (perfil de demonstração), aprovação de cadastro | Verificação de identidade e documentos pela equipe |
| Relógio do aparelho, separadores de data e horários | Estimativas, valor final, comissão de 15% e Plano Pro de R$ 39,90 | Pagamentos, cobrança da comissão e recibos |
| Localização do aparelho (só a precisão aparece) e fotos do aparelho (só na memória) | Quatro regiões fictícias, com três bairros cada, e endereço fictício | Geocodificação, armazenamento e moderação de imagens |

As premissas do Business Plan (comissão de 15% sobre serviço concluído, ticket de referência de R$ 190 e Plano Pro opcional de R$ 39,90 por mês, que nunca muda a ordem das indicações) aparecem como **parâmetros da simulação** em `public/js/config.js`. Nada neste protótipo, nos testes ou nos documentos é evidência de demanda, aceitação de preço ou viabilidade comercial.

## Privacidade e segurança

- Sem backend, banco, APIs externas, mapas, pagamentos ou integração com a Meta. Nenhuma requisição de rede depois da carga.
- `localStorage` só em `armazenamento.js`; sem `sessionStorage`, IndexedDB ou cookies.
- Política de segurança de conteúdo (CSP) por meta tag; nenhum script ou handler inline. Texto de qualquer origem entra na tela só como texto.
- O Seu Zé não pede telefone, documento nem endereço completo. Nome, e-mail e ponto de referência são opcionais ou pré-preenchidos, devem ser fictícios e ficam só na memória da aba. As coordenadas ficam numa variável em memória e nunca aparecem na tela, na URL, no armazenamento, no console ou na rede.
- As emergências (gás, fogo, cheiro de queimado, choque, água perto de eletricidade) são avaliadas antes de qualquer interpretação e bloqueiam a busca até a pessoa dizer que está seguro. Tomada esquentando ou derretendo recebe orientação conservadora (desligar o disjuntor do circuito, se der para fazer com segurança) e prioridade.

## Estrutura

| Arquivo | Responsabilidade |
| --- | --- |
| `public/js/config.js` | Parâmetros da simulação, ritmo da conversa, sessão, avatar e confiança mínima |
| `public/js/clock.js` | Relógio (real, URL e cenário), horários e separadores |
| `public/js/data/` | Catálogo (léxico por conceito, regiões e bairros, cidades), profissionais, perfis de demonstração, Flows e imagens |
| `public/js/nlu.js`, `interpretacao-regras.js`, `esquema-interpretacao.js`, `interpretacao.js` | Interpretação por regras, validação de esquema e regras de risco |
| `public/js/agenda.js` | Vagas, vagas ocupadas, seleção, ordenação, profissionais aprovados e agenda |
| `public/js/model.js`, `pedidos.js` | Estados e versões do pedido; repositório filtrado por conta |
| `public/js/contas.js` | Contas, sessão, PIN e o guarda único `exigirSessao` |
| `public/js/flows.js` | Motor de Flows: limites, validação dos campos e revalidação |
| `public/js/retomada.js` | Retomada depois de recarregar e dados das telas de conta |
| `public/js/armazenamento.js` | Único módulo com `localStorage` |
| `public/js/dialog.js` | Orquestração da conversa do cliente e do profissional, atendimentos e alternância |
| `public/js/cenarios.js`, `store.js`, `app.js`, `ui/` | Cenários, sessão da página e barreira de erro, interface, painel e telas de Flow |
| `scripts/` | Publicação, avatar e fundo |

Documentação: [decisões da v4](docs/decisoes-v4.md), [roteiro de demonstração](docs/roteiro-demonstracao.md), [mapa de telas](docs/mapa-de-telas.md), [validação de usabilidade](docs/validacao-usabilidade.md), [referências do WhatsApp](docs/referencias-whatsapp.md) e [arquitetura da interpretação](docs/arquitetura-ia.md).

## Testes

Requer Node.js 20 ou superior. No Windows com PowerShell, use `npm.cmd` e `npx.cmd` se a execução de scripts `.ps1` estiver bloqueada.

Regras, interpretação (corpus e conjuntos exploratórios da v3 e da v4), robustez (teste combinatório e barreira de erro), contas, armazenamento, Flows, conversa, verificações estáticas e script de publicação:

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

Chrome e Samsung Internet no Android, Safari no iOS 16 ou mais novo, Chrome, Edge e Firefox no computador. Teclado virtual nos Flows, tema automático, TalkBack, VoiceOver, seletor de imagens e permissão de localização precisam de conferência em aparelho real.

## Publicação no PythonAnywhere

O script `scripts/publicar.sh` copia uma versão limpa da `origin/main` para uma pasta separada (`~/seuze-publicado`). Ele não altera o repositório no servidor, recusa se houver alteração local em arquivo rastreado, se o repositório não estiver na `main` ou se a `main` local tiver commits que não estão na `origin/main`, e só substitui ou apaga pastas que ele mesmo criou, conferidas pelo caminho e por uma marca.

**Passo que ainda falta (C12).** Em 29/11/2026, o site publicado ainda era servido direto da pasta `public` do repositório: o `versao.js` publicado continha o marcador `$Format:%h$` e o painel mostrava "Versão local". O script está correto; falta a pessoa responsável fazer, uma vez:

1. No console Bash do PythonAnywhere, em `~/SeuZePrototipo`, rode `git status`. Se `public/js/versao.js` aparecer modificado, confira com `git diff public/js/versao.js` que só a linha da versão mudou e descarte com `git checkout -- public/js/versao.js`. Se aparecer qualquer outra alteração, pare e verifique. Depois, `git pull --ff-only origin main`.
2. Rode `bash scripts/publicar.sh`.
3. Na aba **Web**, em **Static files**, anote o caminho configurado hoje (provavelmente a pasta `public` do repositório) e troque pelo caminho absoluto de `~/seuze-publicado` mostrado pelo script. Clique em **Reload**.
4. Confira no painel, em **Mostrar opções de teste**, que aparece "Versão" seguida do commit, e não "Versão local".

Nas próximas vezes, só o passo 2 (e **Reload**, se necessário). Para voltar à versão anterior, troque de nome as pastas `seuze-publicado` e `seuze-publicado.anterior` e clique em **Reload**.

## Versionamento e materiais

Trabalhe em branches e abra pull requests para a `main`. Use o commit testado para identificar a versão nas rodadas de usabilidade.

O repositório é público. Documentos acadêmicos, gravações, transcrições, respostas de pesquisa, nomes reais de participantes e credenciais ficam fora dele. O roteiro de testes com usuários está em [docs/validacao-usabilidade.md](docs/validacao-usabilidade.md) e o modelo de registro em [docs/modelo-registro.md](docs/modelo-registro.md).
