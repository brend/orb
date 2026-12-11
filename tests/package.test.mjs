import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

function packageManifest(manifests) {
  if (Array.isArray(manifests)) {
    assert.equal(manifests.length, 1);
    return manifests[0];
  }
  return manifests['@waldrumpus/orb'];
}

test('npm pack manifest supports array and package-keyed output', () => {
  const manifest = { name: '@waldrumpus/orb', files: [{ path: 'dist/index.js' }] };
  assert.deepEqual(packageManifest([manifest]), manifest);
  assert.deepEqual(packageManifest({ '@waldrumpus/orb': manifest }), manifest);
  assert.throws(() => packageManifest([]));
});

test('npm pack excludes JavaScript left over from a previous build', (t) => {
  const root = new URL('../', import.meta.url);
  const scratch = mkdtempSync(join(tmpdir(), 'orb-pack-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const project = join(scratch, 'project');
  mkdirSync(project);
  for (const path of ['package.json', 'package-lock.json', 'src', 'tsconfig.json']) {
    cpSync(new URL(path, root), join(project, path), { recursive: true });
  }
  symlinkSync(fileURLToPath(new URL('node_modules', root)), join(project, 'node_modules'), 'junction');

  mkdirSync(join(project, 'dist'));
  const obsoleteFile = 'dist/obsolete.js';
  writeFileSync(join(project, obsoleteFile), 'export {};\n');

  const npmCli = process.env.npm_execpath;
  const args = ['pack', '--dry-run', '--json', '--ignore-scripts=false', '--cache', join(scratch, 'cache')];
  if (npmCli) args.unshift(npmCli);
  const pack = spawnSync(npmCli ? process.execPath : 'npm', args, {
    cwd: project, encoding: 'utf8', timeout: 30_000,
  });

  assert.ifError(pack.error);
  assert.equal(pack.status, 0, pack.stderr);
  const manifests = JSON.parse(pack.stdout);
  const manifest = packageManifest(manifests);
  assert.ok(manifest, 'npm pack should return the package manifest');
  assert.equal(manifest.name, '@waldrumpus/orb');
  const files = manifest.files.map(file => file.path);
  assert.ok(files.includes('dist/index.js'), 'the package should contain the current entry point');
  assert.ok(!files.includes(obsoleteFile), `the package should exclude ${obsoleteFile}`);
});
