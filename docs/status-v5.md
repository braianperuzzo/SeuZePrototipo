# Estado da V5

## Ponto de retomada

A branch `codex/v5-finalizacao` partiu da `main` em `34f40a81e90b6a36fb39ea5c85d293855f84e4ae`. A consulta ao remoto retornou esse mesmo SHA. Os PRs [#5](https://github.com/braianperuzzo/SeuZePrototipo/pull/5), [#6](https://github.com/braianperuzzo/SeuZePrototipo/pull/6) e [#7](https://github.com/braianperuzzo/SeuZePrototipo/pull/7) registram a base visual da V4, a entrada do núcleo V5 e as fatias de negociação, Pro, áudio e avaliação. As condições de aceite são as da [especificação original](../PROMPT-CLAUDE-CODE-SEUZE-V5.md).

Os últimos pontos concluídos foram a reconstrução da negociação e do pagamento após recarga, o ajuste visual da Operação e a preservação do horário anterior durante a remarcação. A contratação direta de mão de obra, o pagamento de teste e a contestação estão reproduzíveis pelos cenários de fábrica. A homologação integral continua aberta nos itens abaixo.

## Testes e evidência

| Verificação | Base PR #7 | Retomada |
| --- | --- | --- |
| Node.js, domínio e conversa | 175 aprovados | 183 aprovados |
| Auditoria independente N01–N24 e C01–C08 | 13 de 32 expectativas atendidas | 32 de 32 expectativas atendidas, com o JSON original intacto |
| Navegador | 54 aprovados, 1 falha e 1 pulado | 57 aprovados, 0 falhas, 1 pulado |
| Publicação | Script validado em repositório temporário | Teste em repositório temporário cobre build, inventário, troca de versões e preservação do checkout |

Na base de navegador, `git archive` substituiu o marcador de versão pelo SHA e a expectativa de “Versão local” falhou por causa dessa forma de extração. A suíte da retomada roda no checkout e o pacote é verificado separadamente. No Debian 13, Firefox excedeu o tempo de inicialização e WebKit acusou bibliotecas de sistema ausentes. O teste de compatibilidade desses motores foi pulado. O conjunto independente é um relatório com verificações limitadas de texto e estado. Por exemplo, C05 confirma que a visita está marcada para amanhã. O teste adicional avança o relógio, registra uma falta e verifica que repetir o relato conserva um só protocolo.

Regressões específicas acrescentadas nesta rodada cobrem preço e vaga na mesma proposta, retorno após acesso nos dois lados da negociação, retomada de proposta/cobrança após recarga, intervalos sobrepostos, competência após avaliação no mês seguinte, ausência de cobrança de materiais e exclusão de IA e script do funil observado.

### Capturas e métricas

As capturas vieram do Chromium 151 no pacote do build `0e79be4`, com estados e dados fictícios. A jornada do recibo também verificou 19.000 centavos de pagamento, 2.850 de comissão e 16.150 de repasse confirmado no simulador. O [CSV de exemplo](v5-evidencias/exemplo-eventos.csv) contém um recorte dos eventos dessa execução técnica.

- [Cliente · 360×640 · claro](v5-evidencias/cliente-360-claro.jpg)
- [Profissional · 375×812 · escuro](v5-evidencias/profissional-375-escuro.jpg)
- [Cliente e recibo · 412×915 · automático com sistema escuro](v5-evidencias/recibo-412-auto-escuro.jpg)
- [Ocorrência aberta na Operação · 1280×860 · claro](v5-evidencias/operacao-1280-claro.jpg)

A suíte de métricas até a reserva registrou 3 ações e 4 mensagens do Seu Zé para a conta recorrente ativa, 6 e 5 para a recorrente com sessão expirada, 10 e 6 para o cadastro novo. A jornada técnica até a avaliação registrou 26 toques no percurso de Bruno (16 cliente, 4 profissional, 6 controles) e 19 no de Mariana (9 cliente, 4 profissional, 6 controles). Esses números são contagens automatizadas de interface, sem observações de participantes.

## Portões de aceite

| Portão | Estado | Evidência e lacuna |
| --- | --- | --- |
| A01 · Contratação direta | Atendido | Jornada com Lia e R$ 190, aceite, confirmação, conclusão, aprovação, recibo, comissão de R$ 28,50, repasse de R$ 161,50 e uma avaliação. Testes de domínio e navegador. |
| A02 · Negociação | Parcialmente atendido | R$ 155 às 16h, resposta pelo destinatário, contraproposta, validade, sessão e recarga exercitadas. O fluxo ainda precisa de revisão explícita antes do envio em toda entrada textual, negociação de outras rubricas e integração da remarcação pós-reserva com o acordo versionado. A reserva anterior continua ocupada durante a remarcação e é restaurada na recusa. |
| A03 · Concorrência | Parcialmente atendido | Testes cobrem intervalo sobreposto, disputa de revisão na persistência, titularidade e a mesma cobrança clicada em duas abas reais, com um pagamento e um repasse. Falta a jornada integrada de duas abas disputando a revisão da proposta e duas contas disputando a reserva. |
| A04 · Divergência | Parcialmente atendido | Contestação antes da cobrança, revisão corrigida, Operação e aprovação do cliente exercitadas. Falta lembrete persistente para ausência do cliente e seu encaminhamento completo à fila. |
| A05 · Provedor | Parcialmente atendido | Falha, expiração, nova tentativa, evento duplicado ou fora de ordem, valor divergente e estorno nos dois momentos cobertos no domínio. Recarga coberta para cobrança aberta. Falta navegador em todos os estados e conciliação/reenvio de repasse pela operação. |
| A06 · Pro | Parcialmente atendido | Cobrança separada, ativação pelo provedor, benefício, cancelamento, expiração e idempotência exercitados. Falta validar em navegador a renovação e os conflitos de agenda em lote com preservação da agenda já aplicada. |
| A07 · Oferta e perfil | Parcialmente atendido | Busca regional, zero oferta, preferência explícita em pedidos urgentes, perfis de fábrica, habilitação, suspensão e perda de vaga têm cobertura. Faltam prova integrada de todos os tamanhos de oferta por recorte e revisão da revalidação de elegibilidade em todos os comandos. |
| A08 · Contas | Parcialmente atendido | Cadastro, acesso, recarga, isolamento, sessão real, modo volátil, recuperação no domínio e migração têm cobertura. Faltam interrupção real da migração e recuperação completa em mais de um navegador. |
| A09 · Região e mídia | Parcialmente atendido | Catálogo IBGE, seleção manual, fallback após erro, GPS e áudio local no Chromium. Um ensaio adicional em Chromium recusou arquivo incompatível e aceitou um WAV com prévia e envio. Faltam CEP verificável, transcrição local, gravação nas duas perspectivas e permissões em dispositivo real. |
| A10 · Casos e reputação | Parcialmente atendido | Relato sem antecipar a falta, protocolo sem duplicata, contestação, retorno da equipe, avaliação única e competência de novembro preservada. Falta uma jornada completa de reabertura pelo titular e moderação de avaliação. |
| A11 · Evidência | Parcialmente atendido | CSV, pseudônimos, origem, denominadores, base nula, valores por evento, exclusão de IA/script do funil e persistência isolada de cenários repetidos têm cobertura. Faltam tempos monotônicos e trilha de assistência, abandono e tempo ativo da operação para as rodadas. |
| A12 · Visual | Parcialmente atendido | Quatro capturas e inspeção em Chromium, temas claro/escuro/automático, layout, contraste e teclado nos testes. Safari/WebKit, Firefox, zoom de 200%, teclado virtual, leitores de tela e aparelhos reais seguem sem homologação. |
| A13 · Regressão | Parcialmente atendido | As suítes existentes conservam segurança, proteção de acesso, três jornadas até avaliação, retomada, múltiplos pedidos, navegação relativa e fallback de armazenamento. Falta repetir a verificação de compatibilidade nos motores indisponíveis. |
| A14 · Publicação | Parcialmente atendido | Build identificável e `SHA256SUMS` verificados pelo teste local. A conferência da hospedagem, o teste pós-publicação e a restauração nela dependem de autorização e execução futuras. |

### Ordem para continuar

1. **Antes de rodada sem supervisão.** Concluir a revisão bilateral e integrar todas as formas de remarcação à mesma trilha versionada, incluindo o vencimento. Adicionar os ensaios integrados de concorrência e de revalidação de elegibilidade. Essas são condições de integridade dos pedidos.
2. **Antes do roteiro financeiro completo.** Exercitar retry, divergência, reabertura e repasse após reload em todas as perspectivas. Manter a discussão D1 a D7 conforme a [arquitetura](arquitetura-v5.md#limites-das-decisões).
3. **Antes de comparar participantes.** Completar a instrumentação de tempo e assistência, fixar critérios de inclusão e revisar instrumentação e CSV antes de qualquer coleta. A revisão desta entrega alterou textos com efeitos funcionais, como cadastro, pagamentos, propostas e suporte. Ainda falta o inventário integral de microtexto, rótulos e estados vazios.
4. **Antes de homologar visual e mídia.** Repetir casos em Firefox, Safari/WebKit e celular real. Ampliar a revisão de zoom, leitores de tela, seleção de arquivo, permissões, importação e áudio nos dois papéis.

## Publicação manual

Somente após autorização específica. Este trabalho usa branch própria e testes locais.

1. No PythonAnywhere, confirme o caminho de arquivos estáticos atual e guarde uma cópia da referência de versão. Use um checkout limpo na `main` e confira o commit aprovado em `origin/main`.
2. Execute `bash scripts/publicar.sh`. O script extrai apenas `public/` para uma pasta separada, grava o build em `js/versao.js` e valida `SHA256SUMS`. A cópia anterior, quando gerida pelo script, fica em `~/seuze-publicado.anterior`.
3. Em **Web → Static files**, aponte para a pasta de publicação e use **Reload** quando necessário. Confira o build em **Demo → Mostrar opções de teste**. A partir da pasta publicada, rode `sha256sum --check SHA256SUMS`. Compare um percurso curto com o build aprovado em uma janela separada.
4. Para voltar, aponte **Static files** para a pasta da versão anterior e use **Reload**. Voltar os arquivos não reverte IndexedDB. Use origem ou perfil de navegador isolado para comparar a V4 e a V5. Preserve a rodada antes de restaurar dados. O CSV é evidência de eventos e não restaura uma rodada.

O script só atua em pastas com sua própria marca. Confira o destino exibido antes de trocar o mapeamento.
