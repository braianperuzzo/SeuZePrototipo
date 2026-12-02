# Verificação do pacote 2 antes da entrega

A V6-11 foi aceita na rodada dirigida `r-20261202012838368-3980` (DEC39/F45). A V6-12 aguarda as suítes integrais, o verificador, a matriz de 40 cenários em três motores e a comparação da publicação com `reference-build-v6.json`. No ZIP principal, leia a identificação local em `publicacao.json` e as duas comparações em `candidato-antes/` e `candidato-depois/`. O comparativo do PythonAnywhere fica no ZIP complementar em `publicacao/publicacao.json`. O roteiro PowerShell identifica a rodada pelo caminho anunciado no próprio log e confere os hashes internos do ZIP. [Execução, checklist e evidências da V6-12](../docs/consolidacao-v6-12.md).

A partir da seção seguinte, as verificações e os comandos descrevem a preparação histórica do pacote com a referência V5.

## Verificação local efetivamente realizada

O comando `node verify.cjs`, também disponível como `npm.cmd run check`, passou no ambiente de preparação com Node.js 24.22.3. Ele verifica:

- Sintaxe dos arquivos `.cjs` do pacote, de `lib` e de `tests`.
- Catálogo de 21 perfis fictícios, com IDs únicos.
- Catálogo de 40 cenários, com IDs únicos, funções de execução e referências a perfis existentes: 21 por perfis, 10 regressões e 9 de base. A bateria TCC padrão reúne os 21 por perfis e as 10 regressões.
- **22 testes locais aprovados**, sendo 12 de relatório e 10 de comparação da publicação.

Os testes de relatório cobrem os estados funcionais, escape de conteúdo HTML, proteção de células CSV, geração e integridade do ZIP, inventário SHA-256, validação de caminhos e artefatos, rejeição de links simbólicos, cenário vazio, fichas, passos, achados, vínculos de evidência e separação entre rastreabilidade e resultado funcional.

Os testes de publicação usam respostas simuladas, sem rede e sem navegador executável. Cobrem o manifesto de 66 arquivos, correspondência integral, conteúdo alterado, as duas formas documentadas de `js/versao.js`, indisponibilidade de rede, resposta HTTP não comparável, referência de commit diferente, limite de duração, concorrência máxima e validação da URL.

Esses testes verificam o comportamento do pacote. Eles não executam os fluxos de cadastro, Pro, contratação ou pagamento contra a publicação.

## Checagem de fallback verificada

Foi executado no ambiente de preparação:

```text
node run.cjs --headless --skip-build --suite tcc
```

Como o executável de navegador estava indisponível, o executor produziu **31 cenários bloqueados, zero aprovados e zero falhas funcionais**. Ele gerou relatório HTML, resultados JSON e CSV, cobertura, inventário SHA-256 e ZIP, com código de saída de falha ou bloqueio.

Essa rodada verificou o tratamento da indisponibilidade do navegador e a geração dos arquivos de diagnóstico. Nenhum cenário da aplicação foi executado nela. O ZIP dessa checagem de infraestrutura não acompanha o pacote entregue nem representa uma nova rodada do protótipo.

## Revisão de integração e referência de código

Os contratos entre executor, coleta e cenários foram revisados com a fonte local correspondente ao commit `cbb59deae90bee144e530270eaa9f1b21b4a7894`. A cópia de `public/` contém 66 arquivos, conferidos por tamanho e hash de blob Git; o manifesto do pacote registra seus SHA-256.

Foram revisados o encerramento após timeout, a coleta de vídeos de múltiplas abas, a exportação de eventos, a preservação de erros, os passos com esperado e observado, a identificação da superfície capturada e o tratamento da publicação separadamente do resultado funcional.

A conferência direta de mensagens no motor local também ajudou a validar destinos e ofertas de roteiros específicos. Essa execução do motor sem interface não substitui o teste de seletores, foco, rolagem ou renderização em um navegador.

Durante a revisão, foram corrigidos no pacote três pontos de integração:

1. A falha de pagamento passou a conferir ausência de movimentações de caixa, preservando os lançamentos de comissão reconhecida e obrigação profissional que surgem na aprovação do fechamento.
2. A avaliação da oferta de Curitiba após mudança de município passou a distinguir a oferta vigente dos botões do histórico. Um botão antigo ainda habilitado pode ser registrado como achado de clareza, sem ser tratado automaticamente como oferta válida na nova cidade.
3. O teste de pagamento em duas abas passou a compartilhar a instalação do relógio e a avançá-lo uma vez por intervalo, com estabilização sequencial. O relógio do Playwright é compartilhado no contexto do navegador, conforme a [documentação da API Clock](https://playwright.dev/docs/api/class-clock).

Esses ajustes foram feitos na ferramenta de teste. Os arquivos originais da aplicação e a publicação foram preservados.

## Evidência real da primeira versão

A [rodada original enviada no chat](https://chatgpt.com/library?file_id=libfile_8bd11efccad8819182b3e062dca6437c&account_id=6ceb016a-66fd-4e28-bb03-bc96fc9ea17a), `rodada-2026-11-30T23-37-06-400Z-d1fa86.zip`, foi produzida no Windows e contém:

- 9 cenários e 58 verificações aprovadas.
- 53 capturas PNG, 9 vídeos WebM e 9 traces ZIP.
- 120 entradas do inventário SHA-256 conferidas; os artefatos referenciados foram encontrados.
- Traces com integridade ZIP conferida e vídeos legíveis pelo analisador de mídia.
- 34 eventos exportados ao todo, todos identificados como `script`, distribuídos entre preparação, participante, provedor, automação e Operação.

Os nove resultados de cenário daquela versão ficaram parciais. As 58 verificações aprovadas não removem os achados e limites da rodada, nem demonstram aprovação humana de usabilidade. Seis exportações continham apenas cabeçalho, coerentes com caminhos que não registram eventos naquela instrumentação; isso não foi classificado automaticamente como falha de exportação.

O [documento de análise e ajustes no Drive](https://docs.google.com/document/d/13fZ3Jy09YXQkSkHTZ-soZu4zCfKHxHHy-6n1GtGEjwA/edit) complementa o registro. As contagens acima pertencem à primeira rodada real e não são resultados antecipados da versão 2.

## Pendências registradas na preparação histórica

Os **31 cenários da bateria TCC da versão 2** ainda precisam rodar contra a publicação. O ambiente de preparação não dispunha de navegador executável; nenhum navegador foi baixado para esta revisão. A instalação informada no Windows inclui Node.js 26.13.1, npm 12.2.3 e os motores do Playwright 1.62.1, mas a compatibilidade e os resultados desta bateria dependem da execução efetiva.

Permanecem por confirmar nessa rodada:

- A navegação completa dos novos cenários pela interface publicada.
- As capturas da superfície correta e a rolagem de formulários e telas longas em cada tamanho utilizado.
- A gravação e consolidação dos vídeos e traces dos novos caminhos, inclusive o teste de duas abas.
- A correspondência dos 66 arquivos públicos da publicação com o manifesto, por `publicacao.json`.
- O resultado do caso de recuperação de acesso no Firefox, quando esse caso for efetivamente executado nesse navegador.

O pacote inclui o caso de recuperação e permite selecionar Firefox. Isso não é evidência de que esse caso já passou no motor.

As dimensões e os temas distribuídos pelos perfis formam uma amostra visual. A presença dos roteiros, o resultado de `verify.cjs` e a checagem de fallback não certificam acessibilidade integral, funcionamento em aparelhos físicos ou facilidade de uso por pessoas.

## Comando da preparação histórica

Na pasta do pacote no Windows:

```powershell
npm.cmd install --no-fund --no-audit
npx.cmd playwright install chromium
npm.cmd test
```

A rodada produzirá seu próprio relatório e ZIP. Esses arquivos serão a base para distinguir falhas do aplicativo, diferenças de publicação, problemas do roteiro e limites do ambiente, mantendo dados e operações simulados identificados como tais.
