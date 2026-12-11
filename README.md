# Orb

Orb (`@waldrumpus/orb`) provides reusable utilities for TypeScript browser games, including a canvas engine, scenes, sprites, and an entity-component system.

## Publishing to npm

The GitHub Actions workflow publishes `@waldrumpus/orb` when a newly pushed
stable release tag matches the package version and `npm test` passes.
In the package's npm settings, configure GitHub Actions as a trusted publisher
with owner `brend`, repository `orb`, and workflow filename `publish.yml`.
Leave the environment blank and enable direct publishing with `npm publish`.

For a patch release, start from a clean, up-to-date `main` containing the
workflow. The first command updates the package and lockfile, commits them,
and creates the release tag. The second pushes that commit and tag together.

```sh
npm version patch
git push --atomic origin main "v$(node -p "require('./package.json').version")"
```

## Start a new game

The [game template](templates/game/README.md) includes TypeScript, Vite, HTML, CSS, and a starter scene wired to Orb. From the root of the Orb checkout, run:

```sh
cp -R templates/game ../my-game
cd ../my-game
npm ci
npm run dev
```

Edit `src/GameScene.ts` to build your game. Run `npm run build` to generate the production site in `dist/`.

## Keyboard input

Tab to the canvas or click it to give the game keyboard focus. While the engine is running, scenes can read the optional keyboard argument in `update`. Pass a `KeyboardEvent.code` such as `ArrowLeft` or `Space` to `isDown` for held keys or to `wasPressed` for new presses in that update. A quick tap between frames still counts as a press. Orb clears the keyboard state when focus leaves the game or the engine stops.

Scenes can also implement `onKeyDown` and `onKeyUp` to receive the original events, including browser auto-repeat. Call `preventDefault()` in a keyboard handler for keys the game uses, such as arrows that would otherwise scroll the page.

To try this against a local checkout, run `npm pack` in Orb and install the resulting tarball in your copy of the game template with `npm install /path/to/the/tarball.tgz`. Then replace the starter `src/GameScene.ts` with this scene. The arrow keys move the square and Space returns it to the center.

```ts
import type { KeyboardState, Scene } from "@waldrumpus/orb";

export class GameScene implements Scene {
  private readonly size = 16;
  private x: number;

  constructor(private readonly width: number, private readonly height: number) {
    this.x = (width - this.size) / 2;
  }

  onKeyDown(event: KeyboardEvent): void {
    if (["ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
  }

  update(dt: number, keyboard?: KeyboardState): void {
    if (!keyboard) return;
    if (keyboard.wasPressed("Space")) {
      this.x = (this.width - this.size) / 2;
      return;
    }
    const direction = Number(keyboard.isDown("ArrowRight")) - Number(keyboard.isDown("ArrowLeft"));
    this.x = Math.max(0, Math.min(this.width - this.size, this.x + direction * 100 * dt));
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = "#7dd3fc";
    ctx.fillRect(Math.round(this.x), (this.height - this.size) / 2, this.size, this.size);
  }
}
```
