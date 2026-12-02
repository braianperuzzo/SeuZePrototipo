"use strict";

const evidencia = require("./eventos.cjs");
const demo = require("./demo.cjs");

const fs = require("node:fs/promises");
const path = require("node:path");

function safeName(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 65) || "etapa";
}

function createHarness({ page, result, outputDir, artifactDir }) {
  let sequence = 0;
  let captureGroup = 0;
  let partialCount = 0;
  const snapshots = [];
  const recoveryCodes = new Set();
  result.artifacts ||= [];
  result.checks ||= [];
  result.observations ||= [];
  result.steps ||= [];
  result.findings ||= [];
  const absolute = path.join(outputDir, artifactDir);
  const rel = (file) => path.posix.join(artifactDir, file);
  const redact = (value) => {
    let text = String(value ?? "").replace(/\b[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{2}\b/g, "[código de recuperação ocultado]");
    for (const code of recoveryCodes) text = text.split(code).join("[código de recuperação ocultado]");
    return text;
  };
  const add = (kind, label, file) => {
    const relative = rel(file);
    if (!result.artifacts.some((item) => item.path === relative)) result.artifacts.push({ kind, label: redact(label), path: relative });
  };
  const h = { page };

  h.check = (name, condition, detail = "") => {
    name = redact(name);
    detail = redact(detail);
    result.checks.push({ name, status: condition ? "pass" : "fail", detail });
    if (!condition) {
      const error = new Error(`${name}${detail ? `: ${detail}` : ""}`);
      error.name = "CheckFailed";
      throw error;
    }
  };
  h.note = (message) => result.observations.push(redact(message));
  h.partial = (message) => {
    partialCount += 1;
    if (result.status !== "fail" && result.status !== "blocked") result.status = "partial";
    h.note(message);
  };
  h.finding = ({ id, severity = "media", title, expected = "", observed = "", evidence = [] }) => {
    const references = (Array.isArray(evidence) ? evidence : [evidence]).filter(Boolean).map((item) => redact(item));
    const finding = {
      id: redact(id || `achado-${result.findings.length + 1}`), severity: redact(severity),
      title: redact(title), expected: redact(expected), observed: redact(observed),
      evidence: references, recordedAt: new Date().toISOString(),
    };
    result.findings.push(finding);
    h.partial(`${finding.title}: ${finding.observed}`);
    return finding;
  };
  h.state = () => page.evaluate(() => ({
    sessao: window.SeuZe.app.sessao(),
    estadoDemo: window.SeuZe.app.estadoDemo(),
    perspectiva: window.SeuZe.app.perspectiva(),
  }));
  h.readText = () => page.locator("#mensagens").innerText();
  h.settle = async () => {
    for (let round = 0; round < 40; round += 1) {
      await page.waitForTimeout(15);
      if (await page.evaluate(() => window.SeuZe.app.filasVazias())) {
        await page.clock.runFor(500);
        if (await page.evaluate(() => window.SeuZe.app.filasVazias())) return;
      }
      await page.clock.runFor(2100);
    }
    throw new Error("As respostas do protótipo não terminaram dentro do limite do roteiro.");
  };
  h.send = async (message) => {
    await page.locator("#campo").fill(message);
    await page.locator("#campo").press("Enter");
    await h.settle();
  };
  h.click = async (name, scope = page) => {
    await scope.getByRole("button", { name, exact: typeof name === "string" }).last().click();
    await h.settle();
  };
  h.openPanel = () => demo.abrir(page);
  h.closePanel = async () => {
    const panel = page.locator("#demo-painel");
    if (await panel.isVisible()) {
      await panel.getByRole("button", { name: "Fechar controles de demonstração", exact: true }).click();
    }
  };
  h.panelButton = (name) => demo.botao(page, name);
  h.profile = async (name) => {
    await demo.perfil(page, name);
    await h.settle();
    await h.closePanel();
  };
  h.control = async (name) => {
    if (["Moderado", "Individual"].includes(name)) await demo.configuracao(page, "modo", name.toLowerCase());
    else await (await h.panelButton(name)).click();
    await h.settle();
    await h.closePanel();
  };
  h.participant = async () => {
    await demo.configuracao(page, "participante", "script");
    await h.closePanel();
    const selected = await page.evaluate(() => window.SeuZe.app.sessao().rodada.participante);
    if (selected !== "script") throw new Error(`Participante do teste deveria ser script, observado: ${selected}`);
  };
  h.scenario = async (title) => {
    await demo.cenario(page, title);
    await h.settle();
    await h.participant();
  };
  h.closeFlow = async () => {
    const flow = page.locator("#flow");
    if (!await flow.isVisible()) return;
    const back = flow.getByRole("button", { name: "Voltar", exact: true });
    while (await back.isVisible()) await back.click();
    await flow.getByRole("button", { name: "Fechar", exact: true }).click();
    const confirm = page.locator("#flow-sair");
    if (await confirm.isVisible()) await confirm.getByRole("button", { name: "Sair", exact: true }).click();
    await flow.waitFor({ state: "hidden" });
    await h.settle();
  };
  h.finishFlow = async (name) => {
    await page.locator("#flow").getByRole("button", { name, exact: true }).click();
    await page.waitForFunction(() => {
      const flow = document.querySelector("#flow");
      const button = flow?.querySelector(".flow-botao-principal");
      return !flow?.open || !button || button.getAttribute("aria-busy") !== "true";
    }, null, { timeout: 20000 });
    await h.settle();
  };
  h.contestarValor = async (motivo = "diferente") => {
    await h.click("Tem algo errado");
    await h.click("Contestar valor");
    await page.locator("#flow").getByLabel("Motivo", { exact: true }).selectOption(motivo);
    await h.finishFlow("Registrar");
  };
  h.revisarValor = async (maoDeObra, justificativa, capturar = false) => {
    await h.click(maoDeObra == null ? "Justificar valor" : "Corrigir valor");
    await h.click("Abrir revisão");
    const flow = page.locator("#flow");
    if (maoDeObra != null) await flow.getByLabel("Mão de obra (R$)").fill(maoDeObra);
    await flow.getByLabel("Justificativa", { exact: true }).selectOption(justificativa);
    await h.finishFlow("Conferir revisão");
    if (capturar) await h.capture("Prestadora confere a composição antes do envio");
    await h.finishFlow("Enviar revisão");
  };
  h.closeRecovery = async () => {
    const modal = page.locator("#confirmar");
    await modal.locator(".dialogo-codigo").waitFor({ timeout: 20000 });
    const code = (await modal.locator(".dialogo-codigo").innerText()).trim();
    if (code) recoveryCodes.add(code);
    h.check("Código de recuperação gerado no formato esperado", /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{2}$/.test(code));
    await modal.getByRole("button", { name: "Anotei", exact: true }).click();
    await h.settle();
    return code;
  };

  // A transcrição acompanha a superfície exibida. innerText do chat sozinho
  // omitia os formulários, a folha de pagamento e os dados da Operação.
  const describeSurface = async () => {
    const surface = await page.evaluate(() => {
      const visible = (element) => {
        if (!element) return false;
        const style = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        return !element.hidden && style.display !== "none" && style.visibility !== "hidden" && box.width > 0 && box.height > 0;
      };
      const open = (selector) => {
        const element = document.querySelector(selector);
        return element?.open && visible(element);
      };
      const perspective = window.SeuZe?.app?.perspectiva?.() || null;
      let selector, screenType, scrollSelector = null;
      // Confirmações podem estar por cima de um Flow ainda aberto.
      if (open("#flow-sair")) { selector = "#flow-sair"; screenType = "confirmacao-saida"; }
      else if (open("#confirmar")) { selector = "#confirmar"; screenType = "confirmacao"; }
      else if (open("#flow")) { selector = "#flow"; screenType = "formulario"; scrollSelector = "#flow .flow-corpo"; }
      else if (open("#folha")) { selector = "#folha"; screenType = "folha"; scrollSelector = "#folha .folha-corpo"; }
      else if (open("#demo-painel")) { selector = "#demo-painel"; screenType = "controles-demo"; scrollSelector = "#demo-painel .painel-corpo"; }
      else if (open("#perfil")) { selector = "#perfil"; screenType = "perfil"; scrollSelector = "#perfil .perfil-conteudo"; }
      else if (open("#previa")) { selector = "#previa"; screenType = "previa-imagem"; }
      else if (open("#visualizador")) { selector = "#visualizador"; screenType = "imagem"; }
      else if (perspective === "operacao" && visible(document.querySelector("#tela-operacao"))) {
        selector = "#tela-operacao"; screenType = "operacao"; scrollSelector = "#tela-operacao .operacao-corpo";
      } else if (visible(document.querySelector("#tela-lista"))) { selector = "#tela-lista"; screenType = "lista-conversas"; }
      else if (visible(document.querySelector("#tela-conversa"))) { selector = "#tela-conversa"; screenType = "chat"; }
      else { selector = "body"; screenType = "pagina"; }
      const element = document.querySelector(selector);
      const hiddenCode = /\b[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{2}\b/g;
      const scrub = (text) => String(text || "").replace(hiddenCode, "[código de recuperação ocultado]");
      const rectIntersects = (rect, bounds) => rect.width > 0 && rect.height > 0
        && rect.right > bounds.left && rect.left < bounds.right && rect.bottom > bounds.top && rect.top < bounds.bottom;
      const onScreen = (node) => {
        const parent = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        if (!visible(parent) || parent.closest('.sr-only,[aria-hidden="true"]')) return false;
        const bounds = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
        for (let current = parent; current && current !== document.documentElement; current = current.parentElement) {
          const style = getComputedStyle(current), box = current.getBoundingClientRect();
          if (/(auto|scroll|hidden|clip)/.test(style.overflowX)) { bounds.left = Math.max(bounds.left, box.left); bounds.right = Math.min(bounds.right, box.right); }
          if (/(auto|scroll|hidden|clip)/.test(style.overflowY)) { bounds.top = Math.max(bounds.top, box.top); bounds.bottom = Math.min(bounds.bottom, box.bottom); }
        }
        const range = document.createRange();
        range.selectNodeContents(node);
        const rects = node.nodeType === Node.ELEMENT_NODE ? [node.getBoundingClientRect()] : [...range.getClientRects()];
        return rects.some((rect) => rectIntersects(rect, bounds));
      };
      const visibleParts = [];
      if (element) {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const text = node.textContent.trim();
          if (!text || !onScreen(node)) continue;
          if (node.parentElement?.closest(".dialogo-codigo")) visibleParts.push("[código de recuperação ocultado]");
          else visibleParts.push(scrub(text));
        }
      }
      const fields = [...(element?.querySelectorAll("input,select,textarea") || [])]
        .filter((field) => field.type !== "hidden" && visible(field))
        .map((field) => {
          const label = [...(field.labels || [])].map((item) => item.innerText.trim()).filter(Boolean).join(" / ")
            || field.getAttribute("aria-label") || field.name || field.id || "Campo";
          let value;
          if (field.type === "password" || /senha|confirmacao/i.test(field.name || "")) value = field.value ? "[senha preenchida e ocultada]" : "[vazio]";
          else if (field.name === "codigo") value = field.value ? "[código de recuperação ocultado]" : "[vazio]";
          else if (["checkbox", "radio"].includes(field.type)) value = field.checked ? "marcado" : "desmarcado";
          else if (field.tagName === "SELECT") value = [...field.selectedOptions].map((item) => item.textContent.trim()).join(", ");
          else value = scrub(field.value || "[vazio]");
          return { label: scrub(label), value, visibleInViewport: onScreen(field) };
        });
      const scrollElement = scrollSelector && document.querySelector(scrollSelector);
      return {
        selector, screenType, scrollSelector, perspective,
        text: scrub(element?.innerText || "Texto não disponível nesta superfície."),
        visibleText: visibleParts.join("\n"), fields,
        scroll: scrollElement ? { top: scrollElement.scrollTop, height: scrollElement.clientHeight, contentHeight: scrollElement.scrollHeight } : null,
      };
    });
    surface.text = redact(surface.text);
    surface.visibleText = redact(surface.visibleText);
    surface.fields = surface.fields.map((field) => ({ ...field, label: redact(field.label), value: redact(field.value) }));
    return surface;
  };

  h.observe = async (label = "Estado observado") => ({
    label: redact(label), observedAt: new Date().toISOString(), url: page.url(), ...(await describeSurface()),
  });

  const scrollMetrics = (selector) => page.locator(selector).evaluate((element) => ({
    top: element.scrollTop, height: element.clientHeight, contentHeight: element.scrollHeight,
  }));
  const scrollViaWheel = async (selector, desiredTop) => {
    const target = page.locator(selector);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const current = await scrollMetrics(selector);
      const goal = Math.max(0, Math.min(desiredTop, current.contentHeight - current.height));
      const delta = goal - current.top;
      if (Math.abs(delta) <= 2) return current;
      const box = await target.boundingBox();
      if (!box || box.width < 2 || box.height < 2) throw new Error("Contêiner de rolagem deixou de estar visível.");
      await page.mouse.move(box.x + Math.max(1, box.width - 6), box.y + box.height / 2);
      await page.mouse.wheel(0, delta);
      await page.waitForTimeout(80);
    }
    return scrollMetrics(selector);
  };

  const takeScreenshot = async (label, groupId, position) => {
    const surface = await describeSurface();
    const images = page.locator(surface.selector).locator('img:is([class*="avatar-"], .visualizador-imagem):visible');
    let imagesReady = true;
    try {
      await page.waitForFunction(async selector => {
        const scope = document.querySelector(selector);
        const candidates = Array.from(scope?.querySelectorAll('img:is([class*="avatar-"], .visualizador-imagem)') || [])
          .filter(img => img.getClientRects().length && getComputedStyle(img).visibility === "visible");
        if (candidates.some(img => !img.complete || !img.naturalWidth)) return false;
        const decoded = await Promise.allSettled(candidates.map(img => img.decode()));
        return decoded.every(item => item.status === "fulfilled");
      }, surface.selector, { timeout: 5000 });
    } catch {
      imagesReady = false;
    }
    if (!imagesReady) h.partial("Uma imagem da superfície não ficou pronta para a captura.");
    surface.imagesReady = imagesReady;
    surface.images = await images.evaluateAll(candidates => candidates.map(img => ({
      loaded: img.complete && img.naturalWidth > 0, fallback: /\/monograma\.svg$/.test(img.currentSrc),
    })));
    const index = String(++sequence).padStart(2, "0");
    const file = `${index}-${safeName(redact(label))}.png`;
    const mask = [];
    const maskDescriptions = [];
    const senhas = page.locator('#flow input:is([autocomplete="new-password"], [autocomplete="current-password"]):not(:placeholder-shown):visible');
    if (await senhas.count()) { mask.push(senhas); maskDescriptions.push("Campos de senha"); }
    const codeText = page.locator(".dialogo-codigo:visible");
    if (await codeText.count()) { mask.push(codeText); maskDescriptions.push("Código de recuperação exibido"); }
    const codeInput = page.locator('#flow input[name="codigo"]:visible');
    if (await codeInput.count() && (await codeInput.inputValue()).trim()) {
      mask.push(codeInput); maskDescriptions.push("Código de recuperação preenchido");
    }
    const capturedAt = new Date().toISOString();
    await page.screenshot({
      path: path.join(absolute, file), fullPage: true, animations: "disabled", timeout: 15000,
      mask, maskColor: "#9ca3af",
    });
    add("image", label, file);
    snapshots.push({
      label: redact(label), path: rel(file), capturedAt, url: page.url(), ...surface,
      provenance: {
        method: "Playwright page.screenshot", kind: "captura real de execução automatizada", groupId, position,
        clock: "relógio real do computador executor", scrolling: "mouse.wheel; sem alteração de HTML, CSS ou conteúdo",
        masks: maskDescriptions, maskColor: maskDescriptions.length ? "#9ca3af" : null,
      },
    });
    await h.writeTranscript();
    return rel(file);
  };

  h.capture = async (label, { scroll = true } = {}) => {
    await fs.mkdir(absolute, { recursive: true });
    const groupId = `captura-${++captureGroup}`;
    const initial = await describeSurface();
    const primary = await takeScreenshot(label, groupId, "posição observada");
    if (!scroll || !initial.scrollSelector || !initial.scroll || initial.scroll.contentHeight <= initial.scroll.height + 3) return primary;
    const selector = initial.scrollSelector;
    try {
      let current = initial.scroll;
      if (current.top > 2) {
        current = await scrollViaWheel(selector, 0);
        await takeScreenshot(`${label} - início`, groupId, "início do conteúdo rolável");
      }
      let reachedEnd = false;
      for (let segment = 1; segment <= 12; segment += 1) {
        const previous = await scrollMetrics(selector);
        if (previous.top + previous.height >= previous.contentHeight - 3) { reachedEnd = true; break; }
        current = await scrollViaWheel(selector, previous.top + Math.max(100, previous.height * 0.8));
        if (current.top <= previous.top + 2) throw new Error("A rolagem da interface não avançou para registrar o restante da superfície.");
        reachedEnd = current.top + current.height >= current.contentHeight - 3;
        await takeScreenshot(`${label} - ${reachedEnd ? "fim" : `continuação ${segment}`}`, groupId,
          reachedEnd ? "fim do conteúdo rolável" : `continuação ${segment} do conteúdo rolável`);
        if (reachedEnd) break;
      }
      if (!reachedEnd) h.partial(`A captura de ${initial.screenType} atingiu o limite de 12 continuações; a transcrição contém o restante, mas a cobertura visual pode estar incompleta.`);
    } catch (error) {
      h.partial(`Capturas complementares de ${initial.screenType} incompletas: ${redact(error.message)}`);
    } finally {
      try {
        const restored = await scrollViaWheel(selector, initial.scroll.top);
        if (Math.abs(restored.top - initial.scroll.top) > 3) h.partial(`A posição de rolagem de ${initial.screenType} não pôde ser restaurada exatamente após as capturas.`);
      } catch (error) {
        h.partial(`Não foi possível restaurar a rolagem de ${initial.screenType}: ${redact(error.message)}`);
      }
    }
    return primary;
  };

  h.writeTranscript = async () => {
    await fs.mkdir(absolute, { recursive: true });
    const header = "Execução automatizada com dados fictícios. Não representa sessão de uma pessoa.\nHorários deste arquivo: relógio real do computador executor.\nA transcrição identifica a superfície capturada e distingue o quadro visível do texto completo rolável.\n\n";
    const body = snapshots.map((item) => {
      const fields = item.fields.map((field) => `${field.label}: ${field.value}${field.visibleInViewport ? "" : " (fora do quadro atual)"}`).join("\n");
      return `ETAPA: ${item.label}\nHora real: ${item.capturedAt}\nSuperfície: ${item.screenType} (${item.selector})\nPerspectiva: ${item.perspective || "indisponível"}\nURL: ${item.url}\nImagem: ${item.path}\nOrigem: ${item.provenance.kind}; ${item.provenance.position}\n\nTEXTO VISÍVEL NO QUADRO\n${item.visibleText}\n\nCAMPOS DA SUPERFÍCIE\n${fields || "Nenhum campo."}\n\nTEXTO COMPLETO DA SUPERFÍCIE (pode incluir conteúdo fora do quadro atual)\n${item.text}\n`;
    }).join("\n====================\n\n");
    await fs.writeFile(path.join(absolute, "historico.txt"), header + body, "utf8");
    await fs.writeFile(path.join(absolute, "capturas.json"), JSON.stringify(snapshots, null, 2), "utf8");
    add("transcript", "Transcrições das superfícies por etapa", "historico.txt");
    add("metadata", "Capturas, textos, origem e horários reais", "capturas.json");
  };

  h.step = async (name, expected, action, { before = false } = {}) => {
    if (typeof action !== "function") throw new TypeError("h.step requer uma função de ação.");
    const step = { name: redact(name), expected: redact(expected), observed: "", status: "partial", startedAt: new Date().toISOString(), finishedAt: null, artifacts: [] };
    result.steps.push(step);
    const artifactStart = result.artifacts.length, checkStart = result.checks.length, partialStart = partialCount;
    try {
      if (before) await h.capture(`${name} - antes`);
      const returned = await action();
      await h.capture(`${name} - depois`);
      const checks = result.checks.slice(checkStart);
      const explicit = typeof returned === "string" ? returned : returned?.observed;
      const observation = explicit || (checks.length ? checks.map((check) => `${check.name}: ${check.status}${check.detail ? ` (${check.detail})` : ""}`).join("\n")
        : "A ação foi executada e registrada em captura. Não houve verificação assertiva dentro desta etapa; conferir a expectativa com a evidência.");
      step.observed = redact(observation);
      step.status = checks.some((check) => check.status === "fail") ? "fail"
        : (partialCount > partialStart || checks.length === 0 ? "partial" : "pass");
      return returned;
    } catch (error) {
      step.status = error.name === "BlockedError" ? "blocked" : "fail";
      step.observed = redact(`${error.name || "Erro"}: ${error.message || error}`);
      try { await h.capture(`${name} - falha`); }
      catch (captureError) { step.observed += `\nCaptura da falha indisponível: ${redact(captureError.message)}`; }
      if (error && typeof error === "object") {
        if (typeof error.message === "string") error.message = redact(error.message);
        if (typeof error.stack === "string") error.stack = redact(error.stack);
      }
      throw error;
    } finally {
      step.finishedAt = new Date().toISOString();
      step.artifacts = result.artifacts.slice(artifactStart).map((artifact) => artifact.path);
    }
  };
  h.exportEvents = async (cenario) => {
    // Alguns diagnósticos terminam no formulário ainda não enviado. Registrar
    // sua tela antes de fechá-lo pela UI para acessar os controles Demo.
    const flow = page.locator("#flow");
    if (await flow.evaluate((element) => element.open)) {
      await h.closeFlow();
      h.note("Após a captura final, o formulário foi fechado pela interface para permitir exportar os eventos. Esse encerramento técnico pode constar no CSV.");
    }
    const profile = page.locator("#perfil[open]");
    if (await profile.isVisible()) {
      await profile.getByRole("button", { name: "Voltar à conversa", exact: true }).click();
      await profile.waitFor({ state: "hidden" });
      h.note("Após a captura final, o coletor fechou o perfil comercial para exportar os eventos.");
    }
    const target = await h.panelButton("Exportar eventos (CSV)");
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      target.click(),
    ]);
    await download.saveAs(path.join(absolute, "eventos.csv"));
    add("csv", "Eventos exportados pelo protótipo", "eventos.csv");
    const dominio = await page.evaluate(evidencia.observarDominio);
    const linhas = evidencia.lerCsv(await fs.readFile(path.join(absolute, "eventos.csv"), "utf8"));
    const auditoria = evidencia.auditar(cenario, linhas, dominio, result.buildVerification?.candidateId);
    result.eventos = auditoria;
    await h.closePanel();
    const falhas = [...auditoria.ausentes, ...auditoria.duplicados, ...auditoria.invalidos, ...auditoria.divergencias];
    h.check("Contrato dos eventos e conciliação com o domínio", !falhas.length,
      falhas.join(", ") || (auditoria.vazioLegitimo ? "Ausência prevista pela matriz" : linhas.length + " eventos conferidos"));
  };
  return h;
}

module.exports = { createHarness, safeName };
