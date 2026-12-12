import { Engine, World, type Scene, type WorldStats } from "../../dist/index.js";

declare const scene: Scene;
const engine = new Engine(320, 180, scene, "Game", 3);
const world = new World();
const stats: WorldStats = world.stats;
engine.debug.watchWorld(world);
engine.debug.watch("Entities", () => stats.entityCount);

// @ts-expect-error The fourth argument is now the game title.
new Engine(320, 180, scene, false);
// @ts-expect-error FPS is measured by the engine.
engine.fps = 60;
// @ts-expect-error Statistics are read-only.
world.stats.entityCount = 1;
