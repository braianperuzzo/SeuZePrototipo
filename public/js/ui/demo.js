"use strict";

/*
 * Controles de demonstração, fora da conversa (seções 6.10 e 8.1): barra no
 * desktop e, no celular, faixa própria acima do cabeçalho com o botão Demo,
 * que abre a folha de controles. Nada aqui se sobrepõe às mensagens.
 */
(function (root) {
  const SeuZe = root.SeuZe;
  const ui = SeuZe.ui;
  const { el } = ui.mensagens;

  let acoes = null;
  let estado = {
    perspectiva: "cliente", perfis: [], perfilCliente: "ana", perfilProfissional: "lia", simular: false, avancar: false,
    sessaoAtiva: "sem_conta", bloqueada: false, podeAprovar: false, podeOcupar: false, relogio: null, versao: "local",
  };

  const SESSAO = { ativa: "sessão ativa", expirada: "sessão expirada", encerrada: "sessão encerrada", bloqueada: "acesso bloqueado", sem_conta: "sem conta" };

  function botao(rotulo, acao, classe = "", valor = "") {
    const item = el("button", `demo-botao ${classe}`.trim(), rotulo);
    item.type = "button";
    item.dataset.demo = acao;
    if (valor) item.dataset.valor = valor;
    return item;
  }

  function grupo(titulo, itens, classe = "") {
    const caixa = el("div", `demo-grupo ${classe}`.trim());
    caixa.setAttribute("role", "group");
    caixa.setAttribute("aria-label", titulo);
    caixa.appendChild(el("span", "demo-grupo-titulo", titulo));
    const linha = el("div", "demo-grupo-itens");
    for (const item of itens) linha.appendChild(item);
    caixa.appendChild(linha);
    return caixa;
  }

  function botaoPerfil(perfil) {
    const item = el("button", "demo-botao demo-perfil");
    item.type = "button";
    item.dataset.demo = "perfil";
    item.dataset.valor = perfil.id;
    item.appendChild(el("span", "demo-perfil-nome", perfil.nome));
    const detalhe = [perfil.descricao];
    if (perfil.pin) detalhe.push(`PIN ${perfil.pin}`);
    item.appendChild(el("span", "demo-perfil-detalhe", detalhe.join(" · ")));
    return item;
  }

  function montar(destino, compacto) {
    const caixa = el("div", `demo-controles${compacto ? " demo-compacto" : ""}`);
    caixa.appendChild(grupo("Perspectiva", [botao("Cliente", "cliente", "demo-alternar"), botao("Profissional", "profissional", "demo-alternar")], "demo-perspectiva"));
    caixa.appendChild(grupo("Quem está usando", estado.perfis.map(botaoPerfil), "demo-perfis"));
    caixa.appendChild(grupo("Sessão", [
      botao("Expirar sessão agora", "expirar"), botao("Avançar 24 h", "avancar24"), botao("Desbloquear PIN", "desbloquear"),
    ]));
    caixa.appendChild(grupo("Cenários", [botao("Cenários", "cenarios"), botao("Ocupar o horário escolhido (simulado)", "ocupar")]));
    caixa.appendChild(grupo("Profissionais", [botao("Aprovar cadastro (simulado)", "aprovar"), botao("Simular resposta do profissional", "simular")]));
    caixa.appendChild(grupo("Relógio", [botao("Avançar para depois do serviço", "avancar")]));
    caixa.appendChild(grupo("Dados", [botao("Reiniciar interface", "reiniciar"), botao("Restaurar demonstração", "restaurar")]));
    const info = el("div", "demo-info");
    const relogio = el("span", "demo-relogio");
    relogio.dataset.demoRelogio = "";
    relogio.hidden = true;
    info.appendChild(relogio);
    const sessao = el("span", "demo-sessao");
    sessao.dataset.demoSessao = "";
    info.appendChild(sessao);
    const versao = el("span", "demo-versao");
    versao.dataset.demoVersao = "";
    info.appendChild(versao);
    info.appendChild(el("span", "demo-aviso", "Protótipo acadêmico · dados fictícios · entendimento simulado por regras"));
    caixa.appendChild(info);
    destino.replaceChildren(caixa);
    caixa.addEventListener("click", (evento) => {
      const alvo = evento.target.closest("[data-demo]");
      if (!alvo || alvo.disabled) return;
      const folha = document.getElementById("demo-folha");
      const executar = () => acoes[alvo.dataset.demo](alvo, alvo.dataset.valor);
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
    if (!raiz) return;
    for (const item of raiz.querySelectorAll(".demo-alternar")) item.setAttribute("aria-pressed", String(item.dataset.demo === estado.perspectiva));
    for (const item of raiz.querySelectorAll(".demo-perfil")) {
      const ativo = item.dataset.valor === (estado.perspectiva === "profissional" ? estado.perfilProfissional : estado.perfilCliente);
      item.setAttribute("aria-pressed", String(ativo));
    }
    const desabilitar = { simular: !estado.simular, avancar: !estado.avancar, aprovar: !estado.podeAprovar, ocupar: !estado.podeOcupar,
      expirar: estado.sessaoAtiva !== "ativa", desbloquear: !estado.bloqueada };
    for (const [acao, valor] of Object.entries(desabilitar)) {
      for (const item of raiz.querySelectorAll(`[data-demo="${acao}"]`)) item.disabled = valor;
    }
    for (const item of raiz.querySelectorAll("[data-demo-relogio]")) {
      item.hidden = !estado.relogio;
      item.textContent = estado.relogio ? `Relógio simulado: ${estado.relogio}` : "";
    }
    for (const item of raiz.querySelectorAll("[data-demo-sessao]")) item.textContent = `Perfil ativo: ${SESSAO[estado.sessaoAtiva] || ""}`;
    for (const item of raiz.querySelectorAll("[data-demo-versao]")) item.textContent = `Versão ${estado.versao}`;
  }

  function atualizar(novo) {
    const perfisAntes = JSON.stringify(estado.perfis);
    estado = { ...estado, ...novo };
    const barra = document.getElementById("demo-barra");
    if (perfisAntes !== JSON.stringify(estado.perfis) && acoes) {
      montar(barra, false);
      const folha = document.getElementById("demo-folha");
      if (folha.open) {
        const corpo = folha.querySelector(".folha-corpo");
        if (corpo) montar(corpo, true);
      }
    }
    pintar(barra);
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
    corpo.appendChild(el("p", "linha-descricao demo-nota", "Abrir um cenário substitui os dados desta demonstração."));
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
