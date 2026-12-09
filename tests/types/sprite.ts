import { Sprite } from "../../dist/index.js";

declare const sprite: Sprite;
declare const context: CanvasRenderingContext2D;

sprite.render(context, 0, -5);
sprite.render(context, { x: 12, y: 0 });

sprite.render(context, 0, -5, { flipX: true });
sprite.render(context, { x: 12, y: 0 }, { flipY: true });

// @ts-expect-error The numeric overload requires both coordinates.
sprite.render(context, 0);
// @ts-expect-error The object overload takes both coordinates from the object.
sprite.render(context, { x: 12, y: 0 }, 5);
