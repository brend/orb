import { loadImage } from "../utils/utils.assets.js";

export interface SpriteRenderOptions {
  flipX?: boolean;
  flipY?: boolean;
}

export interface SpriteSheetGrid {
  columns: number;
  rows: number;
}

export class Sprite {
  readonly frameCount: number;
  ready: boolean;
  private readonly columns: number;
  private readonly rows: number;
  private _frame: number;
  private frameTime: number;
  private readonly frameDuration: number;
  private image: HTMLImageElement | null;

  constructor(spritesheet: string, grid: SpriteSheetGrid, animationFps?: number);
  constructor(spritesheet: string, frameCount?: number, animationFps?: number);
  constructor(spritesheet: string, frameCountOrGrid: number | SpriteSheetGrid = 1, animationFps = 7) {
    if (typeof frameCountOrGrid === "object" && frameCountOrGrid !== null) {
      const { columns, rows } = frameCountOrGrid;
      if (!Number.isSafeInteger(columns) || columns < 1 ||
          !Number.isSafeInteger(rows) || rows < 1 ||
          !Number.isSafeInteger(columns * rows)) {
        throw new Error("sprite sheet columns, rows, and total frame count must be positive safe integers");
      }
      this.columns = columns;
      this.rows = rows;
    } else {
      if (!Number.isSafeInteger(frameCountOrGrid) || frameCountOrGrid < 1)
        throw new Error("frame count must be a positive integer");
      this.columns = frameCountOrGrid;
      this.rows = 1;
    }

    if (!Number.isSafeInteger(animationFps) || animationFps < 1)
      throw new Error("animation fps must be a positive integer");

    this.frameCount = this.columns * this.rows;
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
    return this.image!.width / this.columns;
  }

  get height(): number {
    if (!this.ready) return NaN;
    return this.image!.height / this.rows;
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

  setFrame(column: number, row: number): void {
    if (!Number.isSafeInteger(column) || column < 0 || column >= this.columns) {
      throw new Error("invalid value for frame column");
    }
    if (!Number.isSafeInteger(row) || row < 0 || row >= this.rows) {
      throw new Error("invalid value for frame row");
    }
    this.frame = row * this.columns + column;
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
    const frameHeight = this.image!.height / this.rows;
    const frameX = (this._frame % this.columns) * frameWidth;
    const frameY = Math.floor(this._frame / this.columns) * frameHeight;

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
