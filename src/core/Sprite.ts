import { loadImage } from "../utils/utils.assets.js";

export interface SpriteRenderOptions {
  flipX?: boolean;
  flipY?: boolean;
}

export class Sprite {
  readonly frameCount: number;
  ready: boolean;
  private _frame: number;
  private frameTime: number;
  private readonly frameDuration: number;
  private image: HTMLImageElement | null;

  constructor(
    spritesheet: string,
    frameCount: number = 1,
    animationFps: number = 7,
  ) {
    if (!Number.isSafeInteger(frameCount) || frameCount < 1)
      throw new Error("frame count must be a positive integer");
    if (!Number.isSafeInteger(animationFps) || animationFps < 1)
      throw new Error("animation fps must be a positive integer");

    this.frameCount = frameCount;
    this._frame = 0;
    this.frameTime = 0;
    this.frameDuration = 1.0 / animationFps;

    this.image = null;
    this.ready = false;

    loadImage(spritesheet)
      .then((image) => {
        this.image = image;
        this.ready = true;
      })
      .catch((error) => console.error(error));
  }

  get width(): number {
    if (!this.ready) return NaN;
    return this.image!.width / this.frameCount;
  }

  get height(): number {
    if (!this.ready) return NaN;
    return this.image!.height;
  }

  get frame(): number {
    return this._frame;
  }

  set frame(value: number) {
    if (!Number.isSafeInteger(value) || value < 0 || value >= this.frameCount) {
      throw new Error("invalid value for frame");
    }
    this._frame = value;
  }

  render(
    context: CanvasRenderingContext2D,
    position: { x: number; y: number },
    options?: SpriteRenderOptions,
  ): void;
  render(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    options?: SpriteRenderOptions,
  ): void;
  render(
    context: CanvasRenderingContext2D,
    xOrPosition: number | { x: number; y: number },
    yOrOptions?: number | SpriteRenderOptions,
    options?: SpriteRenderOptions,
  ): void {
    if (!context) throw new Error("argument 'context' is required");
    if (!this.ready) return;
    const frameWidth = this.width;
    const frameHeight = this.image!.height;
    const frameX = this._frame * frameWidth;
    const frameY = 0;

    const x = typeof xOrPosition === "number" ? xOrPosition : xOrPosition.x;
    const y = typeof xOrPosition === "number" ? yOrOptions as number : xOrPosition.y;
    const { flipX, flipY } = (typeof yOrOptions === "object" ? yOrOptions : options) ?? {};

    if (flipX || flipY) {
      context.save();
      try {
        context.translate(x + (flipX ? frameWidth : 0), y + (flipY ? frameHeight : 0));
        context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        context.drawImage(this.image!, frameX, frameY, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight);
      } finally {
        context.restore();
      }
      return;
    }

    context.drawImage(this.image!, frameX, frameY, frameWidth, frameHeight, x, y, frameWidth, frameHeight);
  }

  update(dt: number) {
    if (this.frameCount < 1 || !Number.isFinite(dt)) return;

    this.frameTime += dt;

    while (this.frameTime >= this.frameDuration) {
      this.frameTime -= this.frameDuration;
      this._frame = (this._frame + 1) % this.frameCount;
    }
  }
}
