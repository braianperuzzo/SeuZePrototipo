'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { writeReport, CLASSIFICATION } = require('../lib/report.cjs');
const { createCoverage } = require('../lib/coverage.cjs');

test('V6-11: A11 descreve somente as contagens dos CSVs auditados na rodada', () => {
  const a11 = results => createCoverage([], results).find(item => item.id === 'A11');
  assert.match(a11([]).remaining[0], /Sem CSV auditado/);
  const cobertura = a11([
    { eventos: { cobertura: { cadastroProfissional: 2, comissaoRecebida: 3, comissaoComCentavos: 2 } } },
    { eventos: { cobertura: { cadastroProfissional: 0, comissaoRecebida: 1, comissaoComCentavos: 1 } } },
  ]);
  assert.match(cobertura.remaining[0], /2 CSVs.*2 eventos.*3 de 4 registros/);
});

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

test('v2 preserva fichas, passos, achados e metadados sem executar HTML recebido', async (t) => {
  const f = await fixture(t);
  const payload = '<script>document.body.remove()</script>';
  const result = {
    ...f.base, group: 'regressao', personaIds: ['SIM-C01'], requirements: ['A08'], cases: ['M03'], theme: 'dark',
    preparation: 'Conta criada pela UI com dados fictícios.',
    personaDetails: [{ id: 'SIM-C01', name: 'Pessoa de referência', role: 'Cliente', city: 'Caxias do Sul', state: 'RS', age: 47, occupation: 'Ocupação da ficha', digitalContext: payload, goal: 'Retomar o pedido', frictions: ['Dificuldade prevista'], tasks: ['Corrigir cadastro'], source: 'Persona construída', appProfile: 'bruno', mappingNote: 'Não é uma entrevista.' }],
    steps: [{ name: 'Corrigir cadastro', expected: payload, observed: 'Conta criada', status: 'pass', startedAt: f.runInfo.startedAt, finishedAt: f.runInfo.finishedAt, artifacts: ['cenario/passo.png'] }],
    findings: [{ id: 'F-01', severity: 'medium', title: payload, expected: 'Acesso direto', observed: payload, evidence: [{ path: 'cenario/passo.png', label: 'Captura de referência' }] }],
  };
  const report = await writeReport({ ...f, runInfo: { ...f.runInfo, suite: 'tcc', scopeSummary: 'Regressão por personas fictícias' }, results: [result] });
  const html = await fs.readFile(report.htmlPath, 'utf8');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  for (const expected of ['Contexto e familiaridade digital previstos', 'Tarefas atribuídas', 'Esperado', 'Observado', 'Gravidade: Média', 'autorização docente relatada pelo usuário']) assert.ok(html.includes(expected), expected);
  assert.equal(html.split(CLASSIFICATION).length - 1, 1, 'Classificação apresentada uma vez no HTML');
  const data = JSON.parse(await fs.readFile(report.jsonPath, 'utf8'));
  assert.deepEqual(data.results[0].personaDetails, result.personaDetails);
  assert.equal(data.results[0].group, 'regressao');
  assert.equal(data.results[0].steps[0].observed, 'Conta criada');
  assert.equal(data.results[0].findings[0].evidenceReferences[0].available, true);
  assert.equal(data.results[0].steps[0].artifactReferences[0].available, true);
  const csv = await fs.readFile(report.csvPath, 'utf8');
  for (const name of ['grupo', 'persona_ids', 'casos_m01_m04', 'requisitos', 'etapas_total', 'achados_total', 'achados_por_gravidade']) assert.ok(csv.includes('"' + name + '"'));
  assert.ok(csv.includes('SIM-C01'));
  assert.ok(csv.includes('""medium"":1'));
});

test('v2 só cria vínculos de passos e achados para arquivos relativos existentes', async (t) => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.outputDir, 'cenario', 'apenas-na-etapa.txt'), 'Evidência adicional');
  const report = await writeReport({ ...f, results: [{
    ...f.base,
    steps: [{ name: 'Etapa', expected: 'Exibir retorno', observed: 'Retorno visível', status: 'pass', artifacts: ['cenario/apenas-na-etapa.txt', 'cenario/ausente.png', '../fora.txt', 'javascript:alert(1)'] }],
    findings: [{ id: 'F01', title: 'Registro', severity: 'info', evidence: ['https://example.test/imagem.png', { path: 'cenario/passo.png', label: '<img src=x onerror=alert(1)>' }] }],
  }] });
  const html = await fs.readFile(report.htmlPath, 'utf8');
  assert.ok(html.includes('href="cenario/apenas-na-etapa.txt"'));
  assert.ok(!html.includes('href="cenario/ausente.png"'));
  assert.ok(!html.includes('href="../'));
  assert.ok(!html.includes('href="javascript:'));
  assert.ok(!html.includes('href="https://example.test/imagem.png"'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  const data = JSON.parse(await fs.readFile(report.jsonPath, 'utf8'));
  assert.deepEqual(data.results[0].steps[0].artifactReferences.map(item => item.available), [true, false, false, false]);
  assert.deepEqual(data.results[0].findings[0].evidenceReferences.map(item => item.available), [false, true]);
});

test('v2 preserva M01 como hipótese e não promove um portão pela aprovação de um cenário', async (t) => {
  const f = await fixture(t);
  const runInfo = {
    ...f.runInfo, suite: 'tcc',
    manualCaseM01: { id: 'M01', title: 'Pagamento por fora e hipótese de garantia na reserva', origin: 'Mensagem recebida durante um teste', status: 'Hipótese pendente; não validada pela automação', currentRule: 'Pagamento simulado após serviço', hypothesis: 'Sinal pode aumentar compromisso e atrito', method: 'Comparação conceitual', evidenceNeeded: ['Registrar objeções em uma sessão efetiva'], decisionRule: 'Não aprovar sem evidência' },
    coverage: [{ id: 'A02', title: 'Negociação', relatedPlanned: 5, executed: 1, passed: 1, partial: 0, failed: 0, coverageStatus: 'Cobertura parcial', remaining: ['Ainda não foi exercitada a proposta vencida.'] }],
  };
  const report = await writeReport({ ...f, runInfo, results: [{ ...f.base, requirements: ['A02'], cases: ['M03'] }] });
  const html = await fs.readFile(report.htmlPath, 'utf8');
  assert.ok(html.includes('Hipótese pendente; não validada pela automação'));
  assert.ok(html.includes('Cobertura parcial'));
  assert.ok(html.includes('Ainda não foi exercitada a proposta vencida.'));
  assert.ok(html.includes('Um caso aprovado não aprova automaticamente o portão inteiro'));
  assert.ok(html.includes('<strong>A14</strong>'));
  assert.ok(html.includes('Sem registro de alcance para este portão'));
  const data = JSON.parse(await fs.readFile(report.jsonPath, 'utf8'));
  assert.deepEqual(data.runInfo.coverage, runInfo.coverage);
  assert.equal(data.runInfo.manualCaseM01.status, runInfo.manualCaseM01.status);
  assert.equal(data.results[0].status, 'pass');
});

test('v2 mantém rastreabilidade independente do resultado funcional', async (t) => {
  const f = await fixture(t);
  const verification = { status: 'matched', counts: { matched: 59, different: 0, unavailable: 0 }, total: 66, sourceCommit: 'cbb59de', rawVersionDeclaration: 'local', note: 'Somente recursos comparados.' };
  const report = await writeReport({ ...f, runInfo: { ...f.runInfo, buildVerification: verification }, results: [{ ...f.base, status: 'fail', build: 'local', buildVerification: verification }] });
  const html = await fs.readFile(report.htmlPath, 'utf8');
  assert.ok(html.includes('Arquivos comparados correspondem à referência'));
  assert.ok(html.includes('Somente recursos comparados.'));
  assert.ok(html.includes('não converte falhas funcionais em aprovação'));
  const data = JSON.parse(await fs.readFile(report.jsonPath, 'utf8'));
  assert.equal(data.summary.fail, 1);
  assert.equal(data.summary.pass, 0);
  assert.equal(data.results[0].status, 'fail');
  assert.equal(data.results[0].build, 'local');
  assert.deepEqual(data.runInfo.buildVerification, verification);
});
