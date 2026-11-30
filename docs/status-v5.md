# Encerramento da V5

Revisão de 30/11/2026 sobre a `main` em `c661101`, após o merge do [PR #8](https://github.com/braianperuzzo/SeuZePrototipo/pull/8). A [especificação funcional e técnica](especificacao-v5.md) conserva os critérios A01–A14 e as decisões D1–D8. O [registro de arquitetura](arquitetura-v5.md) descreve o comportamento implementado para cada política ainda em estudo.

Os PRs #1–#3 registram o protótipo inicial e a V2. O #4 introduziu os formulários e a continuidade da conversa. O #5 estabeleceu as perspectivas e a apresentação da V4. Os PRs #6 e #7 introduziram o domínio e as jornadas da V5, e o #8 consolidou a retomada e as primeiras evidências de aceite. O GitHub conserva os autores e os commits dessas entregas. Não havia issues, comentários de revisão ou releases para atualizar na data da conferência. [Histórico dos PRs](https://github.com/braianperuzzo/SeuZePrototipo/pulls?q=is%3Apr+is%3Amerged)

## Verificação técnica

| Ensaio | Resultado |
| --- | --- |
| Node.js, conversa, domínio, persistência e publicação | 189 testes aprovados. A base integrada pelo PR #8 tinha 183. |
| Auditoria independente | 32 de 32 expectativas N01–N24 e C01–C08 atendidas. Os casos, o texto de origem e as expectativas do arquivo JSON permanecem idênticos aos da base. A suíte falha se qualquer caso divergir. |
| Navegador | 68 testes aprovados na execução com Chromium e WebKit. A verificação ampliada do Firefox foi executada à parte. |
| Compatibilidade | Chromium e WebKit no Linux concluíram o cadastro e a recuperação de senha. Firefox concluiu cadastro e escolha de profissional na primeira passagem. A repetição com recuperação expirou ao inicializar uma página no ambiente restrito. |
| Pacote e restauração | A versão integrada pelo #8 e o candidato foram preparados com o script em um remoto Git local. Os inventários SHA-256 conferiram os 66 arquivos do candidato e os 67 do build anterior. Após a troca de versão, o navegador abriu a mesma URL local em um contexto isolado e encontrou a oferta nos dois builds. A hospedagem pública continua dependente de autorização. |

Até a reserva, a conta recorrente ativa exigiu 3 ações e 4 mensagens do Seu Zé. Com a sessão expirada foram 6 ações e 5 mensagens. O cadastro novo exigiu 10 ações e 6 mensagens. Até a avaliação, o percurso de Bruno exigiu 26 toques, incluindo 6 nos controles, e o de Mariana exigiu 19, também com 6 nos controles. Todas as contagens vieram da automação da interface. Nenhuma pessoa foi recrutada ou avaliada nesta revisão.

## Matriz de aceite

| Critério | Estado | Evidência e limite |
| --- | --- | --- |
| A01 · Contratação direta | Atendido | Mariana e Lia percorrem solicitação, aceite, reserva, conclusão, aprovação, pagamento, recibo e avaliação. Uma cobrança de R$ 190 gera uma comissão de R$ 28,50 e um repasse de R$ 161,50. |
| A02 · Negociação | Atendido | As duas perspectivas revisam a proposta antes de enviar. Preço, centavos, horário, diagnóstico e rubricas acompanham o acordo. Os testes exercitam contraproposta, recusa, expiração, acesso, recarga e restauração da reserva anterior. Rubricas com política pendente interrompem a cobrança. |
| A03 · Concorrência | Atendido | Três jornadas com duas abas exercitam contrapropostas sobre a mesma revisão, contas distintas na mesma vaga e pagamento simultâneo. Uma revisão, uma reserva e um repasse prevalecem. As operações conferem a titularidade e conservam a perspectiva da aba. |
| A04 · Divergência | Atendido | Contestação bloqueia a cobrança, abre protocolo e devolve a composição revisada à aprovação do cliente. Ausência de resposta entra na fila e admite um lembrete persistente. O silêncio mantém o fechamento pendente. |
| A05 · Provedor | Atendido no simulador | Falha, pausa, vencimento, nova tentativa, valor divergente e eventos repetidos ou fora de ordem foram exercitados. Em navegador houve recarga com pagamento pendente, falho, confirmado e liquidado, falha e reenvio de repasse, devolução anterior à transferência e conciliação posterior. Os lançamentos originais e suas reversões permanecem rastreáveis. |
| A06 · Pro | Atendido no simulador | Mensalidade de R$ 39,90 em cobrança própria, acesso após confirmação, renovação manual, cancelamento, expiração e confirmação duplicada. O navegador verificou a reserva anterior, o conflito mostrado na prévia da agenda em lote e as duas competências pagas. O teste de domínio conferiu o retorno à agenda básica após quatro semanas. |
| A07 · Oferta e perfil | Atendido | A busca exercita as três categorias em todos os municípios do catálogo, com resultados de zero a três profissionais, janela urgente, preço, ausência de resposta e recontratação. Cadastro habilitado, suspensão, prioridade inalterada pelo Pro e revalidação antes de enviar, aceitar e reservar têm cobertura. |
| A08 · Contas | Atendido no recorte local | Cadastro, duplicidade, acesso incorreto, troca de conta, sessão lembrada, saída, recuperação descartável, recargas e modo volátil. Uma transação IndexedDB foi abortada durante a migração. A origem V4 sobreviveu e a recarga seguinte concluiu a cópia. A recuperação passou em dois motores. |
| A09 · Região e mídia | Parcial | Catálogo IBGE, bairro homônimo, CEP inválido, ausente e fora do recorte, seleção manual e GPS simulado. O Chromium gravou com microfone sintético nas duas perspectivas e aceitou WAV após recusar um arquivo incompatível. Transcrição real em pt-BR, microfone físico e diálogos de permissão no aparelho continuam sem evidência. |
| A10 · Ocorrências e reputação | Atendido | Falta posterior ao horário, protocolo único, retorno da equipe e reabertura. A avaliação elegível entra uma vez no cálculo. Uma contestação conserva a nota durante a análise. Na decisão a equipe registra o fundamento. A avaliação no mês seguinte preserva a competência financeira. |
| A11 · Evidência | Atendido na verificação técnica | Repetição de cenários com identificadores distintos, exportação por lista positiva, denominadores por pedido, base nula, pseudônimos, origens e competências. O teste de navegador conferiu o relógio monotônico, o tempo ativo da Operação, ajuda e abandono por dificuldade após recarga. O coordenador fixa a inclusão antes de cada rodada humana. |
| A12 · Visual | Parcial | Quatro dimensões de apresentação, temas claro, escuro e automático, contraste, teclado e foco. A Operação aceitou ação de teclado com ampliação CSS de 200%. Safari e Chrome em aparelhos físicos, zoom nativo, teclado virtual, TalkBack e VoiceOver dependem de equipamentos. |
| A13 · Regressão | Parcial | Suítes de domínio e navegador abrangem as três jornadas até avaliação, múltiplos pedidos, interpretação conservadora, armazenamento indisponível, navegação relativa, temas, fila e rolagem. A repetição ampliada em Firefox e as verificações físicas de A12 permanecem abertas. |
| A14 · Publicação | Verificado localmente | Build identificável, inventário SHA-256 e retorno à versão anterior verificados em cópias separadas. A conferência da URL pública e do mapeamento real permanece para uma publicação autorizada. |

## Evidências da apresentação

Capturas técnicas em Chromium, com dados fictícios, preparadas a partir do pacote do build `0741b89`. O CSV usa o tipo de participante `script` e identifica separadamente as ações do provedor.

- [Cliente em 360 × 640, tema claro](v5-evidencias/cliente-360-claro.jpg)
- [Profissional em 375 × 812, tema escuro](v5-evidencias/profissional-375-escuro.jpg)
- [Recibo em 412 × 915, tema automático com sistema escuro](v5-evidencias/recibo-412-auto-escuro.jpg)
- [Operação em 1280 × 860, tema claro](v5-evidencias/operacao-1280-claro.jpg)
- [Amostra do CSV de eventos do pagamento](v5-evidencias/exemplo-eventos.csv)

## Publicação manual

Somente após autorização específica. Este trabalho usa branch própria e testes locais.

1. No PythonAnywhere, confirme o caminho de arquivos estáticos atual e guarde uma cópia da referência de versão. Use um checkout limpo na `main` e confira o commit aprovado em `origin/main`.
2. Execute `bash scripts/publicar.sh`. O script extrai apenas `public/` para uma pasta separada, grava o build em `js/versao.js` e valida `SHA256SUMS`. A cópia anterior, quando gerida pelo script, fica em `~/seuze-publicado.anterior`.
3. Em **Web → Static files**, aponte para a pasta de publicação e use **Reload** quando necessário. Confira o build em **Demo → Mostrar opções de teste**. A partir da pasta publicada, rode `sha256sum --check SHA256SUMS`. Compare um percurso curto com o build aprovado em uma janela separada.
4. Para voltar, aponte **Static files** para a pasta da versão anterior e use **Reload**. Voltar os arquivos não reverte IndexedDB. Use origem ou perfil de navegador isolado para comparar a V4 e a V5. Preserve a rodada antes de restaurar dados. O CSV é evidência de eventos e não restaura uma rodada.

O script só atua em pastas com sua própria marca. Confira o destino exibido antes de trocar o mapeamento.
