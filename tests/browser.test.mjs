import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { Engine, Sprite, VoicePlayer, World } from '../dist/index.js';
import { loadImage } from '../dist/utils/utils.assets.js';
import { createGrayscaleImage, generateCanvas } from '../dist/utils/utils.canvas.js';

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

  const operations = [];
  for (const name of ['save', 'translate', 'scale', 'restore', 'drawImage']) {
    context[name] = (...args) => operations.push([name, ...args]);
  }
  sprite.update(1 / 7);
  for (const [flipX, flipY] of [[true, false], [false, true], [true, true]]) {
    operations.length = 0;
    if (flipX) sprite.render(context, -4, 5, { flipX, flipY });
    else sprite.render(context, { x: -4, y: 5 }, { flipX, flipY });
    assert.deepEqual(operations, [
      ['save'],
      ['translate', flipX ? 12 : -4, flipY ? 29 : 5],
      ['scale', flipX ? -1 : 1, flipY ? -1 : 1],
      ['drawImage', image, 16, 0, 16, 24, 0, 0, 16, 24],
      ['restore'],
    ]);
  }
});

test('Sprite animates across grid rows and wraps after the last cell', async (t) => {
  stubGlobal(t, 'Image', class {
    width = 48;
    height = 40;

    set src(_url) {
      this.onload();
    }
  });

  const url = '/sprite-grid.png';
  const sprite = new Sprite(url, { columns: 3, rows: 2 }, 8);
  const image = await loadImage(url);
  const operations = [];
  const context = {};
  for (const name of ['save', 'translate', 'scale', 'restore', 'drawImage']) {
    context[name] = (...args) => operations.push([name, ...args]);
  }

  assert.equal(sprite.frameCount, 6);
  assert.equal(sprite.width, 16);
  assert.equal(sprite.height, 20);
  assert.throws(() => { sprite.frame = 6; }, /invalid value for frame/);

  sprite.frame = 2;
  sprite.render(context, 4, 5);
  sprite.update(1 / 8);
  assert.equal(sprite.frame, 3);
  sprite.render(context, { x: 4, y: 5 }, { flipX: true, flipY: true });

  sprite.setFrame(2, 1);
  assert.equal(sprite.frame, 5);
  sprite.render(context, 4, 5);
  sprite.update(1 / 8);
  assert.equal(sprite.frame, 0);
  sprite.render(context, 4, 5);

  assert.deepEqual(operations, [
    ['drawImage', image, 32, 0, 16, 20, 4, 5, 16, 20],
    ['save'],
    ['translate', 20, 25],
    ['scale', -1, -1],
    ['drawImage', image, 0, 20, 16, 20, 0, 0, 16, 20],
    ['restore'],
    ['drawImage', image, 32, 20, 16, 20, 4, 5, 16, 20],
    ['drawImage', image, 0, 0, 16, 20, 4, 5, 16, 20],
  ]);
});

test('Sprite checks frame coordinates against the sheet before selecting a frame', (t) => {
  stubGlobal(t, 'Image', class {});

  const grid = new Sprite('/sprite-frame-grid.png', { columns: 3, rows: 2 });
  grid.setFrame(1, 1);
  assert.equal(grid.frame, 4);
  assert.throws(() => grid.setFrame(3, 0), /frame column/);
  assert.throws(() => grid.setFrame(-1, 1), /frame column/);
  assert.throws(() => grid.setFrame(1.5, 0), /frame column/);
  assert.throws(() => grid.setFrame(0, 2), /frame row/);
  assert.throws(() => grid.setFrame(0, -1), /frame row/);
  assert.throws(() => grid.setFrame(0, 0.5), /frame row/);
  assert.equal(grid.frame, 4);

  const strip = new Sprite('/sprite-frame-strip.png', 3);
  strip.setFrame(2, 0);
  assert.equal(strip.frame, 2);
  assert.throws(() => strip.setFrame(0, 1), /frame row/);
});

test('Sprite rejects invalid grid dimensions before loading the image', () => {
  for (const [columns, rows] of [[0, 2], [3, 1.5], [Number.MAX_SAFE_INTEGER, 2]]) {
    assert.throws(() => new Sprite('/sprite-invalid.png', { columns, rows }), /positive safe integers/);
  }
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

test('VoicePlayer retries a failed load and reuses the decoded buffer for playback', async (t) => {
  const requests = [];
  const sources = [];
  const bytes = new ArrayBuffer(4);
  const buffer = {};
  const gain = { gain: { value: 0 }, connect() {} };
  stubGlobal(t, 'fetch', async (url) => {
    requests.push(url);
    if (requests.length === 1) return { ok: false, status: 503 };
    return { ok: true, arrayBuffer: async () => bytes };
  });
  stubGlobal(t, 'AudioContext', class {
    state = 'suspended';
    destination = {};
    createGain() { return gain; }
    async resume() { this.state = 'running'; }
    async decodeAudioData(data) {
      assert.equal(data, bytes);
      return buffer;
    }
    createBufferSource() {
      const source = {
        connect(output) { assert.equal(output, gain); },
        start() { this.started = true; },
        stop() { this.stopped = true; },
        disconnect() { this.disconnected = true; },
      };
      sources.push(source);
      return source;
    }
  });

  const player = new VoicePlayer({ cue: '/cue' }, 0.25);
  assert.equal(player.load('cue'), undefined);
  assert.equal(await player.play('cue'), false);
  assert.equal(await player.enable(), true);
  assert.equal(gain.gain.value, 0.25);
  assert.equal(await player.play('toString'), false);
  await assert.rejects(player.play('cue'), /HTTP 503/);
  assert.equal(await player.play('cue'), true);
  assert.equal(await player.play('cue'), true);
  assert.deepEqual(requests, ['/cue', '/cue']);

  const [first, second] = sources;
  assert.equal(first.buffer, buffer);
  assert.equal(first.started, true);
  assert.equal(first.stopped, true);
  first.onended();
  assert.equal(first.disconnected, true);
  assert.equal(player.current, second);
  second.onended();
  assert.equal(second.disconnected, true);
  assert.equal(player.current, null);
});

test('VoicePlayer does not start a clip that was stopped during loading', async () => {
  let finishLoad;
  const player = new VoicePlayer({ cue: '/cue' });
  player.enabled = true;
  player.output = {};
  player.context = {
    state: 'running',
    createBufferSource() { assert.fail('a cancelled clip must not create a source'); },
  };
  player.load = () => new Promise(resolve => { finishLoad = resolve; });

  const playing = player.play('cue');
  player.stop();
  finishLoad({});
  assert.equal(await playing, false);
  assert.equal(player.current, null);
});

test('createGrayscaleImage darkens luminance and preserves pixel alpha', (t) => {
  const image = { width: 2, height: 1 };
  const pixels = { data: new Uint8ClampedArray([255, 0, 0, 0, 0, 255, 0, 128]) };
  const drawCalls = [];
  const context = {
    drawImage: (...args) => drawCalls.push(args),
    getImageData(...args) {
      assert.deepEqual(args, [0, 0, 2, 1]);
      return pixels;
    },
    putImageData(...args) { assert.deepEqual(args, [pixels, 0, 0]); },
  };
  const canvas = {
    getContext(type) {
      assert.equal(type, '2d');
      return context;
    },
  };
  stubGlobal(t, 'document', { createElement: () => canvas });

  assert.equal(createGrayscaleImage(image), canvas);
  assert.deepEqual([canvas.width, canvas.height], [2, 1]);
  assert.deepEqual(drawCalls, [[image, 0, 0]]);
  assert.deepEqual([...pixels.data], [33, 33, 33, 0, 109, 109, 109, 128]);
});

test('canvas helpers report a missing 2D context', (t) => {
  stubGlobal(t, 'document', { createElement: () => ({ getContext: () => null }) });
  assert.throws(() => createGrayscaleImage({ width: 1, height: 1 }), /Could not create canvas/);
  assert.throws(() => generateCanvas(1, 1), /Could not create canvas/);
});

test('generateCanvas defaults to logical size when the device pixel ratio is missing', (t) => {
  const transforms = [];
  const classes = [];
  const context = { setTransform: (...args) => transforms.push(args) };
  const canvas = { style: {}, classList: { add: name => classes.push(name) }, getContext: () => context };
  stubGlobal(t, 'document', { createElement: () => canvas });
  stubGlobal(t, 'window', {});

  assert.equal(generateCanvas(64, 32), canvas);
  assert.deepEqual([canvas.width, canvas.height], [64, 32]);
  assert.deepEqual(canvas.style, { width: '64px', height: '32px' });
  assert.deepEqual(transforms, [[1, 0, 0, 1, 0, 0]]);
  assert.deepEqual(classes, ['game']);
  assert.equal(context.imageSmoothingEnabled, false);
});

test('Engine keeps scene transforms out of the debug overlay and the next frame', (t) => {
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
    measureText(text) { return { width: text.length * 5 }; },
    fillText(text, x) {
      draws.push([text, scaleX * x + offsetX]);
    },
  };
  const canvas = {
    style: {},
    classList: { add() {} },
    getContext: () => context,
    setAttribute() {},
    addEventListener() {},
    removeEventListener() {},
  };
  const container = { style: { setProperty() {} }, appendChild() {} };
  let nextFrame;
  stubGlobal(t, 'window', Object.assign(new EventTarget(), { devicePixelRatio: 2 }));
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
  }, 'Game', 3);
  assert.equal(canvas.width, width * 6);
  let reads = 0;
  engine.debug.watch('Level', () => ++reads);
  engine.start();
  nextFrame(0);
  const scene = [['rectangle', 0], ['rectangle', 60]];
  assert.deepEqual(draws.splice(0), scene);
  assert.equal(reads, 0);

  const world = new World();
  world.create({}, new Date());
  engine.debug.watchWorld(world);
  engine.debug.show();
  nextFrame(500);
  assert.equal(engine.fps, 2);
  assert.deepEqual(draws.slice(0, 4), [...scene, ['rectangle', 24], ['FPS', 48]]);
  assert.deepEqual(draws.splice(3).map(([text]) => text), [
    'FPS', '2', 'Entities', '1', 'Components', '2', 'Component types', '2', 'Level', '1',
  ]);
  draws.length = 0;
  engine.debug.toggle();
  nextFrame(516);
  assert.deepEqual(draws.splice(0), scene);
  assert.equal(reads, 1);

  engine.debug.watchWorld(undefined);
  engine.debug.unwatch('Level');
  engine.debug.toggle();
  nextFrame(532);
  assert.deepEqual(draws.splice(0).map(([text]) => text),
    ['rectangle', 'rectangle', 'rectangle', 'FPS', '2']);
  engine.debug.hide();
  nextFrame(548);
  assert.deepEqual(draws, scene);
  assert.equal(reads, 1);
  assert.equal(savedTransforms.length, 0);
  engine.stop();
});

test('Engine reports held keys and new presses while the game is active', (t) => {
  const context = { setTransform() {}, fillRect() {}, save() {}, restore() {} };
  let focused = false;
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    classList: { add() {} },
    getContext: () => context,
    getBoundingClientRect: () => ({ width: 320, height: 180, left: 0, top: 0 }),
    setAttribute() {},
    focus() { focused = true; },
  });
  const gameWindow = new EventTarget();
  const container = { style: { setProperty() {} }, appendChild() {} };
  let nextFrame;
  let timestamp = 0;
  stubGlobal(t, 'window', gameWindow);
  stubGlobal(t, 'document', { createElement: () => canvas, getElementById: () => container });
  stubGlobal(t, 'requestAnimationFrame', callback => {
    nextFrame = callback;
    return 1;
  });
  stubGlobal(t, 'cancelAnimationFrame', () => {});

  const events = [];
  let keys;
  const engine = new Engine(320, 180, {
    update(_dt, keyboard) {
      keys = [keyboard.isDown('ArrowLeft'), keyboard.wasPressed('ArrowLeft')];
    },
    render() {},
    onKeyDown(event) {
      events.push(event);
      if (event.code === 'ArrowLeft') event.preventDefault();
    },
    onKeyUp(event) { events.push(event); },
  });

  function key(type, code = 'ArrowLeft', repeat = false) {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, repeat });
    canvas.dispatchEvent(event);
    return event;
  }

  function assertKeys(held, pressed) {
    nextFrame(timestamp += 16);
    assert.deepEqual(keys, [held, pressed]);
  }

  assert.equal(canvas.tabIndex, 0);
  assert.equal(key('keydown').defaultPrevented, false);
  assert.deepEqual(events, []);

  engine.start();
  canvas.dispatchEvent(Object.assign(new Event('click'), { clientX: 0, clientY: 0 }));
  assert.equal(focused, true);
  assertKeys(false, false);

  const down = key('keydown');
  assert.equal(down.defaultPrevented, true);
  const tab = key('keydown', 'Tab');
  assert.equal(tab.defaultPrevented, false);
  assertKeys(true, true);
  const repeat = key('keydown', 'ArrowLeft', true);
  assertKeys(true, false);
  const up = key('keyup');
  assert.deepEqual(events, [down, tab, repeat, up]);
  assertKeys(false, false);

  key('keydown');
  key('keyup');
  assertKeys(false, true);
  assertKeys(false, false);

  for (const target of [canvas, gameWindow]) {
    key('keydown');
    target.dispatchEvent(new Event('blur'));
    key('keydown', 'ArrowLeft', true);
    assertKeys(false, false);
  }

  key('keydown');
  engine.stop();
  assert.equal(key('keydown').defaultPrevented, false);
  engine.start();
  assertKeys(false, false);
  engine.stop();
});

test('Engine delivers pointer, click, and wheel events in scene coordinates', (t) => {
  const context = { setTransform() {}, fillRect() {}, save() {}, restore() {} };
  let rect = { left: 40, top: 20, width: 640, height: 360 };
  let focusCount = 0;
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    classList: { add() {} },
    getContext: () => context,
    getBoundingClientRect: () => rect,
    setAttribute() {},
    focus() { focusCount++; },
  });
  const container = { style: { setProperty() {} }, appendChild() {} };
  stubGlobal(t, 'window', Object.assign(new EventTarget(), { devicePixelRatio: 1 }));
  stubGlobal(t, 'document', { createElement: () => canvas, getElementById: () => container });
  stubGlobal(t, 'requestAnimationFrame', () => 1);
  stubGlobal(t, 'cancelAnimationFrame', () => {});

  const received = [];
  const scene = { update() {}, render() {} };
  for (const name of [
    'onPointerDown', 'onPointerUp', 'onPointerMove', 'onPointerEnter',
    'onPointerLeave', 'onPointerCancel', 'onClick', 'onWheel',
  ]) {
    scene[name] = (x, y, event) => {
      received.push([name, x, y, event]);
      if (name === 'onWheel') event.preventDefault();
    };
  }
  const engine = new Engine(320, 180, scene);
  const dispatch = (type, clientX = 200, clientY = 110) => {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      clientX, clientY, button: 2, buttons: 2, pointerId: 7, pointerType: 'pen',
      deltaY: type === 'wheel' ? 8 : undefined,
    });
    canvas.dispatchEvent(event);
    return event;
  };

  dispatch('pointerdown');
  dispatch('click');
  assert.deepEqual(received, []);
  assert.equal(focusCount, 0);

  engine.start();
  const types = [
    ['pointerdown', 'onPointerDown'], ['pointermove', 'onPointerMove'],
    ['pointerenter', 'onPointerEnter'], ['pointerup', 'onPointerUp'],
    ['pointerleave', 'onPointerLeave'], ['pointercancel', 'onPointerCancel'],
    ['click', 'onClick'], ['wheel', 'onWheel'],
  ];
  for (const [type, name] of types) {
    const event = dispatch(type);
    assert.deepEqual(received.at(-1), [name, 80, 45, event]);
    if (type === 'wheel') assert.equal(event.defaultPrevented, true);
  }
  assert.equal(focusCount, 2, 'pointerdown and click focus the canvas');
  assert.equal(received[0][3].pointerType, 'pen');
  assert.equal(received.at(-1)[3].deltaY, 8);

  dispatch('pointermove', 8, 400);
  assert.deepEqual(received.at(-1).slice(0, 3), ['onPointerMove', -16, 190]);
  rect = { ...rect, width: 0 };
  const count = received.length;
  dispatch('pointermove');
  assert.equal(received.length, count);

  engine.stop();
  dispatch('pointerdown');
  dispatch('wheel');
  assert.equal(received.length, count);
  engine.start();
  rect = { left: 0, top: 0, width: 320, height: 180 };
  dispatch('pointerup', 10, 15);
  assert.deepEqual(received.at(-1).slice(0, 3), ['onPointerUp', 10, 15]);
  engine.stop();
});
