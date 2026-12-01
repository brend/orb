export interface KeyboardState {
  isDown(code: string): boolean;
  wasPressed(code: string): boolean;
}

export interface Scene {
  update(dt: number, keyboard?: KeyboardState): void;
  render(ctx: CanvasRenderingContext2D): void;
  onPointerDown?(x: number, y: number): void;
  onKeyDown?(e: KeyboardEvent): void;
  onKeyUp?(e: KeyboardEvent): void;
}
