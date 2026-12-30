# Orb

Orb (`@waldrumpus/orb`) provides reusable utilities for TypeScript browser games, including a canvas engine, scenes, sprites, and an entity-component system.

## Start a new game

The [game template](templates/game/README.md) includes TypeScript, Vite, HTML, CSS, and a starter scene wired to Orb. From the root of the Orb checkout, run:

```sh
npm ci
npm run build
npm run create-game -- ../my-game
cd ../my-game
npm install
npm run dev
```

The command names the package after the new directory, points it to this Orb checkout, and creates a fresh lockfile when you run `npm install`. New games use the template in your current checkout; existing games keep their own files. Rebuild Orb after changing it locally.

Edit `src/GameScene.ts` to build your game. Run `npm run build` to generate the production site in `dist/`.

## Sprite sheets

Pass a frame count for a horizontal strip, or pass the column and row counts for a tightly packed grid of equal-sized frames. The optional third argument sets the animation rate, which defaults to 7 frames per second.

```ts
import { Sprite } from "@waldrumpus/orb";

const strip = new Sprite("strip.png", 8, 12);
const grid = new Sprite("grid.png", { columns: 4, rows: 2 }, 12);
```

Frame indices start at zero in the upper-left corner and advance left to right, then top to bottom. Every cell counts as a frame, and the animation loops back to frame zero after the last cell. Once the image loads, `width` and `height` give the dimensions of one frame.

Call `grid.setFrame(2, 1)` to select the third column of the second row. Both coordinates are zero-based, and horizontal strips use row `0`. Calls to `update(dt)` continue animating from the selected frame.

## Debug overlay

The `Engine` constructor now takes `(width, height, scene, title?, zoom?)`. Remove the old `showFps` argument. The overlay starts hidden. Call `engine.debug.show()` for FPS alone, or register a world and custom metrics as well.

```ts
const engine = new Engine(width, height, scene, document.title, zoom);
engine.debug.watchWorld(world);
engine.debug.watch("Level", () => currentLevel);
engine.debug.show();
engine.start();
```

Use `hide()` or `toggle()` on `engine.debug` at runtime. Orb draws the panel after the scene in viewport coordinates. Each visible frame reads custom metrics once. A callback can return a number, string or boolean. Reusing a label replaces that callback. Remove it with `engine.debug.unwatch("Level")`. Pass another world to `watchWorld` to switch worlds or pass `undefined` to detach.

For a custom HUD, read `engine.fps` and `world.stats` even when the overlay is hidden. FPS starts at zero and updates roughly every half second using elapsed frame time. Each read of `world.stats` returns a read-only snapshot computed from component pool sizes.

- `entityCount` includes all live entities, even those without components.
- `componentCount` counts attached components. Replacing a component leaves the count unchanged.
- `componentTypeCount` counts types with at least one attached component.

## Keyboard input

Tab to the canvas or click it to give the game keyboard focus. While the engine is running, scenes can read the optional keyboard argument in `update`. Pass a `KeyboardEvent.code` such as `ArrowLeft` or `Space` to `isDown` for held keys or to `wasPressed` for new presses in that update. A quick tap between frames still counts as a press. Orb clears the keyboard state when focus leaves the game or the engine stops.

Scenes can also implement `onKeyDown` and `onKeyUp` to receive the original events, including browser auto-repeat. Call `preventDefault()` in a keyboard handler for keys the game uses, such as arrows that would otherwise scroll the page.

To try this in the game template, replace the starter `src/GameScene.ts` with this scene. The arrow keys move the square and Space returns it to the center.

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

## Pointer and mouse input

Scenes can implement `onPointerDown`, `onPointerUp`, `onPointerMove`, `onPointerEnter`, `onPointerLeave`, and `onPointerCancel`. These receive `(x, y, event)`, with `x` and `y` scaled to the scene's logical canvas coordinates. The original `PointerEvent` is the third argument, so a handler can inspect `button`, `buttons`, `pointerType`, or `pointerId`, and call `preventDefault()` when needed. Coordinates can be outside the canvas after a pointer leaves it. Events are delivered only while the engine is running.

`onClick` receives a `MouseEvent` after a click. `onWheel` receives a `WheelEvent`, including its `deltaX` and `deltaY`; call `preventDefault()` in the handler to stop page scrolling. Pointer presses and clicks focus the canvas for keyboard input.

`onPointerDown` now fires on the browser's `pointerdown` event. If your scene used it for completed clicks, move that handler to `onClick`.

```ts
import type { Scene } from "@waldrumpus/orb";

class GameScene implements Scene {
  update(): void {}
  render(ctx: CanvasRenderingContext2D): void {}

  onPointerDown(x: number, y: number, event: PointerEvent): void {
    if (event.button === 0) console.log("Pressed", x, y);
  }

  onWheel(x: number, y: number, event: WheelEvent): void {
    event.preventDefault();
    console.log("Scrolled", x, y, event.deltaY);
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

Use `world.iterate` to consume matches one at a time in a `for...of` loop.

```ts
for (const [entity, health] of world.iterate([Health], { without: [Invulnerable] })) {
  if (health.hp > 0) {
    console.log("First healthy entity", entity);
    break;
  }
}
```

Each match is a fresh tuple containing the entity and its component references. You can update component fields and replace a component with another instance of the same type. If you create or destroy an entity, or attach or remove a component type in that world after calling `iterate`, the iterator throws the next time it advances. Use `query` when you need to make those changes during the loop.

## Publishing to npm

The release workflow uses npm trusted publishing for `brend/orb` and workflow filename `publish.yml`. Pushing a new stable tag such as `v0.12.0` triggers the workflow. It checks that the tag matches the version in `package.json`, installs dependencies with `npm ci`, runs `npm test`, and publishes `@waldrumpus/orb` with public access if all checks pass.

To release from a clean, up-to-date `main`, choose `patch` for a bug fix or `minor` for a new feature. For example, these commands create a minor version commit and tag, then push them together:

```sh
release_tag=$(npm version minor)
git push --atomic origin main "$release_tag"
```

Follow the release in [GitHub Actions](https://github.com/brend/orb/actions/workflows/publish.yml). After it succeeds, run `npm view @waldrumpus/orb version` to check the published version.
