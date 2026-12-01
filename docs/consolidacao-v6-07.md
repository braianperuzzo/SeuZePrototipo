# Seu Zé · Consolidação V6-07

## Revisão corretiva após a homologação integral

Em 1º de dezembro de 2026, a rodada integral em `7021ebd` registrou 72 jornadas aprovadas, 42 parciais, seis falhas e nenhuma bloqueada. As seis falhas vieram de Daniela e da ocupação da vaga durante o cadastro, uma vez por cenário em cada motor. A revisão partiu da árvore limpa, com `main` e a referência local `origin/main` nesse commit. A rodada corretiva de nove cenários por motor terminou com **324/324 verificações funcionais, 18 jornadas aprovadas, nove parciais e nenhuma falha ou bloqueio**. [Homologação original](../SeuZeValidacaoV2/resultados/r-20261201135911351-28da/relatorio.html) · [Rodada corretiva](../SeuZeValidacaoV2/resultados/r-20261201143249097-64a0/relatorio.html)

### SIM-X01 Daniela e exportação

O perfil exibia os avisos aprovados na V6-07. O roteiro procurava duas expressões da redação anterior e interrompia a execução antes de voltar à conversa. Na coleta posterior, o log de cada motor identificou o diálogo `#perfil` interceptando o clique no menu de demonstração. O coletor já sabia fechar um Flow que tivesse ficado aberto, mas faltava o caminho equivalente para o perfil comercial.

Em `scenarios-personas.cjs`, Daniela agora verifica o bloco **Sobre esta conta**. As quatro verificações cobrem a simulação de contratações e cobranças, a guarda de cadastro e pedidos no navegador, a duração das mensagens e mídias na aba e o caminho **Minha conta → Excluir meus dados**. Daniela abre o perfil com Enter, chega ao controle da foto com Tab, volta com Shift+Tab, fecha o perfil com Enter e envia pelo teclado um pedido que chega à oferta. A correção preservou a apresentação aprovada. O kit salvou o CSV nas três execuções em 360 px e nas três repetições em 1280 px com tema escuro, configuração da falha original. [Repetição em desktop](../SeuZeValidacaoV2/resultados/r-20261201143521037-2b04/relatorio.html)

Em `lib/browser.cjs`, a coleta usa **Voltar à conversa** se o perfil continuar aberto depois da captura final. Um ensaio isolado no Chromium introduziu uma asserção falsa enquanto o perfil estava aberto. O relatório conservou a etapa reprovada, as capturas e o erro original como único erro. O coletor registrou o fechamento técnico e salvou o CSV. Essa falha deliberada foi executada à parte das jornadas de aceitação. [Ensaio de falha](../SeuZeValidacaoV2/resultados/r-20261201143342096-e137/relatorio.html) · [CSV recuperado](../SeuZeValidacaoV2/resultados/r-20261201143342096-e137/casos/001-persona-x01-daniela-chr-360-light/eventos.csv)

### Cadastro e acesso quando a oferta muda

Em `dialog.js`, a criação do Flow copiava o vínculo do pedido pendente para a mensagem de autenticação. Assim, ao tentar abrir **Fazer cadastro**, a consulta de ações da interface exigia que a vaga ainda estivesse livre. O formulário de e-mail nunca abria. O teste de domínio anterior esperava que o botão estivesse indisponível e chamava a conclusão do Flow diretamente. Havia uma segunda consequência desse vínculo implícito. Se a versão do pedido mudasse durante o preenchimento, a conclusão poderia recusar o próprio cadastro ou acesso antes de validar os dados da conta.

O Flow de autenticação usa o perfil ativo e o token vigente associado à pendência da conta. O comando pendente conserva a identidade, o estado e a versão do pedido. Depois de criar a conta ou validar a credencial, o diálogo consome a pendência e confere o pedido antes de executá-la. Para uma escolha, compara o prestador, o horário e a estimativa com a seleção e o preço vigente, e consulta a agenda antes do envio. O cadastro grava a região na conta. Uma mudança de região do pedido continua sujeita às regras do próprio pedido.

Com a vaga ocupada, a conversa informa o conflito e oferece outro horário disponível ou **Ver outras opções**. O roteiro em `scenarios-regression.cjs` comparou os pedidos completos, a agenda, as propostas e o financeiro antes e depois do cadastro. A ocupação externa permaneceu, a pendência foi consumida e a recarga recuperou a conta e o mesmo pedido em `selected`. No teste de domínio, escolher expressamente a alternativa enviou o pedido para a nova vaga. As regressões em `tests/dialog.test.js` também cobrem acesso após mudança de versão, cadastro com estimativa divergente, token consumido e escolha substituída em outra aba. [Verificações e artefatos por jornada](../SeuZeValidacaoV2/resultados/r-20261201143249097-64a0/resultados.json)

### Validação direcionada

| Execução | Resultado |
| --- | --- |
| Kit local, nove cenários em Chromium 151, Firefox 153 e WebKit 26.5 | 108/108 verificações em cada motor. Cada navegador executou Daniela, vaga ocupada, SIM-C04, consentimento e retomada do cadastro, bloqueio e recuperação de acesso, proposta expirada, agenda e cancelamento, pagamento em duas abas e revisão e recusa de proposta. Os 27 CSVs contêm registros. |
| Daniela em desktop escuro, rodada adicional | 30/30 verificações. Duas aprovações e um parcial no WebKit. |
| Navegação do projeto, seleção em `tests/browser/navegacao.test.js` | 18/18 testes. Incluem cadastro e recuperação nos três motores, retomada por estado, sessão expirada, perfil nos dois temas e disputas em duas abas por vaga, revisão de proposta e pagamento. |
| Domínio e persistência | 150/150 testes em diálogo, contas, agenda, interpretação, percursos, modelo, negócio e armazenamento. Corpus **225/225**. [Saída dos testes](../test-results/v6-07/corretiva-dominio.txt) |

O servidor local serviu o `dialog.js` da árvore corrigida, conferido byte a byte. O kit rodou com `--skip-build`. Nos dez casos parciais das duas rodadas de aceitação, o único erro de console ou rede registrado foi a recusa de folha de estilo pela CSP do WebKit, já atribuída à V6-11. As suítes completas e a nova bateria de 120 jornadas ficam para a homologação do responsável. [Console do WebKit no cadastro](../SeuZeValidacaoV2/resultados/r-20261201143249097-64a0/casos/020-reg-vaga-ocupada-durante-cadastro-web-375-light/logs.json)

## Registro da primeira intervenção da V6-07

**Resultado de 1º de dezembro de 2026.** A oferta de Paulo permanece no histórico de Otávio após a mudança para São José dos Pinhais e perde a ação de envio. O domínio recusou a ação antes e depois da recarga. As 19 verificações do SIM-C04 passaram em cada motor. O kit aprovou Chromium e Firefox e classificou WebKit como parcial por erros de CSP no console. [Relatório dos três motores](../SeuZeValidacaoV2/resultados/r-20261201132759755-1cf5/relatorio.html)

## Ponto de partida

A árvore local estava limpa em `main`, no commit `125b1b0`, também apontado por `origin/main`. A leitura do código e das regressões confirmou as duas identidades de canal, a navegação entre contas, o menu Demonstração simplificado, o cadastro espontâneo e sua retomada, a decisão geográfica D6, o Plano Pro e os cuidados com senha e rascunho das etapas V6-01 a V6-06.

A última bateria integral informada pelo responsável tinha 206 testes de domínio e estáticos aprovados, 78 de navegador, 21 do verificador do kit e um pulado no Windows. Nas 120 jornadas havia 74 aprovações, 46 parciais e 999 verificações funcionais aprovadas. Esses números são a referência anterior. Os resultados desta intervenção constam abaixo.

## Reprodução e causa do SIM-C04

Na cópia do commit inicial, executei o roteiro de Otávio. A busca por torneira no Centro de Curitiba, amanhã à tarde, ofereceu Paulo. Ao corrigir a cidade para São José dos Pinhais, o mesmo pedido ficou sem oferta elegível, mas o botão anterior continuou com aparência ativa. Um clique real chegou ao diálogo, que reconheceu a mensagem anterior e recusou o envio. A comparação antes e depois do clique encontrou igualdade em pedidos, agenda, propostas, financeiro e comandos pendentes. A hipótese de contratação indevida por esse clique específico não se confirmou.

O diálogo cria a lista com as vagas e estimativas da busca e atribui um comando a cada botão. A mensagem guarda o pedido, a versão, os estados permitidos e a etapa. Na reprodução determinística de domínio, Paulo pertencia ao pedido `P5`, versão 2, em `draft/opcoes`, município `4106902`. Após a correção, `P5` passou à versão 3, ainda em `draft`, município `4125506`. O histórico conservou o vínculo com a versão 2. O kit usa outra identificação de execução e acompanha o mesmo pedido pelo ID durante toda a jornada.

A interface antiga desabilitava a mensagem usada, mas deixava de consultar a validade de cada ação histórica ao renderizar. A barreira de versão já explicava a recusa no SIM-C04. A inspeção encontrou situações em que a versão sozinha era insuficiente, como a ocupação de uma vaga, a substituição de uma opção e o intervalo entre abrir um formulário e concluí-lo. Havia ainda atalhos de **Minha conta** cujo texto podia ser interpretado contra o pedido em foco.

## Regras implementadas

| Momento | Validação e comportamento |
| --- | --- |
| Exibir ou acionar uma opção | Interface e diálogo consultam a mesma regra por ação. Ela considera a conta e a conversa de origem, o ID e a versão do pedido, estado, etapa e confirmação pendente conforme o comando. Mensagens antigas ficam legíveis. Cada opção que perdeu a validade recebe **Indisponível** e um controle desabilitado, fora do foco por teclado. As alternativas que continuam válidas podem ser usadas. |
| Selecionar e enviar | A vaga, o prestador e a estimativa precisam corresponder a uma opção vigente. A agenda confere horário, ocupação, cobertura e elegibilidade para o serviço. Alterações de município, categoria, problema, tipo de serviço, dia, período, horário e urgência seguem o versionamento material do pedido. |
| Abrir ou concluir um formulário | Um formulário vinculado leva o contexto do pedido. A abertura e a conclusão conferem sua validade. O comando pendente de autenticação pertence à conta e à instância de formulário que o gerou. A retomada confere novamente o pedido e a vaga. **Enviar ao chat** em **Minha conta** referencia o pedido escolhido na folha. |
| Aceitar, reservar, remarcar ou cancelar | As transições passam pelo modelo e conferem o estado atual. A aceitação de proposta confere a revisão vigente e o vencimento. Se a vaga ficar ocupada durante o acesso, a tentativa preserva pedido, estado e versão. Em uma remarcação, a reserva anterior continua protegida. Uma recusa explícita de remarcação continua seguindo a regra de retorno ao horário anterior. |
| Recarregar ou usar outra aba | A gravação mantém o controle de revisão existente. Para pedidos de uma conta com ofertas superadas, a aplicação guarda os dados estruturados necessários para reconstituir o cartão histórico. A oferta reconstituída já nasce indisponível. Registros antigos sem esse campo ainda são aceitos. A transcrição, as mídias e o texto de referência continuam na memória da aba. |

### Evidência de ausência de efeitos indevidos

O roteiro verifica o botão histórico, o texto de indisponibilidade e a impossibilidade de focá-lo. Em seguida, envia diretamente ao diálogo a ação identificada pelo botão e compara pedidos completos (inclusive versões), agenda, propostas, financeiro e pendências. A resposta orienta a continuar e não emite comando ao provedor. O roteiro repete a prova após uma recarga real. Ao voltar expressamente para Curitiba, só a oferta nova pode enviar o mesmo pedido. O achado histórico continua no roteiro e volta a ser registrado se o controle antigo aparecer habilitado. [Eventos do Chromium](../SeuZeValidacaoV2/resultados/r-20261201132759755-1cf5/casos/001-persona-c04-otavio-chr-360-light/eventos.csv)

## Conversas e perfis dos dois canais

O cartão anterior ocupava uma área destacada com título, orientação de canal e texto institucional. O aviso compacto agora integra a própria conversa, centralizado, com largura ajustada ao conteúdo, tipografia de 13 px e fundo discreto. Ele acompanha a rolagem das mensagens. O texto é “Ambiente de teste. Use dados fictícios. Nenhuma cobrança é real.” A orientação sobre contratar ou oferecer serviços vem das respostas, da lista de conversas e do perfil.

**Sobre esta conta** passou a usar o fundo e o espaçamento dos blocos vizinhos. Os dois parágrafos explicam quais registros ficam no navegador, o ciclo das mensagens e mídias e o caminho **Minha conta → Excluir meus dados**. A redação foi conferida contra a projeção de dados persistidos, a limpeza de campos e o tratamento de rascunhos. Os nomes **Seu Zé** e **Seu Zé | Prestadores** e suas imagens foram preservados.

Na inspeção com Playwright foram geradas 64 capturas antes e 64 depois. Cada conjunto cobre os dois canais e perfis, temas claro e escuro, conversas iniciais e conversas com pedido, em 320, 375, 412 e 1280 px. Em tela estreita, o aviso quebra no espaço disponível. Na conversa com pedido ele cede espaço às mensagens durante a rolagem. No desktop permanece proporcional ao texto. A comparação visual mostrou continuidade no perfil e ausência de sobreposição ou repetição do aviso. A regressão de layout também verificou centralização, contraste mínimo de 4,5:1 e ausência de rolagem horizontal.

| Capturas locais | Antes | Depois |
| --- | --- | --- |
| Painéis das conversas | [Conversas](../test-results/v6-07/antes/conversa.png) | [Conversas](../test-results/v6-07/depois/conversa.png) |
| Painéis dos perfis | [Perfis](../test-results/v6-07/antes/perfil.png) | [Perfis](../test-results/v6-07/depois/perfil.png) |
| Cliente, 320 px, claro, conversa inicial | [Conversa inicial](../test-results/v6-07/antes/light-cliente-inicial-320-conversa.jpg) | [Conversa inicial](../test-results/v6-07/depois/light-cliente-inicial-320-conversa.jpg) |
| Prestadores, 375 px, escuro, com pedido | [Conversa](../test-results/v6-07/antes/dark-profissional-pedido-375-conversa.jpg) | [Conversa](../test-results/v6-07/depois/dark-profissional-pedido-375-conversa.jpg) |
| Prestadores, 1280 px, escuro, com pedido | [Perfil](../test-results/v6-07/antes/dark-profissional-pedido-1280-perfil.jpg) | [Perfil](../test-results/v6-07/depois/dark-profissional-pedido-1280-perfil.jpg) |

As imagens e os resultados do kit usam dados fictícios. Os links apontam para diretórios locais ignorados pelo Git.

## Consolidação das etapas anteriores e testes executados

| Verificação pontual | Resultado |
| --- | --- |
| Diálogo, interpretação, modelo, percursos, negócio, armazenamento e regras estáticas selecionados | 37/37 aprovados. Incluem ação direta inválida, continuidade por oferta válida, isolamento, disputa de autenticação, sessão expirada, proposta vencida ou substituída, cancelamento, agenda e remarcação. |
| Formulários e modelo | 29/29 aprovados. A matriz cobre alteração material e preservação do pedido quando a alteração é imaterial. |
| Regras estáticas e armazenamento | 28/28 aprovados, incluindo restrições de persistência, migração e rascunhos. Os grupos de testes se sobrepõem. |
| Interpretação | Corpus geral 225/225. Uma entidade de bairro já reconhecida agora contribui para identificar informação de atendimento. Com “fico no centro” e sem cidade no contexto, a conversa pede o município. Os exploratórios preservaram 58/58 e 82/82 expectativas vigentes da D6. |
| Navegador do projeto, Chromium | 16/16 aprovados. Cobertura dos nomes e imagens, menu, atalhos entre canais, cadastro e retomada, acesso à conta, pagamento simulado do Pro, perfis e aviso. Nos testes concorrentes, duas abas disputaram uma vaga e duas revisaram a mesma proposta. Houve uma única reserva e uma única revisão vencedora, respectivamente. |
| Kit SIM-C04 | 57/57 verificações funcionais. Chromium e Firefox aprovados. WebKit parcial pelo registro de bloqueio de folha de estilo pela CSP. Nenhuma jornada reprovada ou bloqueada. [Console do WebKit](../SeuZeValidacaoV2/resultados/r-20261201132759755-1cf5/casos/003-persona-c04-otavio-web-360-light/logs.json) |
| Integridade do diff | `git diff --check` terminou com código 0. O Git informou a normalização habitual de fim de linha no Windows. |

As verificações dirigidas conservaram o direcionamento entre canais sem perder sessão, a descoberta do cadastro na conversa e o gerenciamento do Pro. O valor mensal de R$ 39,90 e as regras de comissão continuam vigentes. Nos testes de concorrência, os dois controles são identificados enquanto ainda estão habilitados e os eventos chegam aos manipuladores das duas abas. Isso permite testar a disputa mesmo quando a atualização da primeira aba já desabilitou ou substituiu o botão na segunda.

## Arquivos modificados

| Área | Caminhos |
| --- | --- |
| Conversas e apresentação | `public/index.html`, `public/css/styles.css`, `public/js/app.js`, `public/js/ui/telas.js`, `public/js/ui/mensagens.js`, `public/js/ui/folhas.js` |
| Ações, formulários e interpretação | `public/js/dialog.js`, `public/js/conversa/negociacao.js`, `public/js/model.js`, `public/js/flows.js`, `public/js/data/flows.js`, `public/js/interpretacao-regras.js` |
| Pedidos, persistência e retomada | `public/js/pedidos.js`, `public/js/store.js`, `public/js/armazenamento.js`, `public/js/retomada.js` |
| Testes e validação | `tests/dialog.test.js`, `tests/model.test.js`, `tests/estaticos.test.js`, `tests/browser/navegacao.test.js`, `SeuZeValidacaoV2/scenarios-personas.cjs` |
| Documentação técnica | `README.md`, `docs/mapa-de-telas.md`, `docs/consolidacao-v6-07.md` |

## Validação manual em PowerShell

### Suítes completas

Execute na raiz do repositório. Os comandos usam o Node.js e o cache Playwright já instalados neste computador.

```powershell
Set-Location 'C:\Users\brper\OneDrive\Documentos\GitHub\SeuZePrototipo'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $env:LOCALAPPDATA 'ms-playwright'
node --test (Get-ChildItem tests -File -Filter '*.test.js').FullName
node --test (Get-ChildItem tests/browser -File -Filter '*.test.js').FullName
node SeuZeValidacaoV2/verify.cjs
git diff --check
```

### Regressões específicas do projeto

```powershell
node --test --test-name-pattern='V6-07|revalidação|comando pendente|invalidação por|cancelamento e remarcação|A02: recusa de remarcação|propostas versionadas|proposta vencida|corpus' tests/dialog.test.js tests/model.test.js tests/interpretacao.test.js tests/percursos.test.js
node --test tests/exploratorio.test.js tests/exploratorio-v4.test.js
node --test --test-name-pattern='V6-07|A03: duas|Minha conta, encerrar|5.3 com o atalho|perfil comercial e lista|remove avisos acadêmicos|identifica corretamente os canais|atalhos entre canais|V6-04 cadastro livre|caminho rápido no celular|V6-05: pagamento|menu essencial' tests/browser/navegacao.test.js
```

### Servidor local do kit

Em um terminal na raiz, sirva a pasta `public`. Se o protótipo já estiver disponível em `http://127.0.0.1:8174`, use o terminal seguinte para rodar o kit. Este servidor usa módulos do próprio Node.js.

```powershell
@'
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve("public");
const types = {".html":"text/html", ".js":"application/javascript", ".css":"text/css", ".svg":"image/svg+xml", ".png":"image/png", ".jpg":"image/jpeg", ".webp":"image/webp", ".woff2":"font/woff2", ".json":"application/json"};
http.createServer((req, res) => {
  const route = new URL(req.url, "http://localhost").pathname.replace(/\/$/, "/index.html");
  const file = path.resolve(root, "." + route);
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (error, data) => {
    if (error) return res.writeHead(404).end();
    res.writeHead(200, {"Content-Type": types[path.extname(file)] || "application/octet-stream"}).end(data);
  });
}).listen(8174, "127.0.0.1");
'@ | node -
```

### SIM-C04 e bateria integral de jornadas

Em outro terminal na raiz, o primeiro comando do kit roda apenas Otávio nos três motores. O último executa a bateria integral de 120 jornadas, reservada à validação do responsável.

```powershell
Set-Location 'C:\Users\brper\OneDrive\Documentos\GitHub\SeuZePrototipo'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $env:LOCALAPPDATA 'ms-playwright'
$kitLocal = @('--url', 'http://127.0.0.1:8174', '--skip-build', '--headless')
node SeuZeValidacaoV2/run.cjs @kitLocal --browser all --scenario persona-c04-otavio
node SeuZeValidacaoV2/run.cjs @kitLocal --browser all --suite completa
```

Para conferir a jornada à mão, abra o canal de clientes com o perfil de Otávio Moreira. Envie “Minha torneira está pingando no Centro de Curitiba, amanhã à tarde.” Em seguida envie “Na verdade, o conserto é em São José dos Pinhais, amanhã à tarde.” Volte ao cartão de Paulo e confira o rótulo e a navegação por Tab. Recarregue e confira de novo. Por fim, informe Curitiba novamente e toque na oferta nova. O pedido deve ser enviado uma única vez. O relatório do kit contém as capturas de cada etapa.

## Pendências e limites

O bloqueio de estilo registrado pelo WebKit continua reproduzível e segue para V6-11. As suítes integrais, o verificador do kit e a bateria de 120 jornadas desta revisão ficam para execução pelo responsável. A inspeção visual usou viewports em navegador de computador. A leitura com tecnologia assistiva e a experiência em aparelho físico permanecem disponíveis para validação manual.

Contestação e correção de valores (V6-08), garantia financeira e revisão de pagamentos (V6-09), métricas (V6-10), qualidade técnica geral (V6-11), auditoria e publicação (V6-12) seguem no planejamento. Confirmação real de e-mail e integração com Google Agenda ou Microsoft Outlook Calendar ficam registradas como evoluções futuras. A entrega está na árvore local da `main`, aguardando a validação manual.
