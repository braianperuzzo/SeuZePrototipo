# Decisões da versão 3

Registro da linha de base, das decisões menores que a especificação da v3 não cobre por completo e dos resultados. Cada decisão traz o motivo e a alternativa descartada.

## Linha de base (etapa 0)

- Commit base: `f7761c2` (merge do PR #3 na `main`, posterior a `4727035`), branch `v3-conversa-flows`.
- Node.js 26.13.1, Playwright 1.62.1 (instalado só para os testes).
- Testes da v2 antes de qualquer mudança:
  - `node --test tests/*.test.js`: 99 testes, 99 aprovados, 0 falhas.
  - `node --test tests/browser/navegacao.test.js`: 30 testes, 30 aprovados, 0 falhas (Chromium).
- Medição da v2 pelo critério da seção 5.10, com a mensagem de referência ("Oi, preciso de um encanador para consertar uma torneira que está pingando. Moro no Centro e queria amanhã à tarde."), relógio em quarta 02/12/2026 10:00, na interface a 375 x 812:

| Jornada da v2 até a confirmação | Ações do cliente | Mensagens do Seu Zé |
| --- | --- | --- |
| Única (a v2 não tem contas) | 8: enviar mensagem, Seguir sem foto, Buscar profissionais, abrir a lista Escolher, marcar a linha, Enviar na lista, Enviar pedido, Confirmar | 13 |

A resposta do profissional foi simulada pelo painel Demo, que não conta como ação do cliente.

## Conjunto exploratório

`tests/exploratorio.json` foi escrito e versionado antes de qualquer mudança nas regras de interpretação, inclusive antes das correções B1 a B5. O commit que o criou está registrado abaixo, na seção de resultados. As frases e expectativas não são editadas depois desse commit; frases novas só podem ser acrescentadas ao fim.

Composição (91 frases): 15 com erros de digitação ou abreviações, 10 ambíguas, 10 correções, 10 com duas necessidades, 10 referências ao histórico, 10 mudanças de contexto, 15 descrições indiretas, 7 de risco (5 emergências e 2 falsos positivos) e 4 de urgência (3 falsos positivos com "agora" e 1 urgência real).
