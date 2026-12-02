# Seu Zé · V6-12 preparada para homologação final

O Seu Zé é o protótipo navegável da ZeTech para o Startup One, do MBA em Gestão de TI da FIAP. O visitante descreve um problema de hidráulica, eletricidade ou pequenos reparos, consulta até três profissionais elegíveis e acompanha o atendimento. Cliente, profissional e Operação ZeTech consultam o mesmo pedido no navegador.

Use dados inventados. Todo serviço, cobrança, repasse e assinatura é de teste.

**Para a banca e o grupo**, abra a publicação em uma janela privada. Use **Menu de Demonstração → Recursos avançados → Cenários de teste → Demonstração principal → Carregar cenário**. O roteiro abaixo começa com um perfil fictício ativo. A identidade da publicação aguarda a comparação da V6-12. [Abrir Seu Zé](https://zetech.pythonanywhere.com/).

## Abrir e testar

Abra [public/index.html](public/index.html) ou sirva a pasta `public` a partir da raiz do repositório. O aplicativo usa HTML, CSS e JavaScript, sem etapa de build, servidor de aplicação ou instalação de dependências para abrir.

```bash
python3 -m http.server 8000 --directory public
```

Acesse [localhost:8000](http://localhost:8000/). A opção `?relogio=2026-12-02T10:00` fixa o ponto de partida do relógio de atendimento. O acesso usa tempo real.

## Percursos da demonstração

1. **Cliente.** No **Menu de Demonstração**, abra **Recursos avançados**, escolha **Cenários de teste** e carregue **Demonstração principal**. Em seguida, envie a mensagem preenchida e peça à Lia. As opções mostram a cidade coberta, o horário e a estimativa. Em um pedido já enviado, a mensagem “consigo 180” abre uma prévia. Confira valor, horário e condições e toque em **Enviar proposta**. Uma condição com horário só é enviada se a agenda tiver uma vaga compatível.
2. **Profissional.** Use **⇄** para abrir a conversa de quem recebeu o pedido. Toque em **Aceitar** e volte ao cliente. Use **Negociar valor** para revisar as condições ou **Seguir com a reserva** para avançar. Cada revisão exige o aceite do destinatário. Nas contratações novas, a reserva depende da confirmação do sinal de teste de 20% sobre os serviços líquidos de descontos. Materiais ficam fora da base. No modo **Moderado**, cada parte responde na sua perspectiva.
3. **Pagamento de teste.** Em **Recursos avançados**, abra **Sessão e relógio** e use **Avançar para depois do serviço**. Na conversa do profissional, toque em **Concluí**, confira o valor e escolha **Só mão de obra**. O cliente confere a composição, abre **Ver pagamento** e escolhe o meio de teste. O sinal é abatido do total e a comissão de 15% é calculada sobre a base final sem materiais. Para R$ 190 apenas de mão de obra, são R$ 38 de sinal, R$ 152 de saldo, R$ 28,50 de comissão e R$ 161,50 de repasse simulado.
4. **Operação.** No cenário **Pós-serviço**, toque em **Tem algo errado**, guarde o protocolo e abra **Operação ZeTech** em **Recursos avançados**. A equipe pode examinar e resolver a divergência. As conversas recebem o retorno conforme a ação registrada.
5. **Plano Pro.** Em **Seu Zé | Prestadores**, pergunte pelo Pro ou abra **Minha conta → Plano Pro → Gerenciar plano**. Uma conta habilitada pode assinar por R$ 39,90 mensais. O provedor simulado confirma o pagamento antes de liberar agenda em lote, perfil ampliado e indicadores mensais. A renovação é manual. O cancelamento mantém os extras até o fim do período pago. Pedidos, agenda básica, ganhos e histórico continuam disponíveis no gratuito.

Para mostrar as duas decisões, selecione **Configurar avaliação → Modo → Moderado** em **Recursos avançados**. Em **Individual**, o simulador pode responder pela parte ausente e registra sua origem. No menu, **Reiniciar demonstração → Reiniciar interface** limpa a conversa da tela e mantém contas e pedidos. **Restaurar demonstração** apaga a rodada atual e mantém o tema. **Encerrar teste** apaga todas as rodadas e o tema. Exporte os eventos antes de restaurar uma sessão que precise guardar.

Para homologar, use as instruções de duas janelas, o checklist e os critérios da consolidação. [Fechamento da V6-12](docs/consolidacao-v6-12.md) · [Kit de validação](SeuZeValidacaoV2/LEIA-ME.md).

## Contas, localização e mídia

- **Cadastro e acesso.** Use nome e e-mail fictícios, senha exclusiva para a demonstração e guarde o código de recuperação entregue no cadastro. Senhas novas aceitam frases de 15 a 128 caracteres, sem categorias obrigatórias; contas existentes continuam aceitando a senha já cadastrada. A validação local segue princípios da [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html). Esta autenticação é própria da demonstração e não equivale à segurança de produção. A opção **Manter conectado** vale por sete dias reais. Perfis de fábrica podem começar com sessão ativa e sem senha. O coordenador pode restaurar o acesso desses perfis pelos controles.
- **Persistência.** O IndexedDB mantém registros estruturados neste navegador, incluindo o cadastro de teste. A senha fica como verificador derivado com sal. Mensagens livres, fotos e áudio ficam na aba. Se o armazenamento falhar, a interface sinaliza o modo em memória. O isolamento entre contas e perspectivas é local ao navegador.
- **Localização.** Selecione uma cidade dos recortes RS, SC ou PR e informe o bairro. Os exemplos de CEP do catálogo local também permitem consultar o município. Um CEP fora da amostra pode ser substituído pela seleção manual. A solicitação de GPS é iniciada pelo usuário. Onde a malha local permite identificar um município, o usuário confirma o resultado. A seleção manual continua disponível.
- **Áudio.** Grave pelo microfone ou anexe um arquivo compatível de até 60 segundos e 10 MB. Ouça antes de enviar. O caminho padrão pede uma descrição digitada. O reconhecimento no aparelho depende de recurso local habilitado, idioma disponível e consentimento. Fotos e áudios não entram no CSV.

O cadastro utiliza e-mail fictício como identificador local. A recuperação usa o código entregue no cadastro. O protótipo não envia e-mail de confirmação. A lista de senhas comuns é local e limitada.

### Cadastro de prestadores

- Escreva “Sou eletricista e quero oferecer meus serviços” ou abra **Seu Zé | Prestadores** na lista de conversas. Nesse canal, escolha **Quero me cadastrar** ou **Já tenho conta**.
- O formulário pede nome, e-mail, senha e confirmação para criar a conta, áreas de serviço, cidades de uma região, dias, períodos, valor de referência e aceite dos termos. Indicar especialidades e manter a sessão aberta são opcionais.
- Ao fechar o formulário, nome e e-mail continuam disponíveis em memória até recarregar. As escolhas de serviços, cobertura, agenda e valor podem ser retomadas após recarregar na mesma aba, por perfil e rodada. Digite a senha e confirme os termos novamente ao retomar.
- A Operação ZeTech analisa o cadastro de demonstração. Durante a análise, é possível atualizar a disponibilidade. Se houver pendência ou rejeição, revise o perfil em **Minha conta** e salve para reenviar. Pergunte “Como está meu cadastro?” para acompanhar. Somente cadastros habilitados entram nas buscas de novos pedidos. A habilitação é simulada.
- A entrada livre oferece um cadastro de prestador por rodada local. Os perfis de demonstração, como o de Carlos, continuam disponíveis para roteiros específicos.

## Suítes

Requer Node.js 20 ou superior. Os testes de domínio e conversa usam o executor nativo do Node.js.

```bash
node --test tests/*.test.js
```

A suíte de domínio já inclui persistência, interpretação, corpus e regressões históricas.

```bash
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install --with-deps chromium firefox webkit
node --test tests/browser/*.test.js
```

No Linux, os navegadores também precisam das bibliotecas do sistema listadas pelo Playwright. As suítes cobrem `file://` e HTTP em subdiretório. As permissões de localização e microfone variam por navegador, contexto seguro e aparelho.

## Código, decisões e publicação

- [Auditoria intermediária da V6](docs/auditoria-intermediaria-v6.md)
- [Arquitetura técnica da V5](docs/arquitetura-v5.md)
- [Estado, aceite, evidências e continuidade](docs/status-v5.md)
- [Especificação original da V5](docs/especificacao-v5.md)
- [Mapa das telas da demonstração](docs/mapa-de-telas.md)
- [Histórico de decisões da V4](docs/decisoes-v4.md)

O roteiro de demonstração e as fichas acadêmicas da V4 foram preservados como registros daquela etapa. Para apresentar a versão atual, use os percursos e as regras de acesso descritos neste README.

A comparação por GET determina se a publicação atual precisa de atualização. O procedimento condicional preserva o endereço existente, fixa o commit público e descreve como restaurar a cópia anterior. [Decisão e restauração](docs/consolidacao-v6-12.md#publicação-existente).
