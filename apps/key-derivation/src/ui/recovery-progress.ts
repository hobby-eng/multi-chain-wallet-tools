// One progress line for every long job of Recover & Back Up:
// "{stage} · {position} · {elapsed} elapsed · about {left} left", redrawn every second while the
// job runs (TickingLine).

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_HOUR = MINUTES_PER_HOUR * SECONDS_PER_MINUTE;

/** "42 s", "1 min 6 s" or, from an hour, "2 h 5 min": a time to read at a glance. */
export function formatDuration(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  if (seconds < SECONDS_PER_MINUTE) return `${seconds} s`;
  if (seconds < SECONDS_PER_HOUR)
    return `${Math.floor(seconds / SECONDS_PER_MINUTE)} min ${seconds % SECONDS_PER_MINUTE} s`;
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  return `${Math.floor(minutes / MINUTES_PER_HOUR)} h ${minutes % MINUTES_PER_HOUR} min`;
}

/** How long a job runs before its rate of steps is taken as a measure of the time left. */
const ESTIMATE_AFTER_MS = 3000;
/** How often a running job's status line is redrawn. */
const TICK_MS = 1000;

/** Measures one job from its start and estimates the time left from the steps finished so far. */
export class JobClock {
  readonly #started: number;
  readonly #now: () => number;

  constructor(now: () => number = () => performance.now()) {
    this.#now = now;
    this.#started = now();
  }

  elapsed(): number {
    return this.#now() - this.#started;
  }

  /** Undefined until the first step has finished, when there is nothing to estimate from. */
  left(finished: number, total: number): number | undefined {
    return finished > 0 ? (this.elapsed() / finished) * (total - finished) : undefined;
  }

  /** The status line for a job at `position` (such as "round 3 of 12") after `finished` of `total` steps. */
  line(stage: string, position: string, finished: number, total: number): string {
    return this.lineLeft(stage, position, this.left(finished, total));
  }

  /**
   * "12 s elapsed · about 12 min left" after `finished` of `total` steps, from the rate of steps
   * so far; "estimating…" in place of the time left until a step has finished and the job has run
   * ESTIMATE_AFTER_MS, when the rate is a measure worth giving.
   */
  times(finished: number, total: number): string {
    const left =
      this.elapsed() < ESTIMATE_AFTER_MS ? undefined : this.left(Math.min(finished, total), total);
    const leftText = left === undefined ? "estimating…" : `about ${formatDuration(left)} left`;
    return `${formatDuration(this.elapsed())} elapsed · ${leftText}`;
  }

  /** The status line with a time `left` worked out by the caller, or none while unknown. */
  lineLeft(stage: string, position: string, left: number | undefined): string {
    const leftText = left === undefined ? "" : ` · about ${formatDuration(left)} left`;
    return `${stage} · ${position} · ${formatDuration(this.elapsed())} elapsed${leftText}`;
  }
}

/**
 * A job's status line, redrawn every second from `render` so that its elapsed time keeps running
 * between reports, which may come minutes apart. The redrawing stops by itself once anything else
 * writes the line, such as the completion or an error, or once the line leaves the page.
 */
export class TickingLine {
  #shown: { status: HTMLElement; render: () => string; text: string } | undefined;
  #ticker: ReturnType<typeof setInterval> | undefined;

  /** Writes `render()` into `status` now and every second after. */
  show(status: HTMLElement, render: () => string): void {
    const text = render();
    status.textContent = text;
    this.#shown = { status, render, text };
    this.#ticker ??= setInterval(() => this.#tick(), TICK_MS);
  }

  #tick(): void {
    const shown = this.#shown;
    if (
      shown === undefined ||
      !shown.status.isConnected ||
      shown.status.textContent !== shown.text
    ) {
      clearInterval(this.#ticker);
      this.#ticker = undefined;
      this.#shown = undefined;
      return;
    }
    shown.text = shown.render();
    shown.status.textContent = shown.text;
  }
}

/** Lets the browser show a status line before work on the page's thread occupies it. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    globalThis.requestAnimationFrame(() => globalThis.setTimeout(resolve, 0));
  });
}
