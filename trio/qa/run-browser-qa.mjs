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
function call(method, params = {}) {
  return new Promise((resolveCall, rejectCall) => {
    const id = nextId++;
    pending.set(id, { resolveCall, rejectCall });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const reply = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.text);
  return reply.result.value;
}
async function setViewport(width, height) {
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
}
async function navigate(query = '') {
  await call('Page.navigate', { url: `http://127.0.0.1:${localPort}/index.html${query}` });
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
async function key(code, keyName, virtualKeyCode) {
  const common = { key: keyName, code, windowsVirtualKeyCode: virtualKeyCode, nativeVirtualKeyCode: virtualKeyCode };
  await call('Input.dispatchKeyEvent', { type: 'keyDown', ...common });
  await sleep(120);
  await call('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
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

try {
  const debugPortFile = join(profile, 'DevToolsActivePort');
  const debugPort = await until(() => existsSync(debugPortFile) && Number(readFileSync(debugPortFile, 'utf8').split(/\r?\n/)[0]), 15000);
  const tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const page = tabs.find((tab) => tab.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolveOpen, rejectOpen) => { ws.addEventListener('open', resolveOpen, { once: true }); ws.addEventListener('error', rejectOpen, { once: true }); });
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id); pending.delete(message.id);
      if (message.error) entry.rejectCall(new Error(message.error.message));
      else entry.resolveCall(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') errors.push({text:message.params.entry.text,url:message.params.entry.url});
    if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) errors.push({status:message.params.response.status,url:message.params.response.url});
  });
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Log.enable');
  await call('Network.enable');

  await setViewport(1440, 1000);
  await navigate();
  results.beforeStart = await geometry();
  await clickSelector('.start-ui button');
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
  await key('KeyA', 'a', 65);
  await sleep(300);
  results.piano = await evaluate('({status:pianoStatus.textContent, held:held.size, presses:Band.pressTimes.length})');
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
  await clickSelector('.controls button:last-of-type');
  results.bandResumed = await backingState();
  assertBackingState(results.bandResumed, true, '반주 멈춤');
  await clickSelector('.controls button:last-of-type');
  results.bandStopped = await backingState();
  assertBackingState(results.bandStopped, false, '반주 시작');
  await setViewport(390, 844);
  await evaluate('window.scrollTo(0,0)');
  await sleep(200);
  results.normalNarrow = await geometry();
  results.normalNarrow.screenshot = await screenshot('stage-narrow.png');

  await setViewport(1440, 1200);
  await navigate('?demo');
  await clickSelector('.start-ui button');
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
  results.stageStayedStatic = results.demoFirstStage.sha256 === results.demoLaterStage.sha256;
  await setViewport(390, 844);
  await evaluate('window.scrollTo(0,0)');
  await sleep(200);
  results.demoNarrow = await geometry();
  results.demoNarrow.screenshot = await screenshot('stage-narrow-demo.png');
  results.errors = errors;
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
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
