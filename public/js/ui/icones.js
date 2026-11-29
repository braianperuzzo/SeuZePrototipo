"use strict";

/*
 * Ícones SVG próprios, como strings constantes. São os únicos valores que
 * entram no DOM por innerHTML.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});
  const ui = SeuZe.ui || (SeuZe.ui = {});

  const base = (conteudo, extra = "") => `<svg class="icone" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"${extra}>${conteudo}</svg>`;
  const traco = (conteudo) => base(conteudo, ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"');
  const cheio = (conteudo) => base(conteudo, ' fill="currentColor"');

  const ICONES = Object.freeze({
    voltar: traco('<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>'),
    video: cheio('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h8A2.5 2.5 0 0 1 16 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 3 16.5z"/><path d="m17 10 4-2.6v9.2L17 14z"/>'),
    ligar: cheio('<path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/>'),
    abrir: traco('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 15 15 9"/><path d="M10 9h5v5"/>'),
    menu: cheio('<circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>'),
    emoji: traco('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.6"/>'),
    anexo: traco('<path d="m20.5 11.5-8.3 8.3a5.3 5.3 0 0 1-7.5-7.5l8.3-8.3a3.5 3.5 0 0 1 5 5l-8.3 8.3a1.8 1.8 0 0 1-2.5-2.5l7.6-7.6"/>'),
    camera: traco('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>'),
    mic: cheio('<path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15z"/><path d="M18 11.5a6 6 0 0 1-12 0H4.5a7.5 7.5 0 0 0 6.75 7.45V22h1.5v-3.05a7.5 7.5 0 0 0 6.75-7.45z"/>'),
    enviar: cheio('<path d="M3.4 20.4 21 12 3.4 3.6 3.4 10.2 15 12 3.4 13.8z"/>'),
    lista: traco('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" stroke-width="2.8"/>'),
    pin: cheio('<path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/>'),
    alvo: traco('<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="8"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>'),
    fechar: traco('<path d="M6 6l12 12M18 6 6 18"/>'),
    check: traco('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    documento: cheio('<path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V9h5.5z"/>'),
    galeria: cheio('<path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm1 15h12l-3.8-5-2.9 3.7-2.1-2.5z"/>'),
    audio: cheio('<path d="M12 3v10.6A4 4 0 1 0 14 17V7h5V3z"/>'),
    contato: cheio('<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5z"/>'),
    pesquisar: traco('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>'),
    sino: traco('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
    baixo: traco('<path d="m6 9 6 6 6-6"/>'),
    loja: traco('<path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5.5 11.5V20h13v-8.5"/>'),
    info: traco('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>'),
    tique1: '<svg class="tique" viewBox="0 0 16 11" width="16" height="11" aria-hidden="true" focusable="false"><path fill="currentColor" d="M11.07.65 4.8 7.38 2.06 4.62.65 6.03l4.17 4.2 7.66-8.17z"/></svg>',
    tique2: '<svg class="tique" viewBox="0 0 16 11" width="16" height="11" aria-hidden="true" focusable="false"><path fill="currentColor" d="M11.07.65 4.8 7.38 2.06 4.62.65 6.03l4.17 4.2 7.66-8.17z"/><path fill="currentColor" d="m14.6.65-6.27 6.73-.86-.86-1.36 1.45 2.26 2.26 7.64-8.17z"/></svg>',
    mapa: '<svg class="mapa" viewBox="0 0 280 140" width="280" height="140" aria-hidden="true" focusable="false"><rect width="280" height="140" fill="#e8eadf"/><path d="M0 34h280M0 98h280M58 0v140M150 0v140M226 0v140" stroke="#ffffff" stroke-width="10"/><path d="M0 70c60-14 120 18 180 0s70-16 100-8" stroke="#f6dfa0" stroke-width="12" fill="none"/><rect x="70" y="44" width="66" height="44" rx="4" fill="#d6dccb"/><rect x="164" y="108" width="50" height="28" rx="4" fill="#cfe3c7"/><rect x="8" y="106" width="40" height="28" rx="4" fill="#d6dccb"/><path d="M140 40a14 14 0 0 0-14 14c0 10 14 26 14 26s14-16 14-26a14 14 0 0 0-14-14z" fill="#e2483d"/><circle cx="140" cy="54" r="5" fill="#ffffff"/></svg>',
  });

  function icone(elemento, nome) {
    elemento.innerHTML = ICONES[nome];
    return elemento;
  }

  ui.ICONES = ICONES;
  ui.icone = icone;
})(globalThis);
