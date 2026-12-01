# Seu Zé V5: validação automatizada para o TCC, pacote 2

Este pacote executa **31 cenários no comando principal**: 21 roteiros orientados por perfis fictícios e 10 regressões técnicas. Ele usa Playwright 1.62.1 para operar o protótipo publicado em <https://zetech.pythonanywhere.com/> e reunir capturas, passos, eventos e resultados em **um ZIP por rodada**.

O pacote é externo ao protótipo. As ações de teste usam a interface, contextos de navegador isolados e dados fictícios. A publicação e os arquivos originais do projeto são preservados.

## Começar no VS Code do Windows

1. Extraia o ZIP para uma pasta própria, por exemplo `C:\SeuZeValidacaoV2`. Abra essa pasta no VS Code.
2. Abra **Terminal → Novo Terminal** e confirme que está na pasta deste `package.json`.
3. Execute os comandos abaixo, aguardando cada um terminar:

```powershell
npm.cmd install --no-fund --no-audit
npx.cmd playwright install chromium
npm.cmd test
```

O Chromium do Playwright 1.62.1 já foi identificado na instalação informada. O segundo comando verifica a disponibilidade da versão necessária e baixa arquivos somente se faltarem. `npm.cmd` e `npx.cmd` funcionam sem alterar a política de execução de scripts do PowerShell.

O pacote declara Node.js 20 ou superior. O Node 26.13.1 e o npm 12.2.3 informados atendem aos requisitos declarados; a execução desta versão do pacote no seu Windows ainda precisa ser feita.

Também é possível executar `01-instalar.cmd` e, depois, `02-testar.cmd`. Os dois usam a pasta em que foram extraídos.

Durante a rodada, deixe a janela de navegador trabalhar sem interação manual. Os contextos criados pelo Playwright usam armazenamento próprio para os testes. Ao terminar, o terminal informa o resultado e o caminho do ZIP.

## O que enviar de volta

Envie o ZIP gerado dentro de `resultados`. Seu nome acompanha a identificação da rodada, por exemplo:

```text
resultados/r-AAAAMMDDHHMMSSmmm-xxxx.zip
```

Para conferir antes, abra `relatorio.html` dentro da pasta da rodada. Se estiver olhando o ZIP, extraia seu conteúdo primeiro, para que os links para vídeos, imagens e outros arquivos funcionem.

O relatório permite revisar cada cenário com ficha do perfil fictício, preparação, passos, resultado esperado, observação, verificações, achados e evidências. O ZIP reúne:

| Arquivo ou evidência | Finalidade |
| --- | --- |
| `relatorio.html` | Revisão visual dos resultados e acesso às evidências |
| `resultados.json` e `resultados.csv` | Dados consolidados da execução |
| `cobertura.json` | Relação entre roteiros, requisitos e limites de cobertura |
| `publicacao.json` | Comparação dos arquivos públicos com a referência de código |
| `inventario-sha256.txt` | Conferência da integridade dos arquivos incluídos |
| PNGs por cenário | Capturas reais das etapas e dos estados finais ou de falha |
| `capturas.json` e `historico.txt` | Tela capturada, texto, campos, horário e identificação da imagem correspondente |
| `video.webm` e eventuais vídeos de outras abas | Registro opcional da navegação automática |
| `trace.zip` | Registro técnico opcional das ações e dos estados para diagnóstico |
| `eventos.csv` | Eventos exportados pela própria aplicação |
| `logs.json` e `resultado.json` | Console, falhas de rede e resultado detalhado do cenário |

Os arquivos por cenário são produzidos conforme o progresso e as condições da execução. Se o navegador não puder abrir, o relatório registra o bloqueio, sem imagens ou vídeo de uma sessão que não aconteceu. Falhas na coleta também ficam registradas.

Se o ZIP não couber no chat, envie primeiro `resultados.json`, `publicacao.json` e as capturas dos casos com problema. Os comandos abaixo permitem repetir um caso isolado para gerar uma rodada menor.

## O que mudou na coleta

As capturas acompanham a superfície que está aberta: formulário, folha de pagamento, confirmação, perfil, Operação ou conversa. O histórico identifica essa superfície e distingue o texto visível no quadro do texto completo do contêiner, que pode incluir conteúdo fora da área mostrada.

Formulários e telas longas recebem capturas complementares por rolagem da própria interface, com retorno à posição anterior. Cada PNG tem rótulo, caminho, horário real do computador e identificação do ponto da rolagem. Uma dificuldade para completar ou restaurar a rolagem é registrada como limitação da coleta.

As capturas de tela ocultam senhas preenchidas e códigos de recuperação. A transcrição também oculta esses valores. Para diagnosticar uma execução exclusivamente com credenciais fictícias, a opção `--gravacao-tecnica` inclui vídeo e trace brutos no ZIP. Esses arquivos podem conter os valores digitados e o código exibido.

Os passos registram o esperado, o observado, o estado e os arquivos associados. Um passo exploratório que apenas registra uma resposta pode ficar parcial, mesmo sem erro técnico. Sua evidência precisa ser lida em relação à expectativa registrada.

## Baterias disponíveis

| Bateria | Comando | Cenários por navegador, sem `--matrix` |
| --- | --- | ---: |
| TCC, padrão | `npm.cmd test` | 31: 21 por perfis e 10 regressões |
| Perfis fictícios | `npm.cmd run test:personas` | 21 |
| Regressões técnicas | `npm.cmd run test:regressao` | 10 |
| Base da primeira versão | `npm.cmd run test:base` | 9 |
| Todas as baterias | `node run.cjs --suite completa` | 40 |

Os 21 perfis são identificados por `SIM-`, com tarefas e atributos construídos para o ensaio. Eles não correspondem a 21 participantes recrutados. A bateria inclui contratação, correção de mensagens, cidades e horários, cadastro profissional, descoberta e cancelamento do Pro, agenda, recusa, contestação e atuação da Operação.

As regressões incluem validação e retomada de cadastro, erros de senha e recuperação de acesso, negociação, cancelamento, conflito de vaga, expiração de proposta, pagamento em duas abas, falhas do provedor simulado, estorno, reabertura de suporte e navegação por teclado.

Na execução padrão, os roteiros por perfis alternam quatro tamanhos de janela: **360 × 640, 375 × 812, 412 × 915 e 1280 × 860**. Também alternam os modos de tema **claro, escuro e automático**. O automático é exercitado com preferência escura no navegador. As regressões usam 375 × 812 e tema claro, salvo quando uma opção do comando determina outro arranjo.

Essa distribuição é uma amostra de interfaces. Ela não executa cada roteiro em todas as combinações de tamanho e tema.

## Feedbacks e hipóteses preservados

| Referência | Origem | Uso no pacote |
| --- | --- | --- |
| M01 | Hipótese de negócio, sem atribuição a uma pessoa | Sondar a comunicação sobre garantia financeira na reserva; avaliar separadamente o risco de pagamento por fora |
| M02 | Tafarel | Clareza dos canais e do acesso à demonstração |
| M03 | Braian | Em qual tela ou ação o cadastro deixa de avançar |
| M04 | Reberson | Explorar a assinatura Pro por diferentes entradas e condições de conta |

Essas referências orientam os roteiros. Uma execução automatizada não reproduz por completo o contexto de uma tentativa humana anterior. Um cenário com profissional já habilitado também não demonstra que uma pessoa conseguiu completar o cadastro e chegar sozinha àquela condição.

M01 continua sendo hipótese. O pacote não implementa sinal, pré-autorização, taxa de reserva ou garantia real de pagamento. A possibilidade de contratação por fora da plataforma exige análise de negócio e avaliação com pessoas.

## Como interpretar os resultados

| Estado funcional | Interpretação |
| --- | --- |
| **Passou nas verificações** | As condições técnicas verificadas pelo roteiro foram atendidas nessa execução |
| **Parcial** | Há achado, exploração sem conclusão suficiente ou limitação de coleta que precisa de análise |
| **Falhou** | O aplicativo carregou, mas uma ação ou condição esperada do roteiro falhou |
| **Bloqueado** | O cenário não conseguiu começar, por exemplo porque o navegador estava indisponível ou o aplicativo não carregou |

Uma falha precisa ser confrontada com a captura, o trace, os logs e a versão publicada para separar comportamento do aplicativo, diferença de publicação e erro do roteiro. Um resultado funcional aprovado não certifica compreensão, satisfação, acessibilidade integral ou facilidade de uso.

No terminal, o código de saída é `0` quando todos os cenários passaram, `1` quando há falha ou bloqueio e `2` quando há resultados parciais, sem falha ou bloqueio. Confira o caminho do relatório mesmo quando o código for diferente de zero.

### Identificação da publicação é uma conferência separada

Antes dos cenários, o pacote compara por SHA-256 os **66 arquivos públicos** da referência `cbb59deae90bee144e530270eaa9f1b21b4a7894`, usando apenas requisições GET. A comparação tem limite próprio de 60 segundos e registra, por arquivo, a resposta e os hashes disponíveis em `publicacao.json`.

| Estado da publicação | Interpretação |
| --- | --- |
| `matched` | Todos os arquivos comparados correspondem à referência declarada |
| `partial` | A comparação está incompleta, foi dispensada ou a referência solicitada difere do manifesto do pacote |
| `mismatch` | Foi encontrado conteúdo diferente da referência em pelo menos um arquivo comparável |

Em `js/versao.js`, são aceitas as duas formas documentadas: o marcador `$Format:%h$` do arquivo no repositório e sua substituição por `cbb59de` no arquivo exportado pelo Git. A declaração recebida é lida como texto.

O indicador visual `local` sozinho não informa se a publicação está desatualizada. Ele também não torna todos os cenários parciais. A identificação por conteúdo e o resultado funcional aparecem separadamente. Essa comparação cobre os arquivos públicos da referência, sem certificar o backend, a configuração ou os demais arquivos do servidor.

## Repetições e diagnóstico

Conferir o próprio pacote, sem executar a aplicação no navegador:

```powershell
npm.cmd run check
```

Esse comando executa `verify.cjs`: sintaxe, catálogo de 21 perfis e 40 cenários, além dos 22 testes locais de relatório e comparação de publicação.

Listar os IDs disponíveis e repetir apenas um cenário:

```powershell
node run.cjs --list
node run.cjs --scenario persona-c01-bruno
```

Executar a bateria TCC em desktop ou repetir cada cenário nos quatro tamanhos:

```powershell
npm.cmd run test:desktop
npm.cmd run test:matrix
```

A matriz repete os 31 cenários em quatro tamanhos, totalizando 124 execuções por navegador. Ela preserva o tema atribuído ao roteiro; não multiplica automaticamente por todos os temas. Para escolher um tema, use `--theme light`, `--theme dark` ou `--theme auto`.

Rodar o caso de recuperação de acesso no Firefox:

```powershell
npx.cmd playwright install firefox
node run.cjs --browser firefox --scenario reg-acesso-bloqueio-recuperacao
```

Esse caso existe na versão 2. Sua presença no catálogo não confirma que a recuperação já passou no Firefox. Para executar os 31 cenários nesse navegador, use `npm.cmd run test:firefox`.

Outras opções:

```powershell
node run.cjs --help
node run.cjs --suite regressao --headless
npx.cmd playwright show-trace "CAMINHO_DO_CENARIO\trace.zip"
```

O limite padrão é de **240 segundos por cenário**. Ao atingir esse limite, o executor fecha as páginas do cenário, aguarda as ações pendentes e tenta preservar as evidências já produzidas. Esse limite não é uma estimativa de duração da rodada.

`--browser all` amplia a execução para Chromium, Firefox e WebKit, desde que esses motores estejam instalados. WebKit no computador não equivale a Safari em iPhone físico. `--skip-build` dispensa a comparação da publicação e registra essa limitação; mantenha a comparação na rodada principal para preservar a rastreabilidade.

## Evidência anterior e o que ainda falta executar

A [rodada original enviada no chat](https://chatgpt.com/library?file_id=libfile_8bd11efccad8819182b3e062dca6437c&account_id=6ceb016a-66fd-4e28-bb03-bc96fc9ea17a), arquivo `rodada-2026-11-30T23-37-06-400Z-d1fa86.zip`, contém **9 cenários, 58 verificações aprovadas e 53 capturas reais**. Os nove resultados de cenário foram classificados como parciais na versão anterior. Essas contagens pertencem àquela rodada, não à bateria nova.

A versão 2 passou pelas verificações locais descritas em `VERIFICACAO-DO-PACOTE.md`. Seus 31 cenários ainda precisam ser executados no Windows, contra a publicação, para produzir os novos resultados. O pacote não inclui imagens ou aprovações antecipadas dessa execução.

O [documento de análise e ajustes no Drive](https://docs.google.com/document/d/13fZ3Jy09YXQkSkHTZ-soZu4zCfKHxHHy-6n1GtGEjwA/edit) reúne o registro complementar do trabalho. Os arquivos de análise e planejamento que acompanham este pacote ajudam a revisar as evidências, mas não substituem o ZIP gerado pela próxima rodada.

## Limites para o TCC

As execuções usam **dados fictícios e identificação `script`**. Cada cenário informa sua preparação. Eventos de origem `seed` representam dados preparados, e não ações realizadas do início ao fim naquela sessão. Pagamentos, repasses, aprovação profissional e Pro são simulações do protótipo.

O relógio do navegador é controlado, com referência `2026-12-02T10:00` no fuso de São Paulo, para reproduzir agendas. Os campos de horário e duração exportados pela aplicação também são afetados por esse controle, inclusive `horaReal`. Use os horários reais do relatório para a execução técnica; nenhum desses tempos mede desempenho de uma pessoa.

Um CSV apenas com cabeçalho não comprova falha de exportação: algumas ações não geram eventos no aplicativo. Capturas, estado observado e trace complementam a análise. As verificações financeiras consultam os registros do simulador, sem tratar valores demonstrativos como dinheiro movimentado.

Continuam pendentes de métodos próprios: avaliação humana da clareza e do esforço, aparelhos físicos, microfone e transcrição reais, geolocalização física, teclado virtual, zoom nativo, TalkBack e VoiceOver. A comparação automática de imagens com uma referência visual aprovada também não faz parte deste pacote.

As associações a A01–A14 indicam quais roteiros se relacionam a cada requisito. A aprovação de um cenário não encerra, por si só, todas as condições de um requisito acadêmico.

## Referência de implementação

Seletores, fluxos e estados foram confrontados com o repositório `braianperuzzo/SeuZePrototipo`, no commit `cbb59deae90bee144e530270eaa9f1b21b4a7894`:

- [Testes de navegação da referência](https://github.com/braianperuzzo/SeuZePrototipo/blob/cbb59deae90bee144e530270eaa9f1b21b4a7894/tests/browser/navegacao.test.js).
- [Motor de conversa](https://github.com/braianperuzzo/SeuZePrototipo/blob/cbb59deae90bee144e530270eaa9f1b21b4a7894/public/js/dialog.js).
- [Controles da demonstração](https://github.com/braianperuzzo/SeuZePrototipo/blob/cbb59deae90bee144e530270eaa9f1b21b4a7894/public/js/ui/demo.js).
- [Registro de eventos](https://github.com/braianperuzzo/SeuZePrototipo/blob/cbb59deae90bee144e530270eaa9f1b21b4a7894/public/js/negocio/eventos.js).

O resultado da publicação atual será o observado e registrado quando esta versão for executada no seu Windows.

O schema CSV 2 acrescenta versão, agente, relógio, referências pseudonimizadas e perdas. A matriz expectativas-eventos.json define os fatos mínimos dos 40 roteiros. O kit reconcilia o arquivo baixado com o estado do simulador ao encerrar cada caso e registra diferenças no campo eventos do JSON. O cenário do kit é identificado pelo caso do relatório, e scenarioId no CSV identifica o cenário preparado no aplicativo.
