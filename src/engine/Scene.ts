export interface KeyboardState {
  isDown(code: string): boolean;
  wasPressed(code: string): boolean;
}

export interface Scene {
  update(dt: number, keyboard?: KeyboardState): void;
  render(ctx: CanvasRenderingContext2D): void;
  onPointerDown?(x: number, y: number, event: PointerEvent): void;
  onPointerUp?(x: number, y: number, event: PointerEvent): void;
  onPointerMove?(x: number, y: number, event: PointerEvent): void;
  onPointerEnter?(x: number, y: number, event: PointerEvent): void;
  onPointerLeave?(x: number, y: number, event: PointerEvent): void;
  onPointerCancel?(x: number, y: number, event: PointerEvent): void;
  onClick?(x: number, y: number, event: MouseEvent): void;
  onWheel?(x: number, y: number, event: WheelEvent): void;
  onKeyDown?(e: KeyboardEvent): void;
  onKeyUp?(e: KeyboardEvent): void;
}
