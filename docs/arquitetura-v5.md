# Arquitetura do protótipo V5

A página carrega assets locais de `public/`. `app.js` e `ui/` recebem a ação. `store.js` executa o comando e controla a gravação. `dialog.js` coordena o fluxo e produz as mensagens. Os módulos de domínio validam e aplicam mudanças aos registros compartilhados por cliente, profissional e Operação ZeTech.

| Área | Código e responsabilidade |
| --- | --- |
| Interpretação | `nlu.js`, `interpretacao.js` e `esquema-interpretacao.js` extraem e validam dados sem escrever no domínio. Risco vem antes de busca, negociação, consulta e pagamento. |
| Identidade | `contas.js`, `segredos.js` e `negocio/acesso.js` cuidam de autoria, PBKDF2, sessão por perfil e recuperação. `retomada.js` projeta pedidos do titular. O comando após acesso revalida o pedido e as condições vigentes. |
| Persistência | `armazenamento.js` usa lista positiva e uma transação IndexedDB para comparar a revisão e gravar a rodada. `BroadcastChannel` avisa as outras abas. Falhas de persistência ficam visíveis. A migração lê o estado V4, mantém o tema e importa apenas registros elegíveis. PINs e cobranças retroativas ficam fora da migração. |
| Pedido e agenda | `model.js`, `pedidos.js` e `agenda.js` mantêm transições, consultas por conta, disponibilidade e horários. Intervalos são semiabertos. A duração padrão é 120 min. Uma ocupação antiga sem fim usa a duração padrão. |
| Propostas | `negocio/propostas.js` mantém revisões com autor, destinatário, vaga e validade. `conversa/negociacao.js` aplica uma revisão em aberto só com a resposta do destinatário. A vaga original continua vigente antes do aceite da proposta. A aceitação reconsulta a agenda. |
| Financeiro | `negocio/financeiro.js` usa centavos e separa aprovação, cobrança, confirmação do provedor, liquidação, repasse e estorno. `conversa/pagamento.js` projeta cobrança e recibo de teste. A competência da aprovação e o mês do pagamento e do repasse são independentes. A visão histórica de ganhos usa a data de conclusão. |
| Operação e Pro | `negocio/ocorrencias.js`, `conversa/operacao.js` e `ui/operacao.js` mantêm protocolo, fila e retorno às partes. `negocio/assinaturas.js` e `conversa/pro.js` cuidam da cobrança separada e do período dos benefícios. |
| Localização e mídia | `data/municipios.js` inclui fonte, versão e atribuição do IBGE. `negocio/localizacao.js` usa a malha local. `app.js` mantém os arquivos em memória, valida o áudio e inicia microfone só por ação do usuário. |
| Evidência | `negocio/eventos.js` mantém origens e participantes, exporta CSV por lista positiva e agrega pedidos distintos. Cada cenário iniciado cria um novo identificador, preserva a configuração de participante e registra seu estado inicial como seed. Eventos de IA, script, preparação, coordenação e automação ficam fora do funil humano por padrão. |

## Limites das decisões

| Decisão | Regra que o código exercita |
| --- | --- |
| D1 · Comissão | A demonstração usa 15% sobre mão de obra aprovada. Composição com outras rubricas é guardada e sinalizada com política pendente. O comando recusa uma nova cobrança para esse caso. Registros de teste anteriores são preservados. |
| D2 · Instrumento | Pix de teste depois da aprovação do valor. O texto copiável não é um payload Pix. Uma declaração em chat consulta estado. Somente evento do provedor simulado confirma pagamento. |
| D3 · Estorno | O fluxo de domínio trata estorno total antes do repasse. Depois do repasse, registra tratamento manual e preserva a transferência original. |
| D4 · Pro | A oferta de R$ 39,90, agenda em lote e resumo comparativo são demonstrativos. A renovação é manual. A assinatura é separada de qualquer pedido. |
| D5 · Dados | Cada navegador guarda suas rodadas. As contas compartilham a mesma origem local, com filtros de titularidade. Não há sincronização entre aparelhos. |
| D6 · Localização e áudio | Seleção manual, catálogo municipal local e áudio em memória. A transcrição externa foi removida. A opção local permanece desabilitada por padrão. |
| D7 · Prazos | `public/js/config.js` contém os prazos da demonstração. Avançar o cenário não adianta o relógio real da sessão. |
| D8 · Avaliação | Cenários e CSV permitem preparar a rodada. As métricas técnicas e os dados semeados não são resultados de participantes. |

Consulte os [portões de aceite, lacunas e testes de retomada](status-v5.md).
