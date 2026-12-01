'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { writeReport, CLASSIFICATION } = require('../lib/report.cjs');

async function fixture(t) {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'seuze-report-test-'));
  t.after(() => fs.rm(parent, { recursive: true, force: true }));
  const outputDir = path.join(parent, 'execucao');
  await fs.mkdir(path.join(outputDir, 'cenario'), { recursive: true });
  await fs.writeFile(path.join(outputDir, 'cenario', 'passo.png'), Buffer.from('arquivo sintético de teste unitário'));
  await fs.writeFile(path.join(outputDir, 'cenario', 'trace.zip'), Buffer.from('123456789'));
  const runInfo = { id: 'rodada-1', startedAt: '2026-11-30T20:00:00.000Z', finishedAt: '2026-11-30T20:01:00.000Z', targetUrl: 'https://example.test/', expectedCommit: 'cbb59de', serviceClock: '2026-12-02T10:00', nodeVersion: process.version, playwrightVersion: '1.62.1', platform: process.platform, limitations: ['Sem entrevistas com participantes nesta execução.'] };
  const base = { id: 'CT01', title: 'Cenário de teste', persona: 'Perfil fictício', browser: 'chromium', viewport: { width: 390, height: 844 }, status: 'pass', startedAt: runInfo.startedAt, finishedAt: runInfo.finishedAt, durationMs: 1000, build: 'cbb59de', checks: [{ name: 'Asserção de exemplo', status: 'pass', detail: 'Somente teste unitário do relatório.' }], observations: [], errors: [], sourceFeedback: [], artifacts: [{ kind: 'screenshot', label: 'Etapa fictícia', path: 'cenario/passo.png' }, { kind: 'trace', label: 'Trace', path: 'cenario/trace.zip' }] };
  return { parent, outputDir, runInfo, base };
}

function crcBitwise(buffer) {
  let crc = 0xffffffff;
  for (const item of buffer) {
    crc ^= item;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readZip(buffer) {
  const end = buffer.length - 22;
  assert.equal(buffer.readUInt32LE(end), 0x06054b50, 'EOCD presente no fim do ZIP');
  const count = buffer.readUInt16LE(end + 10);
  const centralLength = buffer.readUInt32LE(end + 12);
  const centralOffset = buffer.readUInt32LE(end + 16);
  assert.equal(centralOffset + centralLength, end);
  const entries = new Map();
  let pointer = centralOffset;
  for (let index = 0; index < count; index += 1) {
    assert.equal(buffer.readUInt32LE(pointer), 0x02014b50);
    assert.equal(buffer.readUInt16LE(pointer + 8), 0x0800, 'Nome UTF-8');
    assert.equal(buffer.readUInt16LE(pointer + 10), 0, 'ZIP STORE');
    const crc = buffer.readUInt32LE(pointer + 16);
    const size = buffer.readUInt32LE(pointer + 24);
    const nameLength = buffer.readUInt16LE(pointer + 28);
    const extraLength = buffer.readUInt16LE(pointer + 30);
    const commentLength = buffer.readUInt16LE(pointer + 32);
    const localOffset = buffer.readUInt32LE(pointer + 42);
    const name = buffer.subarray(pointer + 46, pointer + 46 + nameLength).toString('utf8');
    assert.equal(buffer.readUInt32LE(localOffset), 0x04034b50);
    assert.equal(buffer.readUInt32LE(localOffset + 14), crc);
    assert.equal(buffer.readUInt32LE(localOffset + 22), size);
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const localName = buffer.subarray(localOffset + 30, localOffset + 30 + localNameLength).toString('utf8');
    assert.equal(localName, name);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const data = buffer.subarray(start, start + size);
    assert.equal(crcBitwise(data), crc, 'CRC32 confere para ' + name);
    entries.set(name, { data, crc });
    pointer += 46 + nameLength + extraLength + commentLength;
  }
  assert.equal(pointer, end, 'Diretório central íntegro');
  return entries;
}

test('preserva todos os estados e classifica corretamente a evidência', async (t) => {
  const f = await fixture(t);
  const results = ['pass', 'fail', 'blocked', 'partial'].map((status, index) => ({ ...f.base, id: 'CT' + index, status }));
  const report = await writeReport({ ...f, results });
  assert.deepEqual(report.summary, { total: 4, pass: 1, fail: 1, blocked: 1, partial: 1 });
  const json = JSON.parse(await fs.readFile(report.jsonPath, 'utf8'));
  assert.equal(json.classification, CLASSIFICATION);
  assert.deepEqual(json.results.map((item) => item.status), ['pass', 'fail', 'blocked', 'partial']);
  const html = await fs.readFile(report.htmlPath, 'utf8');
  assert.ok(html.includes(CLASSIFICATION));
  assert.ok(html.includes('Capturas e vídeos precisam de revisão visual'));
  assert.ok(html.includes('href="cenario/passo.png"'));
  assert.ok(!html.includes(f.outputDir));
});

test('escapa conteúdo HTML e mantém URL informada somente como texto', async (t) => {
  const f = await fixture(t);
  const payload = '<script>alert("x")</script>';
  const result = { ...f.base, title: payload, persona: '\"><img src=x onerror=alert(1)>', observations: [payload], errors: [payload], checks: [{ name: payload, status: 'warning', detail: payload }], artifacts: [{ kind: 'screenshot', label: payload, path: 'cenario/passo.png' }] };
  const report = await writeReport({ ...f, runInfo: { ...f.runInfo, targetUrl: 'javascript:alert(1)' }, results: [result] });
  const html = await fs.readFile(report.htmlPath, 'utf8');
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('alt="&lt;script&gt;'));
  assert.ok(!html.includes('href="javascript:'));
});

test('neutraliza fórmulas CSV e preserva aspas e quebras dentro das células', async (t) => {
  const f = await fixture(t);
  const result = { ...f.base, id: '=HYPERLINK("https://invalid.test")', title: '  @SUM(1,1)', persona: '-1+1', observations: ['normal, com "aspas"\ne outra linha'] };
  const report = await writeReport({ ...f, runInfo: { ...f.runInfo, id: '+cmd' }, results: [result] });
  const csv = await fs.readFile(report.csvPath, 'utf8');
  assert.ok(csv.startsWith('\ufeff'));
  assert.ok(csv.includes('"\'+cmd"'));
  assert.ok(csv.includes('"\'=HYPERLINK(""https://invalid.test"")"'));
  assert.ok(csv.includes('"\'  @SUM(1,1)"'));
  assert.ok(csv.includes('"\'-1+1"'));
  assert.ok(csv.includes('"normal, com ""aspas""\ne outra linha"'));
});

test('ZIP é íntegro, inclui trace.zip e inventário com hashes verificáveis', async (t) => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.outputDir, 'cenario', 'áudio e texto.txt'), 'Olá, Seu Zé!');
  const report = await writeReport({ ...f, results: [f.base] });
  const entries = readZip(await fs.readFile(report.zipPath));
  assert.equal(entries.size, report.fileCount);
  assert.equal(entries.get('cenario/trace.zip').crc, 0xcbf43926, 'Vetor CRC32 conhecido');
  assert.equal(entries.get('cenario/áudio e texto.txt').data.toString(), 'Olá, Seu Zé!');
  const inventory = entries.get('inventario-sha256.txt').data.toString('utf8');
  assert.ok(inventory.includes(CLASSIFICATION));
  for (const line of inventory.split('\n').filter((line) => line && !line.startsWith('#'))) {
    const match = /^([0-9a-f]{64})  (.+)$/.exec(line);
    assert.ok(match, 'Formato SHA-256');
    assert.notEqual(match[2], 'inventario-sha256.txt');
    assert.equal(createHash('sha256').update(entries.get(match[2]).data).digest('hex'), match[1]);
  }
  assert.ok([...entries.keys()].every((name) => !path.posix.isAbsolute(name) && !name.split('/').includes('..')));
});

test('rejeita caminhos absolutos, traversal e protocolos antes de emitir relatório', async (t) => {
  const f = await fixture(t);
  for (const unsafe of ['../segredo.txt', '/etc/passwd', 'C:\\Users\\x\\file.txt', '\\\\server\\share\\file', 'https://example.test/file.png', 'cenario/../passo.png', 'cenario\\..\\passo.png', 'cenario//passo.png', 'cenario./passo.png', 'cenario/NUL.txt']) {
    await assert.rejects(writeReport({ ...f, results: [{ ...f.base, artifacts: [{ path: unsafe }] }] }), /caminho|Caminho/);
  }
  await assert.rejects(fs.access(path.join(f.outputDir, 'relatorio.html')), { code: 'ENOENT' });
});

test('rejeita artefatos ausentes e nomes reservados', async (t) => {
  const f = await fixture(t);
  await assert.rejects(writeReport({ ...f, results: [{ ...f.base, artifacts: [{ path: 'cenario/ausente.png' }] }] }), /não encontrado/);
  await assert.rejects(writeReport({ ...f, results: [{ ...f.base, artifacts: [{ path: 'relatorio.html' }] }] }), /reservado/);
  await assert.rejects(writeReport({ ...f, results: [{ ...f.base, artifacts: [{ path: 'Relatorio.HTML' }] }] }), /reservado/);
});

test('rejeita links simbólicos na lista de artefatos e na coleta do ZIP', async (t) => {
  const f = await fixture(t);
  const outside = path.join(f.parent, 'outside.txt');
  await fs.writeFile(outside, 'fora');
  try { await fs.symlink(outside, path.join(f.outputDir, 'cenario', 'link.txt')); }
  catch (error) { if (['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) { t.skip('Ambiente não permite criar symlink'); return; } throw error; }
  await assert.rejects(writeReport({ ...f, results: [{ ...f.base, artifacts: [{ path: 'cenario/link.txt' }] }] }), /simbólicos/);
  await assert.rejects(writeReport({ ...f, results: [f.base] }), /simbólicos/);
  await fs.unlink(path.join(f.outputDir, 'cenario', 'link.txt'));
  await fs.symlink(outside, path.join(f.outputDir, 'relatorio.html'));
  await assert.rejects(writeReport({ ...f, results: [f.base] }), /simbólicos/);
  assert.equal(await fs.readFile(outside, 'utf8'), 'fora', 'Relatório não seguiu symlink de destino');
});

test('sem cenários não produz aprovação e status desconhecido é rejeitado', async (t) => {
  const f = await fixture(t);
  const report = await writeReport({ ...f, results: [] });
  assert.equal(report.summary.total, 0);
  assert.equal(report.summary.pass, 0);
  assert.match(await fs.readFile(report.htmlPath, 'utf8'), /Nenhum cenário foi executado/);
  await assert.rejects(writeReport({ ...f, results: [{ ...f.base, status: 'success' }] }), /Status/);
});
