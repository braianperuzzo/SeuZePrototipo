# Decisões da versão 2

Registro das decisões menores tomadas durante a implementação da v2 que a especificação não cobre por completo. Cada item traz a decisão, o motivo e a alternativa descartada.

## Linha de base

- Commit base: `1050198` (posterior a `ddf25f9`), branch `v2-conversa-whatsapp`.
- Testes da v1 antes de qualquer mudança: `node --test tests/model.test.js tests/replies.test.js` com 21 testes, 21 aprovados, 0 falhas (Node.js 26.13.1).
- A suíte de navegação da v1 (`tests/browser/journeys.test.js`) depende de Playwright, instalado para esta etapa com `npm install --no-save --package-lock=false playwright@1.62.1`.
- O Node.js não estava instalado na máquina de desenvolvimento. Foi instalado o pacote oficial OpenJS.NodeJS.LTS pelo winget, com autorização do responsável.

## Decisões
