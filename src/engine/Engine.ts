import { DebugOverlay } from "./DebugOverlay.js";
import { generateCanvas } from "../utils/utils.canvas.js";
import type { KeyboardState, Scene } from "./Scene.js";

export class Engine {
  constants: { width: number; height: number; zoom: number };
  frameId: number | null;
  previousTime: number | null;
  sampleTime: number;
  sampleFrames: number;
  readonly debug = new DebugOverlay();
  private measuredFps = 0;

  viewport: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  scene: Scene;
  isRunning = false;
  private readonly heldKeys = new Set<string>();
  private pendingKeyPresses = new Set<string>();
  private frameKeyPresses = new Set<string>();
  private readonly keyboard: KeyboardState = {
    isDown: (code) => this.heldKeys.has(code),
    wasPressed: (code) => this.frameKeyPresses.has(code),
  };

  constructor(
    width: number,
    height: number,
    scene: Scene,
    title = "My Game",
    zoom = 1,
  ) {
    this.constants = { width, height, zoom };
    this.frameId = null;
    this.previousTime = null;
    this.sampleTime = 0;
    this.sampleFrames = 0;
    this.scene = scene;

    this.viewport = generateCanvas(width, height, zoom);
    this.viewport.id = "gameViewport";
    this.viewport.setAttribute("aria-label", title);
    this.viewport.tabIndex = 0;
    const context = this.viewport.getContext("2d");
    if (!context) throw Error("Could not create rendering context");
    this.context = context;
    const container = document.getElementById("container");
    if (!container) throw Error("Could not find HTML element 'container'");
    container.style.setProperty("--scene-aspect", String(width / height));
    (document.getElementById("playfield") ?? container).appendChild(
      this.viewport,
    );
  }

  get fps(): number {
    return this.measuredFps;
  }

  private pointerPosition(event: MouseEvent): { x: number; y: number } | null {
    const rect = this.viewport.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    return {
      x: ((event.clientX - rect.left) * this.constants.width) / rect.width,
      y: ((event.clientY - rect.top) * this.constants.height) / rect.height,
    };
  }

  private handlePointerDown = (event: PointerEvent) => {
    if (!this.isRunning) return;

    this.viewport.focus();
    const position = this.pointerPosition(event);
    if (position) this.scene.onPointerDown?.(position.x, position.y, event);
  };

  private handlePointerUp = (event: PointerEvent) => {
    const position = this.pointerPosition(event);
    if (position) this.scene.onPointerUp?.(position.x, position.y, event);
  };

  private handlePointerMove = (event: PointerEvent) => {
    const position = this.pointerPosition(event);
    if (position) this.scene.onPointerMove?.(position.x, position.y, event);
  };

  private handlePointerEnter = (event: PointerEvent) => {
    const position = this.pointerPosition(event);
    if (position) this.scene.onPointerEnter?.(position.x, position.y, event);
  };

  private handlePointerLeave = (event: PointerEvent) => {
    const position = this.pointerPosition(event);
    if (position) this.scene.onPointerLeave?.(position.x, position.y, event);
  };

  private handlePointerCancel = (event: PointerEvent) => {
    const position = this.pointerPosition(event);
    if (position) this.scene.onPointerCancel?.(position.x, position.y, event);
  };

  private handleClick = (event: MouseEvent) => {
    this.viewport.focus();
    const position = this.pointerPosition(event);
    if (position) this.scene.onClick?.(position.x, position.y, event);
  };

  private handleWheel = (event: WheelEvent) => {
    const position = this.pointerPosition(event);
    if (position) this.scene.onWheel?.(position.x, position.y, event);
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    if (!this.isRunning) return;

    if (!event.repeat && !this.heldKeys.has(event.code)) {
      this.heldKeys.add(event.code);
      this.pendingKeyPresses.add(event.code);
    }
    this.scene.onKeyDown?.(event);
  };

  private handleKeyUp = (event: KeyboardEvent) => {
    if (!this.isRunning) return;

    this.heldKeys.delete(event.code);
    this.scene.onKeyUp?.(event);
  };

  private clearKeyboard = () => {
    this.heldKeys.clear();
    this.pendingKeyPresses.clear();
    this.frameKeyPresses.clear();
  };

  private frame = (timestamp: number) => {
    this.frameId = requestAnimationFrame(this.frame);

    const seconds =
      this.previousTime === null ? 0 : (timestamp - this.previousTime) / 1000;

    this.previousTime = timestamp;

    // Measure actual frame time, independently of the simulation's stall cap.
    if (seconds > 0) {
      this.sampleTime += seconds;
      this.sampleFrames += 1;
      if (this.sampleTime >= 0.5) {
        this.measuredFps = Math.round(this.sampleFrames / this.sampleTime);
        this.sampleTime = 0;
        this.sampleFrames = 0;
      }
    }

    const previousKeyPresses = this.frameKeyPresses;
    this.frameKeyPresses = this.pendingKeyPresses;
    this.pendingKeyPresses = previousKeyPresses;
    this.pendingKeyPresses.clear();

    this.scene.update(Math.min(seconds, 0.05), this.keyboard);
    this.render();
  };

  start(): void {
    if (this.frameId !== null) return;
    this.previousTime = null;
    this.sampleTime = 0;
    this.sampleFrames = 0;
    this.measuredFps = 0;
    this.frameId = requestAnimationFrame(this.frame);
    this.isRunning = true;
    this.viewport.addEventListener("pointerdown", this.handlePointerDown);
    this.viewport.addEventListener("pointerup", this.handlePointerUp);
    this.viewport.addEventListener("pointermove", this.handlePointerMove);
    this.viewport.addEventListener("pointerenter", this.handlePointerEnter);
    this.viewport.addEventListener("pointerleave", this.handlePointerLeave);
    this.viewport.addEventListener("pointercancel", this.handlePointerCancel);
    this.viewport.addEventListener("click", this.handleClick);
    this.viewport.addEventListener("wheel", this.handleWheel);
    this.viewport.addEventListener("keydown", this.handleKeyDown);
    this.viewport.addEventListener("keyup", this.handleKeyUp);
    this.viewport.addEventListener("blur", this.clearKeyboard);
    window.addEventListener("blur", this.clearKeyboard);
  }

  stop() {
    if (this.frameId === null) return;
    cancelAnimationFrame(this.frameId);
    this.frameId = null;
    this.previousTime = null;
    this.isRunning = false;
    this.viewport.removeEventListener("pointerdown", this.handlePointerDown);
    this.viewport.removeEventListener("pointerup", this.handlePointerUp);
    this.viewport.removeEventListener("pointermove", this.handlePointerMove);
    this.viewport.removeEventListener("pointerenter", this.handlePointerEnter);
    this.viewport.removeEventListener("pointerleave", this.handlePointerLeave);
    this.viewport.removeEventListener("pointercancel", this.handlePointerCancel);
    this.viewport.removeEventListener("click", this.handleClick);
    this.viewport.removeEventListener("wheel", this.handleWheel);
    this.viewport.removeEventListener("keydown", this.handleKeyDown);
    this.viewport.removeEventListener("keyup", this.handleKeyUp);
    this.viewport.removeEventListener("blur", this.clearKeyboard);
    window.removeEventListener("blur", this.clearKeyboard);
    this.clearKeyboard();
  }

  private render(): void {
    const ctx = this.context;

    ctx.fillStyle = "#172036";
    ctx.fillRect(0, 0, this.constants.width, this.constants.height);

    this.renderScene();
    this.debug.render(ctx, this.fps);
  }

  private renderScene(): void {
    const ctx = this.context;
    ctx.save();
    try {
      this.scene.render(ctx);
    } finally {
      ctx.restore();
    }
  }
}
