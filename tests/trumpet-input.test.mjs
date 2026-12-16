import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../trio/sketch.js', import.meta.url), 'utf8');
const handler = source.slice(source.indexOf('function handleTrumpetHand('), source.indexOf('async function startTrumpetInput('));
function setup(overrides = {}) {
  const calls = [];
  const context = {
    scene: 'tutorial', introStage: 'trumpet', songEnded: false,
    trumpetInputAllowed: true, document: { hidden: false },
    humanInstrument: () => true,
    Trumpet: { playing: false, update: (...args) => calls.push(args), stop() { this.playing = false; calls.push('stop'); } },
    ...overrides,
  };
  vm.createContext(context); vm.runInContext(handler, context);
  return { context, calls, send: () => context.handleTrumpetHand({ two: true, dist: 3.5, level: 1 }) };
}
test('fists cannot play trumpet in other lessons, selection, or non-performance screens', () => {
  for (const [scene, introStage] of [['opening','title'],['loading','title'],['tutorial','piano'],['tutorial','bass'],['tutorial','albums'],['resetting','title']]) {
    const state = setup({ scene, introStage }); state.send();
    assert.equal(state.calls.length, 0, `${scene}/${introStage}`);
  }
});
test('trumpet lesson and human trumpet performance accept the same hand input', () => {
  for (const scene of ['tutorial','play']) {
    const state = setup({ scene }); state.send();
    assert.deepEqual(state.calls, [[true, 3.5, 1]]);
  }
});
test('leaving trumpet lesson stops a held note and rejects subsequent frames', () => {
  const state = setup(); state.context.Trumpet.playing = true;
  state.context.introStage = 'bass'; state.send(); state.send();
  assert.deepEqual(state.calls, ['stop']);
});
test('ended, hidden, disabled, and automated trumpet sessions reject hand input', () => {
  for (const overrides of [{scene:'play',songEnded:true},{scene:'play',humanInstrument:()=>false},{document:{hidden:true}},{trumpetInputAllowed:false}]) {
    const state = setup(overrides); state.send(); assert.equal(state.calls.length, 0);
  }
});
