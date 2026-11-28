import { loadImage } from "../utils/utils.assets.js";

export class Sprite {
  readonly frameCount: number;
  ready: boolean;
  private frame: number;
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
    this.frame = 0;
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

  render(
    context: CanvasRenderingContext2D,
    position: { x: number; y: number },
  ): void;
  render(context: CanvasRenderingContext2D, x: number, y: number): void;
  render(
    context: CanvasRenderingContext2D,
    xOrPosition: number | { x: number; y: number },
    y?: number,
  ): void {
    if (!context) throw new Error("argument 'context' is required");
    if (!this.ready) return;
    const frameWidth = this.width;
    const frameHeight = this.image!.height;
    const frameX = this.frame * frameWidth;
    const frameY = 0;

    let x: number;

    if (typeof xOrPosition === "number") {
      x = xOrPosition;
    } else {
      x = xOrPosition.x;
      y = xOrPosition.y;
    }

    context.drawImage(
      this.image!,
      // source rectangle
      frameX,
      frameY,
      frameWidth,
      frameHeight,
      // destination rectangle
      x,
      y!,
      frameWidth,
      frameHeight,
    );
  }

  update(dt: number) {
    if (this.frameCount < 1 || !Number.isFinite(dt)) return;

    this.frameTime += dt;

    while (this.frameTime >= this.frameDuration) {
      this.frameTime -= this.frameDuration;
      this.frame = (this.frame + 1) % this.frameCount;
    }
  }
}
