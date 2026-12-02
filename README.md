# Seu Zé

O Seu Zé é um protótipo web acadêmico da ZeTech para o Startup One, do MBA em Gestão de TI da FIAP. A demonstração reúne a busca por profissionais de hidráulica, eletricidade e pequenos reparos, a negociação e o acompanhamento do atendimento em uma conversa. Cliente, profissional e Operação ZeTech consultam o mesmo pedido no navegador.

Use dados inventados. Contas, cobranças, repasses e assinaturas são demonstrativos. A aplicação funciona no navegador, sem integração com WhatsApp, provedor real de pagamentos, autenticação de produção ou servidor multiusuário.

A demonstração publicada pode ser aberta em janela privada. Ela serve a referência homologada em 2 de dezembro de 2026, com a correção TM01: commit `1454d91`, tags `v6-12-homologacao` e `v6-12-publico`. A comparação HTTP da mesma data deu `matched`. Na história atual da `main`, o commit equivalente é `77334ef`. Depois dela vieram a corretiva da revisão do valor (`37d9ed6`, manifesto em `c2545eb`) e a correção D12c da continuidade após busca sem oferta. As duas formam o candidato final, que ainda não foi homologado nem publicado. [Situação do candidato](docs/consolidacao-v6-12.md#candidato-final-e-situação-da-publicação) · [Abrir Seu Zé](https://zetech.pythonanywhere.com/).

## Executar localmente

Use um navegador atual. A abertura direta é possível pelo HTML de entrada. Para servir a pasta `public` por HTTP, instale Python 3 e execute o comando a partir da raiz do repositório. [HTML de entrada](public/index.html).

```bash
python3 -m http.server 8186 --bind 127.0.0.1 --directory public
```

No Windows, use `py -3` ou `python` no lugar de `python3`, conforme a instalação. O parâmetro `?relogio=2026-12-02T10:00` fixa o início do relógio de atendimento. A sessão de acesso usa tempo real. [Servidor local](http://127.0.0.1:8186/).

## Percursos da demonstração

1. **Cliente.** No **Menu de Demonstração**, abra **Recursos avançados**, escolha **Cenários de teste** e carregue **Demonstração principal**. Em seguida, envie a mensagem preenchida e peça à Lia. As opções mostram a cidade coberta, o horário e a estimativa. Em um pedido já enviado, a mensagem “consigo 180” abre uma prévia. Confira valor, horário e condições e toque em **Enviar proposta**. Uma condição com horário só é enviada se a agenda tiver uma vaga compatível.
2. **Profissional.** Use **⇄** para abrir a conversa de quem recebeu o pedido. Toque em **Aceitar** e volte ao cliente. Use **Negociar valor** para revisar as condições ou **Seguir com a reserva** para avançar. Cada revisão exige o aceite do destinatário. Nas contratações novas, a reserva depende da confirmação do sinal de teste de 20% sobre os serviços líquidos de descontos. Materiais ficam fora da base. No modo **Moderado**, cada parte responde na sua perspectiva.
3. **Pagamento de teste.** Em **Recursos avançados**, abra **Sessão e relógio** e use **Avançar para depois do serviço**. Na conversa do profissional, toque em **Concluí**, confira o valor e escolha **Só mão de obra**. O cliente confere a composição, abre **Ver pagamento** e escolhe o meio de teste. O sinal é abatido do total e a comissão de 15% é calculada sobre a base final sem materiais. Para R$ 190 apenas de mão de obra, são R$ 38 de sinal, R$ 152 de saldo, R$ 28,50 de comissão e R$ 161,50 de repasse simulado.
4. **Revisão de valores e Operação.** No cenário **Pós-serviço**, toque em **Tem algo errado** para abrir um protocolo de divergência. No candidato V6-12, **Solicitar revisão** também fica disponível se a realização foi aprovada e a composição impede a cobrança. O prestador pode corrigir ou justificar os valores. Em **Recursos avançados → Operação ZeTech**, a equipe pode acompanhar o protocolo e propor mediação para aceite pelas partes.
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

## Arquitetura e diretórios

A entrega é estática, em HTML, CSS e JavaScript. Regras locais interpretam a mensagem. O diálogo orquestra os serviços de agenda, propostas, pedidos e financeiro. A persistência por rodada usa IndexedDB e coordena alterações entre abas do mesmo navegador. A interface mantém a conversa por perspectiva. [Entendimento das mensagens](docs/arquitetura-ia.md) · [Arquitetura na V5](docs/arquitetura-v5.md).

| Diretório | Conteúdo |
| --- | --- |
| [public/](public/) | Aplicação, regras de negócio, interfaces e recursos estáticos |
| [tests/](tests/) | Domínio, persistência, corpus, verificações estáticas e navegador |
| [SeuZeValidacaoV2/](SeuZeValidacaoV2/) | Kit ativo, matriz de cenários, comparação HTTP e geração de evidências |
| [SeuZeValidacao/](SeuZeValidacao/) | Kit original, mantido para leitura das rodadas históricas |
| [scripts/](scripts/) | Geração de recursos e referência, homologação e publicação |
| [docs/](docs/) | Arquitetura, decisões, critérios de aceite e registros por versão |

## Testes e homologação

As suítes requerem Node.js 20 ou superior. As verificações do script de publicação também usam Bash, Git e utilitários como `tar` e `sha256sum`. A partir da raiz, no PowerShell:

```powershell
node --test @(Get-ChildItem .\tests -File -Filter '*.test.js' | ForEach-Object FullName)
```

A suíte de domínio já inclui persistência, interpretação, corpus e regressões históricas.

```powershell
npm.cmd install --no-save --package-lock=false playwright@1.62.1
npm.cmd --prefix .\SeuZeValidacaoV2 ci
npx.cmd playwright install chromium firefox webkit
node --test @(Get-ChildItem .\tests\browser -File -Filter '*.test.js' | ForEach-Object FullName)
node .\SeuZeValidacaoV2\verify.cjs
```

No Linux, use `npm` e `npx`, instale as bibliotecas dos motores com `npx playwright install --with-deps chromium firefox webkit` e use os globs `tests/*.test.js` e `tests/browser/*.test.js` com `node --test`. As permissões de localização e microfone variam por navegador, contexto seguro e aparelho.

A homologação final usa o roteiro de duas janelas PowerShell, com 40 cenários em cada um de Chromium, Firefox e WebKit, além de inspeção manual e comparação HTTP isolada. [Comandos e critérios de aceite](docs/consolidacao-v6-12.md#homologação-em-duas-janelas-powershell).

## Documentação e evidências

- **V6-12** · [Consolidação, TM01 e checklist](docs/consolidacao-v6-12.md) · [Corretiva da revisão do valor](docs/consolidacao-v6-12-revisao-valor.md) · [D12c, continuidade sem oferta](docs/consolidacao-v6-12.md#d12c--continuidade-após-busca-sem-oferta) · [Mapa de telas](docs/mapa-de-telas.md) · [Guia do kit](SeuZeValidacaoV2/LEIA-ME.md)
- **Histórico da V6** · [Auditoria intermediária](docs/auditoria-intermediaria-v6.md) · [V6-03 a V6-05](docs/consolidacao-v6-03-a-05.md) · [V6-07](docs/consolidacao-v6-07.md) · [V6-08](docs/consolidacao-v6-08.md) · [V6-09](docs/consolidacao-v6-09.md) · [V6-10](docs/consolidacao-v6-10.md) · [Refinamento de experiência](docs/consolidacao-v6-refinamento-experiencia.md) · [V6-11](docs/consolidacao-v6-11.md)
- **Histórico da V5** · [Especificação](docs/especificacao-v5.md) · [Arquitetura](docs/arquitetura-v5.md) · [Aceite e evidências](docs/status-v5.md)
- **Histórico da V2 à V4** · [V2](docs/decisoes-v2.md) · [V3](docs/decisoes-v3.md) · [V4](docs/decisoes-v4.md) · [Roteiro](docs/roteiro-demonstracao.md) · [Fichas de usabilidade](docs/validacao-usabilidade.md)

Os dados locais podem ser apagados pelo navegador ou pelos controles da demonstração. Os resultados do kit representam execuções técnicas com perfis fictícios. A experiência em aparelhos reais e a avaliação por participantes têm registros próprios.

A comparação por GET determina se a publicação atual precisa de atualização. O procedimento condicional preserva o endereço existente, fixa o commit público e descreve como restaurar a cópia anterior. [Decisão e restauração](docs/consolidacao-v6-12.md#publicação-existente).

## Licenças e atribuições

A fonte Inter mantém a SIL Open Font License 1.1. Os dados municipais referenciam as APIs de Localidades e de Malhas do IBGE. A árvore atual tem avisos de componentes e fontes, com licença geral do projeto ainda sem declaração na raiz. [Licença da Inter](public/assets/licenca-inter.txt) · [Fonte e atribuição dos dados municipais](public/js/data/municipios.js).

As especificações e o histórico registram o apoio de ferramentas de IA no desenvolvimento e distinguem participação humana, simulada e técnica na avaliação acadêmica. O entendimento das mensagens na demonstração roda por regras locais. [Protocolo acadêmico da V5](docs/especificacao-v5.md) · [Histórico da especificação V2](https://github.com/braianperuzzo/SeuZePrototipo/commit/1050198ce67c85d5877b7eb904a6c0e6378b5174).
