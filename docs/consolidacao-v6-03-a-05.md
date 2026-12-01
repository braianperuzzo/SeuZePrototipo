# Consolidação V6-03, V6-04 e V6-05

Implementação pronta para validação manual na branch local `main`. A última conferência ocorreu em 1º de dezembro de 2026. As alterações permanecem na árvore de trabalho, sem commit, push ou publicação.

## V6-03 | Identidade e direcionamento

**Seu Zé** recebe pedidos de clientes. **Seu Zé | Prestadores** atende quem oferece serviços, quer se cadastrar ou acessar uma conta profissional. O diálogo explica que a conversa funciona no navegador. A lista de conversas e os atalhos permitem trocar de canal por escolha da pessoa. A regressão de retorno conferiu os dois perfis, suas sessões, os pedidos e as mensagens exibidas.

Helena Martins (SIM-C03) recebeu a orientação na própria página e seguiu até a oferta de hidráulica em Timbó, com a restrição de horário. Daniela Rocha (SIM-X01) obteve a orientação, abriu e fechou o perfil por teclado e chegou à oferta em Curitiba. Daniela é a persona do roteiro e usa intencionalmente a conta fictícia de Otávio. O kit agora verifica essa preparação. Os dois roteiros passaram em Chromium e Firefox. No WebKit todas as verificações funcionais passaram, mas o kit conservou os dois resultados **parciais** pelos registros de CSP. A investigação de CSP pertence à V6-11. [Relatório dos três navegadores](../SeuZeValidacaoV2/resultados/r-20261201081825274-6c8e/relatorio.html)

| Caso exploratório | Diagnóstico e resultado |
| --- | --- |
| V03, confiança | A expectativa histórica buscava “identidade”. A resposta já explicava a seleção e a análise cadastral. A versão atual cita área, região, horário e avaliações e esclarece o limite da análise. A oferta e o perfil deixaram de sugerir uma verificação real de identidade. |
| V08, pagamento | A resposta original explicava corretamente o Pix de teste, mas a expectativa buscava a palavra “pagamento”. O texto passou a nomear o pagamento e a explicar quando ele acontece. |
| V27, pintura da sala | O serviço já era reconhecido como fora do catálogo. O exemplo de torneira na mesma resposta confundia a recusa. A resposta agora informa somente as áreas atendidas. |
| V28, pintura do portão | O mesmo exemplo interferia na recusa da pintura do portão. A referência a “zona sul” continua sem atribuir cobertura por proximidade. |

O conjunto exploratório V4 preservou as expectativas originais. Resultado de 58/58 frases vigentes e 58/76 incluindo as 18 expectativas geográficas superadas pela D6.

## V6-04 | Cadastro e três falhas da execução anterior

| Falha | Causa, correção e comprovação |
| --- | --- |
| Confirmação de Carlos | Expectativa de texto desatualizada. O teste passou a exigir a mensagem que explica análise, liberação dos pedidos e acompanhamento. Continuou verificando a ausência de Carlos nas indicações antes da aprovação e o recebimento de pedido depois dela. |
| Armazenamento fora do módulo | Defeito de implementação. O módulo de armazenamento agora controla o rascunho por aba, rodada e perfil. Nome e e-mail ficam em memória durante o preenchimento. Somente escolhas estruturadas sobrevivem à recarga. O fluxo limpa o rascunho no envio e na saída da conta. A restauração limpa a rodada correta inclusive na primeira execução, em que o identificador da avaliação difere da chave do banco. O encerramento do teste limpa todas as rodadas. As regressões cobrem armazenamento disponível e bloqueado. |
| Nota nula de Bruno | Erro na seleção do registro pelo teste. Bruno avaliou o pedido P1 com nota 5, enquanto a asserção lia o P4 por ser o último pedido concluído da lista. O teste acompanha o ID desde o envio, aguarda a nota e a gravação, recarrega e consulta o histórico. O percurso corrigido passou três vezes consecutivas e voltou a passar na retomada. |

O cadastro passou em 375 e 1280 px, com validação, retomada, prevenção de duplicidade, consulta da situação e aprovação pela Operação. O teste estático original voltou a passar com a regra de armazenamento intacta. As regressões de senha da V6-06 também passaram.

## V6-05 | Descoberta, adesão e gerenciamento do Pro

O diagnóstico de M04 identificou duas barreiras reproduzíveis. A consulta pelo cliente não oferecia um caminho ao canal profissional. Em **Minha conta**, a tela dizia que a assinatura inexistia, apesar de a conversa já aceitar adesão. Isso explica dificuldades possíveis, sem atribuir ao participante um percurso que não foi observado.

- **Descoberta.** A conversa responde sobre preço, benefícios, situação e vigência. O cliente recebe um atalho explícito. No canal profissional, a pessoa pode usar **Minha conta → Plano Pro → Gerenciar plano** ou chegar pela tentativa de usar um recurso exclusivo.
- **Elegibilidade.** Quem chega sem conta pode entrar ou iniciar o cadastro. Um cadastro em análise recebe a situação e o requisito de habilitação. A sessão expirada pede acesso antes de mostrar a assinatura. A oferta pertence ao perfil e ao canal que a receberam.
- **Contratação.** O prestador habilitado vê o preço de R$ 39,90 por mês, a renovação manual, os extras e o que permanece no gratuito. **Assinar** gera a cobrança da mensalidade. **Pagar no teste** solicita o pagamento. Só a confirmação válida do provedor ativa o período. Recarga, repetição e troca de canal conservam a mesma obrigação. Uma tentativa recusada ou vencida pode gerar novo código sem duplicar a assinatura ou o recebimento.
- **Gerenciamento.** Uma adesão pendente permite consultar o pagamento ou desistir. Cancelar um período pago preserva os benefícios até o vencimento. Desistir de uma renovação pendente conserva o período já pago. O gratuito mantém histórico, agenda básica, atendimentos e ganhos. O Pro acrescenta agenda em lote, perfil ampliado e indicadores mensais, com a mesma comissão e ordem de indicação.

## Verificações e evidências

| Verificação pontual | Resultado |
| --- | --- |
| Domínio, cadastro, diálogo, segurança de sessão, Flows e regras estáticas selecionadas | 27 aprovados. A seleção principal passou nos 23 testes, incluindo os dois subtestes do rascunho. As quatro verificações finais de conteúdo da interface, documentação e privacidade também passaram. |
| Navegador do projeto, Chromium | 9 aprovados. Inclui identidade, retorno pela lista, cadastro em dois tamanhos, os três percursos até a avaliação, renovação e retomada do Pro. As duas regressões financeiras foram repetidas após a última alteração na folha de pagamento e passaram, incluindo recarga durante confirmação pausada. |
| Kit em desktop escuro, Chromium, 1280 × 860 | 10/10 aprovados. Quatro caminhos de cadastro e seis do Pro, incluindo Lia (SIM-P02), Joana (SIM-P03) e Ana (SIM-P04). [Relatório](../SeuZeValidacaoV2/resultados/r-20261201082743181-e3e6/relatorio.html) |
| Repetição final das três personas do Pro em telas estreitas | 3/3 aprovadas em 360, 375 e 412 px. [Relatório](../SeuZeValidacaoV2/resultados/r-20261201083400032-76af/relatorio.html) |
| Verificador do kit | Catálogo de 21 personas e 40 roteiros conferido. 21 testes aprovados, zero falhas e um teste de link simbólico pulado porque o ambiente não permitiu criá-lo. |
| Git | `git diff --check` terminou com código 0. O Git emitiu avisos de normalização LF/CRLF no Windows. |

**Inspeção visual com Playwright.** Na conta de Joana em 360 px, tema escuro, a situação e **Gerenciar plano** estavam visíveis. Na folha de pagamento em 375 px, tema claro, eram legíveis o valor, a finalidade e **Pagar no teste**. Em 1280 px, a oferta clara e as telas escuras de oferta, conta e pagamento apresentaram texto e ações sem corte ou sobreposição. As capturas são de viewports em computador. [Capturas de celular e desktop claro](../SeuZeValidacaoV2/resultados/r-20261201081910609-8c3f/relatorio.html) · [Capturas de desktop escuro](../SeuZeValidacaoV2/resultados/r-20261201082743181-e3e6/relatorio.html)

A validação integral de domínio e navegador fica para a execução manual. O kit foi direcionado exclusivamente aos cenários indicados. A bateria de 120 jornadas e a comparação com a publicação ficaram fora desta execução.

## Arquivos na árvore de trabalho

| Área | Arquivos |
| --- | --- |
| Conversa e interpretação | `public/js/dialog.js`, `public/js/nlu.js`, `public/js/interpretacao-regras.js`, `public/js/esquema-interpretacao.js` |
| Cadastro, conta, persistência e interface | `public/js/app.js`, `public/js/store.js`, `public/js/armazenamento.js`, `public/js/flows.js`, `public/js/data/flows.js`, `public/js/retomada.js`, `public/js/ui/folhas.js` |
| Assinatura e cobrança | `public/js/conversa/pro.js`, `public/js/conversa/pagamento.js`, `public/js/negocio/assinaturas.js`, `public/js/negocio/financeiro.js` |
| Testes e kit | `tests/armazenamento.test.js`, `tests/dialog.test.js`, `tests/negocio.test.js`, `tests/percursos.test.js`, `tests/browser/navegacao.test.js`, `SeuZeValidacaoV2/scenarios.cjs`, `SeuZeValidacaoV2/scenarios-personas.cjs` |
| Documentação técnica | `README.md`, `docs/mapa-de-telas.md`, `docs/consolidacao-v6-03-a-05.md` (novo) |

O Git também registra acréscimos de log do navegador em `debug.log`, já presentes no ponto de retomada e preservados. As evidências históricas e os documentos acadêmicos oficiais foram preservados.

## Comandos PowerShell para validação manual

Execute a partir da raiz do repositório. Neste computador, os navegadores Playwright estão no cache do usuário.

**1. Domínio e testes estáticos**

```powershell
node --test (Get-ChildItem tests -File -Filter '*.test.js').FullName
```

**2. Suíte de navegador**

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $env:LOCALAPPDATA 'ms-playwright'
node --test (Get-ChildItem tests/browser -File -Filter '*.test.js').FullName
```

**3. Verificação do kit**

```powershell
node SeuZeValidacaoV2/verify.cjs
```

**4. Cenários específicos**

Abra um terminal na raiz e mantenha o servidor local em execução.

```powershell
py -m http.server 8174 --bind 127.0.0.1 --directory public
```

Em outro terminal na mesma pasta, execute os blocos desejados.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $env:LOCALAPPDATA 'ms-playwright'
$kitLocal = @('--url', 'http://127.0.0.1:8174', '--skip-build', '--headless')

# V6-03, Helena e Daniela nos três motores
node SeuZeValidacaoV2/run.cjs @kitLocal --browser all --scenario 'persona-c03-helena,persona-x01-daniela'

# V6-04, descoberta e cadastro completo
node SeuZeValidacaoV2/run.cjs @kitLocal --scenario 'cadastro-descoberta-sem-cidade,cadastro-descoberta-com-cidade,cadastro-descoberta-individual,cadastro-profissional-completo'

# V6-05, seis entradas e estados do Pro
node SeuZeValidacaoV2/run.cjs @kitLocal --desktop --theme dark --scenario 'pro-perspectiva-cliente,pro-sem-cadastro-profissional,pro-profissional-habilitado,persona-p02-lia,persona-p03-joana,persona-p04-ana'

# Regressões pontuais das três etapas no projeto
node --test --test-name-pattern='V6-03|V6-04|V6-05|percurso 4|percurso 5|A06: Pro|profissional novo: cadastro em análise|nenhuma API de rede' tests/dialog.test.js tests/percursos.test.js tests/negocio.test.js tests/armazenamento.test.js tests/estaticos.test.js
node --test --test-name-pattern='V6-04 cadastro livre|V6-05: pagamento|atalhos entre canais|identifica corretamente os canais|5.3 com o atalho|A06: renovar' tests/browser/navegacao.test.js
```
