# Seu Zé | Consolidação V6-11

**Implementação da V6-11 preparada; validação local por Braian pendente.**

## Base preservada

A inspeção inicial encontrou `main`, `HEAD` e a referência local `origin/main` em `b9d3ff6c646cbaccf9cd694d3680635c872465f2`, com índice vazio, zero modificações locais e zero arquivos novos fora dos ignores. Não foram encontradas instruções AGENTS aplicáveis. A diferença de 20 arquivos em relação a `1342e81` já faz parte do commit aceito. O próprio commit e `test-results/v6-11/base-head.txt` são o checkpoint recuperável.

A rodada aceita `r-20261202003242972-a3b4` registrou 80 aprovações e 40 parciais em 120 jornadas, 1.233 verificações aprovadas, 1.230 eventos, 15 CSVs vazios legítimos, 368 recusas CSP no WebKit, zero outros erros auditados e 1.710 arquivos inventariados. Os 249 testes de domínio e estáticos, 83 de navegador e 236 frases constam da consolidação da corretiva. Nem todos os logs dessas suítes integram o ZIP aceito.

## A · CSP e WebKit

O kit mantém captura integral, animações desabilitadas e máscaras. O WebKit do Playwright 1.62.1 chama `shouldToggleStyleSheetToSyncAnimations` na preparação e insere a folha literal `body {}`. O `default-src 'self'` anterior bloqueia estilos inline. O HTML agora explicita `style-src 'self'` com o SHA-256 da folha vazia. O teste estático confere o hash do literal e a política completa. A causa observada no código ainda precisa ser correlacionada aos eventos do navegador. O diagnóstico A/B usa a política anterior e a candidata no mesmo alvo local, mantém a captura do kit e registra o estágio de cada aviso sem filtrar a classificação.

Arquivos desta frente incluem `public/index.html`, `tests/estaticos.test.js` e `SeuZeValidacaoV2/diagnostico-csp.cjs`. O diagnóstico abre o perfil comercial em WebKit, em 360 × 640 e tema escuro, e descarta os bytes da captura. As imagens e os logs brutos dos demais estados são recolhidos na seleção do kit.

## B · Identidade, eventos e cobertura

O exportador anterior atribuía a declaração de versão atual na hora de exportar. Agora cada evento conserva o build disponível na ocorrência, inclusive durante a geração de novas sementes, e o IndexedDB preserva o campo. O CSV continua com o mesmo cabeçalho, esquema 2, UTF-8 com BOM, centavos, pseudônimos e escape de fórmulas. Eventos antigos sem build continuam registrados como desconhecidos. O ambiente do CSV é o recorte selecionado na rodada, RS, SC ou PR. Uma rodada sem essa seleção mantém o campo vazio, mesmo quando o pedido tem município. O relatório registra ambiente de execução por URL, plataforma e motor. Os eventos distinguem participante `script`, origem da ação e relógio controlado. A auditoria do kit confere o build local e o ambiente contra o domínio e preserva vazios legítimos.

O comando `--local-build --skip-build` calcula um identificador por SHA-256 do inventário ordenado de `public/`, compara os bytes via HTTP no loopback e repete a conferência ao final. Quando a comparação inicial coincide, o candidato pode identificar as novas ocorrências. O relatório só registra a identidade como verificada após concordância dos dois momentos e do inventário local. Uma diferença posterior permanece explícita, separada do estado funcional. A declaração publicada em `versao.js` é registrada independentemente. O HEAD da árvore local, a referência histórica solicitada e a identidade do conteúdo são evidências distintas. Mudanças no coletor são identificadas pelo inventário complementar de fontes no procedimento abaixo. A verificação se limita aos arquivos enumerados e a dois momentos da coleta.

O A11 agora conta cadastro profissional e comissões com centavos nos CSVs auditados da seleção e descreve o alcance dessa coleta. A a3b4 contém 9 cadastros profissionais e 21 comissões recebidas com valor. Nela, 498 linhas possuem `centavos` preenchido. Dessas, 27 guardam valores comerciais de proposta ou mediação. O recorte financeiro usado anteriormente contém as outras 471 linhas. As contagens são históricas.

O SIM-C08 descreve a prévia sem movimentação, o acordo de R$ 165, o sinal simulado de R$ 33 condicionado à validade da reserva e o saldo previsto de R$ 132. O roteiro legado `reg-negociacao-revisao-recusa` mantém a preparação de pedido sem sinal e os checks de reserva sem pagamento.

Na aplicação, a mudança passa por `app.js`, `cenarios.js`, `store.js`, `dialog.js`, `armazenamento.js` e `negocio/eventos.js`. No kit, foram ajustados `run.cjs`, `lib/{build,local-build,eventos,coverage,report,browser}.cjs` e os textos de `scenarios-personas.cjs` e `scenarios-regression.cjs`. Os testes preparados cobrem persistência de build e ambiente por ocorrência, CSV, cobertura derivada de A11 e hashes binários com nomes Unicode. A origem precisa dos CSVs e a associação ao candidato aguardam validação no kit.

## C · Foco, rolagem e imagens

A folha de sinal focava primeiro a ação Pix, abaixo do conteúdo, usando `preventScroll`. A abertura agora foca o botão de fechar, divulga o aviso pela descrição acessível e preserva o começo do conteúdo. O corpo mantém rolagem própria, margem para foco e espaço inferior para a área segura. Ao sair com Escape, o diálogo devolve o foco ao acionador disponível. O Flow já separava corpo rolável de rodapé e conserva o fluxo existente.

A sondagem de avatar cobria apenas a imagem pequena de cliente. Cada instância agora tem fallback local, inclusive o avatar ampliado, e a seleção de canal controla a fonte. O coletor aguarda carregamento e decodificação da imagem da superfície ativa, registra prontidão e uso de monograma, e preserva a captura como parcial se a prontidão falhar. A causa da imagem ausente na captura anterior continua indeterminada sem reproduzir a ocorrência. A solução cobre a prontidão na coleta e o fallback quando a própria aplicação recebe um arquivo inválido.

Arquivos desta frente incluem `public/css/styles.css`, `public/js/ui/{folhas,telas}.js`, `SeuZeValidacaoV2/lib/browser.cjs` e `tests/browser/navegacao.test.js`. Foram preparados casos de teclado em 360 × 640 claro e escuro e de falha do avatar com troca de canal. A seleção do kit complementa a revisão em 375 × 812 e desktop.

## D · Higiene, hashes e expectativas

`debug.log` era um resíduo de execução com mensagens de diagnóstico. A cópia binária conferida está em `test-results/v6-11/base-debug.log`, fora de `public/` e ignorada pelo Git. A versão rastreada foi retirada da árvore e `.gitignore` agora cobre novas ocorrências. A preparação já ignora dependências, traces e resultados nas pastas de saída existentes. As evidências históricas permanecem no local de origem.

O verificador usa caminhos relativos separados por `/`, codifica os segmentos Unicode para HTTP e calcula SHA-256 sobre bytes. O teste prepara um caminho Unicode e bytes que diferem em CRLF e LF. Mantive a regra existente de skip motivado quando o ambiente não permite symlink e a regra estática que distingue nome de campo de credencial literal. As correções V03, V08, V27 e V28 foram tratadas na V6-03 a V6-05. O comentário de linha de base em `exploratorio-v4.test.js` continua histórico. Nenhum caso de corpus, expectativa exploratória ou evidência bruta precisou ser alterado.

## E · Documentação e roteiro de validação

`README.md`, `SeuZeValidacaoV2/LEIA-ME.md` e `SeuZeValidacaoV2/VERIFICACAO-DO-PACOTE.md` distinguem o percurso vigente, a preparação local e a referência histórica V5. A referência final da publicação V6, a comparação contra ela e a bateria integral de homologação ficam para a V6-12. A inspeção humana e em aparelho físico continua necessária.

### 1. Preparar os logs e identificar as fontes

Execute em PowerShell, na raiz do repositório. Guarde imediatamente o código de saída de cada comando nativo. O inventário complementar inclui aplicativo, kit e testes versionados ou novos fora dos ignores, com hashes dos bytes em uso.

```powershell
Set-Location 'C:\Users\brper\OneDrive\Documentos\GitHub\SeuZePrototipo'
$env:TZ = 'America/Sao_Paulo'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $env:LOCALAPPDATA 'ms-playwright'
$v11PastaLogs = Join-Path (Resolve-Path .) ('test-results\v6-11-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force -Path $v11PastaLogs | Out-Null
Start-Transcript -Path (Join-Path $v11PastaLogs 'execucao-local.txt')

git rev-parse HEAD
$v11Saida = $LASTEXITCODE
Write-Host "Git HEAD, saída $v11Saida"
git status -sb
$v11Saida = $LASTEXITCODE
Write-Host "Git status, saída $v11Saida"
$v11Fontes = @(git -c core.quotePath=false ls-files --cached --others --exclude-standard -- public SeuZeValidacaoV2 tests)
$v11Saida = $LASTEXITCODE
if ($v11Saida -ne 0) { throw "Falha ao listar fontes, saída $v11Saida" }
$v11Fontes | Sort-Object -Unique | ForEach-Object {
  if (Test-Path -LiteralPath $_ -PathType Leaf) {
    '{0}  {1}' -f (Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash.ToLowerInvariant(), $_
  }
} | Set-Content -Encoding utf8 (Join-Path $v11PastaLogs 'fontes-sha256.txt')
```

### 2. Exercitar os testes dirigidos

Os testes de navegador iniciam seus próprios servidores quando precisam de HTTP. Os filtros abaixo correspondem a nomes dos arquivos existentes. O corpus e as expectativas exploratórias podem ser exercitados na suíte integral futura, pois esta etapa não alterou o interpretador nem o corpus.

```powershell
node --test .\tests\estaticos.test.js .\tests\eventos-v6-10.test.js .\tests\negocio.test.js
$v11Saida = $LASTEXITCODE
Write-Host "Domínio, eventos e estáticos, saída $v11Saida"
node --test --test-name-pattern='Refinamento|A02|V6-09' .\tests\percursos.test.js
$v11Saida = $LASTEXITCODE
Write-Host "Percursos de negociação e sinal, saída $v11Saida"
node --test --test-name-pattern='V6-11|Refinamento|A11' .\tests\browser\navegacao.test.js
$v11Saida = $LASTEXITCODE
Write-Host "Navegação dirigida, saída $v11Saida"
node --test .\tests\browser\metricas.test.js
$v11Saida = $LASTEXITCODE
Write-Host "Métricas no navegador, saída $v11Saida"
node .\SeuZeValidacaoV2\verify.cjs
$v11Saida = $LASTEXITCODE
Write-Host "Verificador do kit, saída $v11Saida"
```

### 3. Fazer o diagnóstico CSP e a seleção do kit

Na segunda janela, mantenha `public/` servido na raiz durante diagnóstico, kit e inspeção manual. Reutilize o servidor se ele já estiver entregando esta pasta e porta.

```powershell
Set-Location 'C:\Users\brper\OneDrive\Documentos\GitHub\SeuZePrototipo'
$v11Python = 'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-1169-0_26.1130.1169.0_x64__3k8sg7r9htsxt\dependencies\python\python.exe'
& $v11Python -m http.server 8186 --bind 127.0.0.1 --directory .\public
$v11Saida = $LASTEXITCODE
Write-Host "Servidor local, saída $v11Saida"
```

Volte à janela com o transcript. Compare os logs antes da primeira captura e durante a captura nas duas políticas. Resultado esperado para a hipótese: o aviso aparece durante a captura com a política anterior e fica ausente com a candidata. Registre também qualquer outro erro. A bateria dirigida executa sete roteiros por motor, com cadastro, recuperação, teclado, perfil e canais, pagamento, contestação e a negociação legada. O diagnóstico inicial já testa o WebKit isoladamente.

```powershell
node .\SeuZeValidacaoV2\diagnostico-csp.cjs http://127.0.0.1:8186/ (Join-Path $v11PastaLogs 'diagnostico-csp.json')
$v11Saida = $LASTEXITCODE
Write-Host "Diagnóstico CSP, saída $v11Saida"
node .\SeuZeValidacaoV2\run.cjs --url http://127.0.0.1:8186/ --scenario cadastro-profissional-completo,reg-acesso-bloqueio-recuperacao,reg-teclado-foco-formulario,persona-x01-daniela,persona-c08-julia,persona-o01-camila,reg-negociacao-revisao-recusa --browser all --headless --skip-build --local-build
$v11Saida = $LASTEXITCODE
Write-Host "Kit dirigido, saída $v11Saida"
```

O kit gera `SeuZeValidacaoV2/resultados/r-…/` e `r-….zip`. Código 0 indica aprovação dos roteiros, 1 indica falha ou bloqueio, e 2 indica parcial sem falha ou bloqueio. Leia a identidade do candidato em `publicacao.json` separadamente. A bateria integral fica reservada para a homologação. Se ela for executada, as duas suítes completas já incluem os subconjuntos correspondentes.

```powershell
node --test (Get-ChildItem .\tests -File -Filter '*.test.js').FullName
$v11Saida = $LASTEXITCODE
Write-Host "Suíte integral de domínio, saída $v11Saida"
node --test (Get-ChildItem .\tests\browser -File -Filter '*.test.js').FullName
$v11Saida = $LASTEXITCODE
Write-Host "Suíte integral de navegador, saída $v11Saida"
node .\SeuZeValidacaoV2\verify.cjs
$v11Saida = $LASTEXITCODE
Write-Host "Verificador do kit, saída $v11Saida"
node .\SeuZeValidacaoV2\run.cjs --url http://127.0.0.1:8186/ --suite completa --browser all --headless --skip-build --local-build
$v11Saida = $LASTEXITCODE
Write-Host "Kit integral local, saída $v11Saida"
```

### 4. Checklist manual e arquivos para devolver

- Em aparelho físico, confira os dois canais e avatares após troca e recarga. Abra perfis em claro e escuro e observe nome, imagem, alternativa e retorno à conversa.
- Em tela baixa, zoom nativo e teclado virtual, percorra o Flow e a folha de sinal. Confira que os rótulos e mensagens de erro identificam os campos, o foco aparece e as ações continuam alcançáveis. Use Tab, Shift+Tab e Escape no desktop e verifique retorno ao acionador. Confira a ordem de leitura com a tecnologia assistiva disponível.
- Refaça SIM-C08 e distinga prévia, aceite, sinal de R$ 33 e saldo de R$ 132. Confira no roteiro legado que o pedido preparado reserva sem sinal. Na folha, o aviso deve preceder as ações financeiras.
- Abra uma rodada de teste, selecione um recorte no painel e gere um evento. Recarregue, troque de perspectiva e exporte. Compare ambiente, participante, origem, relógio e os vínculos. Registre em `manual.md` os resultados, aparelho, navegador, tema, viewport e observações.

Use o nome do ZIP informado pelo kit. Registre seu SHA-256 e encerre o transcript. Inclua capturas manuais pertinentes, usando dados fictícios e conferindo a ausência de senhas e códigos visíveis.

```powershell
$v11Zip = Read-Host 'Cole o caminho do ZIP da rodada dirigida que o kit imprimiu'
Get-FileHash -LiteralPath $v11Zip -Algorithm SHA256 | Format-List Algorithm,Hash,Path |
  Out-File -Encoding utf8 (Join-Path $v11PastaLogs 'kit-zip-sha256.txt')
git diff --check
$v11Saida = $LASTEXITCODE
Write-Host "Git diff, saída $v11Saida"
Stop-Transcript
Compress-Archive -LiteralPath $v11PastaLogs -DestinationPath ($v11PastaLogs + '.zip')
```

Envie o ZIP da rodada e o ZIP complementar, que deve conter `execucao-local.txt`, `diagnostico-csp.json`, `fontes-sha256.txt`, `kit-zip-sha256.txt`, `manual.md` e as capturas manuais pertinentes. O ZIP do kit inclui `resultados.json`, `publicacao.json`, os comparativos `candidato-antes/publicacao.json` e `candidato-depois/publicacao.json`, `cobertura.json`, `inventario-sha256.txt`, CSVs, logs brutos e capturas por caso. Se o ZIP do kit exceder o limite de envio, priorize esses JSONs, o inventário e `resultado.json`, `logs.json`, `eventos.csv`, `capturas.json` e as imagens pertinentes dos casos afetados. Em caso de interrupção, preserve `checkpoint.json` e o transcript.

## Estado de entrega

As mudanças estão na árvore local de `main`. Na conferência final, `HEAD` e a referência local de `origin/main` apontavam para `b9d3ff6`. O índice estava vazio, com 28 arquivos rastreados modificados, um retirado e três novos. A identidade por conteúdo será gerada na execução dirigida. A revisão estática com `git diff --check` terminou sem apontamentos e a conferência incluiu os arquivos novos. Os testes e diagnósticos foram preparados e aguardam execução por Braian, assim como a verificação da hipótese CSP e a inspeção em aparelho. A matriz integral e a comparação com a publicação pertencem ao próximo marco.
