export interface AttemptRecord {
  failures: number;
  firstFailureAt: number;
  nextAllowedAt: number;
  lockedUntil: number;
}

export interface AttemptCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
  locked: boolean;
  reason?: string;
}

const MAX_FAILURES_BEFORE_LOCK = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const BASE_BACKOFF_MS = 1000; // 1s -> 2s -> 4s -> 8s

export class AccountAttemptTracker {
  private readonly records = new Map<string, AttemptRecord>();
  private readonly cleanupTimer: ReturnType<typeof setInterval>;

  constructor(cleanupIntervalMs = 5 * 60 * 1000) {
    this.cleanupTimer = setInterval(() => this.pruneExpired(), cleanupIntervalMs);
    this.cleanupTimer.unref?.();
  }

  check(accountKey: string, now = Date.now()): AttemptCheckResult {
    const rec = this.records.get(accountKey);
    if (!rec) {
      return { allowed: true, retryAfterSeconds: 0, locked: false };
    }

    if (rec.lockedUntil > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        locked: true,
        reason: 'Too many failed attempts. This account is temporarily locked for 15 minutes.',
      };
    }

    // Lock expired -> reset record cleanly
    if (rec.lockedUntil > 0 && rec.lockedUntil <= now) {
      this.records.delete(accountKey);
      return { allowed: true, retryAfterSeconds: 0, locked: false };
    }

    if (rec.nextAllowedAt > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((rec.nextAllowedAt - now) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        locked: false,
        reason: `Too many failed attempts. Please wait ${retryAfterSeconds}s before trying again.`,
      };
    }

    return { allowed: true, retryAfterSeconds: 0, locked: false };
  }

  recordFailure(accountKey: string, now = Date.now()): AttemptRecord {
    const prev = this.records.get(accountKey);
    const active = prev && now - prev.firstFailureAt < LOCK_DURATION_MS ? prev : undefined;
    const failures = (active?.failures ?? 0) + 1;
    const firstFailureAt = active?.firstFailureAt ?? now;

    let lockedUntil = 0;
    let nextAllowedAt: number;

    if (failures >= MAX_FAILURES_BEFORE_LOCK) {
      lockedUntil = now + LOCK_DURATION_MS;
      nextAllowedAt = lockedUntil;
    } else {
      const backoffMs = BASE_BACKOFF_MS * Math.pow(2, failures - 1);
      nextAllowedAt = now + backoffMs;
    }

    const updated: AttemptRecord = {
      failures,
      firstFailureAt,
      nextAllowedAt,
      lockedUntil,
    };
    this.records.set(accountKey, updated);
    return updated;
  }

  recordSuccess(accountKey: string): void {
    this.records.delete(accountKey);
  }

  pruneExpired(now = Date.now()): void {
    for (const [key, rec] of this.records.entries()) {
      const expiry = Math.max(rec.lockedUntil, rec.firstFailureAt + LOCK_DURATION_MS);
      if (expiry <= now) {
        this.records.delete(key);
      }
    }
  }

  clearAll(): void {
    this.records.clear();
  }

  stop(): void {
    clearInterval(this.cleanupTimer);
  }
}

export const authAttemptTracker = new AccountAttemptTracker();
