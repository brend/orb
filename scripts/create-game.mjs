import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const template = resolve(root, 'templates/game');
const requestedPath = process.argv[2];

if (process.argv.length !== 3 || !requestedPath) {
  console.error('Usage: npm run create-game -- <new-directory>');
  process.exit(1);
}

const destination = resolve(requestedPath);
const name = basename(destination);

if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) {
  console.error(`The directory name must be a valid lowercase npm package name: ${name}`);
  process.exit(1);
}

if (existsSync(destination)) {
  console.error(`Directory already exists: ${destination}`);
  process.exit(1);
}

const relativeToTemplate = relative(template, destination);
if (relativeToTemplate === '' || (!relativeToTemplate.startsWith(`..${sep}`) && relativeToTemplate !== '..')) {
  console.error('Create the game outside templates/game.');
  process.exit(1);
}

const excluded = new Set(['dist', 'node_modules', 'package-lock.json', '.DS_Store']);
mkdirSync(dirname(destination), { recursive: true });
cpSync(template, destination, {
  recursive: true,
  filter: source => {
    const path = relative(template, source);
    return !path.split(sep).some(part => excluded.has(part));
  },
});

const manifestPath = resolve(destination, 'package.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
manifest.name = name;
const pathToOrb = relative(destination, root).split(sep).join('/');
manifest.dependencies['@waldrumpus/orb'] = `file:${pathToOrb.startsWith('.') ? pathToOrb : `./${pathToOrb}`}`;
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`Created ${destination}`);
console.log(`Next: cd ${destination} && npm install && npm run dev`);
