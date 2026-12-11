# Orb

Orb (`@waldrumpus/orb`) provides reusable utilities for TypeScript browser games, including a canvas engine, scenes, sprites, and an entity-component system.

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

## Querying entities

Orb 0.12.0 adds `World.query`. Pass one or more component classes to get an array of matching entities. Each row starts with the entity handle, followed by its components in the order requested. Use `without` to skip entities that have any of the listed components.

```ts
import { World } from "@waldrumpus/orb";

class Health { hp = 0; }
class Invulnerable {}

const world = new World();
world.create(new Health());
world.create(new Health(), new Invulnerable());

for (const [entity, health] of world.query([Health], { without: [Invulnerable] })) {
  if (health.hp <= 0) world.destroy(entity);
}
```

The array captures membership at query time and holds references to the original components. You can destroy entities while looping over the returned rows, as above. For a synchronous callback on each match, use `world.each`. Its callback can update component fields and return `World.BREAK` to stop early. Defer changes to entity or component membership until `each` returns.

## Publishing to npm

The release workflow uses npm trusted publishing for `brend/orb` and workflow filename `publish.yml`. Pushing a new stable tag such as `v0.12.0` triggers the workflow. It checks that the tag matches the version in `package.json`, installs dependencies with `npm ci`, runs `npm test`, and publishes `@waldrumpus/orb` with public access if all checks pass.

To release from a clean, up-to-date `main`, choose `patch` for a bug fix or `minor` for a new feature. For example, these commands create a minor version commit and tag, then push them together:

```sh
release_tag=$(npm version minor)
git push --atomic origin main "$release_tag"
```

Follow the release in [GitHub Actions](https://github.com/brend/orb/actions/workflows/publish.yml). After it succeeds, run `npm view @waldrumpus/orb version` to check the published version.
