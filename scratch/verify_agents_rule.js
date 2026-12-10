// Static checks for the protected webOS contracts in AGENTS.md.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const service = path.join(root, 'webos/services/com.webosflux.xuptertv.fidelity.service');
const read = (file) => fs.readFileSync(file, 'utf8');
const app = read(path.join(root, 'webos/fidelity/js/app.js'));
const proxy = read(path.join(service, 'proxy.js'));
const relay = read(path.join(service, 'ffmpeg-relay.js'));
const index = read(path.join(service, 'index.js'));
const dns = read(path.join(service, 'dnsx.js'));
const magis = read(path.join(service, 'magis.js'));

function check(label, result) {
  console.log(`${result ? 'OK' : 'FALLO'} ${label}`);
  if (!result) process.exitCode = 1;
}

const commandGroups = JSON.parse(read(path.join(service, 'services.json'))).services;
check('Comandos Luna privados', commandGroups.length > 0 && commandGroups.every(
  ({ commands }) => commands.length > 0 && commands.every(({ public: visible }) => visible === false)
));
check('Rutas Normal y Fluido', /i\.forceRelay\s*=/.test(app)
  && /i\.forceRelay \? "resolveSmooth" : "resolve"/.test(app)
  && /service\.register\("resolveSmooth"/.test(index)
  && /relay\.register\(/.test(index) && /proxy\.baseUrl\(\).*\/media\//.test(index));
const containerChooser = app.slice(app.indexOf('  function _r()'), app.indexOf('  function xDecodedFrames()'));
check('Fluido elige fMP4 en cada versión de webOS', /return "mp4"/.test(containerChooser)
  && !/return "ts"/.test(containerChooser));
const startWatchdog = app.slice(app.indexOf('(Sr = setTimeout'), app.indexOf('}, 15e3)));', app.indexOf('(Sr = setTimeout')));
check('Watchdog de arranque de Fluido', ['readyState >= 2', 'timeout_15s', 'X.streamMode = "normal"']
  .every((token) => startWatchdog.includes(token)));
check('DoH y SNI del proxy', /resolveHostIp\(r, function/.test(proxy)
  && /servername: u \? "cachefly\.net" : s/.test(proxy));
check('Pool DoH', ['cloudflare-dns.com', 'dns.google', 'adguard-dns.com', 'dns.alidns.com',
  'doh.dns.sb', 'dns.nextdns.io'].every((host) => dns.includes(host)));
check('Autotest de FFmpeg diferido', /\nsetTimeout\(function/.test(relay));
check('Rescate por semillas', ['portal100024', 'aaa100027', 'aaa100028', 'SEED_DEAD_FILE',
  'SEED_MIN_LIFE_MS', '.exp'].every((token) => magis.includes(token)));
check('Favoritos y foco de TV en vivo', ['liveFavorites', 'f-fav', 'f-all', 'f-srch',
  'ColorF2Yellow'].every((token) => app.includes(token))
  && /visibleLiveIndexes\(\)[\s\S]{0,500}visible\[0\]/.test(app));
check('Rieles del catálogo', app.includes('catalog-rail') && app.includes('rail.scrollLeft = 0'));
check('Normalización HLS', ['rewriteHlsManifest', 'noteHls', 'hlsSeqMap', 'hlsSeqNext',
  'EXT-X-START:TIME-OFFSET=-15', 'EXT-X-ENDLIST', 'state.isLive'].every((token) => proxy.includes(token)));

// Node includes Acorn. Load it without adding a runtime dependency to the TV service.
const acorn = { exports: {} };
const acornSource = process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'];
vm.runInNewContext(acornSource, { module: acorn, exports: acorn.exports });
for (const file of fs.readdirSync(service).filter((name) => name.endsWith('.js'))) {
  try {
    acorn.exports.parse(read(path.join(service, file)), { ecmaVersion: 5 });
    check(`${file} ES5`, true);
  } catch (error) {
    check(`${file} ES5 (${error.message})`, false);
  }
}
