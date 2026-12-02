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

function array(value) {
  return Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
}

function count(value) {
  return Number.isFinite(value) && value >= 0 ? String(value) : 'Não informado';
}

function displayList(value) {
  return array(value).map((item) => typeof item === 'object' && item !== null ? item.id || item.title || item.name || text(item) : text(item)).filter(Boolean).join(' · ');
}

function labeledValues(entries, className = 'meta') {
  return '<dl class="' + className + '">' + entries.filter(([, value]) => value !== undefined && value !== null && value !== '').map(([key, value]) => '<div><dt>' + html(key) + '</dt><dd>' + html(value) + '</dd></div>').join('') + '</dl>';
}

function structured(value) {
  if (value === undefined || value === null || value === '') return '<p class="empty">Não informado.</p>';
  if (Array.isArray(value)) return list(value);
  if (typeof value === 'object') return '<pre class="structured">' + html(JSON.stringify(value, null, 2)) + '</pre>';
  return '<p class="prose">' + html(value) + '</p>';
}

function referencesHtml(references) {
  if (!Array.isArray(references) || !references.length) return '<span class="empty">Sem referência de arquivo.</span>';
  return '<ul class="references">' + references.map((reference) => '<li>' + (reference.available
    ? '<a href="' + html(href(reference.path)) + '">' + html(reference.label || reference.path) + '</a>'
    : '<span>' + html(reference.label || reference.path || 'Referência sem caminho') + '</span><small>Arquivo não disponível para este vínculo.</small>') + '</li>').join('') + '</ul>';
}

function buildHtml(verification, fallback, compact = false) {
  if (!verification || typeof verification !== 'object') return '<p class="empty">Sem comparação independente de arquivos registrada. Declaração observada: ' + html(fallback || 'não informada') + '.</p>';
  const labels = {
    matched: 'Arquivos comparados correspondem à referência', matches: 'Arquivos comparados correspondem à referência',
    verified: 'Comparação de arquivos concluída', mismatch: 'Há divergências de arquivos', different: 'Há divergências de arquivos',
    partial: 'Comparação parcial', unverified: 'Comparação não confirmada', unavailable: 'Comparação indisponível',
    not_checked: 'Comparação não executada',
  };
  const status = text(verification.status || 'Não informado');
  const rows = [
    ['Resultado da comparação', labels[status] || status],
    ['Commit de referência', verification.sourceCommit],
    ['Candidato local atribuído aos eventos', verification.candidateId],
    [verification.referenceCandidateId ? 'Candidato verificado na publicação' : 'Candidato local verificado antes e depois', verification.verifiedCandidateId],
    ['Declaração de versão do aplicativo', verification.rawVersionDeclaration ?? fallback],
    ['Arquivos previstos na referência', verification.total],
  ];
  const known = new Set(['status', 'sourceCommit', 'candidateId', 'verifiedCandidateId', 'rawVersionDeclaration', 'total', 'counts']);
  const extras = Object.fromEntries(Object.entries(verification).filter(([key]) => !known.has(key)));
  return labeledValues(rows) +
    (verification.counts ? '<h4>Contagens informadas pela comparação</h4>' + structured(verification.counts) : '') +
    (!compact && Object.keys(extras).length ? '<details><summary>Detalhes da rastreabilidade</summary>' + structured(extras) + '</details>' : '');
}

function personaHtml(persona) {
  if (!persona || typeof persona !== 'object') return '<div class="persona"><p>' + html(persona) + '</p></div>';
  const name = persona.name || persona.nome || persona.id || 'Perfil de referência';
  const role = persona.role || persona.papel;
  const location = [persona.city || persona.cidade, persona.state || persona.estado].filter(Boolean).join(' / ');
  const known = new Set(['id', 'name', 'nome', 'role', 'papel', 'city', 'cidade', 'state', 'estado', 'age', 'idade', 'occupation', 'ocupacao', 'digitalContext', 'digitalFamiliarity', 'familiaridadeDigital', 'context', 'contexto', 'goal', 'objetivo', 'tasks', 'tarefas', 'frictions', 'source', 'appProfile', 'mappingNote']);
  const extras = Object.fromEntries(Object.entries(persona).filter(([key]) => !known.has(key)));
  return '<div class="persona"><h4>' + html([persona.id, name].filter(Boolean).join(' · ')) + '</h4>' + labeledValues([
    ['Papel no roteiro', role], ['Localidade da ficha', location], ['Idade definida na ficha', persona.age ?? persona.idade],
    ['Ocupação definida na ficha', persona.occupation || persona.ocupacao],
    ['Contexto e familiaridade digital previstos', persona.digitalContext || persona.digitalFamiliarity || persona.familiaridadeDigital || persona.context || persona.contexto],
    ['Objetivo da persona', persona.goal || persona.objetivo], ['Perfil utilizado no protótipo', persona.appProfile],
    ['Correspondência entre persona e perfil', persona.mappingNote], ['Origem da ficha', persona.source],
  ]) + (array(persona.tasks || persona.tarefas).length ? '<h5>Tarefas atribuídas</h5>' + list(array(persona.tasks || persona.tarefas)) : '') +
    (array(persona.frictions).length ? '<h5>Dificuldades previstas na construção da persona</h5>' + list(array(persona.frictions)) : '') +
    (Object.keys(extras).length ? '<details><summary>Outros dados da ficha</summary>' + structured(extras) + '</details>' : '') + '</div>';
}

function stepsHtml(steps) {
  if (!Array.isArray(steps) || !steps.length) return '<p class="empty">O pacote que produziu este caso não registrou passos estruturados.</p>';
  return '<div class="table-scroll"><table class="steps"><caption>Comparação entre resultado esperado e observação registrada</caption><thead><tr><th>Etapa</th><th>Esperado</th><th>Observado</th><th>Resultado e horário real</th><th>Evidências</th></tr></thead><tbody>' + steps.map((step, index) => '<tr><td><strong>' + (index + 1) + '. ' + html(step.name || 'Etapa sem nome') + '</strong></td><td>' + html(step.expected || 'Não informado') + '</td><td>' + html(step.observed || 'Sem observação textual registrada') + '</td><td>' + badge(step.status) + '<small>Início: ' + html(date(step.startedAt)) + '<br>Fim: ' + html(date(step.finishedAt)) + '</small></td><td>' + referencesHtml(step.artifactReferences) + '</td></tr>').join('') + '</tbody></table></div>';
}

function findingsHtml(findings) {
  if (!Array.isArray(findings) || !findings.length) return '<p class="empty">Nenhum achado estruturado registrado para este caso.</p>';
  const levels = { critical: 'Alta prioridade', critica: 'Alta prioridade', crítica: 'Alta prioridade', high: 'Alta', alta: 'Alta', medium: 'Média', media: 'Média', média: 'Média', low: 'Baixa', baixa: 'Baixa', info: 'Informativa', informational: 'Informativa' };
  return '<div class="findings">' + findings.map((finding) => {
    const raw = text(finding.severity || 'Não classificada');
    const normalized = raw.toLowerCase();
    const level = levels[normalized] || raw;
    const severityClass = ['critical', 'critica', 'crítica', 'high', 'alta'].includes(normalized) ? 'fail' : ['medium', 'media', 'média'].includes(normalized) ? 'warning' : 'neutral';
    return '<div class="finding"><h4>' + html([finding.id, finding.title || 'Achado sem título'].filter(Boolean).join(' · ')) + '</h4><p><span class="badge ' + severityClass + '">Gravidade: ' + html(level) + '</span></p>' + labeledValues([['Esperado', finding.expected || 'Não informado'], ['Observado', finding.observed || 'Não informado']]) + '<h5>Evidências associadas</h5>' + referencesHtml(finding.evidenceReferences) + '</div>';
  }).join('') + '</div>';
}

function caseIds(result) {
  const explicit = array(result.cases).map((item) => typeof item === 'object' && item !== null ? item.id : item).filter(Boolean).map(String);
  if (result.cases !== undefined) return [...new Set(explicit)];
  const fromFeedback = array(result.sourceFeedback).flatMap((item) => text(item).match(/\bM0[1-4]\b/g) || []);
  return [...new Set([...explicit, ...fromFeedback])];
}

function casesHtml(runInfo, results) {
  const cases = [
    ['M01', 'Pagamento por fora e hipótese de garantia na reserva'],
    ['M02', 'Tafarel: canais de cliente e profissional'],
    ['M03', 'Braian: cadastro profissional'],
    ['M04', 'Reberson: acesso ao Plano Pro'],
  ];
  return '<section id="casos-m01-m04"><h2>Relatos e questões M01 a M04</h2><p>Os relatos orientam os caminhos a investigar. O vínculo abaixo identifica cenários relacionados, sem confirmar que a automação reproduziu todas as condições da tentativa original.</p><div class="case-grid">' + cases.map(([id, defaultTitle]) => {
    const reported = array(runInfo.reportedCases).find((item) => item && typeof item === 'object' && item.id === id);
    const related = results.map((result, index) => ({ result, index })).filter(({ result }) => caseIds(result).includes(id));
    const manual = id === 'M01' && runInfo.manualCaseM01 && typeof runInfo.manualCaseM01 === 'object' ? runInfo.manualCaseM01 : null;
    let body = '<h3>' + id + ' · ' + html(manual?.title || reported?.title || defaultTitle) + '</h3>';
    if (reported && !manual) body += labeledValues([['Origem informada', reported.origin], ['Pergunta inicial de investigação', reported.firstCheck]]);
    if (manual) {
      body += labeledValues([['Origem informada', manual.origin], ['Situação da questão', manual.status], ['Regra atual', manual.currentRule], ['Hipótese', manual.hypothesis], ['Método proposto', manual.method], ['Regra de decisão', manual.decisionRule]]);
      if (manual.evidenceNeeded) body += '<h4>Evidência ainda necessária</h4>' + structured(manual.evidenceNeeded);
      const known = new Set(['id', 'title', 'origin', 'status', 'currentRule', 'hypothesis', 'method', 'evidenceNeeded', 'decisionRule']);
      const extras = Object.fromEntries(Object.entries(manual).filter(([key]) => !known.has(key)));
      if (Object.keys(extras).length) body += '<details><summary>Outros registros desta questão</summary>' + structured(extras) + '</details>';
    } else if (id === 'M01') body += '<p>Sem resultado de avaliação de negócio registrado nesta rodada. Pagamentos simulados não comprovam a aceitação de uma garantia ou a redução de acordos por fora.</p>';
    const notes = [...new Set(related.flatMap(({ result }) => array(result.sourceFeedback).filter(item => text(item).includes(id)).map(text)))];
    if (notes.length) body += '<h4>Referências registradas nos cenários</h4>' + list(notes);
    body += related.length ? '<h4>Cenários relacionados executados</h4><ul>' + related.map(({ result, index }) => '<li><a href="#cenario-' + index + '">' + html(result.id + ' · ' + result.title) + '</a> ' + badge(result.status) + '</li>').join('') + '</ul>' : '<p class="empty">Nenhum cenário desta rodada foi vinculado a ' + id + '.</p>';
    return '<div class="case-card">' + body + '</div>';
  }).join('') + '</div></section>';
}

function coverageHtml(coverage) {
  const items = Array.isArray(coverage) ? coverage : [];
  return '<section id="alcance"><h2>Alcance dos portões A01 a A14</h2><p class="note">Os números desta tabela se referem aos cenários relacionados. Um caso aprovado não aprova automaticamente o portão inteiro. O alcance declarado e as pendências são os informados pelo executor.</p><div class="table-scroll"><table><thead><tr><th>Portão</th><th>Relacionados previstos</th><th>Executados</th><th>Resultados dos cenários</th><th>Alcance declarado</th><th>Ainda falta</th></tr></thead><tbody>' + Array.from({ length: 14 }, (_, index) => 'A' + String(index + 1).padStart(2, '0')).map((id) => {
    const item = items.find((candidate) => candidate?.id === id);
    if (!item) return '<tr><td><strong>' + id + '</strong></td><td colspan="5" class="empty">Sem registro de alcance para este portão nesta rodada.</td></tr>';
    const title = text(item.title || '').replace(new RegExp('^' + id + '[\\s·:.-]*'), '');
    return '<tr><td><strong>' + id + '</strong><br>' + html(title) + (item.criterion ? '<details><summary>Critério de referência</summary><p>' + html(item.criterion) + '</p></details>' : '') + '</td><td>' + count(item.relatedPlanned) + '</td><td>' + count(item.executed) + '</td><td>' + count(item.passed) + ' passaram<br>' + count(item.partial) + ' parciais<br>' + count(item.failed) + (Number.isFinite(item.blocked) ? ' falharam<br>' + count(item.blocked) + ' bloqueados' : ' falharam ou bloquearam') + '</td><td>' + html(item.coverageStatus || 'Não informado') + '</td><td>' + (array(item.remaining).length ? list(array(item.remaining)) : '<span class="empty">Nenhuma pendência textual informada; isso não certifica cobertura integral.</span>') + '</td></tr>';
  }).join('') + '</tbody></table></div></section>';
}

function renderScenario(result, index) {
  const viewport = (result.viewport?.width || '?') + ' × ' + (result.viewport?.height || '?');
  return '<article class="scenario" id="cenario-' + index + '"><h2>' + html(result.id + ' · ' + result.title) + '</h2><p class="sub">' + html([result.group, result.persona || 'Perfil não informado', result.browser || 'Navegador não informado', viewport, result.theme ? 'Tema ' + result.theme : ''].filter(Boolean).join(' · ')) + '</p>' + badge(result.status) + labeledValues([
    ['Personas relacionadas', displayList(result.personaIds)], ['Casos M01 a M04', displayList(result.cases)], ['Portões relacionados', displayList(result.requirements)],
    ['Declaração de build observada', result.build || 'Não identificado'], ['Início real', date(result.startedAt)], ['Fim real', date(result.finishedAt)],
    ['Duração automatizada', Number.isFinite(result.durationMs) ? (result.durationMs / 1000).toFixed(2) + ' s' : 'Não informada'],
  ]) +
    (result.preparation ? '<h3>Preparação e ponto de partida</h3>' + structured(result.preparation) : '') +
    (array(result.personaDetails).length ? '<details class="persona-details"><summary>Fichas das personas deste roteiro</summary>' + array(result.personaDetails).map(personaHtml).join('') + '</details>' : '') +
    (result.buildVerification ? '<details><summary>Rastreabilidade dos arquivos deste cenário</summary>' + buildHtml(result.buildVerification, result.build, true) + '</details>' : '') +
    (array(result.sourceFeedback).length ? '<h3>Origem e motivação</h3>' + list(array(result.sourceFeedback)) : '') +
    '<h3>Passos, expectativas e observações</h3>' + stepsHtml(result.steps) +
    '<h3>Achados e evidências</h3>' + findingsHtml(result.findings) +
    '<details class="checks"><summary>Verificações programadas (' + array(result.checks).length + ')</summary>' + (result.checks?.length ? '<div class="table-scroll"><table><thead><tr><th>Verificação</th><th>Resultado</th><th>Detalhe</th></tr></thead><tbody>' + result.checks.map((check) => '<tr><td>' + html(check.name) + '</td><td>' + badge(check.status) + '</td><td>' + html(check.detail) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="empty">Nenhuma verificação concluída registrada.</p>') + '</details>' +
    '<h3>Observações</h3>' + list(result.observations) + (result.errors?.length ? '<h3>Falhas e bloqueios</h3>' + list(result.errors, 'errors') : '') +
    '<h3>Capturas e arquivos coletados</h3><p class="empty">Clique em uma captura para abrir o arquivo em tamanho integral.</p>' + (result.artifacts?.length ? '<div class="artifacts">' + result.artifacts.map(artifactHtml).join('') + '</div>' : '<p class="empty">Nenhum artefato foi coletado para este cenário.</p>') + '</article>';
}

function renderHtml(runInfo, results, summary) {
  const metadata = [
    ['Execução', runInfo.id], ['Suíte', runInfo.suite], ['URL testada', runInfo.targetUrl], ['Commit esperado', runInfo.expectedCommit],
    ['Início real', date(runInfo.startedAt)], ['Fim real', date(runInfo.finishedAt)], ['Relógio de serviço usado no teste', runInfo.serviceClock],
    ['Sistema do executor', runInfo.platform], ['Node.js', runInfo.nodeVersion], ['Playwright', runInfo.playwrightVersion],
  ];
  const limitations = Array.isArray(runInfo.limitations) ? runInfo.limitations : [];
  const checks = results.flatMap(result => array(result.checks));
  const steps = results.flatMap(result => array(result.steps));
  const findings = results.flatMap(result => array(result.findings));
  const usesPersonas = results.some(result => array(result.personaDetails).length || array(result.personaIds).length) || runInfo.suite;
  const css = ':root{color-scheme:light;--green:#174b3b;--ink:#182b25;--muted:#56675f;--line:#d6e0da;--paper:#f4f7f4}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}header{background:var(--green);color:#fff;padding:36px max(24px,calc((100vw - 1160px)/2))}header p{max-width:960px}h1{font-size:32px;line-height:1.2;margin:0 0 12px}h2{font-size:23px;margin:0 0 16px}h3{font-size:18px;margin:24px 0 8px}h4{font-size:16px;margin:16px 0 8px}h5{font-size:14px;margin:14px 0 4px}main{max-width:1208px;margin:24px auto;padding:0 24px}section,.scenario{background:#fff;border:1px solid var(--line);border-radius:12px;padding:24px;margin:0 0 22px}.classification{padding:12px 16px;border-left:4px solid #c0e2c8;background:#ffffff12;font-weight:600}.kicker{font-size:13px;letter-spacing:.03em}a{color:#145b48;text-decoration:underline;text-underline-offset:2px}a:focus-visible,video:focus-visible,summary:focus-visible{outline:3px solid #c67208;outline-offset:4px}.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:16px 0}.summary div{background:#edf4ef;padding:16px;border-radius:8px}.summary strong{font-size:28px;display:block}.summary span{font-size:14px}.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}.meta div{min-width:0}.meta dt{font-size:13px;color:var(--muted);font-weight:600}.meta dd{margin:3px 0 0;overflow-wrap:anywhere;white-space:pre-wrap}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:10px;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere}th{background:#eef4f0}table caption{text-align:left;margin-bottom:8px}.table-scroll{overflow:auto}.steps{min-width:820px}.steps th:nth-child(1){width:17%}.steps th:nth-child(2),.steps th:nth-child(3){width:25%}.badge{display:inline-block;font-weight:650;border-radius:5px;padding:4px 9px;font-size:13px;line-height:1.35}.pass{background:#dcefe0;color:#185b2a}.fail{background:#fde3e0;color:#8d2119}.blocked{background:#ece7f7;color:#4e3778}.partial,.warning{background:#fff0ce;color:#704b00}.skipped,.neutral{background:#e9edf0;color:#344652}.note{padding:14px;background:#f2f5f3;border-left:4px solid #91a599}.empty,small{color:var(--muted)}.artifacts{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}.artifacts figure,.file{margin:0;padding:12px;border:1px solid var(--line);border-radius:8px;overflow:hidden}.artifacts img,.artifacts video{display:block;width:100%;height:300px;object-fit:contain;background:#eef2ee}.artifacts figcaption{margin-top:10px}small{display:block;overflow-wrap:anywhere}.errors{background:#fff3f1;padding:12px 12px 12px 32px;overflow-wrap:anywhere;white-space:pre-wrap}.scenario h2{margin-bottom:8px}.scenario .sub{color:var(--muted);margin:0 0 16px}.downloads{display:flex;gap:16px;flex-wrap:wrap}.case-grid,.findings{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:16px}.case-card,.finding,.persona{border:1px solid var(--line);border-radius:8px;padding:18px;min-width:0}.case-card h3,.finding h4,.persona h4{margin-top:0}.persona{margin-top:14px;background:#fafcfb}details{margin:18px 0;padding:14px;border:1px solid var(--line);border-radius:8px}summary{cursor:pointer;font-weight:650;color:var(--green)}.structured{white-space:pre-wrap;overflow-wrap:anywhere;background:#f4f7f4;padding:14px;font:13px/1.5 ui-monospace,Consolas,monospace}.prose{white-space:pre-wrap}.references{padding-left:18px;margin:0}.references li{margin-bottom:6px}footer{padding:12px 0 30px;color:var(--muted);font-size:13px}@media(max-width:600px){header{padding:24px}h1{font-size:26px}main{padding:0 12px}section,.scenario{padding:18px}.meta{grid-template-columns:1fr}.artifacts,.case-grid,.findings{grid-template-columns:1fr}}@media print{body{background:#fff}header{background:#fff;color:#000;padding:16px}main{max-width:none}section,.scenario{box-shadow:none}.finding,.persona,tr,figure{break-inside:avoid}.artifacts img{height:220px}video{display:none}a{color:#000}.classification{border-color:#444}.downloads{display:none}.table-scroll{overflow:visible}.steps{min-width:0;font-size:11px}details:not([open])>*:not(summary){display:block!important}}';
  return '<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Seu Zé | Validação técnica por personas</title><style>' + css + '</style></head><body>' +
    '<header><p class="kicker">TCC FIAP · Seu Zé / ZeTech</p><h1>Validação técnica e evidências</h1><p class="classification">' + html(CLASSIFICATION) + '</p><p>Avaliação automatizada por personas fictícias, com tarefas, expectativas, observações e limites registrados por cenário.</p></header><main>' +
    '<section><h2>Resultado desta execução</h2><div class="summary">' + [['pass', 'Passaram nas verificações'], ['fail', 'Falharam'], ['blocked', 'Bloqueados'], ['partial', 'Parciais']].map(([status, label]) => '<div><strong>' + summary[status] + '</strong><span>' + label + '</span></div>').join('') + '</div><p>' + checks.length + ' verificações registradas · ' + steps.length + ' passos estruturados · ' + findings.length + ' achados estruturados.</p><p class="note">Um cenário que passou atende apenas às verificações programadas. Capturas e vídeos precisam de revisão visual. Os resultados não medem compreensão, satisfação ou facilidade de uso de uma pessoa.</p><div class="downloads"><a href="resultados.json">Resultados em JSON</a><a href="resultados.csv">Resultados em CSV</a><a href="inventario-sha256.txt">Inventário SHA-256</a></div></section>' +
    '<section><h2>Contexto e método</h2>' + (runInfo.scopeSummary ? structured(runInfo.scopeSummary) : '<p>O alcance efetivo está nos cenários executados e nas verificações que produziram resultados nesta rodada.</p>') +
    (usesPersonas ? '<p>Premissa acadêmica: o uso de personas fictícias considera a autorização docente relatada pelo usuário. Esse relato é preservado como contexto, sem ser tratado como verificação independente da orientação docente.</p>' : '') +
    '<p>Idades, ocupações, familiaridade digital e dificuldades nas fichas são atributos de perfis construídos para os roteiros. Não são conclusões observadas sobre pessoas. Os horários de início e fim apresentados no relatório vêm do computador executor; a duração corresponde ao processamento automático, não ao tempo de tarefa de um participante.</p></section>' +
    '<section><h2>Ambiente e identificação</h2>' + labeledValues(metadata) + '</section>' +
    '<section id="rastreabilidade"><h2>Rastreabilidade do alvo</h2><p>A declaração de versão do aplicativo e a comparação de arquivos são verificações separadas do funcionamento dos cenários. Correspondência de fontes não converte falhas funcionais em aprovação.</p>' + buildHtml(runInfo.buildVerification, results.length ? [...new Set(results.map(result => result.build).filter(Boolean))].join(', ') : '') + '</section>' +
    casesHtml(runInfo, results) + coverageHtml(runInfo.coverage) +
    '<section><h2>Limites e verificações pendentes</h2>' + list(limitations) + '<p>O relógio de serviço pode ter sido controlado para repetir agendas e prazos. Ele não deve ser usado como medida de tempo humano. Quando presente, o arquivo trace.zip pode ser aberto no visualizador local do Playwright.</p></section>' +
    '<section><h2>Índice de cenários</h2><div class="table-scroll"><table><thead><tr><th>Cenário e grupo</th><th>Personas e requisitos relacionados</th><th>Navegador, dimensão e tema</th><th>Resultado</th></tr></thead><tbody>' + results.map((result, index) => '<tr><td><a href="#cenario-' + index + '">' + html(result.id + ' · ' + result.title) + '</a><small>' + html(result.group || '') + '</small></td><td>' + html(displayList(result.personaIds) || result.persona || 'Não informado') + '<small>' + html(displayList(result.requirements)) + '</small></td><td>' + html(result.browser || '') + '<br>' + html((result.viewport?.width || '?') + ' × ' + (result.viewport?.height || '?')) + '<small>' + html(result.theme || '') + '</small></td><td>' + badge(result.status) + '</td></tr>').join('') + '</tbody></table></div>' + (results.length ? '' : '<p>Nenhum cenário foi executado.</p>') + '</section>' +
    results.map(renderScenario).join('') + '<footer>Os arquivos de evidência acompanham este HTML. Extraia o ZIP inteiro antes de abrir o relatório. As capturas podem ser abertas em tamanho integral pelos respectivos links.</footer></main></body></html>\n';
}

function renderCsv(runInfo, results) {
  const columns = ['classificacao', 'execucao_id', 'cenario_id', 'cenario', 'perfil_referencia', 'origem_feedback', 'navegador', 'largura', 'altura', 'resultado', 'build_observado', 'inicio_utc', 'fim_utc', 'duracao_automatizada_ms', 'verificacoes', 'erros', 'observacoes', 'artefatos', 'grupo', 'persona_ids', 'casos_m01_m04', 'requisitos', 'tema', 'rastreabilidade_status', 'etapas_total', 'etapas_aprovadas', 'etapas_falhas', 'etapas_resumo', 'achados_total', 'achados_por_gravidade', 'achados_resumo'];
  const rows = results.map((result) => {
    const steps = array(result.steps);
    const findings = array(result.findings);
    const levels = findings.reduce((sums, finding) => { const severity = text(finding.severity || 'não classificada'); sums[severity] = (sums[severity] || 0) + 1; return sums; }, Object.create(null));
    return [CLASSIFICATION, runInfo.id, result.id, result.title, result.persona, array(result.sourceFeedback).join(' | '), result.browser, result.viewport?.width, result.viewport?.height, result.status, result.build, result.startedAt, result.finishedAt, result.durationMs,
      array(result.checks).map((check) => check.name + ': ' + check.status + (check.detail ? ' (' + check.detail + ')' : '')).join(' | '), array(result.errors).join(' | '), array(result.observations).join(' | '), array(result.artifacts).map((artifact) => artifact.path).join(' | '),
      result.group, displayList(result.personaIds), caseIds(result).join(' | '), displayList(result.requirements), result.theme, result.buildVerification?.status || runInfo.buildVerification?.status,
      steps.length, steps.filter(step => step.status === 'pass').length, steps.filter(step => step.status === 'fail').length,
      steps.map(step => text(step.name) + ': ' + text(step.status) + ' | esperado: ' + text(step.expected) + ' | observado: ' + text(step.observed)).join('\n'),
      findings.length, JSON.stringify(levels), findings.map(finding => [finding.id, finding.severity, finding.title, 'esperado: ' + text(finding.expected), 'observado: ' + text(finding.observed)].filter(Boolean).join(' | ')).join('\n')];
  });
  return '\ufeff' + [columns, ...rows].map((row) => row.map(csv).join(',')).join('\r\n') + '\r\n';
}

async function normalizeReferences(root, references) {
  const normalized = [];
  for (const reference of array(references)) {
    const entry = typeof reference === 'string' ? { path: reference, label: reference } : reference && typeof reference === 'object' ? { ...reference } : { label: text(reference) };
    const candidate = entry.path || entry.artifactPath || entry.file;
    try {
      const canonical = relativePath(candidate);
      if (GENERATED.has(canonical.toLowerCase())) throw new Error('Nome reservado para o relatório.');
      await validateFile(root, canonical);
      normalized.push({ ...entry, path: canonical, label: entry.label || canonical, available: true });
    } catch (error) {
      normalized.push({ ...entry, path: candidate || '', label: entry.label || candidate || 'Referência sem caminho', available: false, reason: error.message });
    }
  }
  return normalized;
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
    const steps = [];
    for (const step of array(result.steps)) {
      if (!step || typeof step !== 'object') continue;
      steps.push({ ...step, artifactReferences: await normalizeReferences(root, step.artifacts) });
    }
    const findings = [];
    for (const finding of array(result.findings)) {
      if (!finding || typeof finding !== 'object') continue;
      findings.push({ ...finding, evidenceReferences: await normalizeReferences(root, finding.evidence) });
    }
    normalized.push({ ...result, artifacts, ...(result.steps !== undefined ? { steps } : {}), ...(result.findings !== undefined ? { findings } : {}) });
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

module.exports = { validateFile, writeReport, CLASSIFICATION };
