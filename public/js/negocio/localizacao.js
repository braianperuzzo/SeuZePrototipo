"use strict";

/*
 * Localização da V5 (D6): cidades reais dos três recortes, pelo código IBGE.
 * - Texto: reconhece o município citado (sem acento também) e o bairro dito
 *   junto ("no Centro, mas no de Pinhais"); "Centro" sozinho pede a cidade.
 * - GPS: só depois do toque; as coordenadas servem para achar o município por
 *   ponto-em-polígono nos limites do IBGE e são descartadas em seguida. Perto
 *   da divisa ou com precisão baixa, pede confirmação. Nunca deduz bairro,
 *   endereço ou distância por coordenada.
 * - CEP: amostra local de municípios conferida no ViaCEP em 30/11/2026.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  function dep(nome, caminho) {
    return SeuZe[nome] || (typeof require === "function" ? require(caminho) : undefined);
  }
  const municipios = dep("municipios", "../data/municipios.js");

  const sem = (texto) => String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const NOMES = municipios.lista.map((item) => ({ id: item.id, termo: sem(item.nome) })).sort((a, b) => b.termo.length - a.termo.length);
  const UFS = Object.freeze({ rs: "RS", sc: "SC", pr: "PR", "rio grande do sul": "RS", "santa catarina": "SC", parana: "PR" });
  // Precisão (m) acima da qual o município achado pelo GPS precisa de confirmação.
  const PRECISAO_MAXIMA = 1500;

  function municipio(id) {
    return municipios.porId(id);
  }

  function nome(id) {
    const item = municipio(id);
    return item ? item.nome : "";
  }

  // "Timbó/SC"
  function rotulo(id) {
    const item = municipio(id);
    return item ? `${item.nome}/${item.uf}` : "";
  }

  /*
   * Municípios citados num texto já normalizado (minúsculas, sem acento).
   * Devolve [{ id, inicio, fim }] na ordem em que aparecem, sem sobreposição.
   */
  function citados(texto) {
    const alvo = ` ${sem(texto)} `;
    const ocupado = new Array(alvo.length).fill(false);
    const achados = [];
    for (const { id, termo } of NOMES) {
      let posicao = alvo.indexOf(` ${termo} `);
      while (posicao >= 0) {
        const inicio = posicao + 1;
        const fim = inicio + termo.length;
        if (!ocupado.slice(inicio, fim).some(Boolean)) {
          for (let i = inicio; i < fim; i += 1) ocupado[i] = true;
          achados.push({ id, inicio, fim });
        }
        posicao = alvo.indexOf(` ${termo} `, posicao + 1);
      }
    }
    return achados.sort((a, b) => a.inicio - b.inicio);
  }

  /*
   * Bairro dito junto da cidade: "no Centro de Pinhais", "bairro Velha",
   * "é no Centro, mas no de Pinhais". Só nomes ditos pela pessoa; nenhum
   * bairro é inventado. Devolve o texto como foi escrito, com iniciais maiúsculas.
   */
  function bairroDito(original) {
    const texto = String(original || "");
    const padroes = [
      /\bbairro\s+([A-Za-zÀ-ÿ' ]{2,40}?)(?=[,.;!?]| em | de | no | na |$)/i,
      /\b(?:no|na)\s+(Centro|Centro Histórico)\b/i,
    ];
    for (const padrao of padroes) {
      const achado = padrao.exec(texto);
      if (achado) return achado[1].trim().replace(/\s+/g, " ").replace(/(^|\s)\S/g, (letra) => letra.toUpperCase());
    }
    return null;
  }

  // Ponto-em-polígono por paridade de cruzamentos (coordenadas [lon, lat]).
  function dentroDoAnel(ponto, anel) {
    const [x, y] = ponto;
    let dentro = false;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i, i += 1) {
      const [xi, yi] = anel[i];
      const [xj, yj] = anel[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
    return dentro;
  }

  function dentro(ponto, poligonos) {
    return poligonos.some((poligono) => dentroDoAnel(ponto, poligono[0]) && !poligono.slice(1).some((buraco) => dentroDoAnel(ponto, buraco)));
  }

  // Distância aproximada (km) entre o ponto e a borda mais próxima, para decidir se pede confirmação.
  function distanciaDaBorda(ponto, poligonos) {
    const [lon, lat] = ponto;
    const kmPorGrauLat = 111.32;
    const kmPorGrauLon = 111.32 * Math.cos((lat * Math.PI) / 180);
    let menor = Infinity;
    for (const poligono of poligonos) {
      for (const anel of poligono) {
        for (let i = 0; i < anel.length - 1; i += 1) {
          const [x1, y1] = anel[i];
          const [x2, y2] = anel[i + 1];
          const ax = (lon - x1) * kmPorGrauLon;
          const ay = (lat - y1) * kmPorGrauLat;
          const bx = (x2 - x1) * kmPorGrauLon;
          const by = (y2 - y1) * kmPorGrauLat;
          const t = Math.max(0, Math.min(1, (ax * bx + ay * by) / (bx * bx + by * by || 1)));
          menor = Math.min(menor, Math.hypot(ax - t * bx, ay - t * by));
        }
      }
    }
    return menor;
  }

  /*
   * Resolve o município de uma posição do aparelho. Devolve { municipioId, confirmar }
   * ou { municipioId: null } fora dos 15 municípios. As coordenadas não saem daqui.
   */
  function municipioDaPosicao({ latitude, longitude, precisao }) {
    const ponto = [longitude, latitude];
    for (const item of municipios.lista) {
      if (dentro(ponto, item.poligonos)) {
        const borda = distanciaDaBorda(ponto, item.poligonos);
        const confirmar = (precisao || 0) > PRECISAO_MAXIMA || borda * 1000 < Math.max(300, (precisao || 0) * 1.5);
        return { municipioId: item.id, confirmar };
      }
    }
    return { municipioId: null, confirmar: true };
  }

  function cepValido(texto) {
    return /^\d{5}-?\d{3}$/.test(String(texto || "").trim());
  }

  // Fontes e data da conferência em docs/arquitetura-v5.md.
  const CEP_MUNICIPIO = Object.freeze({ "95020380": "4305108", "89010000": "4202404", "80010000": "4106902", "01001000": "3550308" });
  function consultarCep(texto) {
    if (!cepValido(texto)) return { estado: "invalido" };
    const id = CEP_MUNICIPIO[texto.trim().replace("-", "")];
    if (!id) return { estado: "desconhecido" };
    return municipio(id) ? { estado: "encontrado", municipioId: id } : { estado: "fora" };
  }

  const localizacao = { consultarCep, PRECISAO_MAXIMA, UFS, sem, municipio, nome, rotulo, citados, bairroDito, dentro, municipioDaPosicao, cepValido };
  SeuZe.localizacao = localizacao;
  if (typeof module === "object" && module.exports) module.exports = localizacao;
})(globalThis);
