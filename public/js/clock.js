"use strict";

/*
 * Relógio da simulação. Toda leitura de data e hora passa por agora().
 * Modos: "real" (hora do aparelho), "url" (?relogio=AAAA-MM-DDTHH:MM) e
 * "cenario" (definido por um cenário de demonstração). Nos dois últimos o
 * relógio começa no ponto indicado e avança em tempo real.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const DIAS = Object.freeze(["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"]);
  const DIAS_LONGOS = Object.freeze(["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"]);
  const DIAS_CURTOS = Object.freeze(["dom", "seg", "ter", "qua", "qui", "sex", "sáb"]);
  const MESES = Object.freeze(["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
    "agosto", "setembro", "outubro", "novembro", "dezembro"]);
  const MINUTO = 60 * 1000;
  const DIA = 24 * 60 * MINUTO;

  function dois(numero) {
    return String(numero).padStart(2, "0");
  }

  function interpretarRelogio(valor) {
    const partes = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(valor ?? "").trim());
    if (!partes) return null;
    const [ano, mes, dia, hora, minuto] = partes.slice(1).map(Number);
    const data = new Date(ano, mes - 1, dia, hora, minuto);
    if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia
      || data.getHours() !== hora || data.getMinutes() !== minuto) return null;
    return data.getTime();
  }

  function lerParametroUrl(busca) {
    const texto = String(busca ?? "");
    const partes = /[?&]relogio=([^&#]*)/.exec(texto);
    if (!partes) return null;
    let valor;
    try {
      valor = decodeURIComponent(partes[1]);
    } catch {
      return null;
    }
    return interpretarRelogio(valor);
  }

  function criarRelogio(fonte) {
    const lerReal = typeof fonte === "function" ? fonte : () => Date.now();
    let modo = "real";
    let base = 0;
    let inicioReal = 0;
    let deslocamento = 0;
    let pontoUrl = null;

    function ms() {
      const real = lerReal();
      if (modo === "real") return real + deslocamento;
      return base + (real - inicioReal) + deslocamento;
    }

    function fixar(novoModo, ponto) {
      modo = novoModo;
      base = ponto;
      inicioReal = lerReal();
      deslocamento = 0;
    }

    return {
      agora: () => new Date(ms()),
      agoraMs: ms,
      // Relógio real (D7): sessões de acesso e prazos de segurança nunca seguem o relógio da demonstração.
      realMs: () => lerReal(),
      modo: () => modo,
      deslocamento: () => deslocamento,
      simulado: () => modo !== "real" || deslocamento !== 0,
      configurarUrl(busca) {
        pontoUrl = lerParametroUrl(busca);
        this.reiniciar();
        return pontoUrl !== null;
      },
      definirCenario(ponto) {
        fixar("cenario", ponto);
      },
      reiniciar() {
        if (pontoUrl === null) {
          modo = "real";
          deslocamento = 0;
        } else {
          fixar("url", pontoUrl);
        }
      },
      avancarPara(alvo) {
        const atual = ms();
        if (alvo > atual) deslocamento += alvo - atual;
      },
      // Estado guardável do relógio da demonstração (sem nada do aparelho além do instante simulado).
      estado() {
        return { modo, origem: modo === "url" && pontoUrl !== null ? String(pontoUrl) : null, agoraMs: ms(), deslocamentoMs: deslocamento };
      },
      /*
       * Retoma o relógio guardado sem voltar no tempo: mesma origem continua de
       * onde parou; cenário continua no instante do cenário, mesmo com
       * ?relogio= na URL (v4: antes, recarregar voltava ao ponto da URL e
       * sessões criadas depois dele passavam a contar como expiradas). Origem
       * diferente (outro ?relogio= na URL) começa do ponto novo.
       */
      restaurar(guardado) {
        if (!guardado || typeof guardado.agoraMs !== "number") return;
        if (guardado.modo === "cenario") {
          fixar("cenario", guardado.agoraMs);
          return;
        }
        if (pontoUrl !== null) {
          if (guardado.modo === "url" && guardado.origem === String(pontoUrl)) this.avancarPara(guardado.agoraMs);
          return;
        }
        if (guardado.modo === "cenario") {
          fixar("cenario", guardado.agoraMs);
          return;
        }
        if (guardado.modo === "real" && guardado.deslocamentoMs > 0) this.avancarPara(lerReal() + guardado.deslocamentoMs);
      },
    };
  }

  function hora(instante) {
    const data = new Date(instante);
    return `${dois(data.getHours())}:${dois(data.getMinutes())}`;
  }

  function chaveDia(instante) {
    const data = new Date(instante);
    return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
  }

  function inicioDoDia(instante) {
    const data = new Date(instante);
    return new Date(data.getFullYear(), data.getMonth(), data.getDate()).getTime();
  }

  function dataDaChave(chave, horaTexto) {
    const [ano, mes, dia] = chave.split("-").map(Number);
    const [h, m] = (horaTexto || "00:00").split(":").map(Number);
    return new Date(ano, mes - 1, dia, h, m).getTime();
  }

  function somarDias(chave, dias) {
    const [ano, mes, dia] = chave.split("-").map(Number);
    return chaveDia(new Date(ano, mes - 1, dia + dias).getTime());
  }

  function diferencaDias(chaveA, chaveB) {
    return Math.round((dataDaChave(chaveB) - dataDaChave(chaveA)) / DIA);
  }

  function diaDaSemana(chave) {
    return new Date(dataDaChave(chave)).getDay();
  }

  function dataCompleta(instante) {
    const data = new Date(instante);
    return `${data.getDate()} de ${MESES[data.getMonth()]} de ${data.getFullYear()}`;
  }

  function diaMes(chave) {
    const [, mes, dia] = chave.split("-");
    return `${dia}/${mes}`;
  }

  // Separador de data antes da primeira mensagem de cada dia.
  function separador(instante, agoraInstante) {
    const diferenca = diferencaDias(chaveDia(instante), chaveDia(agoraInstante));
    if (diferenca === 0) return "Hoje";
    if (diferenca === 1) return "Ontem";
    if (diferenca > 1 && diferenca <= 6) return DIAS_LONGOS[new Date(instante).getDay()];
    return dataCompleta(instante);
  }

  // "hoje", "amanhã" ou "sexta, 05/12".
  function descreverDia(chave, agoraInstante) {
    const diferenca = diferencaDias(chaveDia(agoraInstante), chave);
    if (diferenca === 0) return "hoje";
    if (diferenca === 1) return "amanhã";
    return `${DIAS[diaDaSemana(chave)]}, ${diaMes(chave)}`;
  }

  // "Hoje", "Amanhã" ou "Sex, 05/12" (rótulos curtos de listas e botões).
  function rotuloDia(chave, agoraInstante) {
    const diferenca = diferencaDias(chaveDia(agoraInstante), chave);
    if (diferenca === 0) return "Hoje";
    if (diferenca === 1) return "Amanhã";
    const curto = DIAS_CURTOS[diaDaSemana(chave)];
    return `${curto.charAt(0).toUpperCase()}${curto.slice(1)}, ${diaMes(chave)}`;
  }

  // "qua 02/12 10:00", usado no indicador de relógio simulado.
  function rotuloRelogio(instante) {
    return `${DIAS_CURTOS[new Date(instante).getDay()]} ${diaMes(chaveDia(instante))} ${hora(instante)}`;
  }

  function minutos(horaTexto) {
    const [h, m] = horaTexto.split(":").map(Number);
    return h * 60 + m;
  }

  function horaDeMinutos(total) {
    return `${dois(Math.floor(total / 60))}:${dois(total % 60)}`;
  }

  const relogio = criarRelogio();

  const clock = {
    DIAS, DIAS_LONGOS, DIAS_CURTOS, MESES, MINUTO, DIA,
    criarRelogio, interpretarRelogio, lerParametroUrl,
    agora: relogio.agora,
    agoraMs: relogio.agoraMs,
    relogio,
    hora, chaveDia, inicioDoDia, dataDaChave, somarDias, diferencaDias, diaDaSemana,
    dataCompleta, diaMes, separador, descreverDia, rotuloDia, rotuloRelogio, minutos, horaDeMinutos,
  };

  SeuZe.clock = clock;
  if (typeof module === "object" && module.exports) module.exports = clock;
})(globalThis);
