# Arquitetura do entendimento das mensagens

No protótipo, o entendimento das mensagens é simulado por regras locais. **Não existe modelo de linguagem em execução** nem chamada a serviço externo. Este documento descreve como a camada foi separada e como, no produto, um interpretador baseado em modelo de linguagem poderia entrar no mesmo ponto, com salvaguardas.

## Camadas

| Ordem | Camada | Arquivo | Pode mudar estado? |
| --- | --- | --- | --- |
| 1 | Regras de risco (emergência: gás, fogo, cheiro de queimado, choque, água perto de eletricidade) | `interpretacao.avaliarRisco`, gatilhos em `data/catalogo.js` | Não; só bloqueia a conversa |
| 2 | Interpretador: texto e contexto viram um objeto estruturado | `interpretacao-regras.js` (com `nlu.js`) | Não |
| 3 | Validador de esquema: tipos, valores do catálogo e limites | `esquema-interpretacao.js` | Não |
| 4 | Orquestração: decide o próximo passo pelo objeto validado e pelo estado | `dialog.js` | Só por meio dos serviços |
| 5 | Serviços determinísticos: agenda, valores, estados do pedido, contas, sessão e armazenamento | `agenda.js`, `model.js`, `pedidos.js`, `contas.js`, `armazenamento.js` | Sim |

`interpretacao.js` expõe `interpretar(texto, contexto)` e escolhe a implementação por `config.INTERPRETADOR`. Nesta versão o único valor é `"regras"`. Um valor desconhecido devolve uma interpretação vazia, de confiança zero.

## Saída da interpretação

```
{
  intencoes: [ { tipo, confianca } ],
  pedidos: [ { categoria, problemaId, detalhes, tipo, urgencia, regiao,
               quando: { dia, periodo, depoisDe, antesDe, horario,
                         alternativas: [ { dia, periodo, depoisDe, antesDe, horario } ] } } ],
  referencias: { profissionalAnterior, enderecoSalvo, pedidoAnterior, pronome },
  correcoes: [ { campo, valor } ],
  ambiguidades: [ { campo, opcoes } ],
  mudancaDeAssunto,
  faltando: [ "problema" | "regiao" | "quando" ],
  confianca
}
```

Campos auxiliares documentados no validador: `escolha` (nome, posição ou critério), `valor`, `nota`, `servicoNaoAtendido`, `sinal`, `pergunta` e `normalizado`. Na v4 entraram `assunto` (pergunta geral: confiança, tempo de resposta, pagamento, cobertura ou recomendação), `foraDaArea` (cidade real ou região que a demonstração não tem) e `quando.alternativas` ("sábado de manhã ou depois das 17h"). Categorias, problemas, regiões, códigos de detalhe e intenções só podem ser valores do catálogo; qualquer outra coisa invalida a saída inteira.

Se qualquer parte do motor lançar exceção, a barreira de erro do `store.js` mostra a mensagem digitada, responde "Não consegui entender essa. Pode me dizer de outro jeito?" e mantém a sessão anterior.

O contexto traz a etapa da conversa, o pedido em andamento e o último profissional citado. Só com sessão ativa ele inclui a conta (histórico e região). Sem sessão, referências ao histórico viram a intenção `precisa_acesso`, e a orquestração pede o PIN antes de usar qualquer dado da conta.

## Como um modelo de linguagem entraria no produto

1. **Mesmo ponto de entrada.** Um novo valor de `INTERPRETADOR` (por exemplo, `"modelo"`) chamaria um serviço no servidor, nunca no navegador, que devolveria o mesmo objeto da seção anterior, em formato estruturado.
2. **Mesmo esquema e mesma validação.** A saída do modelo passaria pelo `esquema-interpretacao.js` (ou pelo equivalente no servidor). Saída inválida, fora do catálogo ou com confiança baixa viraria confiança zero, e o Seu Zé perguntaria com opções em vez de agir.
3. **Regras de risco antes.** As regras de emergência continuariam sendo avaliadas antes do modelo e não poderiam ser desligadas por ele.
4. **Nada de ação sem toque.** O modelo só interpretaria. Enviar, confirmar, cancelar, remarcar ou mexer em dados da conta continuariam exigindo o toque ou a mensagem da própria pessoa e passando pelo guarda de sessão e pelas regras de versão do pedido.
5. **Dados mínimos.** O contexto enviado ao modelo seria o mesmo do protótipo: etapa, pedido estruturado e, só com sessão ativa, um resumo do histórico. Sem coordenadas, sem fotos e sem dados pessoais reais além do necessário.
6. **Registro e revisão humana.** Cada interpretação ficaria registrada (entrada, saída validada, decisão tomada) para auditoria, e uma amostra seria revisada por pessoas para medir acerto e corrigir o léxico, os exemplos e os limites.
7. **Medição com o mesmo conjunto.** O corpus de desenvolvimento e o conjunto exploratório (`tests/corpus.json`, `tests/exploratorio.json`) serviriam para comparar o interpretador por regras e o baseado em modelo antes de qualquer troca.

Nada disso existe no protótipo. O texto da interface nunca diz nem insinua que há um modelo em execução.

## Alternativas de evolução (não implementadas)

| Alternativa | Como seria | Por que não roda no protótipo |
| --- | --- | --- |
| Interpretação por modelo de linguagem com saída validada | O mesmo ponto de entrada (`INTERPRETADOR`), chamando um serviço no servidor que devolve o objeto acima em formato estruturado; a saída passa pelo mesmo validador de esquema e pelas mesmas regras de risco, que vêm antes | O protótipo não faz nenhuma requisição de rede depois da carga (CSP com `connect-src 'none'`); cada mensagem teria custo; as frases dos participantes sairiam do navegador, o que exigiria consentimento e cuidado com privacidade; e a demonstração precisa responder sempre igual à mesma frase, o que um modelo não garante |
| Avaliação offline de frases reais anonimizadas | Depois das rodadas com participantes, as frases (sem nomes, endereços ou qualquer dado pessoal) entrariam num conjunto fora do repositório público; cada falha viraria uma regra nova ou um exemplo, medida contra o corpus e os conjuntos exploratórios antes de entrar | As rodadas ainda não aconteceram, e o repositório é público: frases reais, mesmo anonimizadas, não ficam nele |
| Comparação entre os dois interpretadores | Rodar o corpus, o conjunto exploratório da v3 e o da v4 nos dois e comparar o acerto por campo e por grupo, com atenção especial a emergência, cancelamento e falsos positivos | Depende das duas alternativas acima |

Medidas desta versão, por regras locais: corpus de desenvolvimento com 225 de 225 frases; conjunto exploratório da v3 com 91 de 91; conjunto exploratório da v4 com 74 de 76 (detalhes em [decisoes-v4.md](decisoes-v4.md)). Esses números mostram que as frases previstas funcionam; não mostram que qualquer frase real funcionará.
