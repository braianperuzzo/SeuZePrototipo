# Seu Zé V5: testes automáticos e evidências

Este pacote executa nove roteiros no protótipo publicado em <https://zetech.pythonanywhere.com/>, com Playwright. Salva capturas, vídeos, histórico das conversas, eventos e um relatório com os resultados. Os arquivos do protótipo não são modificados.

## Começar pelo terminal do VS Code no Windows

1. Extraia este ZIP para uma pasta própria, por exemplo `SeuZeValidacao`, ao lado da pasta `SeuZePrototipo`. Não copie os arquivos sobre o projeto original.
2. Abra essa pasta no VS Code e abra **Terminal → Novo Terminal**. Confirme que o terminal está na pasta que contém este `package.json`.
3. Execute:

```powershell
npm.cmd install --no-fund --no-audit
npx.cmd playwright install chromium
npm.cmd test
```

Se o Chromium já foi instalado com Playwright 1.62.1, o segundo comando apenas confere a instalação. Não é preciso reinstalar Node ou mudar a política de execução do PowerShell. `npm.cmd` e `npx.cmd` evitam o bloqueio dos arquivos `.ps1`.

O Node deve ter versão 20 ou superior. A versão 26.13.1 informada pelo usuário atende ao requisito de versão deste pacote. A compatibilidade efetiva será confirmada pela execução. Se o comando `node --version` não existir, instale o Node da fonte oficial: <https://nodejs.org/>.

Alternativa sem digitar: execute `01-instalar.cmd` e, depois de concluído, `02-testar.cmd`. Ambos usam a pasta onde estão os próprios arquivos.

Durante a execução, uma janela de navegador será aberta e controlada pelo roteiro. Deixe essa janela trabalhar. O navegador usa contextos isolados, sem importar contas, cookies, senhas ou histórico do navegador pessoal.

## O que enviar de volta

Ao terminar, o terminal informa o caminho de um arquivo como:

```text
resultados/rodada-AAAA-MM-DD...zip
```

Envie esse ZIP no chat. Para olhar primeiro, abra `relatorio.html` na pasta da rodada. O HTML funciona com os arquivos ao seu lado; extraia o ZIP antes de abri-lo.

Cada cenário inclui, quando a execução consegue produzi-los:

- Capturas PNG de etapas relevantes e do estado final ou da falha.
- Vídeo WebM da navegação.
- `historico.txt`, porque uma captura de página não inclui toda a rolagem interna da conversa.
- `eventos.csv`, exportado pelo próprio protótipo.
- `trace.zip`, registro técnico que permite investigar ações e estados.
- Logs de erros JavaScript, console e rede.
- Identificação do cenário, perfil fictício, navegador, viewport, versão observada e horário real da execução.

O conjunto traz ainda `resultados.json`, `resultados.csv` e um inventário SHA-256 dos arquivos. Uma falha na coleta de uma evidência é registrada, não convertida em aprovação.

Se o ZIP ficar grande demais para anexar, envie primeiro `resultados.json` e as capturas dos cenários com falha. Também é possível executar um caso por vez, conforme a seção de comandos abaixo.

## Cenários e feedbacks considerados

| ID | O que verifica | Origem ou finalidade |
| --- | --- | --- |
| `cadastro-descoberta-sem-cidade` | Resposta ao pedido de cadastro profissional partindo da conversa inicial do cliente | Dificuldade relatada pelo Tafarel |
| `cadastro-descoberta-com-cidade` | Atalho com cidade no modo moderado, mudança para Carlos e número fictício mostrado no formulário | Confusão entre identificação do cliente e do profissional |
| `cadastro-descoberta-individual` | O mesmo pedido no modo individual | Comparação do caminho oferecido pela demonstração |
| `cadastro-profissional-completo` | Formulário de Carlos, envio para análise e, separadamente, aprovação simulada | Dificuldade para concluir cadastro |
| `pro-perspectiva-cliente` | Orientação ao procurar o Pro na conversa de cliente | Diagnóstico do relato de Reberson Gomes |
| `pro-sem-cadastro-profissional` | Orientação e acesso ao formulário quando Carlos ainda não tem conta | Separar ausência de conta de falha no pagamento |
| `pro-profissional-habilitado` | Adesão de Lia, pagamento simulado de R$ 39,90, ativação e persistência após recarregar | Verificar o Pro em uma conta habilitada |
| `jornada-bruno-lia` | Pedido, cadastro cliente, aceite, reserva, fechamento, pagamento de R$ 190, comissão de R$ 28,50, repasse de R$ 161,50 e avaliação | Jornada integral do protótipo |
| `contestacao-valor-operacao` | Contestação, protocolo, análise, decisão e comunicação às duas partes | Fluxo de suporte e Operação |

Os relatos humanos orientam o que o roteiro tenta reproduzir. Eles não são evidência de que uma nova execução já ocorreu. A hipótese de que o modo ou perfil explique o problema continua sendo hipótese até confrontarmos o resultado com as condições da tentativa original.

A descoberta do cadastro é independente da conclusão do formulário. O Pro também é testado em três condições diferentes. Um cenário que começa com Lia habilitada não comprova que uma pessoa conseguiu chegar a esse estado por conta própria.

## Como interpretar os estados

- **Aprovado / passou nas verificações:** as condições técnicas expressas no cenário foram atendidas.
- **Parcial:** o roteiro encontrou um ponto que requer análise, como falta de atalho direto, versão não identificada, erro de recurso na rede ou coleta incompleta. Não equivale a aprovação de usabilidade.
- **Falhou:** o protótipo abriu, mas uma condição esperada ou ação do cenário falhou. O resultado ainda precisa ser analisado para separar problema do app, diferença de versão e problema do roteiro.
- **Bloqueado:** não foi possível iniciar o cenário, por exemplo por navegador indisponível ou site que não carregou.

Os diagnósticos de acesso ao cadastro e de Pro no lado cliente podem produzir resultados parciais no comportamento atual. Isso preserva o problema para análise, sem fingir que uma informação na conversa resolve a dificuldade relatada.

No terminal, os códigos de saída são `0` para todos aprovados, `1` quando há falha/bloqueio e `2` quando há apenas resultados parciais além dos aprovados. Um código diferente de zero não significa que o relatório foi perdido: confira o caminho impresso ao final.

## Repetições e diagnóstico

Lista de cenários:

```powershell
node run.cjs --list
```

Somente os dois fluxos funcionais principais:

```powershell
node run.cjs --scenario cadastro-profissional-completo,pro-profissional-habilitado
```

Tela desktop:

```powershell
npm.cmd run test:desktop
```

Repetir todos os roteiros em tela estreita e desktop:

```powershell
npm.cmd run test:matrix
```

Firefox:

```powershell
npx.cmd playwright install firefox
npm.cmd run test:firefox
```

Todos os três motores, somente quando essa ampliação for necessária:

```powershell
npx.cmd playwright install chromium firefox webkit
node run.cjs --browser all
```

WebKit é o motor usado neste teste de computador. Não é uma execução em um iPhone físico nem equivale à homologação do Safari no aparelho.

Inspecionar um trace, com o caminho real mostrado em `resultados`:

```powershell
npx.cmd playwright show-trace "CAMINHO_DO_CENARIO\trace.zip"
```

Outras opções ficam em `node run.cjs --help`. Por padrão, há limite de 180 segundos para cada cenário; falhas comuns são detectadas antes desse limite. Em um timeout, a página é fechada para cancelar ações pendentes, preservando as capturas anteriores, o vídeo e, quando possível, o trace.

## Limites da evidência

Toda esta execução é **automação com dados fictícios**. O script seleciona `Roteiro` nos controles da demonstração antes dos passos e confere o valor `script`. Não representa entrevista, teste moderado com participante humano, receita, pagamento ou serviço real.

O relógio do navegador e o parâmetro `relogio=2026-12-02T10:00` são controlados, no fuso de São Paulo, para tornar a agenda reproduzível. Os eventos exportados pelo app também são afetados por esse relógio, inclusive campos chamados `horaReal` ou duração. Não os use para calcular tempo humano de tarefa. O relatório, os logs e o índice de capturas usam o relógio real do computador executor.

O pacote verifica uma jornada integral de Bruno com Lia. A contestação começa em um estado preparado após o serviço; ela não é uma segunda jornada integral. Uma eventual repetição em outro viewport continua sendo execução técnica, não um novo participante.

Continuam fora deste pacote: avaliação humana da clareza das telas, teste em aparelhos físicos, permissões reais de microfone, transcrição real em PT-BR, geolocalização física, teclado virtual, zoom nativo, TalkBack e VoiceOver. A rodada Firefox destes nove casos também não substitui a suíte específica de recuperação de acesso que constava pendente no histórico do projeto.

A preocupação com pagamento direto ao profissional, por fora da plataforma, continua como hipótese e risco de negócio. Não pode ser validada por um teste técnico de um pagamento simulado.

As imagens são capturas reais da execução do roteiro. Não há imagens de resultado incluídas antecipadamente neste pacote, nem comparação automática com uma referência visual aprovada.

## Origem do roteiro

Seletores, condições e fluxos foram consultados no repositório `braianperuzzo/SeuZePrototipo`, commit `cbb59deae90bee144e530270eaa9f1b21b4a7894`:

- <https://github.com/braianperuzzo/SeuZePrototipo/blob/cbb59deae90bee144e530270eaa9f1b21b4a7894/tests/browser/navegacao.test.js>
- <https://github.com/braianperuzzo/SeuZePrototipo/blob/cbb59deae90bee144e530270eaa9f1b21b4a7894/public/js/dialog.js>
- <https://github.com/braianperuzzo/SeuZePrototipo/blob/cbb59deae90bee144e530270eaa9f1b21b4a7894/public/js/ui/demo.js>
- <https://github.com/braianperuzzo/SeuZePrototipo/blob/cbb59deae90bee144e530270eaa9f1b21b4a7894/public/js/negocio/eventos.js>

O pacote registra a versão que o site efetivamente informa. Versão `local` significa que a interface não permitiu confirmar o commit; isso não prova, por si só, que a publicação esteja desatualizada.

Documentação técnica:

- Playwright, capturas: <https://playwright.dev/docs/screenshots>
- Playwright, vídeos: <https://playwright.dev/docs/videos>
- Playwright, contextos de navegador: <https://playwright.dev/docs/api/class-browsercontext>
- Playwright, traces: <https://playwright.dev/docs/trace-viewer>
- Microsoft, precedência de comandos PowerShell: <https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_command_precedence>

O arquivo `VERIFICACAO-DO-PACOTE.md` registra o que foi efetivamente verificado antes da entrega. Os resultados da sua publicação e do seu Windows serão os produzidos quando você executar o pacote.
