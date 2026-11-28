/** Small, dependency-free validators. They return a message KEY (under "validation") or null when valid. */
export type Rule = (value: string) => string | null;

export const required: Rule = (v) => (v.trim() ? null : "required");
export const email: Rule = (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? null : "email");
export const qatarPhone: Rule = (v) => (/^\+?974[3-7]\d{7}$/.test(v.replace(/[\s-]/g, "")) || /^[3-7]\d{7}$/.test(v.replace(/[\s-]/g, "")) ? null : "phone");
export const emailOrPhone: Rule = (v) => (email(v) === null || qatarPhone(v) === null ? null : "emailOrPhone");
export const minLength = (n: number): Rule => (v) => (v.length >= n ? null : `minLength:${n}`);
/** Password policy mirror of the backend default: at least 10 characters, a letter and a digit. */
export const password: Rule = (v) => (v.length < 10 ? "passwordLength" : /[A-Za-z؀-ۿ]/.test(v) && /\d/.test(v) ? null : "passwordMix");
export const digits = (min: number, max: number): Rule => (v) => (new RegExp(`^\\d{${min},${max}}$`).test(v.trim()) ? null : "digits");

export function validate<T extends Record<string, string>>(values: T, rules: Partial<Record<keyof T, Rule[]>>): Partial<Record<keyof T, string>> {
  const out: Partial<Record<keyof T, string>> = {};
  for (const key of Object.keys(rules) as (keyof T)[]) {
    for (const rule of rules[key] ?? []) {
      const msg = rule(values[key] ?? "");
      if (msg) {
        out[key] = msg;
        break;
      }
    }
  }
  return out;
}
/** Safe post-login redirect: same-origin paths only. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  return next;
}
