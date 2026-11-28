/**
 * In-memory access token (never localStorage: XSS cannot read what is not persisted).
 * The long-lived refresh token lives in an httpOnly cookie managed by the Next route handlers in /api/auth/*.
 * `hasSession()` is true after a successful sign-in in this tab or when the session hint is set on boot.
 */
type Listener = () => void;

let access: string | null = null;
let expiresAt = 0;
let sessionHint = false;
const listeners = new Set<Listener>();

export const tokenStore = {
  get(): string | null {
    if (access && Date.now() < expiresAt - 5_000) return access;
    return null;
  },
  set(token: string, expiresInSeconds: number): void {
    access = token;
    expiresAt = Date.now() + expiresInSeconds * 1000;
    sessionHint = true;
    listeners.forEach((l) => l());
  },
  /** Mark that a refresh cookie probably exists (set by the session bootstrap). */
  markSession(has: boolean): void {
    sessionHint = has;
  },
  hasSession(): boolean {
    return sessionHint;
  },
  clear(): void {
    access = null;
    expiresAt = 0;
    sessionHint = false;
    listeners.forEach((l) => l());
  },
  subscribe(fn: Listener): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
