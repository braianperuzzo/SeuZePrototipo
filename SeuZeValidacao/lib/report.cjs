'use strict';

const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');

const CLASSIFICATION = 'Execução automatizada com dados fictícios. Não representa pesquisa com usuários ou homologação em aparelhos físicos.';
const GENERATED = new Set(['relatorio.html', 'resultados.json', 'resultados.csv', 'inventario-sha256.txt']);
const RESULT_STATUSES = new Set(['pass', 'fail', 'blocked', 'partial']);
const STATUS_LABELS = { pass: 'Passou nas verificações', fail: 'Falhou', blocked: 'Bloqueado', partial: 'Parcial', warning: 'Atenção', skipped: 'Não executado' };
const MAX32 = 0xffffffff;

function text(value) {
  if (value === undefined || value === null) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function html(value) {
  return text(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

function csv(value) {
  let valueText = text(value);
  if (/^[\s\x00-\x1f]*[=+\-@]/.test(valueText) || /^[\t\r\n]/.test(valueText)) valueText = "'" + valueText;
  return '"' + valueText.replace(/"/g, '""') + '"';
}

function relativePath(value) {
  if (typeof value !== 'string' || !value || /[\x00-\x1f]/.test(value)) throw new Error('Caminho de artefato inválido.');
  if (path.posix.isAbsolute(value) || path.win32.isAbsolute(value) || /^[a-z][a-z\d+.-]*:/i.test(value)) {
    throw new Error('O caminho do artefato deve ser relativo à pasta de resultados.');
  }
  const canonical = value.replace(/\\/g, '/');
  const parts = canonical.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || /[:*?"<>|]/.test(part) || /[. ]$/.test(part) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
    throw new Error('Caminho de artefato contém segmento não permitido.');
  }
  return canonical;
}

function href(value) {
  return value.split('/').map((part) => encodeURIComponent(part)).join('/');
}

async function validateFile(root, filePath) {
  const canonical = relativePath(filePath);
  let current = root;
  for (const segment of canonical.split('/')) {
    current = path.join(current, segment);
    const info = await fs.lstat(current).catch((error) => {
      if (error.code === 'ENOENT') throw new Error('Artefato não encontrado: ' + canonical);
      throw error;
    });
    if (info.isSymbolicLink()) throw new Error('Links simbólicos não são aceitos nas evidências: ' + canonical);
  }
  const info = await fs.lstat(current);
  if (!info.isFile()) throw new Error('O artefato não é um arquivo regular: ' + canonical);
  const realFile = await fs.realpath(current);
  if (!realFile.startsWith(root + path.sep)) throw new Error('O artefato está fora da pasta de resultados.');
  return canonical;
}

function list(values, className = '') {
  if (!Array.isArray(values) || !values.length) return '<p class="empty">Nenhum registro.</p>';
  return '<ul' + (className ? ' class="' + className + '"' : '') + '>' + values.map((value) => '<li>' + html(value) + '</li>').join('') + '</ul>';
}

function badge(status) {
  const className = Object.hasOwn(STATUS_LABELS, status) ? status : 'neutral';
  return '<span class="badge ' + className + '">' + html(STATUS_LABELS[status] || status || 'Não informado') + '</span>';
}

function date(value) {
  if (!value) return 'Não informado';
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return text(value);
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'America/Sao_Paulo' }).format(parsed) + ' (Brasília)';
}

function artifactHtml(artifact) {
  const encoded = html(href(artifact.path));
  const label = html(artifact.label || artifact.path);
  const extension = path.posix.extname(artifact.path).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) {
    return '<figure><a href="' + encoded + '"><img loading="lazy" src="' + encoded + '" alt="' + label + '"></a><figcaption><a href="' + encoded + '">' + label + '</a><small>' + html(artifact.path) + '</small></figcaption></figure>';
  }
  if (extension === '.webm' || extension === '.mp4') {
    return '<figure><video controls preload="metadata" src="' + encoded + '"></video><figcaption><a href="' + encoded + '">' + label + '</a><small>' + html(artifact.path) + '</small></figcaption></figure>';
  }
  return '<div class="file"><a href="' + encoded + '">' + label + '</a><small>' + html(artifact.path) + '</small></div>';
}

function renderHtml(runInfo, results, summary) {
  const metadata = [
    ['Execução', runInfo.id], ['URL testada', runInfo.targetUrl], ['Commit esperado', runInfo.expectedCommit],
    ['Início', date(runInfo.startedAt)], ['Fim', date(runInfo.finishedAt)], ['Relógio de serviço usado no teste', runInfo.serviceClock],
    ['Sistema do executor', runInfo.platform], ['Node.js', runInfo.nodeVersion], ['Playwright', runInfo.playwrightVersion],
  ];
  const limitations = Array.isArray(runInfo.limitations) ? runInfo.limitations : [];
  return '<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Seu Zé V5 | Evidências automatizadas</title><style>\n' +
    ':root{color-scheme:light;--green:#174b3b;--ink:#182b25;--muted:#56675f;--line:#d6e0da;--paper:#f4f7f4}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}header{background:var(--green);color:#fff;padding:36px max(24px,calc((100vw - 1120px)/2))}header p{max-width:900px}h1{font-size:32px;line-height:1.2;margin:0 0 12px}h2{font-size:23px;margin:0 0 16px}h3{font-size:18px;margin:24px 0 8px}main{max-width:1168px;margin:24px auto;padding:0 24px}section,.scenario{background:#fff;border:1px solid var(--line);border-radius:12px;padding:24px;margin:0 0 22px}.classification{padding:12px 16px;border-left:4px solid #c0e2c8;background:#ffffff12;font-weight:600}a{color:#145b48;text-decoration:underline;text-underline-offset:2px}a:focus-visible,video:focus-visible{outline:3px solid #c67208;outline-offset:4px}.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:16px 0}.summary div{background:#edf4ef;padding:16px;border-radius:8px}.summary strong{font-size:28px;display:block}.summary span{font-size:14px}.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}.meta div{min-width:0}.meta dt{font-size:13px;color:var(--muted);font-weight:600}.meta dd{margin:3px 0 0;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:10px;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere}th{background:#eef4f0}table caption{text-align:left;margin-bottom:8px}.table-scroll{overflow:auto}.badge{display:inline-block;font-weight:650;border-radius:5px;padding:4px 9px;font-size:13px;line-height:1.35}.pass{background:#dcefe0;color:#185b2a}.fail{background:#fde3e0;color:#8d2119}.blocked{background:#ece7f7;color:#4e3778}.partial,.warning{background:#fff0ce;color:#704b00}.skipped,.neutral{background:#e9edf0;color:#344652}.note{padding:14px;background:#f2f5f3;border-left:4px solid #91a599}.empty,small{color:var(--muted)}.artifacts{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}.artifacts figure,.file{margin:0;padding:12px;border:1px solid var(--line);border-radius:8px;overflow:hidden}.artifacts img,.artifacts video{display:block;width:100%;height:270px;object-fit:contain;background:#eef2ee}.artifacts figcaption{margin-top:10px}small{display:block;overflow-wrap:anywhere}.errors{background:#fff3f1;padding:12px 12px 12px 32px;overflow-wrap:anywhere;white-space:pre-wrap}.scenario h2{margin-bottom:8px}.scenario .sub{color:var(--muted);margin:0 0 16px}.downloads{display:flex;gap:16px;flex-wrap:wrap}footer{padding:12px 0 30px;color:var(--muted);font-size:13px}@media(max-width:600px){header{padding:24px}h1{font-size:26px}main{padding:0 12px}section,.scenario{padding:18px}.meta{grid-template-columns:1fr}.artifacts{grid-template-columns:1fr}}@media print{body{background:#fff}header{background:#fff;color:#000;padding:16px}main{max-width:none}section,.scenario{break-inside:avoid;box-shadow:none}.artifacts img{height:220px}video{display:none}a{color:#000}.classification{border-color:#444}.downloads{display:none}}\n' +
    '</style></head><body><header><h1>Seu Zé V5 | Evidências automatizadas</h1><p class="classification">' + html(CLASSIFICATION) + '</p><p>Registro técnico de cenários executados, resultados, capturas e arquivos de diagnóstico.</p></header><main>' +
    '<section><h2>Resultado desta execução</h2><div class="summary">' +
    [['pass', 'Passaram nas verificações'], ['fail', 'Falharam'], ['blocked', 'Bloqueados'], ['partial', 'Parciais']].map(([status, label]) => '<div><strong>' + summary[status] + '</strong><span>' + label + '</span></div>').join('') +
    '</div><p class="note">Um cenário que passou atende apenas às verificações programadas. Capturas e vídeos precisam de revisão visual. Execuções automatizadas não comprovam facilidade de uso, satisfação, compreensão de uma pessoa ou funcionamento em um aparelho físico.</p><div class="downloads"><a href="resultados.json">Resultados em JSON</a><a href="resultados.csv">Resultados em CSV</a><a href="inventario-sha256.txt">Inventário SHA-256</a></div></section>' +
    '<section><h2>Ambiente e identificação</h2><dl class="meta">' + metadata.map(([key, value]) => '<div><dt>' + html(key) + '</dt><dd>' + html(value || 'Não informado') + '</dd></div>').join('') + '</dl></section>' +
    '<section><h2>Limites e verificações pendentes</h2>' + list(limitations) + '<p>Tempos apresentados são da execução automática, não tempos de participantes. O relógio de serviço pode ter sido controlado para repetir o cenário. O arquivo trace.zip, quando presente, pode ser aberto no visualizador local do Playwright.</p></section>' +
    '<section><h2>Índice de cenários</h2><div class="table-scroll"><table><thead><tr><th>Cenário</th><th>Perfil de referência</th><th>Navegador e dimensão</th><th>Resultado</th></tr></thead><tbody>' +
    results.map((result, index) => '<tr><td><a href="#cenario-' + index + '">' + html(result.id + ' · ' + result.title) + '</a></td><td>' + html(result.persona || 'Não informado') + '</td><td>' + html(result.browser || '') + '<br>' + html((result.viewport?.width || '?') + ' × ' + (result.viewport?.height || '?')) + '</td><td>' + badge(result.status) + '</td></tr>').join('') + '</tbody></table></div>' + (results.length ? '' : '<p>Nenhum cenário foi executado.</p>') + '</section>' +
    results.map((result, index) => '<article class="scenario" id="cenario-' + index + '"><h2>' + html(result.id + ' · ' + result.title) + '</h2><p class="sub">' + html(result.persona || 'Perfil não informado') + ' · ' + html(result.browser || 'Navegador não informado') + ' · ' + html((result.viewport?.width || '?') + ' × ' + (result.viewport?.height || '?')) + '</p>' + badge(result.status) +
      '<dl class="meta"><div><dt>Build observado</dt><dd>' + html(result.build || 'Não identificado') + '</dd></div><div><dt>Início</dt><dd>' + html(date(result.startedAt)) + '</dd></div><div><dt>Fim</dt><dd>' + html(date(result.finishedAt)) + '</dd></div><div><dt>Duração automatizada</dt><dd>' + html(Number.isFinite(result.durationMs) ? (result.durationMs / 1000).toFixed(2) + ' s' : 'Não informada') + '</dd></div></dl>' +
      (result.sourceFeedback?.length ? '<h3>Feedbacks que motivaram o cenário</h3>' + list(result.sourceFeedback) : '') +
      '<h3>Verificações programadas</h3>' + (result.checks?.length ? '<div class="table-scroll"><table><thead><tr><th>Verificação</th><th>Resultado</th><th>Detalhe</th></tr></thead><tbody>' + result.checks.map((check) => '<tr><td>' + html(check.name) + '</td><td>' + badge(check.status) + '</td><td>' + html(check.detail) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="empty">Nenhuma verificação concluída registrada.</p>') +
      '<h3>Observações</h3>' + list(result.observations) + (result.errors?.length ? '<h3>Falhas e bloqueios</h3>' + list(result.errors, 'errors') : '') +
      '<h3>Artefatos coletados</h3>' + (result.artifacts?.length ? '<div class="artifacts">' + result.artifacts.map(artifactHtml).join('') + '</div>' : '<p class="empty">Nenhum artefato foi coletado para este cenário.</p>') + '</article>').join('') +
    '<footer>' + html(CLASSIFICATION) + '<br>Os arquivos de evidência acompanham este HTML. Extraia o ZIP inteiro antes de abrir o relatório.</footer></main></body></html>\n';
}

function renderCsv(runInfo, results) {
  const columns = ['classificacao', 'execucao_id', 'cenario_id', 'cenario', 'perfil_referencia', 'origem_feedback', 'navegador', 'largura', 'altura', 'resultado', 'build_observado', 'inicio_utc', 'fim_utc', 'duracao_automatizada_ms', 'verificacoes', 'erros', 'observacoes', 'artefatos'];
  const rows = results.map((result) => [CLASSIFICATION, runInfo.id, result.id, result.title, result.persona, (result.sourceFeedback || []).join(' | '), result.browser, result.viewport?.width, result.viewport?.height, result.status, result.build, result.startedAt, result.finishedAt, result.durationMs, (result.checks || []).map((check) => check.name + ': ' + check.status + (check.detail ? ' (' + check.detail + ')' : '')).join(' | '), (result.errors || []).join(' | '), (result.observations || []).join(' | '), (result.artifacts || []).map((artifact) => artifact.path).join(' | ')]);
  return '\ufeff' + [columns, ...rows].map((row) => row.map(csv).join(',')).join('\r\n') + '\r\n';
}

const CRC_TABLE = new Uint32Array(256);
for (let index = 0; index < CRC_TABLE.length; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (0xedb88320 ^ (value >>> 1)) : value >>> 1;
  CRC_TABLE[index] = value >>> 0;
}
function updateCrc(crc, buffer) {
  for (const value of buffer) crc = CRC_TABLE[(crc ^ value) & 0xff] ^ (crc >>> 8);
  return crc >>> 0;
}

async function fingerprint(filePath) {
  const before = await fs.stat(filePath);
  if (!before.isFile() || before.size >= MAX32) throw new Error('Arquivo não suportado pelo ZIP clássico: ' + path.basename(filePath));
  const hash = createHash('sha256');
  let crc = 0xffffffff;
  let size = 0;
  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk);
    crc = updateCrc(crc, chunk);
    size += chunk.length;
  }
  const after = await fs.stat(filePath);
  if (size !== before.size || after.size !== before.size || after.mtimeMs !== before.mtimeMs) throw new Error('Um arquivo mudou durante a leitura. Finalize as gravações antes de gerar o relatório.');
  return { size, crc: (crc ^ 0xffffffff) >>> 0, sha256: hash.digest('hex'), mtimeMs: after.mtimeMs };
}

async function filesWithin(root, subdir = '') {
  const entries = await fs.readdir(path.join(root, subdir), { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const relative = subdir ? subdir + '/' + entry.name : entry.name;
    relativePath(relative);
    if (entry.isSymbolicLink()) throw new Error('Links simbólicos não são aceitos nas evidências: ' + relative);
    if (entry.isDirectory()) files.push(...await filesWithin(root, relative));
    else if (entry.isFile() && relative !== 'inventario-sha256.txt') files.push(relative);
    else if (!entry.isFile()) throw new Error('Arquivo especial não suportado nas evidências: ' + relative);
  }
  return files;
}

function dosTimestamp(timestamp) {
  const item = new Date(timestamp);
  const year = Math.min(2107, Math.max(1980, item.getFullYear()));
  return { time: (item.getHours() << 11) | (item.getMinutes() << 5) | Math.floor(item.getSeconds() / 2), date: ((year - 1980) << 9) | ((item.getMonth() + 1) << 5) | item.getDate() };
}

async function createZip(root, records, zipPath) {
  if (records.length >= 0xffff) throw new Error('Quantidade de arquivos excede o limite deste ZIP clássico.');
  let estimated = 22;
  for (const record of records) {
    const length = Buffer.byteLength(record.name, 'utf8');
    if (length > 0xffff) throw new Error('Nome de arquivo excede o limite do ZIP.');
    estimated += 30 + 46 + length * 2 + record.size;
  }
  if (estimated >= MAX32) throw new Error('As evidências excedem o limite de 4 GiB deste empacotador. Reduza vídeos ou divida a execução.');
  const temporary = zipPath + '.tmp-' + randomUUID();
  const destination = await fs.open(temporary, 'wx');
  let position = 0;
  const central = [];
  async function write(buffer) {
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesWritten } = await destination.write(buffer, offset, buffer.length - offset, position);
      if (!bytesWritten) throw new Error('Não foi possível concluir a gravação do ZIP.');
      offset += bytesWritten;
      position += bytesWritten;
    }
  }
  try {
    for (const record of records) {
      const name = Buffer.from(record.name, 'utf8');
      const stamp = dosTimestamp(record.mtimeMs);
      const localOffset = position;
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(20, 4);
      local.writeUInt16LE(0x0800, 6);
      local.writeUInt16LE(0, 8);
      local.writeUInt16LE(stamp.time, 10);
      local.writeUInt16LE(stamp.date, 12);
      local.writeUInt32LE(record.crc, 14);
      local.writeUInt32LE(record.size, 18);
      local.writeUInt32LE(record.size, 22);
      local.writeUInt16LE(name.length, 26);
      await write(local);
      await write(name);
      let writtenSize = 0;
      let crc = 0xffffffff;
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(path.join(root, ...record.name.split('/')))) {
        writtenSize += chunk.length;
        if (writtenSize > record.size) throw new Error('Um arquivo cresceu durante o empacotamento.');
        crc = updateCrc(crc, chunk);
        hash.update(chunk);
        await write(chunk);
      }
      if (writtenSize !== record.size || ((crc ^ 0xffffffff) >>> 0) !== record.crc || hash.digest('hex') !== record.sha256) throw new Error('Um arquivo mudou durante o empacotamento. Finalize as gravações antes de gerar o relatório.');
      const header = Buffer.alloc(46);
      header.writeUInt32LE(0x02014b50, 0);
      header.writeUInt16LE(20, 4);
      header.writeUInt16LE(20, 6);
      header.writeUInt16LE(0x0800, 8);
      header.writeUInt16LE(0, 10);
      header.writeUInt16LE(stamp.time, 12);
      header.writeUInt16LE(stamp.date, 14);
      header.writeUInt32LE(record.crc, 16);
      header.writeUInt32LE(record.size, 20);
      header.writeUInt32LE(record.size, 24);
      header.writeUInt16LE(name.length, 28);
      header.writeUInt32LE(localOffset, 42);
      central.push(header, name);
    }
    const centralOffset = position;
    for (const buffer of central) await write(buffer);
    const centralLength = position - centralOffset;
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(records.length, 8);
    end.writeUInt16LE(records.length, 10);
    end.writeUInt32LE(centralLength, 12);
    end.writeUInt32LE(centralOffset, 16);
    await write(end);
    await destination.sync();
    await destination.close();
    await fs.rename(temporary, zipPath);
  } catch (error) {
    await destination.close().catch(() => {});
    await fs.unlink(temporary).catch(() => {});
    throw error;
  }
  return position;
}

/**
 * Gera os relatórios e um ZIP de evidências já existentes. Chame depois de
 * fechar os contextos do Playwright, para finalizar os vídeos e os traces.
 * Nenhum status é promovido de partial/blocked/fail para pass pelo relatório.
 */
async function writeReport({ outputDir, runInfo, results }) {
  if (typeof outputDir !== 'string' || !outputDir) throw new Error('Informe a pasta de resultados.');
  if (!runInfo || typeof runInfo !== 'object' || !Array.isArray(results)) throw new Error('runInfo e results são obrigatórios.');
  await fs.mkdir(outputDir, { recursive: true });
  const root = await fs.realpath(path.resolve(outputDir));
  const normalized = [];
  for (const result of results) {
    if (!result || !RESULT_STATUSES.has(result.status)) throw new Error('Status de cenário inválido: ' + text(result?.status));
    const artifacts = [];
    for (const artifact of result.artifacts || []) {
      if (!artifact || typeof artifact !== 'object') throw new Error('Artefato inválido.');
      const canonical = relativePath(artifact.path);
      if (GENERATED.has(canonical.toLowerCase())) throw new Error('Um artefato usa um nome reservado para o relatório: ' + canonical);
      await validateFile(root, canonical);
      artifacts.push({ ...artifact, path: canonical });
    }
    normalized.push({ ...result, artifacts });
  }
  const summary = { total: normalized.length, pass: 0, fail: 0, blocked: 0, partial: 0 };
  for (const result of normalized) summary[result.status] += 1;
  const jsonPath = path.join(root, 'resultados.json');
  const csvPath = path.join(root, 'resultados.csv');
  const htmlPath = path.join(root, 'relatorio.html');
  const manifestPath = path.join(root, 'inventario-sha256.txt');
  const zipPath = path.resolve(outputDir) + '.zip';
  // Valide a árvore antes de escrever, inclusive destinos de relatórios antigos.
  // Assim um relatorio.html preexistente como symlink nunca é seguido na escrita.
  await filesWithin(root);
  await fs.writeFile(jsonPath, JSON.stringify({ schemaVersion: 1, classification: CLASSIFICATION, runInfo, summary, results: normalized }, null, 2) + '\n', 'utf8');
  await fs.writeFile(csvPath, renderCsv(runInfo, normalized), 'utf8');
  await fs.writeFile(htmlPath, renderHtml(runInfo, normalized, summary), 'utf8');
  const records = [];
  for (const name of await filesWithin(root)) {
    records.push({ name, ...await fingerprint(path.join(root, ...name.split('/'))) });
  }
  await fs.writeFile(manifestPath, '# ' + CLASSIFICATION + '\n# SHA-256 dos arquivos. O inventário e o ZIP externo são excluídos para evitar autorreferência.\n' + records.map((record) => record.sha256 + '  ' + record.name).join('\n') + '\n', 'utf8');
  records.push({ name: 'inventario-sha256.txt', ...await fingerprint(manifestPath) });
  const zipSize = await createZip(root, records, zipPath);
  return { htmlPath, jsonPath, csvPath, manifestPath, zipPath, zipSize, fileCount: records.length, summary };
}

module.exports = { writeReport, CLASSIFICATION };
