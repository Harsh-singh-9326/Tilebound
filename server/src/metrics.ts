/**
 * Real-time lightweight server performance tracker (zero fabricated data).
 * Tracks rolling HTTP response latency, DB query durations, WS move processing,
 * error rate, and process memory for the internal noindex /admin/seo monitor.
 */
export class ServerPerformanceMetrics {
  private readonly httpSamples: number[] = [];
  private readonly dbSamples: number[] = [];
  private readonly wsMoveSamples: number[] = [];
  private totalHttpRequests = 0;
  private totalHttpErrors = 0;
  private readonly maxSamples = 500;

  private pushSample(arr: number[], val: number): void {
    arr.push(val);
    if (arr.length > this.maxSamples) arr.shift();
  }

  public recordHttp(durationMs: number, statusCode: number): void {
    this.totalHttpRequests++;
    if (statusCode >= 500) this.totalHttpErrors++;
    this.pushSample(this.httpSamples, durationMs);
  }

  public recordDbQuery(durationMs: number): void {
    this.pushSample(this.dbSamples, durationMs);
  }

  public recordWsMove(durationMs: number): void {
    this.pushSample(this.wsMoveSamples, durationMs);
  }

  private pct(samples: number[], p: number): number {
    if (samples.length === 0) return 0;
    const sorted = samples.slice().sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
    return Number(sorted[idx].toFixed(2));
  }

  public snapshot() {
    const mem = process.memoryUsage();
    return {
      totalHttpRequests: this.totalHttpRequests,
      totalHttpErrors: this.totalHttpErrors,
      errorRatePct:
        this.totalHttpRequests > 0
          ? Number(((this.totalHttpErrors / this.totalHttpRequests) * 100).toFixed(2))
          : 0,
      httpP50Ms: this.pct(this.httpSamples, 50),
      httpP95Ms: this.pct(this.httpSamples, 95),
      dbP50Ms: this.pct(this.dbSamples, 50),
      dbP95Ms: this.pct(this.dbSamples, 95),
      wsMoveP50Ms: this.pct(this.wsMoveSamples, 50),
      wsMoveP95Ms: this.pct(this.wsMoveSamples, 95),
      rssMb: Math.round(mem.rss / 1024 / 1024),
      heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
      uptimeSec: Math.round(process.uptime()),
    };
  }
}
