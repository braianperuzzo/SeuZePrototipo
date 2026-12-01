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
  const SENHA_MIN = 15;
  const SENHA_MAX = 128;
  const SENHAS_COMUNS = new Set([
    "correcthorsebatterystaple", "passwordpassword", "password123456",
    "thisismypassword", "mypassword123456", "mysecretpassword",
    "qwertyuiopasdfgh", "asdfghjklqwerty", "letmeinletmein",
    "iloveyouiloveyou", "welcomewelcome", "welcome12345678", "adminadminadmin",
    "senhasenhasenha", "brasilbrasilbrasil", "seuze123456789", "zetech123456789",
    "minhasenhasecreta", "minhasenha123456", "senhadainternet", "minhasenhamuitoforte",
    "password123456789", "qwertyuiop123456", "administrador123", "seuze1234567890",
    "letmein12345678", "iloveyou1234567", "admin1234567890", "1qaz2wsx3edc4rfv",
  ]);
  const SEQUENCIAS = ["0123456789", "abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm"];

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

  function semAcentos(texto) {
    return String(texto || "").normalize("NFC").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  }

  function compacto(texto) {
    return semAcentos(texto).replace(/[^\p{L}\p{N}]/gu, "");
  }

  function temSequencia(texto) {
    if (!texto) return false;
    if (/^(.{1,12})\1{2,}$/us.test(texto)) return true;
    return SEQUENCIAS.some((base) => [base, [...base].reverse().join("")].some((ordem) =>
      ordem.repeat(Math.ceil(texto.length / ordem.length) + 1).includes(texto)));
  }

  function dadosAssociados(contexto = {}) {
    const secoes = [contexto, contexto.dados, contexto.perfil, contexto.conta, contexto.dadosConta].filter((item) => item && typeof item === "object");
    const nomes = [];
    const emails = [];
    const enderecos = [];
    const telefones = [];
    for (const secao of secoes) {
      for (const chave of ["nome", "name"]) if (typeof secao[chave] === "string") nomes.push(secao[chave]);
      if (typeof secao.email === "string" && secao.email) {
        emails.push(secao.email.split("@")[0]);
        enderecos.push(secao.email);
      }
      for (const chave of ["whatsapp", "telefone", "numero"]) if (typeof secao[chave] === "string") telefones.push(secao[chave]);
    }
    return { nomes, emails, enderecos, telefones };
  }

  function associadaAConta(texto, contexto) {
    const candidata = compacto(texto);
    const base = candidata.replace(/^\d+|\d+$/g, "");
    const { nomes, emails, enderecos, telefones } = dadosAssociados(contexto);
    if (enderecos.some((email) => compacto(email) === candidata)) return true;
    return [...nomes, ...emails].some((termo) => {
      const partes = semAcentos(termo).split(/[^a-z0-9]+/);
      return [compacto(termo), ...partes].some((item) => item.length >= 3 && (item === candidata || item === base));
    }) || telefones.some((telefone) => {
      const digitos = telefone.replace(/\D/g, "");
      return digitos.length >= 7 && digitos === candidata;
    });
  }

  // Política local alinhada aos princípios do NIST SP 800-63B-4.
  function erroSenha(senha, contexto = {}) {
    const texto = String(senha ?? "").normalize("NFC");
    const caracteres = [...texto];
    if (caracteres.length < SENHA_MIN) return "Use 15 caracteres ou mais";
    if (caracteres.length > SENHA_MAX) return "Use até 128 caracteres";
    const comparacao = compacto(texto);
    if (SENHAS_COMUNS.has(comparacao)) return "Escolha uma senha menos comum";
    if ((comparacao.length >= SENHA_MIN && temSequencia(comparacao)) || temSequencia(texto)) return "Evite sequências previsíveis";
    if (associadaAConta(texto, contexto)) return "Não use dados da sua conta";
    return "";
  }

  function senhasConferem(senha, confirmacao) {
    return String(senha ?? "").normalize("NFC") === String(confirmacao ?? "").normalize("NFC");
  }

  function normalizarEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  const acesso = { VERSAO, ITERACOES, SENHA_MIN, SENHA_MAX, disponivel, sal, derivar, criarCredencial, verificadorPara, iguais, codigoRecuperacao, normalizarCodigo, erroSenha, senhasConferem, normalizarEmail };
  SeuZe.acesso = acesso;
  if (typeof module === "object" && module.exports) module.exports = acesso;
})(globalThis);
