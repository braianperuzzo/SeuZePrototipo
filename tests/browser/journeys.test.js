const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, resolve, sep } = require('node:path');
const { after, before, test } = require('node:test');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const categoryQuestion = 'Que tipo de serviço você precisa?';
const publicDirectory = resolve(__dirname, '../../public');
const fileUrl = pathToFileURL(resolve(publicDirectory, 'index.html')).href;
const staticPrefix = '/prototipo/';
const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
]);

let browser;
let server;
let staticUrl;

before(async () => {
  browser = await chromium.launch();
  server = createServer(async (request, response) => {
    const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
    if (!pathname.startsWith(staticPrefix)) {
      response.writeHead(pathname === '/favicon.ico' ? 204 : 404).end();
      return;
    }

    const localPath = resolve(publicDirectory, decodeURIComponent(pathname.slice(staticPrefix.length)));
    if (!localPath.startsWith(publicDirectory + sep)) {
      response.writeHead(404).end();
      return;
    }

    try {
      const content = await readFile(localPath);
      response.writeHead(200, { 'Content-Type': mimeTypes.get(extname(localPath)) ?? 'application/octet-stream' });
      response.end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
  staticUrl = 'http://127.0.0.1:' + server.address().port + staticPrefix + 'index.html';
});

after(async () => {
  await browser?.close();
  await new Promise((done) => server ? server.close(done) : done());
});

async function inBrowser(exercise, { viewport = { width: 1366, height: 900 }, http = false } = {}) {
  const url = http ? staticUrl : fileUrl;
  const origin = new URL(url).origin;
  const context = await browser.newContext({ offline: url === fileUrl, viewport });
  const page = await context.newPage();
  const errors = [];
  const externalRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      errors.push(response.status() + ' ' + response.url());
    }
  });
  page.on('request', (request) => {
    const requestUrl = new URL(request.url());
    if (/^https?:$/.test(requestUrl.protocol) && requestUrl.origin !== origin) {
      externalRequests.push(request.url());
    }
  });
  page.setDefaultTimeout(3000);

  try {
    await page.goto(url);
    await exercise(page);
    assert.deepEqual(errors, [], 'O navegador deve executar o fluxo sem erros');
    assert.deepEqual(externalRequests, [], 'A aplicação deve funcionar sem origens externas');
  } finally {
    await context.close();
  }
}

function button(page, name) {
  return page.getByRole('button', { name, exact: typeof name === 'string' });
}

async function see(page, value) {
  await page.getByText(value, { exact: typeof value === 'string' }).filter({ visible: true }).first().waitFor();
}

async function typeMessage(page, message, name = 'Digite uma mensagem') {
  await page.locator('.chat-thread:not([inert])').waitFor();
  const input = page.getByRole('textbox', { name });
  await input.fill(message);
  await input.press('Enter');
}

async function prepareRequest(page, {
  category = 'Hidráulica',
  description = 'Torneira da cozinha pingando há dois dias',
  region = 'Centro',
  day = 'Hoje',
  period = /Tarde.*13h.*18h/,
  photo = false,
} = {}) {
  await typeMessage(page, 'Oi');
  await button(page, category).click();
  await page.getByRole('textbox', { name: 'Descreva o que precisa' }).fill(description);
  await button(page, 'Enviar descrição').click();
  if (category === 'Hidráulica') {
    if (photo) {
      assert.equal(await page.locator('.chat-thread img').count(), 0);
      await button(page, 'Anexar imagem').click();
      await button(page, 'Enviar foto simulada').click();
    } else {
      await button(page, 'Continuar sem foto').click();
    }
  }
  await button(page, region).click();
  await button(page, day).click();
  await button(page, period).click();
}

async function seeStep(page, title) {
  await page.getByRole('heading', { name: title, exact: typeof title === 'string' }).waitFor();
}

async function search(page) {
  await button(page, 'Buscar profissionais').click();
  await seeStep(page, /^(Encontrei [1-3] profissio|Nenhum profissional disponível)/);
}

async function expectProfessionals(page, names) {
  const cards = page.locator('.person-card h3');
  if (names.length) {
    await cards.first().waitFor();
  }
  assert.deepEqual(await cards.allTextContents(), names);
}

async function requestProfessional(page, name) {
  await button(page, 'Ver opções').click();
  const options = page.getByRole('dialog', { name: 'Escolha um profissional' });
  await button(options, new RegExp('^Selecionar ' + name)).click();
  await button(page, 'Solicitar profissional').click();
  await seeStep(page, 'Aguardando resposta');
}

async function loadScenario(page, scenario) {
  await button(page, 'Cenários de demonstração').click();
  const dialog = page.getByRole('dialog', { name: 'Cenários de demonstração' });
  await button(dialog, new RegExp('^' + scenario)).click();
  await dialog.waitFor({ state: 'hidden' });
}

async function expectFittedLayout(page, label) {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert.ok(sizes.content <= sizes.viewport, 'Rolagem horizontal em ' + label);

  const clipped = await page.getByRole('button').evaluateAll((buttons, width) => {
    return buttons.filter((element) => {
      const bounds = element.getBoundingClientRect();
      return bounds.left < -1 || bounds.right > width + 1;
    }).map((element) => element.textContent.trim());
  }, sizes.viewport);
  assert.deepEqual(clipped, [], 'Controles fora da largura visível em ' + label);
}

test('cliente percorre busca, solicitação, aceite, reserva e conclusão sem foto', async () => {
  await inBrowser(async (page) => {
    await prepareRequest(page);
    await search(page);
    await expectProfessionals(page, ['Joana Prado', 'Rui Avelar', 'Lia Nunes']);
    await requestProfessional(page, 'Joana Prado');
    assert.equal(await button(page, 'Confirmar reserva').count(), 0);
    assert.equal(await button(page, 'Simular conclusão').count(), 0);
    await button(page, 'Ver resposta simulada').click();
    assert.equal(await button(page, 'Simular conclusão').count(), 0);
    await button(page, 'Confirmar reserva').click();
    await seeStep(page, 'Reserva simulada confirmada');
    await button(page, 'Simular conclusão').click();
    await seeStep(page, 'Serviço concluído');
    assert.equal(await button(page, 'Simular conclusão').count(), 0);
  });
});

test('conversa começa vazia e recebe saudação, opções digitadas e indicadores de leitura', async () => {
  await inBrowser(async (page) => {
    await button(page, /^Perfil de Seu Zé/).waitFor();
    assert.equal(await page.locator('.chat-thread .bubble, #active-step').count(), 0);
    assert.ok(await page.getByRole('textbox', { name: 'Digite uma mensagem' }).isEnabled());
    await typeMessage(page, 'Bom dia');
    await seeStep(page, categoryQuestion);
    await see(page, /Oi! Eu sou o Seu Zé/);
    assert.match(await page.locator('.chat-thread time').first().getAttribute('datetime'), /^\d{2}:\d{2}$/);
    assert.ok(await page.locator('.message-composer').isVisible());

    await typeMessage(page, 'Gostaria de falar com alguém');
    await see(page, /simulação não encaminha mensagens a um atendente/i);
    await typeMessage(page, 'Algo diferente');
    await see(page, /Não entendi dessa vez/i);
    await typeMessage(page, 'Preciso de um ENCANADOR');
    await seeStep(page, 'Me conta o que precisa ser feito?');
    await see(page.locator('.bubble.from-client'), 'Preciso de um ENCANADOR');
    assert.ok(await page.locator('.bubble.from-client .ticks').first().isVisible());
    assert.equal(await page.locator('.message-composer').count(), 1);

    await button(page, 'Profissional').click();
    assert.equal(await button(page, 'Profissional').getAttribute('aria-pressed'), 'true');
    await button(page, 'Cliente').click();
    await seeStep(page, 'Me conta o que precisa ser feito?');
  }, { viewport: { width: 390, height: 844 } });
});

test('o perfil simulado identifica o serviço e voltar preserva a conversa', async () => {
  await inBrowser(async (page) => {
    await typeMessage(page, 'Olá');
    await seeStep(page, categoryQuestion);
    await button(page, /^Perfil de Seu Zé/).click();
    await see(page, /Protótipo acadêmico|Simulação acadêmica/i);
    await button(page, 'Voltar à conversa').click();
    await seeStep(page, categoryQuestion);
    await see(page.locator('.bubble.from-client'), 'Olá');
  }, { viewport: { width: 320, height: 700 } });
});

test('respostas digitadas combinam dia e período e permitem cancelar o pedido', async () => {
  await inBrowser(async (page) => {
    await typeMessage(page, 'Oi');
    await button(page, 'Eletricidade').click();
    await typeMessage(page, 'Minha luminária parou de funcionar', 'Descreva o que precisa');
    await button(page, 'Vila Nova').click();
    await typeMessage(page, 'Amanhã de manhã');
    await seeStep(page, 'Confira seu pedido');
    const recap = page.locator('.recap');
    await see(recap, 'Amanhã');
    await see(recap, /Manhã.*8h/);
    await search(page);
    await requestProfessional(page, 'Nina Valim');
    await typeMessage(page, 'Quero cancelar');
    await seeStep(page, 'Pedido cancelado');
    assert.equal(await button(page, 'Confirmar reserva').count(), 0);
  });
});

test('recusa automática de Rui preserva o pedido e permite selecionar Bento', async () => {
  await inBrowser(async (page) => {
    await prepareRequest(page);
    await search(page);
    await requestProfessional(page, 'Rui Avelar');
    await button(page, 'Ver resposta simulada').click();
    await seeStep(page, 'Solicitação recusada');
    assert.equal(await button(page, 'Confirmar reserva').count(), 0);
    await button(page, 'Voltar às opções').click();
    await expectProfessionals(page, ['Joana Prado', 'Lia Nunes', 'Bento Reis']);
    await requestProfessional(page, 'Bento Reis');
    await button(page, 'Ver resposta simulada').click();
    await button(page, 'Confirmar reserva').click();
    await seeStep(page, 'Reserva simulada confirmada');
  });
});

test('a descrição exige texto e tem limite de 160 caracteres', async () => {
  await inBrowser(async (page) => {
    await typeMessage(page, 'Oi');
    await button(page, 'Hidráulica').click();
    const description = page.getByRole('textbox', { name: 'Descreva o que precisa' });
    assert.equal(await description.getAttribute('maxlength'), '160');
    await description.fill('    ');
    await button(page, 'Enviar descrição').click();
    await description.waitFor();
    assert.equal(await button(page, 'Centro').count(), 0);
    await description.fill('Torneira com vazamento');
    await button(page, 'Enviar descrição').click();
    await button(page, 'Continuar sem foto').waitFor();
    assert.equal(await description.count(), 0);
  });
});

test('busca sem oferta permite mudar somente o dia e recuperar duas opções', async () => {
  await inBrowser(async (page) => {
    const description = 'Preciso trocar a luminária da sala';
    await prepareRequest(page, {
      category: 'Eletricidade',
      description,
      region: 'Vila Nova',
      period: /Manhã.*8h.*12h/,
    });
    await search(page);
    await seeStep(page, 'Nenhum profissional disponível');
    await expectProfessionals(page, []);
    await button(page, /(?:Editar|Alterar) dia/i).click();
    await button(page, 'Amanhã').click();
    await seeStep(page, 'Confira seu pedido');
    await see(page.locator('.recap'), description);
    await search(page);
    await expectProfessionals(page, ['Nina Valim', 'Ivo Melo']);
  }, { viewport: { width: 360, height: 760 } });
});

test('profissional recebe o pedido do cliente e a recusa manual é compartilhada', async () => {
  await inBrowser(async (page) => {
    const description = 'Instalar uma prateleira no corredor';
    await prepareRequest(page, { category: 'Pequenos reparos', description, day: 'Amanhã' });
    await search(page);
    await expectProfessionals(page, ['Dora Lima']);
    await requestProfessional(page, 'Dora Lima');
    await button(page, 'Profissional').click();
    for (const detail of [/Pequenos reparos/, new RegExp(description), /Centro/, /Amanhã/, /Tarde/i, /14h/, /160,00/]) {
      await see(page, detail);
    }
    await button(page, 'Recusar pedido').click();
    await seeStep(page, 'Solicitação recusada');
    await button(page, 'Cliente').click();
    await seeStep(page, 'Solicitação recusada');
    await button(page, 'Voltar às opções').click();
    await seeStep(page, 'Nenhum profissional disponível');
    await expectProfessionals(page, []);
  });
});

test('a foto de exemplo selecionada carrega offline para as duas perspectivas', async () => {
  await inBrowser(async (page) => {
    await prepareRequest(page, { photo: true });
    const sentPicture = page.locator('.bubble.from-client').getByRole('img', { name: /foto|imagem/i });
    await sentPicture.waitFor();
    const clientSource = await sentPicture.getAttribute('src');
    assert.ok(await sentPicture.evaluate(async (image) => {
      await image.decode();
      return image.naturalWidth > 0;
    }));
    assert.equal(await page.locator('input[type="file"]').count(), 0);
    await search(page);
    await requestProfessional(page, 'Lia Nunes');
    await button(page, 'Profissional').click();
    const picture = page.getByRole('img', { name: /foto|imagem/i });
    await picture.waitFor();
    assert.equal(await picture.getAttribute('src'), clientSource);
    assert.ok(await picture.evaluate(async (image) => {
      await image.decode();
      return image.naturalWidth > 0;
    }));
  });
});

test('modo profissional isolado prepara Lia e separa o aceite da confirmação', async () => {
  await inBrowser(async (page) => {
    await loadScenario(page, 'Experiência isolada do profissional');
    for (const detail of [/Lia Nunes/, /torneira pingando/i, /16h30/, /190,00/, /28,50/, /39,90/, /15%/]) {
      await see(page, detail);
    }
    await button(page, 'Aceitar pedido').click();
    await seeStep(page, 'Aceite recebido');
    await button(page, 'Cliente').click();
    await see(page, /aceitou|aceito/i);
    assert.equal(await button(page, 'Simular conclusão').count(), 0);
    await button(page, 'Confirmar reserva').click();
    await seeStep(page, 'Reserva simulada confirmada');
    await button(page, 'Cancelar pedido').click();
    await seeStep(page, 'Pedido cancelado');
    assert.equal(await button(page, 'Simular conclusão').count(), 0);
    await button(page, 'Profissional').click();
    await see(page, /Comissão deste pedido/);
    await see(page, /R\$\s*0,00/);
  });
});

test('editar um campo depois do aceite exige nova busca e invalida a reserva anterior', async () => {
  await inBrowser(async (page) => {
    await loadScenario(page, 'Experiência isolada do profissional');
    await button(page, 'Aceitar pedido').click();
    await seeStep(page, 'Aceite recebido');
    await button(page, 'Cliente').click();
    await button(page, 'Confirmar reserva').waitFor();
    await button(page, 'Editar informações').click();
    await button(page, 'Editar região').click();
    await button(page, 'Vila Nova').click();
    assert.equal(await button(page, 'Confirmar reserva').count(), 0);
    await see(page, 'Torneira pingando');
    await search(page);
    await expectProfessionals(page, []);
    await button(page, 'Profissional').click();
    await seeStep(page, 'Nenhuma solicitação recebida');
  });
});

test('recarregar reinicia a sessão e o layout cabe em resoluções móveis', async () => {
  await inBrowser(async (page) => {
    for (const width of [320, 393, 768, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      await expectFittedLayout(page, 'conversa inicial a ' + width + ' px');
    }

    await page.setViewportSize({ width: 320, height: 680 });
    await prepareRequest(page);
    await search(page);
    await expectProfessionals(page, ['Joana Prado', 'Rui Avelar', 'Lia Nunes']);
    await expectFittedLayout(page, 'resultados a 320 px');

    await page.reload();
    assert.equal(await page.locator('.chat-thread .bubble, #active-step').count(), 0);
    assert.ok(await page.getByRole('textbox', { name: 'Digite uma mensagem' }).isEnabled());
    assert.equal(await page.locator('.person-card, .past-offer').count(), 0);
  });
});

test('o menu de cenários funciona por teclado e o reinício limpa a demonstração', async () => {
  await inBrowser(async (page) => {
    const scenarios = button(page, 'Cenários de demonstração');
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press('Tab');
      if (await scenarios.evaluate((element) => element === document.activeElement)) {
        break;
      }
    }
    assert.ok(await scenarios.evaluate((element) => element.matches(':focus-visible')));
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    for (const scenario of [
      'Contratação bem-sucedida', 'Recusa pelo profissional',
      'Busca sem profissionais disponíveis', 'Alteração de informações',
      'Experiência isolada do profissional',
    ]) {
      await button(dialog, new RegExp('^' + scenario)).waitFor();
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    await prepareRequest(page);
    await search(page);
    await button(page, 'Reiniciar simulação').click();
    assert.equal(await page.locator('.chat-thread .bubble, #active-step').count(), 0);
    assert.ok(await page.getByRole('textbox', { name: 'Digite uma mensagem' }).isEnabled());
    assert.equal(await page.locator('.person-card, .past-offer').count(), 0);
  });
});

test('atalhos carregam cenários independentes para demonstração', async () => {
  await inBrowser(async (page) => {
    const open = (scenario) => loadScenario(page, scenario);
    await open('Contratação bem-sucedida');
    await search(page);
    await expectProfessionals(page, ['Joana Prado', 'Rui Avelar', 'Lia Nunes']);
    await open('Recusa pelo profissional');
    await seeStep(page, 'Aguardando resposta');
    await button(page, 'Ver resposta simulada').click();
    await seeStep(page, 'Solicitação recusada');
    await open('Busca sem profissionais disponíveis');
    await expectProfessionals(page, []);
    await see(page, /nenhum profissional/i);
    await open('Alteração de informações');
    await button(page, 'Editar informações').click();
    await button(page, 'Editar região').waitFor();
    await button(page, 'Fechar').click();
    await open('Experiência isolada do profissional');
    await see(page, /Lia Nunes/);
    await button(page, 'Aceitar pedido').waitFor();
  });
});

test('caminhos relativos carregam a aplicação publicada em um subdiretório', async () => {
  await inBrowser(async (page) => {
    const avatar = page.locator('.chat-header img');
    await avatar.waitFor();
    assert.ok(await avatar.evaluate(async (image) => {
      await image.decode();
      return image.naturalWidth > 0;
    }));
    await prepareRequest(page, { photo: true });
    const picture = page.locator('.bubble.from-client img');
    assert.ok(await picture.evaluate(async (image) => {
      await image.decode();
      return image.naturalWidth > 0;
    }));
    await search(page);
    await expectProfessionals(page, ['Joana Prado', 'Rui Avelar', 'Lia Nunes']);
  }, { http: true });
});

test('o texto digitado enquanto Seu Zé responde permanece no compositor', async () => {
  await inBrowser(async (page) => {
    const input = page.getByRole('textbox', { name: 'Digite uma mensagem' });
    await input.evaluate((composer) => {
      composer.value = 'Oi';
      composer.form.requestSubmit();
      composer.value = 'Preciso de um encanador';
      composer.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await seeStep(page, categoryQuestion);
    assert.equal(await input.inputValue(), 'Preciso de um encanador');
    await input.press('Enter');
    await page.getByRole('textbox', { name: 'Descreva o que precisa' }).waitFor();
  });
});
