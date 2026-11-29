"use strict";

/*
 * Acesso da V5 (D5): e-mail fictício e senha própria desta demonstração.
 * PBKDF2-HMAC-SHA-256 pela Web Crypto, sal aleatório de 16 bytes por conta,
 * fator versionado (600.000 iterações na versão 1, recomendação vigente da
 * OWASP para PBKDF2-HMAC-SHA-256). Guarda só sal e verificador; nunca a
 * senha. Código de recuperação descartável: mostrado uma vez, guardado só
 * como verificador. A comparação dos verificadores fica fora das telas.
 *
 * Isto é autenticação de avaliação, no navegador. Não é segurança de
 * produção: quem controla o aparelho controla os dados.
 */
(function (root) {
  const SeuZe = root.SeuZe || (root.SeuZe = {});

  const VERSAO = 1;
  const ITERACOES = Object.freeze({ 1: 600000 });
  const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  function disponivel() {
    return Boolean(root.crypto && root.crypto.subtle && root.crypto.getRandomValues);
  }

  function paraBase64(bytes) {
    let texto = "";
    for (const byte of new Uint8Array(bytes)) texto += String.fromCharCode(byte);
    return typeof btoa === "function" ? btoa(texto) : Buffer.from(texto, "binary").toString("base64");
  }

  function deBase64(texto) {
    const binario = typeof atob === "function" ? atob(texto) : Buffer.from(texto, "base64").toString("binary");
    return Uint8Array.from(binario, (letra) => letra.charCodeAt(0));
  }

  function sal() {
    const bytes = new Uint8Array(16);
    root.crypto.getRandomValues(bytes);
    return paraBase64(bytes);
  }

  async function derivar(segredo, salBase64, iteracoes) {
    const chave = await root.crypto.subtle.importKey("raw", new TextEncoder().encode(String(segredo).normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
    const bits = await root.crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: deBase64(salBase64), iterations: iteracoes }, chave, 256);
    return paraBase64(bits);
  }

  // Nova credencial: { versao, iteracoes, sal, verificador }.
  async function criarCredencial(segredo, { iteracoes = ITERACOES[VERSAO] } = {}) {
    const novoSal = sal();
    return { versao: VERSAO, iteracoes, sal: novoSal, verificador: await derivar(segredo, novoSal, iteracoes) };
  }

  // Verificador candidato para comparar com o guardado (a comparação fica no domínio).
  async function verificadorPara(segredo, credencial) {
    return derivar(segredo, credencial.sal, credencial.iteracoes);
  }

  // Comparação em tempo constante para cadeias do mesmo tamanho.
  function iguais(a, b) {
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
    let diferenca = 0;
    for (let i = 0; i < a.length; i += 1) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diferenca === 0;
  }

  // "K7QP-2M9X-4R": 10 caracteres aleatórios, sem letras ou números ambíguos.
  function codigoRecuperacao() {
    const bytes = new Uint8Array(10);
    root.crypto.getRandomValues(bytes);
    const letras = [...bytes].map((byte) => ALFABETO[byte % ALFABETO.length]).join("");
    return `${letras.slice(0, 4)}-${letras.slice(4, 8)}-${letras.slice(8)}`;
  }

  function normalizarCodigo(texto) {
    return String(texto || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  // Regras da senha de avaliação: 8 a 64 caracteres, com letra e número.
  function erroSenha(senha) {
    const texto = String(senha || "");
    if (texto.length < 8) return "Use 8 caracteres ou mais";
    if (texto.length > 64) return "Use até 64 caracteres";
    if (!/[A-Za-zÀ-ÿ]/.test(texto) || !/\d/.test(texto)) return "Use letras e números";
    return "";
  }

  function normalizarEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  const acesso = { VERSAO, ITERACOES, disponivel, sal, derivar, criarCredencial, verificadorPara, iguais, codigoRecuperacao, normalizarCodigo, erroSenha, normalizarEmail };
  SeuZe.acesso = acesso;
  if (typeof module === "object" && module.exports) module.exports = acesso;
})(globalThis);
