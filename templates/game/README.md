# Orb game template

A TypeScript and Vite starter for browser games using `@waldrumpus/orb`. The starter scene draws a moving square on Orb’s canvas.

From the root of the Orb checkout, copy the template to a new directory. Use Node.js 20.19+ on the 20.x line, or 22.12+.

```sh
npm ci
npm run build
cp -R templates/game ../my-game
cd ../my-game
npm install ../orb
npm run dev
```

The template uses the local Orb build. If the checkout has a different directory name, replace `../orb` with its path when installing in the copied game.

Change the package name in `package.json` and run `npm install --package-lock-only` to update the lockfile. Set the game title in `index.html`, set the canvas size and zoom in `src/main.ts`, and put your game logic in `src/GameScene.ts`. Orb calls `update(dt)` with elapsed seconds and `render(ctx)` with a 2D canvas context.

Run `npm run typecheck` to check the TypeScript. `npm run build` checks the types and builds the site into `dist/`. Use `npm run preview` to serve that build locally. Vite uses relative URLs so you can host `dist/` at the site root or under a subdirectory.
