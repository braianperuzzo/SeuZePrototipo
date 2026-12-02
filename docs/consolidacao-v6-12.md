# Seu Zé · V6-12 · candidato para homologação final

## D12b · Revisão documental

Em 2 de dezembro de 2026, a `main`, HEAD e `origin/main` local estavam em `1684b3692f018f3d7f90829626183edafad6850c`. A consulta autenticada confirmou a mesma ponta no GitHub. Índice e árvore estavam limpos, sem arquivos novos visíveis ao Git. Entre os ignorados estavam os diretórios de dependências, resultados e worktrees locais. A inspeção da árvore principal e dos diretórios superiores aplicáveis não encontrou `AGENTS.md`. O diff do aceite da V6-11 até esse HEAD tem 28 arquivos, 1.308 inserções e 60 exclusões. Consulte também o [diff acumulado nos objetos Git](https://github.com/braianperuzzo/SeuZePrototipo/compare/b8f6abf15b776355fbf6c9bca41ee499822def4d...1684b3692f018f3d7f90829626183edafad6850c).

O estado já incluía o manifesto pós-TM01 e as atualizações do guia e da consolidação no commit `1684b36`. A preparação foi integrada em `49810fb` e `f754777`. O commit `1454d91`, ancestral do HEAD, contém oito arquivos públicos e as três regressões TM01 em dois arquivos de teste. A árvore pública do HEAD é a mesma desse commit. A revisão documental usa esse checkpoint público e conserva o marcador `export-subst`, LF, o manifesto V6 e o [manifesto histórico V5](../SeuZeValidacaoV2/reference-build.json), nome usado neste repositório.

| Área revisada | Resultado |
| --- | --- |
| Aplicação pública, testes e fixtures | Conferência da organização, dependências de entrada, comentários de domínio e diff TM01. Preservados os comentários sobre centavos, idempotência, reconciliação, projeção de campos, transações e migração do IndexedDB. Sem mudança de bytes públicos, suítes ou fixtures. |
| Kit V2, kit histórico e evidências | Conferência da coleta, do catálogo, da comparação e dos artefatos. O guia ativo identifica a rodada histórica pelo nome do ZIP e aponta para a análise e o plano do pacote. Identificadores de links internos deixaram de constar nesse guia. Os registros históricos conservam seus resultados e referências de origem. |
| Ferramentas e raiz | Condensado o comentário de geração do avatar e corrigida a descrição do recorte central. Mantidos comandos, execução e dependências. O retrato original do avatar é insumo do gerador. Os dois retratos de origem e os assets públicos foram mantidos, inclusive arquivos usados por cabeçalhos, perfis e variantes. |
| Documentação | O README agora descreve arquitetura, limitações, atribuições, execução e o índice das versões. A consolidação registra atribuição e reteste TM01, o congelamento e a rodada complementar de vídeo. Os documentos históricos, inclusive comandos específicos dos ambientes de origem, permanecem como referência da época. Nenhum arquivo removido. |
| Histórico e GitHub | Contextualização dos commits e proposta de metadados e de PRs, preparada em leitura. [Auditoria de histórico e GitHub](auditoria-historico-github.md). |

### Limites e pendências da revisão estática

- O roteiro automatizado guarda os comparativos HTTP locais anterior e posterior e valida o resultado consolidado no ZIP. Para o aceite, confirme `matched` nos dois JSONs de fase e compare o `verifiedCandidateId` do consolidado com o manifesto. Revise também `codigos.json` e os resultados funcionais.
- O encerramento preserva o erro original da coleta e registra a causa em `evidencia-insuficiente.txt`. Se faltar o inventário inicial ou algum de seus arquivos, o roteiro pula a comparação de fontes. O ZIP complementar reúne os logs disponíveis. Se a compactação falhar, o terminal informa a pasta que conserva os arquivos.
- O catálogo de 40 casos já tem regressões gerais de contestação. Os três casos específicos de TM01 estão nas suítes de domínio e diálogo. A experiência da interação e a recuperação de uma sessão pré-correção permanecem itens de reteste manual.
- A conferência dos links relativos encontrou os destinos locais de Markdown e HTML. Links históricos para ZIPs, capturas e logs em diretórios ignorados dependem do acervo local e podem ficar indisponíveis em outro checkout. A licença geral segue sem declaração na raiz. A fonte Inter e os dados do IBGE mantêm seus avisos.
- A triagem textual de padrões comuns de segredo apontou uma fixture deliberada do teste estático. A revisão cobriu arquivos rastreados do checkout atual e não certifica a ausência de segredos em binários, dependências, resultados ignorados ou commits antigos.

## Ponto de partida

Em 1º de dezembro de 2026, antes da primeira edição, a branch `main`, HEAD e a referência **local** de `origin/main` apontavam para `b8f6abf15b776355fbf6c9bca41ee499822def4d`. Índice, arquivos rastreados e relação de arquivos novos estavam limpos. O diff desde o commit aceito estava vazio. A subárvore Git de `public/` era `7035ec4e67803e23c661f542ace9e523b474c30c`. A inspeção usou o histórico local, sem fetch. Nenhuma instrução AGENTS.md foi encontrada no projeto.

O histórico passa pela corretiva de experiência `b9d3ff6c646cbaccf9cd694d3680635c872465f2`, pela implementação V6-11 `8ee93ca50b4c94e50bfe7ac6a3a8b03b5bebfa27` e pelo commit aceito acima. O diff da corretiva até a V6-11 abrange a UI, CSP, persistência do build por ocorrência e finalização do kit. As decisões e os resultados de cada etapa permanecem nos registros originais. [V6-09](consolidacao-v6-09.md) · [V6-10](consolidacao-v6-10.md) · [Corretiva](consolidacao-v6-refinamento-experiencia.md) · [V6-11](consolidacao-v6-11.md).

## Resultado da revisão

A V6-12 prepara a entrega acadêmica da aplicação estática existente. O registro do projeto atribui a Reberson o relato do bloqueio no acerto pós-serviço, por indicação do responsável. Braian encaminhou as evidências do cenário observado no PythonAnywhere e realizará o reteste. O candidato local inclui a correção abaixo. A comparação HTTP posterior identifica os bytes servidos no momento da coleta.

### TM01 · Saldo após mudança da composição de Bruno e Elias

Bruno tinha um sinal confirmado de R$ 34. Elias declarou R$ 200 de mão de obra e R$ 60 de materiais. Ao tocar em **Está certo**, Bruno recebeu o impedimento financeiro e Elias recebeu uma confirmação de aprovação. Bruno ficou sem ação para prosseguir. Na V6-11, `aprovarFechamento()` admitia o aceite comercial com rubricas fora do acordo, enquanto `retomar()` reapresentava apenas o aviso. A cobrança continuava impedida pela comparação com a composição original.

No candidato revisto, **Está certo** confirma a realização e conserva o sinal. Quando há diferença fora das condições acordadas, **Solicitar revisão** abre o fluxo de contestação. Elias pode **Corrigir valor** ou **Justificar valor**. Bruno vê o combinado, as rubricas, o total, o sinal e o saldo antes de **Aceitar condições**. O aceite fica na revisão vigente, com a conta do cliente e a data. A revisão identifica quem a propôs. Uma proposta da Operação exige também o aceite de Elias. A reserva e o acordo original conservam seus valores.

| Ponto de conferência local | Resultado esperado |
|---|---|
| Recarregar depois de **Está certo**, inclusive com um fechamento salvo pela V6-11 | Bruno pode solicitar revisão. Elias vê que a cobrança aguarda regularização. A Operação mostra o sinal e a pendência. |
| Elias justifica os R$ 260 e Bruno aceita a revisão vigente | O sinal de R$ 34 mantém seu recibo. Há uma obrigação de saldo de **R$ 226**. A comissão é **R$ 30** sobre a mão de obra. Os R$ 60 de materiais integram o repasse. |
| Confirmar o pagamento, liquidar e recarregar | Uma quitação, um repasse total de **R$ 230** após a liquidação e avaliação disponível para Bruno. Conferir a mesma revisão na Operação e o valor na conversa de Elias. |
| Bruno escolhe **Continuo sem concordar** | O protocolo passa à Operação. Recusar também a proposta mediada conserva o sinal, a pausa da cobrança e a possibilidade de nova revisão. A equipe pode orientar as partes. |

Três regressões foram preparadas. Em `tests/dialog.test.js`, os dois percursos usam Bruno e Elias e passam pela projeção e restauração da sessão. Conferem aceite, recusa, mediação, protocolo, sinais exibidos às partes e contagem de conclusões, obrigações e lançamentos. Em `tests/negocio.test.js`, a regressão exercita o bloqueio de cobrança direta, o aceite genérico, a conta incorreta, a revisão substituída e a proposta mediada. **Execução pendente de Braian.** Para a rodada dirigida, a partir da raiz:

```powershell
node --test --test-name-pattern='V6-12: (Bruno aceita|recusa da composição|só o aceite)' tests/dialog.test.js tests/negocio.test.js
```

**Corretiva posterior.** Os rótulos do percurso do cliente mudaram depois desta correção: **Confirmar realização** no fechamento fora do acordo e **Solicitar revisão** abrindo o formulário. [Corretiva da revisão do valor](consolidacao-v6-12-revisao-valor.md).

### Evidência histórica disponível

| Rodada aceita | Alcance e resultado registrado | Limite para o fechamento |
|---|---|---|
| `r-20261202003242972-a3b4` · corretiva | 120 jornadas, 80 aprovadas, 40 parciais, zero falhas ou bloqueios. Houve 1.233 verificações aprovadas, 1.230 eventos, 15 CSVs legitimamente vazios e 368 ocorrências CSP no WebKit. | As parciais pertencem à versão anterior à correção CSP. |
| `r-20261202012838368-3980` · V6-11, DEC39/F45 | Domínio/estáticos 41/41, percursos 18/18, navegação 5/5, métricas 4/4, verificador 32 aprovados e um skip de symlink no Windows. Sete jornadas por motor, 21/21 ao todo, 309/309 verificações, 240 eventos e 231 capturas. Pacote aceito com 344 arquivos inventariados e identidade local final `matched`. | Seleção dirigida. O skip expressa uma limitação do ambiente. |
| A/B do WebKit já coletado | Leitura de `test-results/v6-11-20261201-222723/diagnostico-csp.json` e do transcript anterior. WebKit 26.5, Playwright 1.62.1. Na captura com a política anterior houve uma mensagem de console e uma violação `style-src-elem` para recurso inline. Com a política candidata, a lista de logs está vazia. | O JSON caracteriza aquele experimento. O procedimento o inclui como histórico com SHA-256 e reserva nova coleta para falta de evidência ou necessidade dirigida. |
| V6-12 | Revisão estática, geração do manifesto por leitura de objetos Git e conferência de diffs. | Suítes, matriz, aparelhos, identidade HTTP e decisão de aceite pendentes de Braian. |

### Achados e decisões

| Classificação | Evidência | Tratamento na V6-12 |
|---|---|---|
| Rastreabilidade | O kit apontava para o manifesto V5 e o título do HTML ainda identificava V5. O texto de versão visível pode ser `local` mesmo com bytes conhecidos. | Referência V6 independente, padrão atualizado, comparação isolada reutilizando `lib/build.cjs`, título neutro e indicação da origem da identidade no relatório. O manifesto V5 continua disponível. |
| Integridade do candidato | Com `core.autocrlf=true`, 31 textos públicos tinham CRLF no disco e LF nos blobs. | Fixado LF para textos públicos e para o manifesto V6. A preparação inicial preservou o conteúdo da V6-11. A mudança funcional posterior tem commit e inventário próprios. |
| Integridade da publicação | O script exportava a ponta de `origin/main`. Mesmo uma mudança posterior só em documentação alteraria o valor gravado por `export-subst`. | O modo opcional fixa o commit da referência, exige ancestralidade e a mesma árvore pública na referência remota obtida pelo script. Recusa divergência antes da troca. |
| Relevância para a demonstração | Instruções vigentes ainda pediam validação dirigida da V6-11. O ZIP anterior precisou de conferência adicional por causa de um caminho digitado. | Guia de acesso atualizado, comandos em duas janelas, ID da rodada obtido do próprio log, conferência de inventário e encerramento com transcript e ZIP complementar. |
| Refinamento de cobertura | O teste M08 exercitava feriado com adicional, bloqueio semanal, domingo indisponível e ocupação. Faltava uma asserção integrada de feriado normal suprimindo o adicional semanal, feriado bloqueado e domingo com adicional próprio. | Um teste de geração de vagas em `tests/agenda.test.js`. Os casos continuam fora do contador de 120 jornadas. |
| Segurança e privacidade | A CSP autoriza a folha do próprio site e o hash específico de `body {}`. Os recursos de mídia aceitos e a conexão de rede estão restritos. Campos sensíveis têm máscara no kit. | Mantidas a política, a projeção por campos permitidos e as proteções de CSV. Vídeo e trace brutos ficam desligados no comando final. Inspeção de imagens e dados antes do compartilhamento continua necessária. |
| Limitação conhecida | IndexedDB e sincronização entre abas têm escopo local. Calendário, provedor, contas e Operação são simulações. Dispositivos físicos, compreensão humana e publicação exigem evidência própria. | Registrar equipamento, contexto e resultado. Soluções multiusuário, autenticação de produção, calendário real e processamento real de pagamentos pertencem a trabalho futuro. |

### Revisões integradas e matriz de insumos do TCC

Os resultados abaixo são os da **nova execução** a preencher. A decisão histórica DEC39/F45 e o A/B já recebido estão identificados acima. Nos caminhos abreviados, módulos de aplicação ficam em `public/js/`, os testes em `tests/` e os casos no kit V2.

| Requisito ou feedback | Implementação correspondente | Teste ou cenário | Evidência a ler | Resultado V6-12 | Limitação |
|---|---|---|---|---|---|
| M02 e jornada do cliente | `dialog.js`, `flows.js`, `contas.js`, `agenda.js`, `retomada.js`. Entrada por canal, necessidade, descrição/imagem, categoria, cidade, urgência e vaga. Seleção leva ao acesso, pedido e retomada. | `jornada-bruno-lia`, testes de percursos, interpretação e navegação | Passos do pedido, capturas das ofertas, cadastro e reserva | Pendente | Elegibilidade deriva do catálogo regional da demonstração. |
| M03 e jornada do prestador | Canal Seu Zé \| Prestadores, perfil, habilitação simulada, categorias, agenda e recuperação. Recusa ou contraproposta dependem da perspectiva ativa. | `cadastro-profissional-completo`, SIM-P01, SIM-O02, `reg-acesso-bloqueio-recuperacao` | Resultado individual, histórico da Operação, retorno ao canal | Pendente | Dados de conta e acesso demonstrativos. |
| Negociação bilateral | `conversa/negociacao.js`, `negocio/propostas.js`, `pedidos.js`. Consulta e prévia antecedem envio expresso. Autoria, destinatário, revisão e prazo condicionam o aceite. | `persona-c08-julia`, `reg-negociacao-revisao-recusa`, `reg-proposta-expirada` | Comparar acordo e caixa após prévia, envio, revisão e aceite | Pendente | Júlia é contratação nova, com R$ 165, R$ 33 de sinal e R$ 132 de saldo previsto. A regressão começa com pedido legado sem sinal. |
| M01 e reserva | `negocio/financeiro.js`, `conversa/pagamento.js`. A confirmação da pré-reserva reavalia pedido, obrigação, revisão, pagador, valor, validade e disponibilidade. Retorno tardio incompatível gera divergência. | SIM-C08, `jornada-bruno-lia`, domínio financeiro, pagamento em duas abas | Eventos de tentativa e reserva, prévia e comprovante de teste | Pendente | A hipótese de reduzir contratação por fora exige pesquisa com pessoas. |
| Composição, saldo e repasse | Mão de obra + deslocamento + adicionais − desconto, em centavos. Materiais somam ao total como reembolso. Sinal de 20% e comissão de 15% têm como base o serviço. Sinal aplicável e devoluções confirmadas entram no saldo. | `negocio.test.js`, `percursos.test.js`, SIM-O01 e SIM-O03 | Obrigações, falhas, reenvios, caixa, revisão, estorno e recuperação após repasse | Pendente | Diferenciar conclusão física, aprovação e quitação. O valor recuperável após repasse exige tratamento próprio. |
| M08 | `agenda.js` gera vagas por município e por profissional, considera ocupação e bloqueios, aplica uma condição de preço. A revisão aceita conserva sua composição. | `agenda.test.js`, percurso de remarcação com sinal, SIM-P05, `reg-agenda-reserva-cancelamento` | Log de domínio, valor e vaga antes/depois e inspeção da agenda | Pendente | Feriado fictício em Timbó/SC em 05/12/2026. Demais feriados locais podem ser desconhecidos. As 120 jornadas não esgotam as combinações M08. |
| M04 e Pro | `negocio/assinaturas.js`, `conversa/pro.js`. R$ 39,90, renovação manual, um período futuro, vigência a partir do início e acesso preservado no período pago. Cobrança própria, sem comissão do serviço ou prioridade de ranking. | SIM-P02–P04, domínio e percursos do Pro | Ficha do ciclo, conta gratuita e extrato de teste | Pendente | Compra e adesão comerciais simuladas. |
| Contestação e Operação | `negocio/ocorrencias.js`, `conversa/operacao.js`, `ui/operacao.js`. Protocolo, autoria e revisão acompanham mediação, reenvio, devolução e conciliação. A decisão comercial depende das partes. | SIM-O01, SIM-O03, `contestacao-valor-operacao` | Protocolo, composição anterior e nova, autoria e lançamentos | Pendente | Operação local fictícia. |
| Evidência e métricas | `negocio/eventos.js`, `negocio/financeiro.js`, `lib/eventos.cjs`. Coortes por pedidos distintos, denominadores explícitos, etapas distintas, GMV, caixa, comissão e receita própria. Origem e participante filtram sementes e preparações. | `eventos-v6-10.test.js`, `browser/metricas.test.js`, expectativas por roteiro | CSV schema 2, `cobertura.json`, razão e base, reconciliação | Pendente | Denominador indisponível fica sem dado. `ambiente` é RS, SC, PR ou vazio. Cada evento conserva o build na ocorrência. Histórico sem identificação continua desconhecido. |
| Persistência, isolamento e privacidade | `armazenamento.js` projeta os campos, mantém versão e confere revisão dentro da transação. `store.js` trata conflito e aviso de outra aba. Rascunhos de prestador usam rodada/perfil. A exportação pseudonimiza vínculos e neutraliza início de fórmula. | `armazenamento.test.js`, `contas.test.js`, `reg-pagamento-duas-abas`, verificador do kit | Recarga, retomada, tentativa única, CSV e capturas com máscara | Pendente | Textos, fotos e áudio têm tratamento local. Permissões reais, privacidade de capturas manuais e exclusão no aparelho exigem inspeção. |
| Acessibilidade e apresentação | `ui/telas.js`, `ui/flow.js`, `ui/folhas.js`, `app.js`, CSS e HTML. Foco inicial e de retorno, teclado, área rolável, erros de formulário, imagens alternativas e temas. | `browser/navegacao.test.js`, `reg-teclado-foco-formulario`, checklist | Foco, controles e rolagem nas dimensões reais da amostra | Pendente | A automação mede condições específicas. Tecnologia assistiva, teclado virtual e teste físico têm registro separado. |
| Integridade e publicação | `run.cjs` mantém checkpoint, conclui ambas as comparações locais, sincroniza JSONs individuais e consolida antes do inventário e do ZIP. `lib/build.cjs` faz o GET independente. | Verificador V2, `publicar.test.js`, comparação isolada e leitura do ZIP da matriz | JSON da raiz do ZIP, JSONs anterior/posterior, hashes e JSON da URL pública | Pendente | Identidade e resultado funcional têm critérios próprios. |

A revisão também abrangeu os limites de anexos e a ausência de handlers inline no HTML de entrada, as máscaras para senha/código, as restrições de caminho e symlink do empacotador e as exclusões Git para dependências, resultados e logs. O inventário público contém HTML, CSS, JavaScript, imagens, fonte e licença. Os registros de execução ficam fora dessa árvore. A revisão estática não certifica segurança de produção ou conformidade integral de acessibilidade.

### D12c · Continuidade após busca sem oferta

**Problema.** A observação OBS-E06-01 foi refeita no cenário SIM-C10 do kit. Luciana pediu o conserto de uma torneira em Rio dos Cedros/SC e soube que não havia oferta. Depois escreveu "O conserto continua em Rio dos Cedros. O que posso fazer?". A mensagem virou pedido de cortina, e o Seu Zé ofereceu Marta, de reparos. O pedido de torneira foi trocado sem confirmação.

**Causa.** Três pontos combinados, reproduzidos no estado de `c2545eb`:

1. O corretor ortográfico de `nlu.js` aceita distância 2 em palavras de oito letras e trocou "continua" por "cortina", que está no léxico de serviços. O mesmo risco existia em "seguindo" (segunda), "certinho" (cedinho), "conversa" (conserta) e "aguardando" (agarrando).
2. Em `dialog.js`, outra área citada sem marca de troca substituía o rascunho em silêncio. Em `interpretacao-regras.js`, a marca de troca explícita não reconhecia "em vez da" nem "em vez do".
3. Sem a troca, a continuação recebia "Isso já está assim no pedido." ou um convite para tocar em horários que não existiam.

**Correção.** É geral e não tem regra por persona nem por cenário.

- As palavras de continuidade entram na lista de palavras que o corretor não altera. Erros de digitação de serviço continuam corrigidos, como "tornera", "chuvero" e "eletrisista".
- A interpretação marca `trocaImplicita` quando a mensagem cita outra área sem "esquece", "em vez de", "na verdade" ou correção. O esquema valida o campo. A marca de troca passa a aceitar "em vez da/do/das/dos" e "ao invés da/do".
- Diante de um rascunho, a troca implícita pergunta se a pessoa quer trocar o serviço ou manter o pedido atual, com os botões **Trocar o serviço** e **Manter o atual**. "Sim" e "não" digitados também respondem.
  - **Trocar o serviço** segue o caminho da troca explícita: cancela o rascunho e herda cidade e horário.
  - **Manter o atual** conserva o pedido.
  - Com um pedido já enviado, outra área continua abrindo pedido separado, como antes.
  - A troca explícita continua direta.
- Depois da busca sem oferta, a continuidade, a pergunta sobre o que fazer e a repetição do mesmo dado recebem uma orientação. Ela confirma serviço, cidade e horário e informa que nada foi enviado nem cobrado.
  - Se nenhum profissional da área atende a cidade, a resposta diz que outro dia ou horário não muda o resultado. Cita as cidades do mesmo recorte com profissionais da área cadastrados e pergunta pela cidade se o serviço for em outro lugar. Oferece também **Falar com a equipe**.
  - Se há cobertura e falta vaga, mostra os horários alternativos da agenda ou informa que também não há vaga nos próximos dias.
  - As cidades vêm do cadastro. Nenhuma oferta, profissional ou cobertura é inventada.
- A orientação não registra evento nem grava estado. Não cria pedido, reserva ou cobrança. Mudar só o horário ou só a cidade refaz a busca com o mesmo serviço. A primeira mensagem sem oferta não mudou.

**Arquivos alterados.**

- Aplicação: `public/js/nlu.js`, `public/js/interpretacao-regras.js`, `public/js/esquema-interpretacao.js` e `public/js/dialog.js`.
- Testes: `tests/correcoes.test.js` e `tests/dialog.test.js`.
- Kit: `SeuZeValidacaoV2/scenarios-personas.cjs` e `SeuZeValidacaoV2/expectativas-eventos.json`.
- Roteiro: a linha D12c da ficha manual em `scripts/homologar-v6-12.ps1`.

| Teste ou cenário | Cobre |
|---|---|
| `D12c: palavras de continuidade não viram serviço, dia ou período pelo corretor` | Palavras protegidas, correções de serviço mantidas e frase de continuidade sem pedido. |
| `D12c: continuação de pedido sem oferta não troca a área; outra área sem marca é troca implícita` | Continuidades, troca implícita, três formas explícitas, mesma área e esquema. |
| `D12c: continuar depois da busca sem oferta mantém torneira, hidráulica e Rio dos Cedros` | Três frases de continuidade, o mesmo pedido e nenhum evento novo. |
| `D12c: mudar só o horário ou a cidade preserva o serviço` | Sexta de manhã. Timbó com opções, ainda em rascunho e sem cobrança. |
| `D12c: outro serviço sem marca de troca pede confirmação; manter preserva e trocar segue o caminho existente` | Os dois botões, manter e trocar com cidade e horário herdados. |
| `D12c: troca explícita continua direta e a resposta por texto também confirma` | "Esquece a torneira…" e respostas "não" e "sim" digitadas. |
| `D12c: com pedido já enviado, outro serviço continua abrindo pedido separado` | O pedido pendente permanece intacto. |
| SIM-C10, `persona-c10-luciana` | Passo 2 sem cortina nem Marta e com a orientação. Passo 3 novo: "E a cortina?" e **Manter o atual**. Mesmo pedido, sem oferta, pedido ou cobrança novos, nos três motores. |
| Navegador, `V6-12 revisão (motor, desktop claro / 360 × 640 escuro)` | Corretiva da revisão do valor em Chromium, Firefox e WebKit. Antes rodava só no Chromium. |

As regressões a executar são:

- SIM-C09, `persona-c09-eduardo` (Pinhais);
- as suítes de diálogo, interpretação e correções;
- os percursos de contratação, negociação e reserva;
- a matriz de 40 casos.

A expectativa de eventos de `persona-c10-luciana` passa de `sem_oferta` e `oferta_exibida` para apenas `sem_oferta`. A oferta exibida só existia por causa do defeito. O registro da V6-10 conserva o valor da época.

**Limitação conhecida.** Um rascunho sem ofertas anteriores não é retomado depois de recarregar a página, porque a retomada só restaura rascunhos com ofertas. Depois da recarga, a mesma frase de continuidade pede o serviço de novo, sem inventar outro. O comportamento já existia antes da D12c e não mudou.

**Critérios de aceite.**

- Depois da busca sem oferta, a continuidade mantém torneira, hidráulica, Rio dos Cedros e o mesmo rascunho. Não aparecem cortina nem Marta.
- Continuidade e mensagem ambígua não criam pedido enviado, reserva, cobrança ou oferta exibida.
- "E a cortina?" mostra **Trocar o serviço** e **Manter o atual**. Manter preserva o pedido. Trocar cria o pedido de cortina com a cidade e o horário anteriores.
- A troca explícita continua direta.
- SIM-C09, os percursos de contratação, negociação e reserva e os 40 casos passam nos três motores sem regressão.

**Situação.** Implementação e testes estão preparados na árvore de trabalho sobre `c2545eb`. O diagnóstico usou um script de reprodução avulso no Node local. Nenhuma suíte, jornada do kit ou verificação em navegador foi executada nesta preparação. Validação, commits e publicação ficam com Braian.

## Candidato final e situação da publicação

| Referência | Commit | Árvore `public/` | Situação |
|---|---|---|---|
| Homologada e publicada, com TM01 | `1454d91d9f1c9a598f045ef64b9388e0fdd6d3d6`. Tags `v6-12-homologacao` (`223435f`) e `v6-12-publico` (`1454d91`). | `81161b9993aeb59a5608d7666e77b136cdb1a6d3` | Homologação `v6-12-20261202-083433856`, com todos os códigos 0. Comparação HTTP `matched` em 02/12/2026 às 12h03 UTC, candidato `local-sha256-f4b62f15…`. Depois da reorganização do histórico, o commit e as tags ficaram fora da `main`. |
| Equivalente na `main` | `77334efbd3b56fc1647f1901b3211cfedc8b0fe3` | `81161b99…` | Mesma árvore pública de `1454d91`. |
| Corretiva da revisão do valor | `37d9ed6104545bd7017a8f1d119f5dc231dde926`, manifesto em `c2545eb4161cf6f544416c320d81f746245bf90b` | `c80524996427c12d038bf4bac39da315680c31d6` | Candidato `local-sha256-5341e9a8…`, 71 arquivos, 1.763.943 bytes. Foi substituída pelo candidato final antes de ser homologada ou publicada. |
| Candidato final, com D12c | Commit a criar sobre `c2545eb` | Prevista `938fcaa210ef3dc04ec15a285065ad4683af149b` | Previsão: 71 arquivos, 1.769.553 bytes, candidato `local-sha256-0b7e34cdd002bf120d6cfc5bbad2fdb63bd9faebb7a6a2c982fe147306b4cd32`. Faltam commit, manifesto, homologação e publicação. |

Os valores previstos foram calculados sobre os bytes da árvore de trabalho, pela mesma regra do gerador. Se `public/` não mudar antes do commit, o gerador produz os mesmos valores. O `candidateId` não depende do SHA. Só a forma exportada de `js/versao.js` carrega o SHA abreviado.

**Registro.** O primeiro commit leva aplicação, testes, kit, roteiro e documentos. O manifesto é gerado para esse commit num arquivo novo e registrado num segundo commit, que não muda `public/`. Na raiz do checkout, depois do primeiro commit:

```powershell
$v12Fonte = (git rev-parse HEAD).Trim()
$v12Novo = Join-Path ([IO.Path]::GetTempPath()) ("seuze-v6-" + [guid]::NewGuid() + ".json")
node .\scripts\gerar-referencia-v6.cjs $v12Fonte $v12Novo
if ($LASTEXITCODE -ne 0) { throw "Falha na geração, código $LASTEXITCODE" }
$v12Manifesto = Get-Content -Raw -Encoding utf8 -LiteralPath $v12Novo | ConvertFrom-Json
if ($v12Manifesto.sourceCommit -ne $v12Fonte) { throw 'O manifesto não aponta para o HEAD.' }
if ($v12Manifesto.sourceTree -ne (git rev-parse 'HEAD:public').Trim()) { throw 'A árvore pública diverge.' }
Copy-Item -LiteralPath $v12Novo -Destination .\SeuZeValidacaoV2\reference-build-v6.json
$v12Manifesto | Select-Object sourceCommit,sourceTree,candidateId,fileCount,totalBytes | Format-List
```

**Publicação no PythonAnywhere.** Só depois da homologação aprovada, do push dos dois commits e da autorização de Braian. Os blocos abaixo rodam num console Bash do PythonAnywhere.

- O destino é o padrão do script, `~/seuze-publicado`. Confira antes, em **Web → Static files**, que a URL `/` aponta para essa pasta. Se apontar para outra, pare.
- O script recusa um checkout com commits locais fora da `origin/main`. Isso acontece com uma cópia anterior à reorganização do histórico. O alinhamento abaixo guarda essa ponta numa branch de backup local, mantém a verificação de ancestralidade do script e só roda com a árvore limpa.

1. Localizar o checkout e conferir o estado. O critério é exatamente um caminho impresso, branch `main` e nenhuma alteração rastreada.

```bash
SEUZE_SCRIPTS="$(find "$HOME" -maxdepth 4 -type f -path '*/scripts/publicar.sh' 2>/dev/null)"; printf '%s\n' "$SEUZE_SCRIPTS"
[ "$(printf '%s\n' "$SEUZE_SCRIPTS" | grep -c .)" -eq 1 ] && SEUZE_REPO="$(cd "$(dirname "$SEUZE_SCRIPTS")/.." && pwd -P)" && echo "Checkout: $SEUZE_REPO"
cd "${SEUZE_REPO:?Checkout não identificado: pare e confira}" && git rev-parse --abbrev-ref HEAD && git status --short --untracked-files=no && git fetch origin && git rev-parse HEAD origin/main && git rev-list --left-right --count origin/main...main
```

2. Alinhar a `main` local à `origin/main`, preservando a ponta anterior. O critério é ver a branch de backup criada e `main` igual a `origin/main` no final.

```bash
cd "${SEUZE_REPO:?Checkout não identificado}" && [ "$(git rev-parse --abbrev-ref HEAD)" = main ] && [ -z "$(git status --porcelain --untracked-files=no)" ] && SEUZE_BACKUP="backup/main-antes-v6-12-final-$(date +%Y%m%d-%H%M%S)" && git branch "$SEUZE_BACKUP" main && echo "Backup: $SEUZE_BACKUP $(git rev-parse "$SEUZE_BACKUP")" && git switch -C main origin/main && git rev-parse main origin/main
```

3. Conferir o candidato e a publicação em uso. O critério é ancestral `sim`, `public` igual `sim` e o mesmo `candidateId` da homologação aprovada. A pasta atual deve ter a marca `seuze-publicado` e a versão `1454d91`.

```bash
cd "${SEUZE_REPO:?Checkout não identificado}" && SEUZE_FONTE="$(python3 -c "import json;print(json.load(open('SeuZeValidacaoV2/reference-build-v6.json',encoding='utf-8'))['sourceCommit'])")" && echo "Fonte: $SEUZE_FONTE"
python3 -c "import json;d=json.load(open('SeuZeValidacaoV2/reference-build-v6.json',encoding='utf-8'));print(d['sourceTree'],d['candidateId'],d['fileCount'],d['totalBytes'])"
git merge-base --is-ancestor "$SEUZE_FONTE" origin/main && echo "ancestral: sim"; [ "$(git rev-parse "$SEUZE_FONTE:public")" = "$(git rev-parse origin/main:public)" ] && echo "public igual: sim"
cat "$HOME/seuze-publicado/.publicado-pelo-script"; grep -o "[0-9a-f]\{7\}" "$HOME/seuze-publicado/js/versao.js" | head -n 1; ls -ld "$HOME/seuze-publicado" "$HOME/seuze-publicado.anterior" 2>&1
```

4. Publicar e conferir os arquivos. O critério é a linha "Publicado:" com o SHA abreviado da fonte, `SHA256SUMS: ok` e 71 linhas no inventário. Depois, use **Reload** na aba **Web**.

```bash
cd "${SEUZE_REPO:?Checkout não identificado}" && SEUZE_COMMIT_PUBLICO="$(python3 -c "import json;print(json.load(open('SeuZeValidacaoV2/reference-build-v6.json',encoding='utf-8'))['sourceCommit'])")" bash scripts/publicar.sh
(cd "$HOME/seuze-publicado" && sha256sum --check --quiet SHA256SUMS && echo "SHA256SUMS: ok"); grep -c . "$HOME/seuze-publicado/SHA256SUMS"
```

5. Na máquina Windows, rode a [comparação por GET](#publicação-existente) numa pasta nova. O critério é saída 0, `matched` e `verifiedCandidateId` igual ao `candidateId` do manifesto. Abra também em janela privada e faça o percurso curto.

**Restauração.** O script guardou a versão anterior em `~/seuze-publicado.anterior` e imprimiu esse caminho. Em **Web → Static files**, aponte a URL `/` para essa pasta e use **Reload**.

- Para conferir, rode a comparação por GET numa pasta nova. O resultado esperado é `mismatch` contra o manifesto final. Os hashes observados devem ser iguais aos da coleta `test-results\gravacao-personas-20261202-090100904\publicacao-depois\publicacao.json`.
- Não use `bash scripts/publicar.sh` com `1454d91` para restaurar. O commit está fora da `origin/main` e o script recusa, como previsto.
- Uma restauração de arquivos mantém o IndexedDB do navegador.

## Identidade e congelamento

> Registro do candidato `1454d91`, homologado e publicado em 02/12/2026. A identidade do candidato atual está em [Candidato final e situação da publicação](#candidato-final-e-situação-da-publicação).

O [manifesto da referência V6](../SeuZeValidacaoV2/reference-build-v6.json) identifica **71 arquivos e 1.754.546 bytes** antes da substituição Git. O candidato local é `local-sha256-f4b62f1539b9261caf93985a46294864e2cc9a44d5075b9a449f5fcb4a987187`. É o SHA-256 do JSON compacto dos pares ordenados de caminho e SHA-256 de conteúdo. O commit local da aplicação e das regressões é `1454d91d9f1c9a598f045ef64b9388e0fdd6d3d6`, com árvore `public/` em `81161b9993aeb59a5608d7666e77b136cdb1a6d3`. O manifesto foi gerado depois desse commit em 02/12/2026.

O comparador envia GET à raiz para obter `index.html` e a cada caminho inventariado. Em `js/versao.js`, aceita apenas os hashes do marcador literal `$Format:%h$` e da exportação do mesmo arquivo com `1454d91`. Um redirecionamento na conferência final requer análise. Sem resposta comparável, o arquivo fica indisponível. A classe `matched` exige todos os arquivos e a referência correspondente. O manifesto documenta os arquivos previstos e não permite enumerar arquivos extras do servidor remoto.

Para reproduzir **somente a geração** em outro arquivo, a partir da raiz, use o bloco abaixo. O gerador lê o commit por Git, aceita um destino novo e não grava em `public/`. O manifesto está fora da aplicação. Um commit posterior só de documentação e ferramentas pode registrar a referência sem criar autorreferência.

```powershell
$v12ReferenciaRefeita = Join-Path ([IO.Path]::GetTempPath()) ("seuze-v6-" + [guid]::NewGuid() + ".json")
node .\scripts\gerar-referencia-v6.cjs 1454d91d9f1c9a598f045ef64b9388e0fdd6d3d6 $v12ReferenciaRefeita
$v12Geracao = $LASTEXITCODE
if ($v12Geracao -ne 0) { throw "Falha na geração, código $v12Geracao" }
$v12Original = (Get-FileHash -LiteralPath .\SeuZeValidacaoV2\reference-build-v6.json -ErrorAction Stop).Hash
$v12Refeito = (Get-FileHash -LiteralPath $v12ReferenciaRefeita -ErrorAction Stop).Hash
if ($v12Original -ne $v12Refeito) { throw 'A referência reproduzida divergiu.' }
```

A preparação inicial passou por `49810fb` e foi incorporada até `f754777`, base limpa da correção. O commit `1454d91` contém a mudança funcional e as três regressões. O commit `1684b36` registrou o manifesto e os documentos de homologação. Após aprovação do diff D12b, Braian pode registrar a revisão documental com a mensagem `V6-12: revisa documentação e prepara o aceite final`. A referência pública continua em `1454d91`, pois a revisão conserva a árvore pública e as duas formas de `js/versao.js`. A publicação da correção depende de homologação e autorização próprias.

| Conjunto registrado antes da D12b | Arquivos | SHA-256 |
|---|---:|---|
| Manifesto V6, bytes do JSON | 1 | `ea46ee498d6ea0bcba3499b5008be121d5e81cd7992e328819f60ceada685966` |
| Kit `SeuZeValidacaoV2/` | 31 | `f533b5afffa91759b797d65c4ee7fd4281107f2a6a75bb257e1415b51a5936ba` |
| Testes e fixtures `tests/` | 25 | `b6a4c8b757642a764570a25fb71395aefe53b2e5952c226c76d896fd9c9dcdd8` |
| Ferramentas `scripts/` | 6 | `31a23b95a9afb0170e499589680001219bfbcfc62a3c0a881f34ac9af9395daa` |

Para os três diretórios, o resumo usa arquivos rastreados e novos não ignorados, ordenados por caminho relativo à raiz em ordem ordinal. Cada linha contém o SHA-256 minúsculo dos bytes, dois espaços, o caminho com barras e LF. O hash da tabela cobre essas linhas em UTF-8 sem BOM. Os inventários antes e depois da execução guardam também os hashes individuais. A conferência de diff acumulado com `git diff --check` teve saída zero.

Na árvore de trabalho D12b, a leitura estática conferiu os 71 arquivos do manifesto nos bytes do checkout, nos blobs do commit fonte e na saída de `git archive`, incluindo a substituição em `js/versao.js`. O manifesto e o conjunto de testes mantiveram os hashes da tabela. A primeira revisão D12b registrou o hash `fe1df3a286fbc046662c97363db383ea2ccb08f14ad8c1c11936327af366d9a6` para os 31 arquivos do kit e `99b3a8588c85d6c721eb62c104615b13e50634376c3b79dbc5d939b427da2a1e` para os seis scripts. Com a correção de encerramento, o hash dos seis scripts neste checkout é `ce27ca923abd3b2963daa955e5e5e95a9f49c3606b1bf31c5d594fa8febbf3ee`. O inventário da rodada registrará os bytes efetivos no computador de homologação.

A primeira revisão D12b foi registrada em `6134f8e`, após a base `1684b36`. O fechamento residual partiu de `6134f8e` na `main`, com índice e árvore limpos. O fechamento deixa esta consolidação e `scripts/homologar-v6-12.ps1` editados na árvore de trabalho. O diagnóstico CSP histórico está disponível no checkout, com SHA-256 igual ao valor fixado no roteiro. Suítes, navegador, diagnóstico novo, verificador, homologação e comparação HTTP estão pendentes.

A leitura de sintaxe cobriu 103 arquivos JavaScript e JSON, o roteiro PowerShell e os blocos PowerShell dos guias editados. O diff local e o acumulado desde o aceite da V6-11 passaram em `git diff --check`.

O Node disponível na preparação é 26.13.1. Os pacotes Playwright da raiz e do kit declaram 1.62.1. A dependência do kit está em `SeuZeValidacaoV2/package.json` e `package-lock.json`. O arquivo de lock não precisou de atualização. O roteiro registra as versões efetivas na execução.

Braian confirma esse checkpoint antes de iniciar. Mantenha o código estável durante a rodada. Em caso de mudança, preserve os dois inventários, o diff, o checkpoint e ambos os ZIPs. Localize os arquivos e casos afetados, dê ao candidato revisto outra identificação e registre a decisão sobre revalidação. Empacotar evidências manuais depois é possível sem repetir a matriz.

## Homologação em duas janelas PowerShell

Abra as duas janelas na raiz do checkout. Na **janela do servidor**, execute o bloco e deixe-o ativo. É necessário ter Python 3 instalado. O bloco procura o executável no PATH e admite o Python do runtime local quando identificável pelo Node desse runtime. Se já houver um servidor na porta 8186, confira que ele serve a pasta `public` deste candidato.

```powershell
if (-not (Test-Path -LiteralPath .\public\index.html -PathType Leaf)) { throw 'Abra o PowerShell na raiz do checkout.' }
$v12Instalacoes = @(Get-Command py.exe, python.exe, python3.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
$v12Runtime = Get-Command node.exe -All -ErrorAction SilentlyContinue |
    Where-Object Source -like '*CodexPrimaryRuntime*\dependencies\node\bin\node.exe' | Select-Object -First 1
if ($v12Runtime) {
    $v12Dependencias = Split-Path (Split-Path (Split-Path $v12Runtime.Source))
    $v12Bundled = Join-Path $v12Dependencias 'python\python.exe'
    if (Test-Path -LiteralPath $v12Bundled -PathType Leaf) { $v12Instalacoes += $v12Bundled }
}
$v12Python = $null
foreach ($executavel in $v12Instalacoes) {
    $v12Argumentos = @()
    if ((Split-Path $executavel -Leaf) -eq 'py.exe') { $v12Argumentos = @('-3') }
    $v12Versao = & $executavel @v12Argumentos --version
    if ($LASTEXITCODE -eq 0 -and $v12Versao -match '^Python 3\.') { $v12Python = $executavel; break }
}
if (-not $v12Python) { throw 'Instale Python 3 e disponibilize o executável no PATH.' }
& $v12Python @v12Argumentos -m http.server 8186 --bind 127.0.0.1 --directory .\public
```

Na **janela da homologação**, execute uma vez. O script cria a pasta com o timestamp fornecido e recusa reutilizá-la. O transcript e os logs das suítes ficam nessa pasta. A D12b confirmou as versões locais do Node e do pacote Playwright. A abertura dos três motores será verificada na rodada.

```powershell
if (-not (Test-Path -LiteralPath .\scripts\homologar-v6-12.ps1 -PathType Leaf)) { throw 'Abra o PowerShell na raiz do checkout.' }
$v12PastaLogs = Join-Path $PWD ('test-results\v6-12-' + (Get-Date -Format 'yyyyMMdd-HHmmssfff'))
& .\scripts\homologar-v6-12.ps1 -PastaLogs $v12PastaLogs
```

O [roteiro PowerShell integral](../scripts/homologar-v6-12.ps1) contém os comandos executados. Cada processo Node tem log próprio e código capturado imediatamente em `codigos.json`. O transcript identifica as etapas. Esta tabela permite localizar o que foi executado, sem precisar repetir comandos.

| Etapa | Comando ou fonte | Evidência |
|---|---|---|
| Preparação | Git local, Node, versões Playwright resolvidas na raiz e no kit, SHA-256 de cada fonte incluindo arquivos novos | `git-*-antes.*`, `fontes-antes-sha256.txt`, logs de versão e manifesto V6 |
| Domínio e estáticos | `node --test` com todos os `tests/*.test.js` expandidos em PowerShell | `dominio.log`, incluindo persistência, corpus, M08 e publicação com remoto Git temporário |
| Navegador | `node --test` com todos os `tests/browser/*.test.js` | `navegadores.log` |
| Verificador do kit | `node .\SeuZeValidacaoV2\verify.cjs` | `verificador.log`, com catálogo, publicação histórica/V6 e finalização |
| CSP | Reutiliza o JSON A/B histórico se corresponder ao SHA-256 registrado. Sem o arquivo correspondente, coleta uma vez. Para investigação nova justificada, acrescente `-ColetarCsp` à **primeira** chamada do script. | JSON rotulado como histórico ou `diagnostico-csp.json` com log da coleta nova |
| Matriz | `node .\SeuZeValidacaoV2\run.cjs --url http://127.0.0.1:8186/ --suite completa --browser all --headless --skip-build --local-build` | `matriz.log`, um ZIP, até 40 resultados por motor e dois comparativos HTTP locais |
| Publicação | `comparar-publicacao.cjs` por GET na URL existente, sem navegador ou jornadas | `publicacao.log`, `publicacao/publicacao.json` |
| Encerramento | Nome do ZIP anunciado pela própria matriz, pasta e ID internos, SHA-256 externo, leitura dos membros contra o inventário interno, identidade local e consistência básica dos resultados | `zip-principal-sha256.txt`, `resumo-zip.json`, comparação dos inventários quando disponíveis, `evidencia-insuficiente.txt` se houver falha de coleta ou encerramento, logs disponíveis e ZIP complementar |

Para **uma coleta complementar de CSP isolada** quando houver motivo para refazer o diagnóstico, use o comando abaixo com o servidor local ativo e a pasta dessa homologação. O arquivo anterior deve ser preservado. Compare `policy`, `stage`, `type`, mensagem e diretiva em ambos os braços. O código zero registra a conclusão da coleta.

```powershell
$v12Csp = Join-Path $v12PastaLogs ('diagnostico-csp-dirigido-' + (Get-Date -Format 'yyyyMMdd-HHmmssfff') + '.json')
node .\SeuZeValidacaoV2\diagnostico-csp.cjs http://127.0.0.1:8186/ $v12Csp
$v12SaidaCsp = $LASTEXITCODE
Write-Host "Coleta CSP, saída $v12SaidaCsp"
```

O caso do ZIP principal é escolhido pela única linha de saída dessa execução, pelo nome novo no diretório do kit e pelo ID no consolidado. Uma interrupção sem anúncio de ZIP preserva o log e, quando disponível, a pasta indicada em `Saída` e o `checkpoint.json`. Em tal situação, devolva esses dados com o complementar. O roteiro não substitui a rodada que faltou por um ZIP anterior.

Para gravar vídeo depois da homologação, mantenha o servidor local e rode um caso com dados fictícios. O ZIP gerado tem ID próprio e inclui vídeo e trace brutos, que precisam de inspeção antes de compartilhar. Registre o ID, o motor, o caso, o motivo e o hash do ZIP como evidência complementar.

```powershell
node .\SeuZeValidacaoV2\run.cjs --url http://127.0.0.1:8186/ --scenario contestacao-valor-operacao --browser chromium --headless --skip-build --local-build --gravacao-tecnica
```

## Publicação existente

**Comando isolado definitivo.** O roteiro integral já faz esta comparação uma vez. Para uma conferência independente ou para conferir uma atualização autorizada, execute na raiz do repositório usando uma subpasta nova da mesma coleta. A identidade pública e a funcional podem ter resultados diferentes.

```powershell
$v12SaidaHttp = Join-Path $v12PastaLogs ('publicacao-' + (Get-Date -Format 'yyyyMMdd-HHmmssfff'))
node .\SeuZeValidacaoV2\comparar-publicacao.cjs https://zetech.pythonanywhere.com/ $v12SaidaHttp
$v12CodigoHttp = $LASTEXITCODE
Write-Host "Comparação HTTP, saída $v12CodigoHttp"
if (Test-Path -LiteralPath (Join-Path $v12SaidaHttp 'publicacao.json')) {
    $v12Http = Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $v12SaidaHttp 'publicacao.json') | ConvertFrom-Json
    $v12Http | Select-Object status,sourceCommit,referenceCandidateId,verifiedCandidateId,startedAt,finishedAt,total
    $v12Http.files | Where-Object status -ne 'matched' | Format-Table path,status,httpStatus,expectedSha256,observedSha256,error -Wrap
}
```

| Situação | Decisão operacional |
|---|---|
| **A · `matched` (0)** | Manter a publicação. Conferir o candidato local homologado e o mesmo ID no JSON HTTP. Abrir em sessão privada, verificar acesso, canais e percurso principal. Registrar URL, horário, versão, resultado e equipamento. A evidência pode encerrar a pendência de identidade. |
| **B · `mismatch` (1)** | Identificar caminhos e hashes divergentes, junto com eventuais recursos indisponíveis. Investigar versão, mapeamento estático, transformação de conteúdo ou configuração documentada. Uma diferença apenas na declaração de versão fora das duas formas autorizadas também exige análise. Submeter a alteração mínima e o rollback à autorização expressa de Braian. |
| **C · `partial` (2), erro da ferramenta (3) ou JSON ausente** | Registrar erro HTTP, timeout, redirecionamento, referência solicitada ou interrupção. Conferir o caminho e a resposta que impediram a leitura, preservar o primeiro JSON e repetir a comparação dirigida em nova pasta quando a causa estiver resolvida. O estado público continua pendente. |

**Somente para B, depois da homologação e da autorização.** Usar a aplicação existente no PythonAnywhere. Conferir na aba **Web → Static files** o caminho efetivamente servido, o destino configurado do script e a cópia recuperável da versão em uso. Guardar o mapeamento e a versão anterior antes da troca. Quando o destino já é gerido pelo script, a troca mantém a versão que estava ativa em `.anterior`. Se for um destino legado não marcado, preservar a pasta anterior e validar a restauração antes de qualquer alteração de mapeamento. Não executar a operação em uma pasta não reconhecida.

No console Bash usado pelo procedimento existente, a partir de um checkout limpo em `main` com a versão revisada de `scripts/publicar.sh` disponível e autorizada, o comando de preparação/troca da época foi o seguinte. Conserve o `SEUZE_DESTINO` aprovado para a instalação atual. O script usa apenas a subárvore pública do SHA registrado e escreve o inventário na cópia publicada. O fechamento desta tarefa não envia a ferramenta para o servidor.

> **Registro histórico, não execute.** O `1454d91` saiu da história de `origin/main` com a reorganização do histórico, e o script recusa esse SHA. Para o candidato final, use o [procedimento atual](#candidato-final-e-situação-da-publicação), que lê o SHA do manifesto.

```text
SEUZE_COMMIT_PUBLICO=1454d91d9f1c9a598f045ef64b9388e0fdd6d3d6 bash scripts/publicar.sh
```

Na pasta publicada que o próprio script indicar, use `sha256sum --check SHA256SUMS`. Preserve o mesmo domínio e mapeamento quando ele já aponta para a pasta correta. Use **Reload** se necessário. Repita a comparação por GET e o acesso em sessão privada. Para restaurar, use **Static files** para voltar à cópia anterior identificada, faça **Reload** quando necessário e confira a versão restaurada contra o registro anterior. Uma restauração de arquivos mantém o IndexedDB do navegador. Use sessão isolada na conferência. Registre quem autorizou, quando houve troca e o resultado. [Publicação manual e restauração de origem](status-v5.md#publicação-manual).

## Guia para a banca e inspeção manual

Abra o [Seu Zé](https://zetech.pythonanywhere.com/) em uma janela privada. A demonstração apresenta uma contratação local entre cliente e profissional e o apoio operacional simulado da ZeTech. Use os perfis fictícios disponíveis. Para demonstrar cadastro, use dados inventados. A demonstração dispensa documentos pessoais, dados reais de cartão e transferência de dinheiro.

1. Abra **Menu de Demonstração → Recursos avançados → Cenários de teste**. Escolha **Demonstração principal** e **Carregar cenário**. Em **Configurar avaliação**, use o modo **Moderado** para conduzir os dois lados. Envie a mensagem preparada de Mariana, confira local, horário e opções e escolha **Pedir à Lia**.
2. Abra a conversa de Lia pelo botão **⇄** da faixa. Aceite o pedido inicial. Volte à cliente, consulte as condições e abra a negociação. Experimente uma revisão de preço, confira a prévia, envie e aceite a revisão vigente na perspectiva destinatária. Uma proposta só enviada ainda aguarda resposta.
3. Na cliente, escolha **Seguir com a reserva → Ver pagamento** e confirme o sinal com Pix ou cartão **de teste**. Aguarde a confirmação da reserva. Se for mantido o valor original de R$ 190 só de mão de obra, o sinal é R$ 38 e o saldo previsto R$ 152. Uma revisão muda a composição exibida.
4. Em **Recursos avançados → Sessão e relógio**, escolha **Avançar para depois do serviço**. Como profissional, toque em **Concluí**, mantenha o valor acordado e escolha **Só mão de obra**. Como cliente, confira a composição, escolha **Está certo**, abra **Ver pagamento**, quite o saldo simulado e avalie. Confira o recibo e o estado final.
5. Para entrar livremente em cada canal, use **Menu de Demonstração → Conversar como → Cliente/Profissional** ou a lista de conversas. No atendimento em curso, a faixa **⇄** mantém o vínculo com a contraparte do pedido. Para reiniciar, abra **Reiniciar demonstração**. **Reiniciar interface** limpa a conversa visível e mantém contas e pedidos. **Restaurar demonstração** apaga a rodada atual e conserva o tema. **Encerrar teste** apaga todas as rodadas e o tema. Guarde os eventos antes de apagar uma rodada de evidência.

**Percursos opcionais.** No canal **Seu Zé | Prestadores**, use **Minha conta** para editar a agenda, demonstrar as condições de fim de semana ou **Plano Pro → Gerenciar plano**. Para demonstrar contestação, carregue **Pós-serviço: valor, pagamento e avaliação**, escolha **Tem algo errado** e acompanhe o protocolo em **Recursos avançados → Operação ZeTech**. Mostre a proposta de revisão e o aceite das partes. Para cadastro e recuperação, use uma rodada própria e não fotografe códigos ou senhas. O modo **Individual** permite demonstrar a resposta automática identificada como tal.

Preencha `manual/inspecao.csv` na pasta da homologação. Use uma linha por item e equipamento, indicando data, URL local ou pública, aparelho, sistema, navegador e versão, tema, dimensões conhecidas, tecnologia assistiva efetivamente usada, observado, resultado e caminho de captura. Valores possíveis incluem **aprovado**, **parcial**, **falhou**, **indisponível** e **pendente**.

A ficha já inclui duas linhas TM01, uma para Bruno e Elias até a avaliação e outra para recusa, mediação e aceite das partes. Use o protocolo e as capturas de cada rodada nas respectivas linhas. A ficha traz também uma linha para a revisão do valor de Bruno e Joana, com o [roteiro manual próprio](consolidacao-v6-12-revisao-valor.md#roteiro-manual), e uma para a D12c, com o item abaixo.

- [ ] Abrir a publicação em sessão limpa, observar entrada, imagens e avatar, nome e perfil dos dois canais, recursos quebrados, carregamento e controle de reinício.
- [ ] Testar claro e escuro, tela pequena, rolagem até a última ação, abertura/fechamento de formulários, mensagem de erro, foco visível, Tab, Shift+Tab e Esc. Recarregar e retomar o mesmo pedido. Inspecionar o aviso de simulação e o acesso à privacidade.
- [ ] Executar o percurso principal acima. Registrar o estado do pedido e o valor antes da negociação, depois do aceite, depois do sinal e após a quitação. Verificar recibo e avaliação.
- [ ] Demonstrar agenda M08, horário ocupado, consulta de feriado desconhecido e remarcação consensual. Conferir o valor anteriormente aceito, a nova condição e o sinal preservado. Conferir cancelamento em rodada própria.
- [ ] Conferir cadastro/recuperação e retomada na conta correta, plano gratuito/Pro, contestação, protocolo, revisão pela contraparte e indicadores da Operação.
- [ ] **TM01 · Bruno e Elias.** Em sessão local isolada, carregue **Cliente novo com cadastro** e selecione modo **Moderado**. O cenário começa em 02/12/2026, quarta-feira às 10h. Substitua a mensagem preenchida pelo pedido de instalação de prateleira em Caxias do Sul, amanhã à tarde. Escolha Elias e conclua o cadastro fictício de Bruno. Aceite o pedido como Elias, negocie **R$ 170** como Bruno, aceite a proposta como Elias e confirme o sinal de **R$ 34** como Bruno. Avance para depois do serviço. Como Elias, toque em **Concluí → Outro valor**, informe **R$ 200** de mão de obra e acrescente **R$ 60** de materiais fora da composição original. Como Bruno, toque em **Confirmar realização**, recarregue, toque em **Solicitar revisão**, que abre o formulário, e use **Enviar solicitação**. Verifique que o saldo segue bloqueado. Como Elias, confira **Corrigir valor** e **Justificar valor**. Na revisão justificando R$ 260, compare acordo original, rubricas, total, sinal e **R$ 226** de saldo, e aceite as condições da revisão vigente como Bruno. Pague no simulador, acompanhe a liquidação, recarregue e avalie. Confira na Operação e na conversa os **R$ 30** de comissão, os **R$ 230** de repasse total e a ausência de duplicidade de conclusão, sinal, saldo, comissão ou repasse. Registre os valores observados e o protocolo. Se a sessão original da V6-11 estiver disponível, faça o reteste de retomada numa cópia preservada.
- [ ] **TM01 · Recusa e mediação.** Em outra rodada, recuse a revisão, guarde o protocolo e confira a pausa da cobrança. Proponha uma revisão na Operação. Verifique a exigência de aceite de Elias e de Bruno antes de liberar a cobrança. Em um percurso de recusa, confirme que o sinal permanece e que a ocorrência pode voltar à mediação.
- [ ] **D12c · Luciana.** Em rodada própria, carregue **Cliente novo com cadastro** em **Cenários de teste** e use o modo **Moderado**. Em **Menu de Demonstração → Conversar como → Cliente → Trocar conta**, escolha **Helena Martins** e envie "Minha torneira está pingando em Rio dos Cedros, amanhã à tarde.". Depois da resposta sem oferta, envie "O conserto continua em Rio dos Cedros. O que posso fazer?". Confira a torneira em Rio dos Cedros e a mensagem de que nada foi cobrado. Não podem aparecer cortina nem Marta. Envie "E a cortina?", toque em **Manter o atual** e confira o pedido mantido. Em outra rodada, compare com "Esquece a torneira, quero instalar uma cortina.", que troca direto.
- [ ] Em aparelho físico disponível, anotar teclado virtual, orientação, rolagem, zoom e eventuais recursos utilizados, como VoiceOver ou TalkBack. Registrar equipamento indisponível e viewport simulado com essas classificações. Uma inspeção estática ou automatizada não registra uso de tecnologia assistiva.

Os viewports programados são 360 × 640, 375 × 812, 412 × 915 e 1280 × 860 em uma distribuição de temas. A inspeção visual e a demonstração da banca complementam essa amostra. A repetição manual dos 40 roteiros é dispensável.

## Critérios de aceite e arquivos para devolução

| Dimensão | Evidência esperada para decisão de Braian |
|---|---|
| Domínio, navegador e verificador | Suítes integrais sem falhas não justificadas, verificador sem falhas e cada skip identificado. Ler os logs, inclusive possíveis motores indisponíveis. |
| Matriz e CSP | 40/40 aprovadas em cada um dos três motores, todas as expectativas legítimas atendidas e nenhuma recusa CSP indevida. Examinar motivo de parcial, falha ou bloqueio. |
| Contratos e relatórios | Coerência dos eventos, origem, estado, centavos e vínculos; nenhum pagamento, repasse ou conversão duplicados. Checkpoint, individuais, consolidado e relatório coerentes. Ler as contagens obtidas de verificações, eventos, capturas e CSVs vazios em seu contexto. |
| Versão e integridade | `matched` antes/depois no loopback, `verifiedCandidateId` final igual ao manifesto, versões e fontes estáveis, inventário e ZIP íntegros. A URL pública precisa de sua própria correspondência demonstrada. |
| Demonstração e documentação | Percurso acessível e utilizável nos ambientes efetivamente inspecionados, simulação e privacidade visíveis, limitações e evidências identificadas. |

Classifique ocorrências em defeito da aplicação, defeito do roteiro, limitação do ambiente/motor, falha de coleta, diferença de publicação ou evidência insuficiente. Anote impacto na demonstração e encaminhamento. Uma parcial continua parcial até a análise. Qualquer desvio residual não bloqueador requer decisão expressa de Braian.

**Pacote principal.** Devolver o ZIP original do kit indicado em `zip-principal-sha256.txt`. Ele reúne `resultados.json`, `resultados.csv`, `relatorio.html`, `publicacao.json` local, `candidato-antes/publicacao.json`, `candidato-depois/publicacao.json`, `cobertura.json`, `checkpoint.json`, `inventario-sha256.txt` e arquivos individuais de cada caso, eventos, logs, históricos e capturas disponíveis. Entregar também o checkpoint disponível se houver interrupção.

**Pacote complementar.** A pasta da coleta já reúne transcript, logs, códigos, versões, inventários antes/depois, estado e diff Git, SHA-256 do ZIP principal, leitura de integridade, manifesto V6, JSON do PythonAnywhere, diagnóstico CSP identificado e cópia desta consolidação. Guarde as capturas manuais pertinentes em `manual/` e preencha a planilha CSV criada ali. Para fechar o complemento após a inspeção, execute na mesma janela. O ZIP inicial permanece disponível.

```powershell
$v12Complementar = "$v12PastaLogs-manual-" + (Get-Date -Format 'yyyyMMdd-HHmmssfff') + '.zip'
Compress-Archive -Path "$v12PastaLogs\*" -DestinationPath $v12Complementar -ErrorAction Stop
Get-FileHash -LiteralPath $v12Complementar -Algorithm SHA256 -ErrorAction Stop | Format-List Algorithm,Hash,Path
Get-Content -LiteralPath (Join-Path $v12PastaLogs 'zip-principal-sha256.txt')
```

Para seleção acadêmica, priorize as capturas já produzidas de entrada e perfil comercial, oferta e escolha no cliente, pedido recebido pelo profissional, prévia da negociação, contraproposta e aceite, sinal e reserva, agenda, Pro, conclusão física e saldo, contestação e Operação. Registre o ID da rodada, o cenário, o motor e a etapa de cada imagem selecionada. Recorte ou oculte informação privada antes de inseri-la em material de apresentação.

A pesquisa exploratória e os feedbacks efetivamente recebidos conservam as fontes originais. Os 21 perfis são fictícios, as 120 execuções planejadas são técnicas e as inspeções manuais terão autoria e equipamento próprios. A hipótese comercial e as finanças simuladas exigem validação diferente da aprovação técnica. A atualização de Business Plan, Business Deck, Pitch Investor e vídeo fica para depois do aceite.

**V6-12 revisada e preparada para congelamento e homologação final. Revisão documental concluída no escopo informado. Aceite das alterações, aplicação autorizada de metadados GitHub, execução dos testes e confirmação da publicação pendentes de Braian.**
