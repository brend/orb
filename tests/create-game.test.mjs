import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
function create(destination) {
  const npmCli = process.env.npm_execpath;
  const args = ['run', 'create-game', '--', destination];
  if (npmCli) args.unshift(npmCli);
  return spawnSync(npmCli ? process.execPath : 'npm', args, {
    cwd: root,
    encoding: 'utf8',
  });
}

test('create-game copies the current template and configures the local Orb path', t => {
  const scratch = mkdtempSync(join(tmpdir(), 'orb-game-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const destination = join(scratch, 'my-game');

  const result = create(destination);
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(join(destination, 'src/GameScene.ts')));
  assert.ok(!existsSync(join(destination, 'dist')));
  assert.ok(!existsSync(join(destination, 'package-lock.json')));

  const manifest = JSON.parse(readFileSync(join(destination, 'package.json'), 'utf8'));
  assert.equal(manifest.name, 'my-game');
  const orbPath = manifest.dependencies['@waldrumpus/orb'];
  assert.ok(orbPath.startsWith('file:'));
  assert.equal(resolve(destination, orbPath.slice(5)), resolve(fileURLToPath(root)));

  const duplicate = create(destination);
  assert.notEqual(duplicate.status, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(destination, 'package.json'), 'utf8')), manifest);
});

test('create-game rejects invalid names without creating a directory', t => {
  const scratch = mkdtempSync(join(tmpdir(), 'orb-game-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const destination = join(scratch, 'My Game');
  const result = create(destination);
  assert.notEqual(result.status, 0);
  assert.ok(!existsSync(destination));
});
