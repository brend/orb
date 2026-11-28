import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { Engine, Sprite, VoicePlayer } from '../dist/index.js';
import { loadImage } from '../dist/utils/utils.assets.js';

function stubGlobal(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete globalThis[name];
  });
}

const spriteModule = new URL('../dist/index.js', import.meta.url);
const updateSprite = `
  import { Sprite } from ${JSON.stringify(spriteModule.href)};
  const [fps, dt] = process.argv.slice(1).map(Number);
  globalThis.Image = class {};

  new Sprite('sheet.png', 2).update(1 / 60);
  try {
    new Sprite('sheet.png', 2, fps).update(dt);
  } catch (error) {
    // Rejecting invalid input is also safe.
    if (!(error instanceof Error)) throw error;
  }
`;

for (const [reason, fps, dt] of [
  ['a negative animation rate', -1, 1 / 60],
  ['an infinite time delta', 7, Infinity],
]) {
  test(`Sprite animation terminates with ${reason}`, () => {
    const result = spawnSync(process.execPath, [
      '--input-type=module', '-e', updateSprite, '--', String(fps), String(dt),
    ], { encoding: 'utf8', timeout: 2000 });

    assert.notEqual(result.error?.code, 'ETIMEDOUT', `Sprite animation hung with ${reason}`);
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
  });
}

test('Sprite renders at coordinates passed as numbers or a position object', async (t) => {
  stubGlobal(t, 'Image', class {
    width = 32;
    height = 24;

    set src(_url) {
      this.onload();
    }
  });

  const url = '/sprite-render.png';
  const sprite = new Sprite(url, 2);
  const image = await loadImage(url);
  const draws = [];
  const context = { drawImage: (...args) => draws.push(args) };

  sprite.render(context, 0, -5);
  sprite.render(context, { x: 12, y: 0 });

  assert.deepEqual(draws, [
    [image, 0, 0, 16, 24, 0, -5, 16, 24],
    [image, 0, 0, 16, 24, 12, 0, 16, 24],
  ]);
});

test('a failed image load can be retried and the successful image is reused', async (t) => {
  const requests = [];
  stubGlobal(t, 'Image', class {
    set src(url) {
      requests.push({ image: this, url });
    }
  });

  const url = '/sprite-retry.png';
  const first = loadImage(url);
  assert.deepEqual(requests.map(request => request.url), [url]);
  requests[0].image.onerror();
  await assert.rejects(first);

  const retry = loadImage(url);
  assert.deepEqual(requests.map(request => request.url), [url, url]);
  const image = requests[1].image;
  image.onload();

  assert.equal(await retry, image);
  assert.equal(await loadImage(url), image);
  assert.equal(requests.length, 2);
});

test('VoicePlayer stays disabled when an earlier enable finishes resuming audio', async (t) => {
  let finishResume;
  stubGlobal(t, 'AudioContext', class {
    state = 'suspended';
    destination = {};

    createGain() {
      return { gain: { value: 0 }, connect() {} };
    }

    resume() {
      return new Promise(resolve => {
        finishResume = () => {
          this.state = 'running';
          this.onstatechange?.();
          resolve();
        };
      });
    }
  });

  const player = new VoicePlayer({});
  const enabling = player.enable();
  player.disable();
  finishResume();

  assert.equal(await enabling, false, 'the pending enable should report that playback is disabled');
  assert.equal(player.ready, false, 'the player should remain muted after resume');
});

test('Engine keeps scene transforms out of the FPS overlay and the next frame', (t) => {
  const draws = [];
  const savedTransforms = [];
  let scaleX = 1;
  let offsetX = 0;
  const context = {
    setTransform(a, _b, _c, _d, e) {
      scaleX = a;
      offsetX = e;
    },
    translate(x) {
      offsetX += scaleX * x;
    },
    save() {
      savedTransforms.push([scaleX, offsetX]);
    },
    restore() {
      [scaleX, offsetX] = savedTransforms.pop() ?? [scaleX, offsetX];
    },
    fillRect(x) {
      draws.push(['rectangle', scaleX * x + offsetX]);
    },
    fillText(_text, x) {
      draws.push(['FPS', scaleX * x + offsetX]);
    },
  };
  const canvas = {
    style: {},
    classList: { add() {} },
    getContext: () => context,
    setAttribute() {},
    addEventListener() {},
  };
  const container = { style: { setProperty() {} }, appendChild() {} };
  let nextFrame;
  stubGlobal(t, 'window', { devicePixelRatio: 2 });
  stubGlobal(t, 'document', {
    createElement: () => canvas,
    getElementById: id => id === 'container' ? container : null,
  });
  stubGlobal(t, 'requestAnimationFrame', callback => {
    nextFrame = callback;
    return 1;
  });
  stubGlobal(t, 'cancelAnimationFrame', () => {});

  const width = 320;
  const engine = new Engine(width, 180, {
    update() {},
    render(ctx) {
      ctx.translate(10, 0);
      ctx.fillRect(0, 0, 1, 1);
    },
  });
  engine.start();
  nextFrame(0);
  nextFrame(16);
  engine.stop();

  const frame = [['rectangle', 0], ['rectangle', 20], ['FPS', (width - 32) * 2]];
  assert.deepEqual(draws, [...frame, ...frame]);
});
