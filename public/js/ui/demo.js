"use strict";

/*
 * Controles de demonstração, fora da moldura da conversa: barra no desktop
 * e botão flutuante "Demo" com folha no celular (seção 8.10).
 */
(function (root) {
  const SeuZe = root.SeuZe;
  const ui = SeuZe.ui;
  const { el } = ui.mensagens;

  let acoes = null;
  let estado = { perspectiva: "cliente", simular: false, avancar: false, relogio: null, versao: "local" };

  function botao(rotulo, acao, classe = "") {
    const item = el("button", `demo-botao ${classe}`.trim(), rotulo);
    item.type = "button";
    item.dataset.demo = acao;
    return item;
  }

  function montar(destino, compacto) {
    const caixa = el("div", `demo-controles${compacto ? " demo-compacto" : ""}`);
    const perspectiva = el("div", "demo-grupo demo-perspectiva");
    perspectiva.setAttribute("role", "group");
    perspectiva.setAttribute("aria-label", "Perspectiva");
    perspectiva.appendChild(botao("Cliente", "cliente", "demo-alternar"));
    perspectiva.appendChild(botao("Profissional", "profissional", "demo-alternar"));
    caixa.appendChild(perspectiva);
    const comandos = el("div", "demo-grupo");
    comandos.appendChild(botao("Cenários", "cenarios"));
    comandos.appendChild(botao("Reiniciar", "reiniciar"));
    comandos.appendChild(botao("Simular resposta do profissional", "simular"));
    comandos.appendChild(botao("Avançar para depois do serviço", "avancar"));
    caixa.appendChild(comandos);
    const info = el("div", "demo-info");
    const relogio = el("span", "demo-relogio");
    relogio.dataset.demoRelogio = "";
    relogio.hidden = true;
    info.appendChild(relogio);
    const versao = el("span", "demo-versao");
    versao.dataset.demoVersao = "";
    info.appendChild(versao);
    info.appendChild(el("span", "demo-aviso", "Protótipo acadêmico · dados fictícios"));
    caixa.appendChild(info);
    destino.replaceChildren(caixa);
    caixa.addEventListener("click", (evento) => {
      const alvo = evento.target.closest("[data-demo]");
      if (!alvo || alvo.disabled) return;
      const folha = document.getElementById("demo-folha");
      const executar = () => acoes[alvo.dataset.demo](alvo);
      if (folha.open && folha.contains(alvo)) {
        folha._aoFechar = executar;
        folha._origem = null;
        folha.close();
      } else {
        executar();
      }
    });
    pintar(caixa);
  }

  function pintar(raiz) {
    for (const item of raiz.querySelectorAll(".demo-alternar")) item.setAttribute("aria-pressed", String(item.dataset.demo === estado.perspectiva));
    for (const item of raiz.querySelectorAll('[data-demo="simular"]')) item.disabled = !estado.simular;
    for (const item of raiz.querySelectorAll('[data-demo="avancar"]')) item.disabled = !estado.avancar;
    for (const item of raiz.querySelectorAll("[data-demo-relogio]")) {
      item.hidden = !estado.relogio;
      item.textContent = estado.relogio ? `Relógio simulado: ${estado.relogio}` : "";
    }
    for (const item of raiz.querySelectorAll("[data-demo-versao]")) item.textContent = `Versão ${estado.versao}`;
  }

  function atualizar(novo) {
    estado = { ...estado, ...novo };
    pintar(document.getElementById("demo-barra"));
    pintar(document.getElementById("demo-folha"));
  }

  function abrirFolha(origem) {
    const dialogo = document.getElementById("demo-folha");
    const { caixa, corpo } = ui.folhas.estruturaFolha(dialogo, "Controles de demonstração");
    montar(corpo, true);
    ui.folhas.abrir(dialogo, caixa, origem);
    pintar(dialogo);
  }

  function abrirCenarios(origem) {
    const dialogo = document.getElementById("folha");
    const { caixa, corpo } = ui.folhas.estruturaFolha(dialogo, "Cenários de demonstração");
    for (const cenario of SeuZe.cenarios.lista) {
      const item = el("button", "linha-opcao linha-cenario");
      item.type = "button";
      const textos = el("span", "linha-textos");
      textos.appendChild(el("span", "linha-titulo", cenario.titulo));
      textos.appendChild(el("span", "linha-descricao", cenario.descricao));
      item.appendChild(textos);
      item.addEventListener("click", () => {
        dialogo._aoFechar = () => acoes.carregarCenario(cenario.id);
        dialogo._origem = null;
        dialogo.close();
      });
      corpo.appendChild(item);
    }
    ui.folhas.abrir(dialogo, caixa, origem);
  }

  function iniciar(funcoes) {
    acoes = funcoes;
    montar(document.getElementById("demo-barra"), false);
  }

  ui.demo = { iniciar, atualizar, abrirFolha, abrirCenarios };
})(globalThis);
