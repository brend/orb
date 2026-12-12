import type { World } from "../ecs/World.js";

type Metric = () => number | string | boolean;

export class DebugOverlay {
  private visible = false;
  private world?: World;
  private readonly metrics = new Map<string, Metric>();

  show(): void {
    this.visible = true;
  }

  hide(): void {
    this.visible = false;
  }

  toggle(): void {
    this.visible = !this.visible;
  }

  /** Pass undefined to stop watching the current world. */
  watchWorld(world: World | undefined): void {
    this.world = world;
  }

  watch(label: string, read: Metric): void {
    this.metrics.set(label, read);
  }

  unwatch(label: string): void {
    this.metrics.delete(label);
  }

  render(ctx: CanvasRenderingContext2D, fps: number): void {
    if (!this.visible) return;

    const rows = [["FPS", String(fps)]];
    if (this.world) {
      const stats = this.world.stats;
      rows.push(
        ["Entities", String(stats.entityCount)],
        ["Components", String(stats.componentCount)],
        ["Component types", String(stats.componentTypeCount)],
      );
    }
    for (const [label, read] of this.metrics) {
      rows.push([label, String(read())]);
    }

    ctx.save();
    try {
      ctx.font = "8px monospace";
      ctx.textBaseline = "middle";
      const padding = 4;
      const lineHeight = 11;
      let labelWidth = 0;
      let valueWidth = 0;
      for (const [label, value] of rows) {
        labelWidth = Math.max(labelWidth, ctx.measureText(label).width);
        valueWidth = Math.max(valueWidth, ctx.measureText(value).width);
      }
      const width = Math.ceil(labelWidth + valueWidth) + 4 * padding;
      ctx.fillStyle = "rgba(8, 12, 20, 0.85)";
      ctx.fillRect(4, 4, width, rows.length * lineHeight + 2 * padding);
      let y = 4 + padding + lineHeight / 2;
      for (const [label, value] of rows) {
        ctx.textAlign = "left";
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(label, 4 + padding, y);
        ctx.textAlign = "right";
        ctx.fillStyle = "#facc15";
        ctx.fillText(value, 4 + width - padding, y);
        y += lineHeight;
      }
    } finally {
      ctx.restore();
    }
  }
}
