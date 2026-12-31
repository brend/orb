export class Timer {
  remaining: number;
  constructor(public interval: number) {
    if (!(interval > 0) || !Number.isFinite(interval))
      throw new Error("Timer interval must be positive");
    this.remaining = interval;
  }
  advance(dt: number): void {
    this.remaining -= dt;
  }
  get isOver(): boolean {
    return this.remaining <= 1e-9;
  }
  get remainingFraction(): number {
    return Math.min(1, Math.max(0, this.remaining / this.interval));
  }
  reset(): void {
    this.remaining = this.interval;
  }
  complete(): void {
    this.remaining = 0;
  }
  setInterval(interval: number): void {
    if (!(interval > 0) || !Number.isFinite(interval))
      throw new Error("Timer interval must be positive");
    const fraction = this.remainingFraction;
    this.interval = interval;
    this.remaining = fraction * interval;
  }
}
