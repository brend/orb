# Orb game template

A TypeScript and Vite starter for browser games using `@waldrumpus/orb`. The starter scene draws a moving square on Orb’s canvas.

From the root of the Orb checkout, create a game with the current template. Use Node.js 20.19+ on the 20.x line, or 22.12+.

```sh
npm ci
npm run build
npm run create-game -- ../my-game
cd ../my-game
npm install
npm run dev
```

The command derives the package name from the new directory and sets the local Orb dependency to the checkout's actual path. `npm install` creates a lockfile for the new game. Later template changes apply to new games; copy changes into existing games as needed.

Set the game title in `index.html`, set the canvas size and zoom in `src/main.ts`, and put your game logic in `src/GameScene.ts`. Orb calls `update(dt)` with elapsed seconds and `render(ctx)` with a 2D canvas context.

Run `npm run typecheck` to check the TypeScript. `npm run build` checks the types and builds the site into `dist/`. Use `npm run preview` to serve that build locally. Vite uses relative URLs so you can host `dist/` at the site root or under a subdirectory.
