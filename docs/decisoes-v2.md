# Decisões da versão 2

Registro das decisões menores tomadas durante a implementação da v2 que a especificação não cobre por completo. Cada item traz a decisão, o motivo e a alternativa descartada.

## Linha de base

- Commit base: `1050198` (posterior a `ddf25f9`), branch `v2-conversa-whatsapp`.
- Testes da v1 antes de qualquer mudança: `node --test tests/model.test.js tests/replies.test.js` com 21 testes, 21 aprovados, 0 falhas (Node.js 26.13.1).
- A suíte de navegação da v1 (`tests/browser/journeys.test.js`) depende de Playwright, instalado para esta etapa com `npm install --no-save --package-lock=false playwright@1.62.1`.
- O Node.js não estava instalado na máquina de desenvolvimento. Foi instalado o pacote oficial OpenJS.NodeJS.LTS pelo winget, com autorização do responsável.

## Decisões

| Decisão | Motivo | Alternativa descartada |
| --- | --- | --- |
| Cenários usam quarta 02/12/2026, terça 01/12/2026 e domingo 06/12/2026 | 03/12/2026, citado como exemplo, é uma quinta-feira | Usar 03/12 rotulado como quarta |
| `public/js/versao.js` fica no repositório com o valor "local" e não entra no `.gitignore` | Um script ausente gera erro 404 no console; a publicação sobrescreve o arquivo só no servidor | Ignorar o arquivo e aceitar o erro de console |
| `interactive-widget` removido da meta viewport | Gera aviso de console no WebKit; o ajuste ao teclado usa `visualViewport` | Manter a chave |
| Campos auxiliares no pedido: `problemaId`, `profissionalAnterior`, `vagaProposta`, `remarcacao`, `motivoRecusa` | Necessários para especialidade, "mesmo profissional", outro horário e remarcação | Guardar esses dados fora do pedido |
| Especialidade é a primeira chave da ordenação, exceto em pedido urgente | Urgente prioriza só o horário mais cedo | Especialidade também no urgente |
| Agenda com 2 horários de manhã e 2 à tarde por dia útil | "Depois das 16h" e "antes das 10" sempre encontram opções; ausência só nos casos previstos | 1 horário por período |
| "Depois das 16h" inclui 16:00; "antes das 10" exclui 10:00; "às 4" sem período vira 16:00 | Leitura mais comum na fala | Interpretação literal |
| "Fim de semana" vira o próximo sábado | Domingo não tem agenda | Pedir esclarecimento |
| Versão sobe em alteração material e quando uma solicitação enviada é retirada (trocar, ver outras após contraproposta) | Vence botões antigos do profissional | Subir a versão em toda transição |
| Comissão sem valor final usa a estimativa | Resposta a "quanto paga?" antes da conclusão | Não mostrar comissão antes |
| Botão Cancelar do aceite também pede confirmação | Mesma regra do cancelamento digitado | Cancelar direto |
| Novo pedido com outro em andamento cancela o anterior | Só um pedido em andamento por sessão | Manter dois em andamento |
| Resposta livre à pergunta de contexto é aceita como contexto; contexto presente no texto pula a pergunta | Pergunta é opcional e única | Reformular até entender |
| Balão do profissional é texto com avatar de iniciais | Não há componente oficial de cartão (nível C) | Mensagem de imagem |
| Hora do balão enviado em `#5f6f79` | `#667781` sobre `#d9fdd3` não atinge contraste AA | Manter a cor de referência |
| Pausa de 700 ms antes do "digitando" | Os tiques passam visivelmente por "entregue" | Digitar imediatamente |
| Arquivos extras: `cenarios.js`, `ui/icones.js`, `scripts/gerar-avatar.js` | Cenários testáveis em Node, ícones constantes, PNGs reproduzíveis | Embutir em `demo.js` e `telas.js` |
| Fonte Manrope e `marca.png` removidas | Sem uso; o avatar monograma substitui a marca | Manter arquivos sem uso |
| Com `AVATAR = "personagem"` e sem os arquivos, a sonda de imagem pode registrar 404 de rede, sem erro de JavaScript | Não há como verificar arquivo local sem requisição | Requisição por `fetch` (proibida) |
| Testes de navegação emulam `prefers-reduced-motion` | Animação de folha com relógio falso do Playwright desloca cliques | Esperas reais longas |
| Tema escuro implementado | Coube sem comprometer o restante e tem teste de contraste | Não implementar |
