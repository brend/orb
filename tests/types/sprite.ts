import { Sprite, type SpriteSheetGrid } from "../../dist/index.js";

declare const sprite: Sprite;
declare const context: CanvasRenderingContext2D;

const grid: SpriteSheetGrid = { columns: 4, rows: 2 };
new Sprite("sheet.png", grid, 12);
new Sprite("strip.png", 8, 12);
new Sprite("single.png");
new Sprite("single.png", undefined, 12);

const stripArgs: ConstructorParameters<typeof Sprite> = ["strip.png", 8, 12];
new Sprite(...stripArgs);

// @ts-expect-error A grid requires both dimensions.
new Sprite("sheet.png", { columns: 4 });

sprite.setFrame(2, 1);

// @ts-expect-error Frame selection requires both coordinates.
sprite.setFrame(2);

sprite.render(context, 0, -5);
sprite.render(context, { x: 12, y: 0 });

sprite.render(context, 0, -5, { flipX: true });
sprite.render(context, { x: 12, y: 0 }, { flipY: true });

// @ts-expect-error The numeric overload requires both coordinates.
sprite.render(context, 0);
// @ts-expect-error The object overload takes both coordinates from the object.
sprite.render(context, { x: 12, y: 0 }, 5);
