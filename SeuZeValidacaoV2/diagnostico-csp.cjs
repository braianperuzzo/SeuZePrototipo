"use strict";

const { createHash } = require("node:crypto");
const { writeFile } = require("node:fs/promises");
const { webkit } = require("playwright");

async function main() {
  const [address, output] = process.argv.slice(2);
  if (!address || !output) throw new Error("Uso: node diagnostico-csp.cjs URL_LOCAL ARQUIVO_JSON");
  const url = new URL(address);
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.username || url.password) {
    throw new Error("Use HTTP em 127.0.0.1, sem credenciais.");
  }
  url.searchParams.set("relogio", "2026-12-02T10:00");
  const hash = createHash("sha256").update("body {}").digest("base64");
  const directive = ` style-src 'self' 'sha256-${hash}';`;
  const browser = await webkit.launch();
  const evidence = { url: url.href, webkit: browser.version(), playwright: require("playwright/package.json").version, comparisons: [] };
  try {
    for (const previous of [true, false]) {
      const context = await browser.newContext({
        viewport: { width: 360, height: 640 }, colorScheme: "dark", reducedMotion: "reduce",
        locale: "pt-BR", timezoneId: "America/Sao_Paulo", serviceWorkers: "block",
      });
      const comparison = { policy: previous ? "anterior" : "candidata", logs: [] };
      evidence.comparisons.push(comparison);
      let stage = "navegação e perfil antes da captura";
      const log = (type, message) => comparison.logs.push({ stage, type, message, at: new Date().toISOString() });
      try {
        await context.route(url.href, async (route) => {
          const response = await route.fetch({ maxRedirects: 0 });
          const html = await response.text();
          if (!response.ok() || !html.includes(directive)) {
            log("diagnostico", "A rota não entregou o HTML candidato com a diretiva esperada.");
            await route.abort();
            return;
          }
          if (!previous) {
            await route.fulfill({ response });
            return;
          }
          const headers = response.headers();
          delete headers["content-length"];
          delete headers["content-encoding"];
          await route.fulfill({ response, headers, body: html.replace(directive, "") });
        });
        const page = await context.newPage();
        page.on("console", (message) => {
          if (["warning", "error"].includes(message.type())) log(`console-${message.type()}`, message.text());
        });
        page.on("pageerror", (error) => log("pageerror", error.message));
        page.on("requestfailed", (request) => log("requestfailed", `${request.url()} ${request.failure()?.errorText}`));
        page.on("response", (response) => {
          if (response.status() >= 400) log("http-error", `${response.status()} ${response.url()}`);
        });
        await page.exposeFunction("registrarViolacao", (detail) => log("securitypolicyviolation", detail));
        await context.addInitScript(() => {
          document.addEventListener("securitypolicyviolation", (event) => window.registrarViolacao({
            directive: event.effectiveDirective, resource: event.blockedURI, policy: event.originalPolicy,
          }));
        });
        await page.goto(url.href);
        await page.locator(".inicio-conversa").click();
        await page.locator("#perfil[open]").waitFor();
        const avatar = page.locator("#perfil img.avatar-perfil");
        await page.waitForFunction(() => document.querySelector("#perfil img.avatar-perfil")?.naturalWidth > 0);
        await avatar.evaluate(img => img.decode());
        comparison.csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
        stage = "captura com opções do kit";
        // O perfil não contém credenciais. Os mesmos seletores de máscara são mantidos.
        await page.screenshot({ fullPage: true, animations: "disabled", timeout: 15000, maskColor: "#9ca3af", mask: [
          page.locator('#flow input:is([autocomplete="new-password"], [autocomplete="current-password"]):not(:placeholder-shown):visible'),
          page.locator(".dialogo-codigo:visible"),
          page.locator('#flow input[name="codigo"]:visible'),
        ] });
        // Dê ao navegador um turno para publicar a mensagem e a violação.
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      } catch (error) {
        log("diagnostico", error.message);
        process.exitCode = 1;
      } finally { await context.close(); }
    }
  } finally {
    await browser.close();
    await writeFile(output, JSON.stringify(evidence, null, 2) + "\n", "utf8");
  }
  console.log(`Diagnóstico registrado em ${output}. Compare os eventos de cada estágio.`);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
