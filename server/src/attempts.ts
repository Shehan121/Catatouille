const windowMs = 15 * 60 * 1000

/** Limits password guessing. Kept in memory, so restarting the server clears it. */
export class AttemptLimiter {
  private readonly attempts = new Map<string, { count: number; resetsAt: number }>()

  constructor(private readonly limit: number) {}

  /** Counts first, so guesses sent at the same time cannot slip past the limit. */
  tryAttempt(key: string, now = Date.now()): boolean {
    for (const [other, { resetsAt }] of this.attempts) {
      if (resetsAt <= now) this.attempts.delete(other)
    }
    const entry = this.attempts.get(key) ?? { count: 0, resetsAt: now + windowMs }
    if (entry.count >= this.limit) return false
    entry.count += 1
    this.attempts.set(key, entry)
    return true
  }

  clear(key: string): void {
    this.attempts.delete(key)
  }
}
