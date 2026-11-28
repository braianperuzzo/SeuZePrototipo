"use strict";

/*
 * Imagens de exemplo da Galeria, criadas para o repositório (sem pessoas,
 * marcas ou imagens de terceiros). Três por categoria.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  function imagem(id, categoria, arquivo, alt, largura = 640, altura = 480) {
    return Object.freeze({ id, categoria, src: `assets/${arquivo}`, alt: `Imagem ilustrativa: ${alt}`, largura, altura });
  }

  const lista = Object.freeze([
    imagem("torneira", "hidraulica", "torneira.webp", "gota caindo da ponta de uma torneira", 680, 453),
    imagem("cano", "hidraulica", "exemplos/cano-vazando.svg", "cano sob a pia com gotas saindo da conexão"),
    imagem("ralo", "hidraulica", "exemplos/ralo-entupido.svg", "ralo de pia com água parada"),
    imagem("tomada", "eletricidade", "exemplos/tomada-solta.svg", "tomada de parede solta do espelho"),
    imagem("luminaria", "eletricidade", "exemplos/luminaria.svg", "luminária pendente apagada no teto"),
    imagem("chuveiro", "eletricidade", "exemplos/chuveiro.svg", "chuveiro elétrico com água fria"),
    imagem("prateleira", "reparos", "exemplos/prateleira.svg", "prateleira torta presa na parede"),
    imagem("porta", "reparos", "exemplos/porta.svg", "porta com dobradiça solta"),
    imagem("fechadura", "reparos", "exemplos/fechadura.svg", "fechadura com maçaneta solta"),
  ]);

  const imagens = Object.freeze({
    lista,
    porId: (id) => lista.find((item) => item.id === id) || null,
    porCategoria: (categoria) => lista.filter((item) => item.categoria === categoria),
  });

  SeuZe.imagens = imagens;
  if (typeof module === "object" && module.exports) module.exports = imagens;
})(globalThis);
