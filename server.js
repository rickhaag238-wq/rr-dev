const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const port = process.env.PORT || 3000;
const file = path.join(__dirname, 'index.html');

// ---- Contagem de acessos ----
// Guarda os números num arquivo JSON. Se existir volume em /data (Railway),
// usa ele pra não zerar a contagem a cada atualização do site.
const dataDir = process.env.DATA_DIR || (fs.existsSync('/data') ? '/data' : path.join(__dirname, 'data'));
const countsFile = path.join(dataDir, 'acessos.json');
let counts = { totalVisitas: 0, visitantes: {}, dias: {} };
try {
  const saved = JSON.parse(fs.readFileSync(countsFile, 'utf8'));
  if (saved && typeof saved.totalVisitas === 'number') counts = saved;
} catch (e) { /* primeira vez: começa do zero */ }
let saveTimer = null;
function saveCounts() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(countsFile, JSON.stringify(counts));
    } catch (e) { /* sem disco disponível: segue só em memória */ }
  }, 500);
}
function hoje() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); // AAAA-MM-DD
}
function registrarVisita(req) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const visitante = crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16);
  const dia = hoje();
  counts.totalVisitas += 1;
  counts.visitantes[visitante] = dia;
  if (!counts.dias[dia]) counts.dias[dia] = { visitas: 0, visitantes: {} };
  counts.dias[dia].visitas += 1;
  counts.dias[dia].visitantes[visitante] = 1;
  saveCounts();
}
function resumo() {
  const dia = hoje();
  const d = counts.dias[dia] || { visitas: 0, visitantes: {} };
  return {
    visitasHoje: d.visitas,
    visitantesHoje: Object.keys(d.visitantes).length,
    visitasTotal: counts.totalVisitas,
    visitantesTotal: Object.keys(counts.visitantes).length
  };
}

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/acessos') {
    const r = resumo();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Acessos — RR Dev</title><body style="font-family:system-ui;background:#050d1f;color:#eaf4ff;margin:0;padding:24px">' +
      '<h1 style="font-size:22px">Acessos do site RR Dev</h1>' +
      '<p>Visitas hoje: <b>' + r.visitasHoje + '</b></p>' +
      '<p>Visitantes hoje: <b>' + r.visitantesHoje + '</b></p>' +
      '<p>Visitas no total: <b>' + r.visitasTotal + '</b></p>' +
      '<p>Visitantes no total: <b>' + r.visitantesTotal + '</b></p></body>');
    return;
  }
  if (url === '/acessos.json') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(resumo()));
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(500); res.end('Erro interno'); return; }
    registrarVisita(req);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(data);
  });
});
server.listen(port, () => console.log('RR Dev no ar na porta ' + port));
