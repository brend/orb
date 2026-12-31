export class Path {
  private readonly path2d: Path2D;
  private readonly svgPath: SVGPathElement;

  constructor(svgPathDescription: string) {
    this.path2d = new Path2D(svgPathDescription);
    this.svgPath = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "path",
    );
    this.svgPath.setAttribute("d", svgPathDescription);
  }

  pointAtDistance(distance: number): { x: number; y: number } {
    return this.svgPath.getPointAtLength(distance);
  }

  tangentAngleAtDistance(distance: number): number {
    const length = this.svgPath.getTotalLength();
    const d = Math.max(0, Math.min(distance, length));
    const delta = 0.5;

    const p1 = this.pointAtDistance(Math.max(0, d - delta));
    const p2 = this.pointAtDistance(Math.min(length, d + delta));

    return Math.atan2(p2.y - p1.y, p2.x - p1.x);
  }

  stroke(ctx: CanvasRenderingContext2D): void {
    ctx.stroke(this.path2d);
  }
}
