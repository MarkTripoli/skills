// jobline: an in-process job queue. Jobs run one at a time, in the order added.

export class JobFailedError extends Error {
  constructor(name, attempts, cause) {
    super(`job "${name}" failed after ${attempts} attempts`);
    this.name = "JobFailedError";
    this.job = name;
    this.attempts = attempts;
    this.cause = cause;
  }
}

/** Delay before retry n (1-based): baseDelayMs * 2^(n-1), capped at maxDelayMs. */
export function backoffDelay(n, { baseDelayMs = 100, maxDelayMs = 2000 } = {}) {
  return Math.min(baseDelayMs * 2 ** (n - 1), maxDelayMs);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Queue {
  /**
   * @param {object} [opts]
   * @param {number} [opts.retries=3]       Retries after the first attempt, so 4 attempts in total.
   * @param {number} [opts.baseDelayMs=100] First retry delay; doubles each retry.
   * @param {number} [opts.maxDelayMs=2000] Upper bound for any single delay.
   */
  constructor({ retries = 3, baseDelayMs = 100, maxDelayMs = 2000 } = {}) {
    this.opts = { retries, baseDelayMs, maxDelayMs };
    this.jobs = [];
    this.seenKeys = new Set();
  }

  /**
   * Adds a job. Returns false, and does not add it, when idempotencyKey was already used
   * on this queue; keys are remembered for the queue's lifetime, not across processes.
   */
  add(name, fn, { idempotencyKey } = {}) {
    if (idempotencyKey !== undefined) {
      if (this.seenKeys.has(idempotencyKey)) return false;
      this.seenKeys.add(idempotencyKey);
    }
    this.jobs.push({ name, fn });
    return true;
  }

  /** Runs every queued job. Never throws for a job failure; failures are in the summary. */
  async run() {
    const summary = { done: [], failed: [], attempts: 0 };
    while (this.jobs.length) {
      const { name, fn } = this.jobs.shift();
      for (let attempt = 1; ; attempt++) {
        summary.attempts++;
        try {
          await fn({ attempt });
          summary.done.push(name);
          break;
        } catch (err) {
          if (attempt > this.opts.retries) {
            summary.failed.push(new JobFailedError(name, attempt, err));
            break;
          }
          await sleep(backoffDelay(attempt, this.opts));
        }
      }
    }
    return summary;
  }
}
