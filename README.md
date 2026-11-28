# Seu Zé

Protótipo navegável da ZeTech para a Parcial 4 do Startup One 2026.1 da FIAP. O Seu Zé foi concebido como um serviço de intermediação pelo WhatsApp. Este protótipo roda no navegador e demonstra a conversa de contratação de reparos residenciais sob as perspectivas do cliente e do profissional.

> Protótipo acadêmico | Dados fictícios | Nenhuma contratação real.

## Executar localmente

Clone o repositório ou baixe o ZIP pelo GitHub. Abra `public/index.html` diretamente no navegador, mantendo a pasta `public` completa. A experiência funciona offline e dispensa instalação e servidor. Para começar do zero, use **Reiniciar simulação** ou recarregue a página.

A página abre em uma conversa vazia. Digite **Oi** ou escreva do que precisa, como **Preciso de um encanador**, para começar. Você pode digitar durante toda a conversa, usar as opções de resposta ou descrever o problema em até 160 caracteres. Respostas como **Hoje à tarde** são reconhecidas quando se aplicam à etapa.

Quando o Seu Zé pedir uma foto, use o botão de anexo para enviar a imagem de demonstração que vem com o protótipo ou informe que prefere continuar sem foto. O anexo aparece como uma mensagem do cliente. Toque no nome ou no avatar de Seu Zé para consultar o perfil comercial simulado e a identificação acadêmica. Volte à conversa para continuar de onde parou.

Depois de enviar a solicitação, acompanhe a decisão na conversa do profissional ou use **Ver resposta simulada**. O aceite libera a confirmação pelo cliente. Depois da confirmação, é possível simular a conclusão.

Use os controles de perspectiva para alternar entre **Cliente** e **Profissional** no mesmo pedido. Para experimentar a conversa do profissional com um pedido pronto, escolha **Experiência isolada do profissional** em **Cenários de demonstração**. Os controles acadêmicos ficam fora das mensagens.

## Cenários reproduzíveis

| Objetivo | Como reproduzir | Resultado esperado |
| --- | --- | --- |
| Jornada completa | Em uma conversa vazia, envie **Oi**. Informe Hidráulica, Centro, hoje à tarde. Escolha Lia e veja a resposta simulada. | Lia aceita. Confirme a reserva e simule a conclusão. |
| Recuperar uma recusa | No mesmo cenário, solicite Rui e veja a resposta simulada. | Rui recusa. A nova lista mantém o pedido e mostra Joana, Lia e Bento. |
| Buscar sem oferta | Eletricidade, Vila Nova, hoje de manhã. | A busca exibe a ausência de profissionais compatíveis. |
| Corrigir a disponibilidade | No cenário sem oferta, edite apenas o dia para amanhã e busque novamente. | Nina e Ivo aparecem com a descrição preservada. |
| Avaliar um pedido | Abra **Cenários de demonstração** e escolha **Experiência isolada do profissional**. | A conversa do profissional recebe o pedido de Lia, sobre uma torneira pingando no Centro, hoje à tarde. É possível aceitar ou recusar na conversa. |

## Estrutura e decisões

- `public/index.html`, `public/css/`, `public/js/` e `public/assets/` compõem a aplicação estática em HTML, CSS e JavaScript. Os recursos e a identidade visual provisória são locais. As licenças das fontes Inter e Manrope acompanham os arquivos em `public/assets/`.
- A interface usa convenções de conversa comercial, com balões, horários, indicadores simulados de envio e leitura, campo de mensagem, respostas rápidas e listas interativas. Uma indicação breve de digitação antecede as respostas do Seu Zé.
- Regras locais usam a etapa e termos conhecidos para entender saudações, categorias, descrições, datas, períodos e ações comuns. Quando a mensagem é ambígua, o Seu Zé pede esclarecimento ou oferece as opções novamente. A simulação fica inteiramente no navegador, inclusive o anexo, sem acesso aos arquivos pessoais ou à câmera. O perfil exibe apenas informações definidas para o protótipo.
- O pedido é compartilhado entre as duas perspectivas. Cada conversa mantém seu histórico ao alternar entre elas. O pedido e os históricos ficam em memória e reiniciam ao recarregar a página.
- A busca usa uma agenda fictícia. Filtra categoria, região, dia, período, habilitação e recusas do pedido. Exibe até três opções, em ordem de horário e código. A seleção do profissional, o aceite, a confirmação do cliente e a conclusão são etapas distintas.
- O protótipo simula comunicação, disponibilidade, verificação e valores. O ticket de referência é R$ 190,00 e cada prestador tem seu próprio valor ilustrativo. A hipótese de comissão é de 15% sobre serviços concluídos, equivalente a R$ 28,50 no exemplo de R$ 190,00. O Plano Pro de R$ 39,90 mensais é opcional e não interfere nos resultados.
- `tests/` concentra as verificações técnicas. `docs/` contém o [roteiro de usabilidade](docs/validacao-usabilidade.md) e o modelo de registro das rodadas.

A conversa usa como referência as telas Android da listagem oficial do WhatsApp Business e as regras da Meta para respostas rápidas e listas interativas. O anexo abre uma imagem de demonstração local. O perfil comercial usa o avatar provisório do Seu Zé e reúne os dados disponíveis do projeto. [WhatsApp Business no Google Play](https://play.google.com/store/apps/details?id=com.whatsapp.w4b) · [Mensagens interativas na Meta](https://developers.facebook.com/docs/whatsapp/guides/interactive-messages?locale=pt_BR)

## Testes

Execute os testes automatizados das regras com Node.js 20 ou superior, na raiz do repositório:

```bash
node --test tests/model.test.js tests/replies.test.js
```

A suíte de navegação usa Playwright apenas durante os testes. Para executá-la:

```bash
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium --only-shell
node --test tests/browser/journeys.test.js
```

A suíte abre o HTML localmente em modo offline e também serve a pasta `public` em um subcaminho HTTP temporário para verificar os caminhos relativos. Para conferir a interface em outro navegador, teste a abertura vazia, respostas digitadas e guiadas, o retorno do perfil, o anexo simulado e o fluxo sem foto. Teste a alternância de perspectivas, a conclusão e o reinício em computador e em uma tela de 320 px. Observe o foco, a navegação por teclado e a rolagem do histórico. Em celular real, confira se é possível ler a última mensagem e enviar texto com o teclado virtual aberto.

## Versionamento

Trabalhe em uma branch de alteração no repositório `braianperuzzo/SeuZePrototipo`. Registre commits descritivos em português e abra um pull request para `main` pelo fluxo disponível no GitHub. Use o commit testado para identificar a versão nas rodadas de usabilidade.

O repositório é público. Mantenha documentos acadêmicos confidenciais, gravações, dados pessoais, credenciais e respostas individuais das pesquisas em um espaço privado separado.

## Publicar no PythonAnywhere

Publique a partir da `main` depois que ela incluir o commit validado.

1. Abra um console **Bash** no PythonAnywhere. Clone o repositório no seu diretório pessoal:

   ```bash
   cd ~
   git clone https://github.com/braianperuzzo/SeuZePrototipo.git
   cd SeuZePrototipo
   pwd
   ```

2. Na aba **Web**, escolha **Add a new web app**, selecione seu domínio e use **Manual configuration**. Se o painel solicitar uma versão do Python, escolha uma disponível. O protótipo é servido pelo mapeamento estático do painel.
3. Na seção **Static files** dessa aplicação, adicione o URL `/seuze/` e o diretório absoluto retornado por `pwd` com `/public` ao final, por exemplo `/home/SEU_USUARIO/SeuZePrototipo/public`. Mapeie somente `public`, mantendo `.git`, `tests` e `docs` fora da área publicada.
4. Clique em **Reload** e acesse `https://SEU_DOMINIO/seuze/index.html`, usando o domínio exibido na aba **Web**. Compartilhe o endereço completo, incluindo `index.html`.
5. Após novos commits na branch principal publicada, atualize a cópia com `git pull --ff-only origin main` no diretório `~/SeuZePrototipo`. Se a configuração da aba **Web** mudar, clique novamente em **Reload**. Se o navegador usar arquivos em cache, recarregue a página antes de validar.
6. Abra o endereço publicado em computador e celular. Confira o avatar no cabeçalho e no perfil, envie uma saudação e use a fotografia de demonstração no passo de anexo. Percorra uma solicitação até a confirmação e recarregue para conferir que a conversa volta a ficar vazia.

[Documentação do PythonAnywhere sobre mapeamento estático](https://help.pythonanywhere.com/pages/StaticFiles/).
