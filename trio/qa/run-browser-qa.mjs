import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, rmSync, realpathSync } from 'node:fs';
import { join, resolve, extname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const root = resolve(import.meta.dirname, '..');
const out = resolve(import.meta.dirname);
mkdirSync(out, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((request, response) => {
  const relative = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html';
  const file = resolve(root, relative);
  if (!(file === root || file.startsWith(root + sep)) || !existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
  response.end(readFileSync(file));
});
await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const localPort = server.address().port;
const entryUrl = `http://127.0.0.1:${localPort}/index.html`;

const profile = mkdtempSync(join(tmpdir(), 'trio-chrome-qa-'));
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chrome = spawn(chromePath, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
async function until(test, timeout = 30000, step = 100) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await test();
    if (result) return result;
    await sleep(step);
  }
  throw new Error('Timed out waiting for browser state');
}

let ws;
let nextId = 1;
const pending = new Map();
const errors = [];
let results = {};
let currentPage = '';
let pageLoaded = false;
function call(method, params = {}) {
  return new Promise((resolveCall, rejectCall) => {
    const id = nextId++;
    const timeout = setTimeout(() => {
      pending.delete(id);
      rejectCall(new Error('Browser timed out during ' + method));
    }, 30000);
    pending.set(id, { resolveCall, rejectCall, timeout });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const reply = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
  return reply.result.value;
}
async function setViewport(width, height) {
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
}
async function navigate(query = '') {
  currentPage = entryUrl + query;
  await call('Page.navigate', { url: currentPage });
  await until(async () => evaluate('document.readyState === "complete" && !!document.querySelector("#stage-frame canvas")'));
}
async function clickSelector(selector) {
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center'})`);
  await sleep(80);
  const rect = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x:r.left+r.width/2, y:r.top+r.height/2 }; })()`);
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x, y: rect.y });
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
}
function sendKey(type, code, keyName, virtualKeyCode) {
  return call('Input.dispatchKeyEvent', { type, key: keyName, code, windowsVirtualKeyCode: virtualKeyCode, nativeVirtualKeyCode: virtualKeyCode });
}
async function key(code, keyName, virtualKeyCode) {
  await sendKey('keyDown', code, keyName, virtualKeyCode);
  await sleep(120);
  await sendKey('keyUp', code, keyName, virtualKeyCode);
}
async function screenshot(name) {
  const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const path = join(out, name);
  writeFileSync(path, Buffer.from(shot.data, 'base64'));
  return name;
}
async function screenshotStage(name) {
  const rect = await evaluate(`(() => { const r=document.querySelector('#stage-shell').getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height,scale:1}; })()`);
  const shot = await call('Page.captureScreenshot', { format: 'png', clip: rect, captureBeyondViewport: false });
  const bytes = Buffer.from(shot.data, 'base64');
  const path = join(out, name);
  writeFileSync(path, bytes);
  return { file: name, sha256: createHash('sha256').update(bytes).digest('hex') };
}
async function geometry() {
  return evaluate(`(() => {
    const c = document.querySelector('#stage-frame canvas'); const r = c.getBoundingClientRect();
    const shell = document.querySelector('#stage-shell').getBoundingClientRect();
    const b = document.querySelector('.bass-pad')?.getBoundingClientRect();
    return { viewport:[innerWidth,innerHeight], canvasPixels:[c.width,c.height], canvasRect:{x:r.x,y:r.y,w:r.width,h:r.height}, shellRect:{x:shell.x,y:shell.y,w:shell.width,h:shell.height}, bassRect:b?{x:b.x,y:b.y,w:b.width,h:b.height}:null, scene, artworkLoaded:CityStage.artwork?.width>0, source:CityStage.assetPath };
  })()`);
}
async function backingState() {
  return evaluate('({enabled:Band.accompanimentEnabled,transport:Tone.Transport.state,label:drumBtn.elt.textContent,presses:Band.pressTimes.length})');
}
function assertBackingState(state, enabled, label) {
  assert.equal(state.enabled, enabled);
  assert.equal(state.transport, 'started');
  assert.equal(state.label, label);
}

const lightingSamples = {
  windows: [[535, 470], [1074, 274], [607, 661], [106, 909]],
  lamps: [[115, 437], [1217, 824], [1468, 683]],
  floodlights: [[742, 215], [1337, 416]],
};

function sampleLighting(canvas, locations) {
  const ctx = canvas.getContext('2d');
  const rgb = ([x, y]) => Array.from(ctx.getImageData(
    Math.floor(x * canvas.width / 1536), Math.floor(y * canvas.height / 1024), 1, 1
  ).data.slice(0, 3));
  return Object.fromEntries(Object.entries(locations).map(([group, points]) => [group, points.map(rgb)]));
}

function assertOpeningLighting(samples) {
  for (const kind of Object.keys(lightingSamples)) {
    assert.ok(samples[kind].every(rgb => Math.max(...rgb) < 170), kind + ' should begin unlit');
  }
}

async function checkOpeningWithoutScripts() {
  currentPage = entryUrl;
  await call('Emulation.setScriptExecutionDisabled', { value: true });
  let source, shot;
  try {
    pageLoaded = false;
    await call('Page.navigate', { url: currentPage });
    await until(() => pageLoaded);
    const { frameTree } = await call('Page.getResourceTree');
    const asset = frameTree.resources.find(r => r.type === 'Image' && new URL(r.url).pathname === '/assets/city/city-stage.png');
    assert.ok(asset, 'the HTML must load the opening PNG with scripts disabled');
    source = asset.url;
    const response = await fetch(source);
    assert.equal(response.status, 200);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(readFileSync(join(root, 'assets/city/city-stage.png'))),
      'the default artwork response must be the bundled opening PNG');
    const { root: doc } = await call('DOM.getDocument');
    const { nodeId } = await call('DOM.querySelector', { nodeId: doc.nodeId, selector: '#opening-art' });
    const { model } = await call('DOM.getBoxModel', { nodeId });
    const [x, y, right, , , bottom] = model.content;
    assert.ok(right - x > 300 && bottom - y > 200, 'the static opening image must have visible dimensions');
    shot = await call('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: false, clip: { x, y, width: right - x, height: bottom - y, scale: 1 },
    });
  } finally {
    await call('Emulation.setScriptExecutionDisabled', { value: false });
  }
  // Decode the screenshot taken with scripts off; these are composited screen pixels.
  const samples = await evaluate(`(async () => {
    const img = new Image(); img.src = ${JSON.stringify('data:image/png;base64,' + shot.data)};
    await img.decode();
    const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return (${sampleLighting})(canvas, ${JSON.stringify(lightingSamples)});
  })()`);
  assertOpeningLighting(samples);
  return { source, ...samples };
}

// Sample the actual p5 canvas before any key is played. Compare pane pixels
// against that same browser's unlit frame independently of animation state.
function prepareWindowProbe() {
  const canvas = document.querySelector('#stage-frame canvas');
  const ctx = canvas.getContext('2d');
  const sx = canvas.width / 1536;
  const sy = canvas.height / 1024;
  const dark = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const full = document.createElement('canvas');
  full.width = canvas.width;
  full.height = canvas.height;
  const all = full.getContext('2d');
  all.drawImage(canvas, 0, 0);
  all.drawImage(CityStage.litPanes.canvas, 0, 0, full.width, full.height);
  const bright = all.getImageData(0, 0, full.width, full.height).data;
  const offset = (x, y) => (y * canvas.width + x) * 4;
  const panes = Object.entries(WINDOW_ATLAS).flatMap(([code, bounds]) =>
    bounds.map(([x, y, w, h], index) => {
      // Probe actual painted pixels. Small bulbs and sign letters have hollow centres.
      let best = -1, contrast = 0;
      for (let row = Math.ceil(y * sy); row < Math.floor((y + h) * sy); row++) {
        for (let col = Math.ceil(x * sx); col < Math.floor((x + w) * sx); col++) {
          const i = offset(col, row);
          const redGain = bright[i] - dark[i];
          if (redGain > contrast) { contrast = redGain; best = i; }
        }
      }
      if (contrast < 24) throw new Error('No visible light in ' + code + '/' + index);
      return { id: code + '/' + index, offset: best, contrast };
    })
  );
  window.qaLitPaneIds = () => {
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    return panes.filter(pane => frame[pane.offset] - dark[pane.offset] > pane.contrast * 0.4)
      .map(pane => pane.id).sort();
  };
  return {
    playableCodes: [...CHORD_KEYS, ...MELODY_KEYS].map(key => key.code).sort(),
    atlasCodes: Object.keys(WINDOW_ATLAS).sort(),
  };
}
async function prepareLights() {
  return evaluate(`({ ...(${prepareWindowProbe})(), ...(${sampleLighting})(document.querySelector('#stage-frame canvas'), ${JSON.stringify(lightingSamples)}) })`);
}
async function litPanes() {
  return evaluate('qaLitPaneIds()');
}
async function waitForRoof(code) {
  return until(() => evaluate(`(() => {
    const [x, y] = CITY_BUILDINGS[BUILDING_BY_KEY[${JSON.stringify(code)}]].roof;
    const p = Characters.list.piano.spec;
    return Math.hypot(p.x - x * CITY_TO_SCENE, p.y - y * CITY_TO_SCENE) < 1 && [x, y];
  })()`), 3500);
}
function assertFixtureCoverage(atlas, fixtures) {
  const owners = new Map();
  for (const [code, bounds] of Object.entries(atlas)) {
    assert.ok(bounds.length > 0, code + ' must light something');
    for (const rect of bounds) {
      const [x, y, w, h] = rect;
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1536 && y + h <= 1024);
      const id = rect.join(',');
      assert.ok(!owners.has(id), 'light assigned more than once: ' + id);
      owners.set(id, code);
    }
  }
  assert.deepEqual([...owners.keys()].sort(), fixtures.flatMap(f => f.panes.map(r => r.join(','))).sort());
  for (const fixture of fixtures) {
    assert.equal(new Set(fixture.panes.map(rect => owners.get(rect.join(',')))).size, 1,
      'parts of the same fixture must operate together');
  }
}
async function waitForPanes(expected) {
  expected = [...expected].sort();
  let current;
  const deadline = Date.now() + 2500;
  do {
    current = await litPanes();
    if (JSON.stringify(current) === JSON.stringify(expected)) return;
    await sleep(60);
  } while (Date.now() < deadline);
  assert.deepEqual(current, expected, 'visible lights should match the played keys');
}

try {
  const debugPortFile = join(profile, 'DevToolsActivePort');
  const debugPort = await until(() => existsSync(debugPortFile) && Number(readFileSync(debugPortFile, 'utf8').split(/\r?\n/)[0]), 15000);
  const tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const page = tabs.find((tab) => tab.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolveOpen, rejectOpen) => { ws.addEventListener('open', resolveOpen, { once: true }); ws.addEventListener('error', rejectOpen, { once: true }); });
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Page.loadEventFired') pageLoaded = true;
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id); pending.delete(message.id);
      clearTimeout(entry.timeout);
      if (message.error) entry.rejectCall(new Error(message.error.message));
      else entry.resolveCall(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') {
      const { exceptionDetails } = message.params;
      errors.push({
        type: 'uncaught', page: currentPage,
        message: exceptionDetails.exception?.description || exceptionDetails.text,
        source: exceptionDetails.url,
        frames: exceptionDetails.stackTrace?.callFrames,
      });
    }
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') errors.push({text:message.params.entry.text,url:message.params.entry.url});
    if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) errors.push({status:message.params.response.status,url:message.params.response.url});
  });
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Log.enable');
  await call('Network.enable');
  // Keyboard/window tests exercise the normal entry with camera access declined.
  await call('Browser.setPermission', {
    origin: 'http://127.0.0.1:' + localPort, permission: { name: 'camera' }, setting: 'denied',
  });

  await setViewport(1440, 1000);
  results.staticOpening = await checkOpeningWithoutScripts();
  await navigate();
  results.beforeStart = await geometry();
  assert.equal(results.beforeStart.scene, 'opening');
  assert.equal(results.beforeStart.source, results.staticOpening.source, 'p5 and the HTML opening must use the same dark art');
  const initial = await prepareLights();
  assert.deepEqual(initial.playableCodes, initial.atlasCodes, 'all playable keys must have window assignments');
  assert.equal(initial.playableCodes.length, 26);
  const atlas = await evaluate('WINDOW_ATLAS');
  const fixtures = await evaluate('CITY_LIGHT_FIXTURES');
  assertFixtureCoverage(atlas, fixtures);
  const expectedPanes = code => atlas[code].map((_, index) => code + '/' + index).sort();
  assertOpeningLighting(initial);
  assert.deepEqual(await litPanes(), []);
  results.beforeStart.screenshot = await screenshot('stage-opening.png');
  results.initialLighting = initial;
  await key('Enter', 'Enter', 13);
  await until(async () => evaluate('scene === "play"'), 30000);
  results.normalWide = await geometry();
  results.normalWide.screenshot = await screenshot('stage-wide.png');
  await sleep(1000);
  results.normalInitial = await backingState();
  assertBackingState(results.normalInitial, false, '반주 시작');
  assert.equal(results.normalInitial.presses, 0, 'normal mode must not auto-play piano notes');
  await key('Space', ' ', 32);
  results.bandStartedBySpace = await backingState();
  assertBackingState(results.bandStartedBySpace, true, '반주 멈춤');
  await key('Space', ' ', 32);
  results.bandStoppedBySpace = await backingState();
  assertBackingState(results.bandStoppedBySpace, false, '반주 시작');
  const melody = expectedPanes('KeyJ');
  await sendKey('keyDown', 'KeyJ', 'j', 74);
  await waitForPanes(melody);
  const melodyRoof = await waitForRoof('KeyJ');
  await sendKey('keyDown', 'KeyA', 'a', 65);
  const chordNotes = await evaluate("held.get('KeyA').notes");
  assert.equal(chordNotes.length, 4);
  const chord = expectedPanes('KeyA');
  await waitForPanes([...chord, ...melody]);
  await waitForRoof('KeyA');
  results.pianoLights = { melody, chordNotes, overlap: [...chord, ...melody], screenshot: await screenshotStage('stage-piano-lit.png') };
  await sendKey('keyUp', 'KeyA', 'a', 65);
  await sleep(1450);
  assert.deepEqual(await litPanes(), [...chord, ...melody], 'released chord should persist');
  await sleep(1050);
  assert.deepEqual(await litPanes(), melody, 'released chord should go dark while held melody is still bright');
  await sendKey('keyUp', 'KeyJ', 'j', 74);
  await waitForPanes([]);
  await sendKey('keyDown', 'KeyJ', 'j', 74);
  await waitForPanes(melody);
  assert.deepEqual(await waitForRoof('KeyJ'), melodyRoof);
  await sendKey('keyUp', 'KeyJ', 'j', 74);
  await waitForPanes([]);
  results.piano = await evaluate('({status:pianoStatus.textContent, held:held.size, presses:Band.pressTimes.length})');
  const allPanes = [];
  for (const code of initial.playableCodes) {
    const letter = code.slice(3);
    await sendKey('keyDown', code, letter.toLowerCase(), letter.charCodeAt(0));
    allPanes.push(...expectedPanes(code));
    await waitForPanes(allPanes);
  }
  assert.equal(allPanes.length, fixtures.flatMap(f => f.panes).length);
  const allLit = await evaluate(`(${sampleLighting})(document.querySelector('#stage-frame canvas'), ${JSON.stringify(lightingSamples)})`);
  for (const kind of Object.keys(lightingSamples)) {
    assert.ok(allLit[kind].every(([r], i) => r > initial[kind][i][0] + 40),
      'all keys together should visibly light the sampled ' + kind);
  }
  results.pianoLights.allKeys = {
    keys: initial.playableCodes.length, fixtures: fixtures.length, regions: allPanes.length, screenshot: await screenshotStage('stage-all-keys.png'),
  };
  for (const code of initial.playableCodes) {
    const letter = code.slice(3);
    await sendKey('keyUp', code, letter.toLowerCase(), letter.charCodeAt(0));
  }
  await evaluate('document.querySelector(".bass-pad").scrollIntoView({block:"center"})');
  await sleep(100);
  const bass = await evaluate(`(() => { const r=document.querySelector('.bass-pad').getBoundingClientRect(); return {x:r.x+r.width*.7,y:r.y+r.height*.84, visibleY:document.querySelector('.bass-string').getBoundingClientRect().y, expected: BassPad.stringY(0)}; })()`);
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: bass.x, y: bass.y, button: 'left', clickCount: 1 });
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bass.x, y: bass.y, button: 'left', clickCount: 1 });
  await sleep(300);
  results.bass = { ...bass, afterHit: await evaluate('BassPad.hit[0]'), now: await evaluate('performance.now()') };
  results.bpmBefore = await evaluate('Tone.Transport.bpm.value');
  await evaluate('(() => { const s=document.querySelector(".controls input[type=range]"); s.value="132"; s.dispatchEvent(new Event("input", {bubbles:true})); })()');
  await sleep(300);
  results.bpmAfter = await evaluate('Tone.Transport.bpm.value');
  await clickSelector('.controls button:first-of-type');
  results.quantize = await evaluate('({on:Band.quantize,label:quantBtn.elt.textContent})');
  await clickSelector('.controls button:nth-of-type(2)');
  results.bandResumed = await backingState();
  assertBackingState(results.bandResumed, true, '반주 멈춤');
  await clickSelector('.controls button:nth-of-type(2)');
  results.bandStopped = await backingState();
  assertBackingState(results.bandStopped, false, '반주 시작');
  await setViewport(390, 844);
  await evaluate('window.scrollTo(0,0)');
  await sleep(200);
  results.normalNarrow = await geometry();
  results.normalNarrow.screenshot = await screenshot('stage-narrow.png');

  await setViewport(1440, 1200);
  await navigate('?demo');
  await prepareLights();
  await key('Enter', 'Enter', 13);
  await until(async () => evaluate('scene === "play"'), 30000);
  await evaluate('window.scrollTo(0,0)');
  results.demoFirstStage = await screenshotStage('stage-only.png');
  results.trumpetPlayed = await until(async () => evaluate('Trumpet.playing ? Trumpet.cur?.note : false'), 8000);
  await sleep(3500);
  results.demo = await evaluate('({scene,presses:Band.pressTimes.length,piano:pianoStatus.textContent,hand:Hand.status,trumpetSource:Trumpet.source,bassHits:BassPad.hit})');
  results.demoBacking = await backingState();
  assertBackingState(results.demoBacking, true, '반주 멈춤');
  assert.ok(results.demo.presses > 0, '?demo must auto-play piano notes');
  results.demoScreenshot = await screenshot('stage-demo.png');
  results.demoLaterStage = await screenshotStage('stage-only-later.png');
  results.demoLitPanes = await until(async () => { const lights = await litPanes(); return lights.length && lights; }, 4000);
  await setViewport(390, 844);
  await evaluate('window.scrollTo(0,0)');
  await sleep(200);
  results.demoNarrow = await geometry();
  results.demoNarrow.screenshot = await screenshot('stage-narrow-demo.png');
  results.errors = errors;
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  assert.equal(errors.filter(error => error.type === 'uncaught').length, 0, 'uncaught browser exception (see results.json)');
} finally {
  if (ws) ws.close();
  chrome.kill();
  await new Promise((resolveClose) => server.close(resolveClose));
  // The profile is generated under the named OS temporary directory only.
  const resolvedProfile = realpathSync(profile);
  const resolvedTemp = realpathSync(tmpdir());
  if (resolvedProfile.startsWith(resolvedTemp + sep)) {
    try { rmSync(resolvedProfile, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }); } catch {}
  }
}
