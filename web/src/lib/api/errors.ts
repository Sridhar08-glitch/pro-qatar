import type { ApiErrorBody } from "./types";

/** Error raised by every API call. `fields` maps field names to messages for form errors. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string[]>;

  constructor(status: number, code: string, message: string, fields: Record<string, string[]> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }

  get isAuth(): boolean {
    return this.status === 401;
  }
  get isForbidden(): boolean {
    return this.status === 403;
  }
  get isValidation(): boolean {
    return this.status === 400 || this.status === 422;
  }
  get isNetwork(): boolean {
    return this.code === "network_error";
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

function isErrorBody(v: unknown): v is ApiErrorBody {
  if (typeof v !== "object" || v === null || !("error" in v)) return false;
  const err = (v as { error: unknown }).error;
  return typeof err === "object" && err !== null && "code" in err && "message" in err;
}

/** Parses the contract error format `{ error: { code, message, fields } }`; tolerant of DRF style bodies. */
export function parseErrorBody(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) {
    return new ApiError(status, body.error.code, body.error.message, body.error.fields ?? {});
  }
  if (typeof body === "object" && body !== null) {
    const rec = body as Record<string, unknown>;
    if (typeof rec.detail === "string") return new ApiError(status, status === 401 ? "not_authenticated" : "error", rec.detail);
    const fields: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(rec)) {
      if (Array.isArray(v) && v.every((x) => typeof x === "string")) fields[k] = v as string[];
    }
    if (Object.keys(fields).length) return new ApiError(status, "validation_error", "Validation failed", fields);
  }
  return new ApiError(status, "error", `Request failed (${status})`);
}

/** Maps API field errors onto react form state: `{ email: "Enter a valid e-mail" }`. */
export function fieldErrors(e: unknown): Record<string, string> {
  if (!isApiError(e)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(e.fields)) {
    const first = v[0];
    if (first) out[k] = first;
  }
  return out;
}
