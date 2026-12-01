# Auditoria intermediária da V6

A revisão partiu da `main` limpa em `a3f4d3f`. A V6-01 está em `e5c5ecd` e a V6-02 em `97d127a`. A V6-03 recebeu ajustes sucessivos de identificação, retratos e textos. A V6-06 entrou em `6c0f493`. A branch `v6-validacao-final` ainda apontava para a V6-02. O aceite depende da validação completa pelo responsável.

## Avaliação e decisões

| Etapa | O que já funcionava | Problema e gravidade | Correção e verificação |
| --- | --- | --- | --- |
| V6-01 | O catálogo, os perfis iniciais e as personas já traziam as onze substituições solicitadas. | **Média.** O seletor prefere o nome da conta materializada. O IndexedDB podia devolver o nome anterior mesmo com o catálogo atualizado. | A leitura e a gravação normalizam somente quatro combinações conhecidas de perfil e nome de fábrica, sem edição pelo participante. O teste compara o objeto inteiro, verifica a segunda leitura e cobre nomes personalizados. |
| V6-02 | O painel já distinguia celular e desktop. A restauração e o encerramento tinham finalidades distintas. | **Alta para a apresentação.** Os dois tipos de conta apareciam juntos. Abrir os recursos avançados expunha 24 cartões e todas as ferramentas. Um fechamento genérico de diálogos também fechava o painel lateral ao trocar de canal. | Contas filtradas por canal, seleção de cenário com confirmação, categorias independentes e controles nativos. O painel tem seu próprio fechamento e recupera o foco após atualizações. Testes de teclado, celular, desktop, seleção de atendimento e exportação. |
| V6-03 | Os dois retratos fornecidos já tinham versões adequadas para cabeçalho e perfil. A detecção de intenção já considerava frases de contratação. | **Alta para a navegação.** Os títulos públicos divergiam da especificação. A orientação de troca dependia de conhecer o menu. O nome completo do profissional era cortado em telas estreitas. | Cabeçalho, lista e perfil usam os mesmos nomes e imagens. A conversa vazia orienta o primeiro passo, e a mensagem de direcionamento oferece um botão. A troca usa a perspectiva já selecionada e preserva os pedidos. Conferência com fotos carregadas e retorno ao pedido original. |
| V6-06 | Um validador já atendia aos fluxos de criação, alteração e recuperação. PBKDF2 com sal, código descartável, bloqueio e expiração já existiam. | **Média.** Partes de nomes e sequências internas bloqueavam frases plausíveis. O limite HTML em unidades UTF-16 podia cortar uma colagem. A confirmação comparava texto bruto embora a derivação usasse NFC. | Comparação da senha completa, validade de 15 a 128 pontos de código após NFC, sem limite HTML que corte o valor. Confirmação e derivação usam o mesmo critério Unicode. Login mantém a credencial anterior. Testes de limites, alteração, recuperação e descarte do código. |
| Evidências da avaliação | O kit já registrava passos, capturas, origem das ações e CSV. | **Alta para compartilhamento.** O trace do ensaio continha em claro a senha fictícia preenchida. O kit também procurava botões removidos e tentava fechar diretamente uma subtela de recuperação. | A saída padrão usa PNGs com campos sensíveis mascarados, transcrição protegida e CSV. Vídeo e trace brutos exigem a opção explícita `--gravacao-tecnica`. Os roteiros usam os controles da Demo e voltam à primeira tela antes de fechar o formulário. |
| Primeira rodada | Os cenários já criavam IDs distintos e preservavam o tipo de participante. | **Média para os indicadores.** Em instalações independentes, a conversa livre inicial podia exportar o mesmo ID padrão. | Uma rodada livre nova recebe ID próprio e começa como humana. A chave inicial compartilhada no IndexedDB continua permitindo a conferência de revisão entre abas. A recarga conserva o ID e rodadas existentes mantêm seus registros. |

**Nomes.** Helena, Otávio, Ana e Rita tinham contas no catálogo da aplicação. As outras sete substituições pertencem às personas do kit. A regra conserva e-mail de acesso, credencial, sessão, número e referências dos pedidos. Mariana Alves e Carlos Mendes continuam disponíveis. A leitura HTTP do arquivo público de perfis encontrou “Helena Martins” e nenhuma ocorrência de “Helena Krause”. A inspeção não incluiu os dados do navegador do participante que relatou o problema.

**Demonstração.** O primeiro nível contém Cliente, Profissional, Trocar conta, Aparência, Reiniciar demonstração e Recursos avançados. Dentro da Operação a troca de conta fica indisponível até a seleção de um canal público. A lista de cenários oferece seis pontos de partida para apresentação e dezoito situações específicas para teste. Só a descrição escolhida aparece. Permanecem disponíveis aprovação, ocupação de horário, controle do provedor, sessão, relógio, atendimento, modo, ambiente, participante e registro de observações. O cartão repetido por cenário e a lista mista de contas foram eliminados. O mapa de telas descreve as três ações de reinício e suas consequências.

**Privacidade.** O aviso breve aparece na conversa vazia. A explicação acadêmica e de armazenamento fica em Sobre esta conta. O pagamento continua identificado como teste na própria operação. A autenticação e a recuperação são locais ao navegador. Não há confirmação real por e-mail ou autoridade externa de identidade. Quem controla o aparelho controla os dados. A lista local de senhas bloqueadas é limitada. O critério de comparação da senha completa segue a orientação da seção 3.1.1.2 do NIST, dentro desse escopo acadêmico. [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html#passwordver)

## Verificações realizadas

| Recorte | Resultado observado |
| --- | --- |
| Domínio, diálogo, formulários, acesso e persistência | Dez testes distintos aprovados. Incluem a migração, conflito de revisão entre abas, identificação de rodadas, política de senhas, login com senha legada e recuperação. |
| Navegação com Playwright | Oito testes distintos aprovados. Cobrem a Demo, teclado, dois canais, troca com pedido em andamento, seleção entre atendimentos, recarga real da conta antiga de Helena no IndexedDB, formulário de senha e modo individual com exportação. |
| SeuZeValidacaoV2 | Dois roteiros Chromium aprovados pelo kit contra HTTP local. Um cobre descoberta do canal com cidade e abertura do cadastro de Carlos. O outro cobre cinco tentativas incorretas, bloqueio, recuperação, rejeição do código usado e login posterior à recarga. O catálogo enumerou 40 roteiros. |
| Capturas e dimensões | No Chromium a 375 px, abrir os recursos avançados passou de 3.243 para 624 px de conteúdo no estado inicial. No desktop a 1.280 px, de 3.277 para 681 px. Os nomes dos dois canais couberam em 320, 375 e 1.280 px no Chromium e em 375 px no Firefox e no WebKit, sem rolagem horizontal da página. |
| ZIP de recuperação padrão | Nove PNGs e um CSV de eventos. A busca pelas duas senhas de ensaio nos arquivos descompactados retornou zero ocorrências. O pacote não continha vídeo nem trace bruto. |

As contagens consideram casos distintos e seu último resultado observado. As falhas intermediárias revelaram problemas de rotulagem do seletor, fechamento do painel no desktop, acionamento do botão de troca de canal, medição do nome, identificação da primeira rodada e fechamento do formulário pelo kit. Os casos atingidos foram corrigidos e repetidos. Nenhum desses casos ficou reprovado ou pulado. As suítes completas de domínio, navegador e validação permanecem para execução manual. A inspeção em Firefox e WebKit abrangeu os cabeçalhos e a troca de canal. A comparação do build publicado foi dispensada nos roteiros locais.

## Arquivos da etapa

- **Aplicação.** `public/index.html`, `public/css/styles.css` e, em `public/js/`, `app.js`, `armazenamento.js`, `store.js`, `dialog.js`, `nlu.js`, `flows.js`, `segredos.js`, `data/flows.js`, `negocio/acesso.js`, `ui/demo.js`, `ui/flow.js`, `ui/folhas.js`, `ui/mensagens.js` e `ui/telas.js`.
- **Testes.** Em `tests/`, `armazenamento.test.js`, `dialog.test.js`, `flows.test.js`, `negocio.test.js`, `browser/metricas.test.js` e `browser/navegacao.test.js`.
- **Kit.** Em `SeuZeValidacaoV2/`, `lib/demo.cjs` (novo), `lib/browser.cjs`, `run.cjs`, `scenarios.cjs`, `scenarios-personas.cjs`, `scenarios-regression.cjs` e `LEIA-ME.md`.
- **Documentação.** `README.md`, `docs/mapa-de-telas.md` e este relatório.

## Pendências e limites

As suítes manuais e a avaliação humana da compreensão dos dois canais determinam o aceite. A inspeção por viewport não substitui o uso de um aparelho físico com teclado virtual ou leitor de tela. O kit ainda usa o manifesto da V5 para comparar uma publicação. O teste local deve usar `--skip-build` até existir uma referência aprovada da V6. O arquivo `debug.log` já era versionado em V6-02 e está fora de `public/`. Ele foi preservado para a decisão de limpeza na V6-11.

As regras de cadastro profissional, Plano Pro, ofertas, contestação, garantia e indicadores das próximas etapas seguem reservadas aos respectivos prompts. Esta revisão está pronta para a validação integral local. A criação do commit depende da aprovação dos resultados.

## Validação completa pelo PowerShell

Ambiente utilizado na revisão: Node.js 26.13.1 e Playwright 1.62.1. Os testes de publicação usam o Git Bash em um repositório temporário com origem local. Nenhum comando abaixo publica a aplicação.

**Primeira janela.** Inicie o servidor local e deixe-o aberto.

```powershell
Set-Location -LiteralPath 'C:\Users\brper\OneDrive\Documentos\GitHub\SeuZePrototipo'
py -m http.server 8000 --bind 127.0.0.1 --directory public
```

**Segunda janela.** Na mesma pasta, execute as suítes da aplicação e o kit. O catálogo completo do kit reúne os 31 casos da bateria TCC e nove casos de base. A opção `--browser all` percorre Chromium, Firefox e WebKit. As rodadas ficam em diretórios novos em `SeuZeValidacaoV2/resultados/`.

```powershell
Set-Location -LiteralPath 'C:\Users\brper\OneDrive\Documentos\GitHub\SeuZePrototipo'
$env:TZ = 'America/Sao_Paulo'

$dominio = (Get-ChildItem .\tests\*.test.js -File).FullName
node --test @dominio

$navegador = (Get-ChildItem .\tests\browser\*.test.js -File).FullName
node --test @navegador

node .\SeuZeValidacaoV2\verify.cjs
node .\SeuZeValidacaoV2\run.cjs --url http://127.0.0.1:8000/ --suite completa --browser all --headless --skip-build
```

Revise o resultado de cada comando. O kit encerra com código 1 para falha ou bloqueio e 2 quando há somente resultados parciais. O manifesto histórico da V5 e a verificação funcional da cópia local têm finalidades diferentes. Depois da validação, Ctrl+C na primeira janela encerra o servidor.

## Correções finais após a validação manual

O responsável registrou 288 aprovações, seis reprovações e um teste ignorado pela limitação de links simbólicos no Windows. A auditoria anterior e os nomes definitivos já constavam no commit 7cecf9b, confirmado na main local e no GitHub.

O teste estático passou a conferir o aviso inicial e a explicação sobre privacidade e cobranças em Sobre esta conta. Continua procurando avisos institucionais fora do local previsto. O detector de segredos confundia o sufixo de alterarSenha com uma atribuição de senha. A correção distingue identificadores, referências e valores literais, com exemplos positivos e negativos. A verificação do manifesto passou a aceitar os marcadores de texto e binário do sha256sum, mantendo a conferência dos arquivos. Os testes de navegação agora procuram a conversa Seu Zé. O canal profissional permanece Seu Zé | Prestadores, com imagem própria.

Sete testes distintos aprovados no Windows, incluindo os seis anteriormente reprovados e o novo teste do detector. A execução de publicação usou repositório e destino temporários locais. O formato de texto usado no Linux é aceito pela expressão, mas não houve execução nativa em Linux nesta etapa. A nova validação integral pelo PowerShell e a aprovação do responsável continuam pendentes.
