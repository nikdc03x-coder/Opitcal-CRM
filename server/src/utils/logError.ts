// Database/driver errors can include connection URLs, query parameters or tokens.
// Scrub credentials/URLs while preserving actionable code, name, message, and top stack frames.
function scrubSensitive(text: string): string {
  return text
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "postgresql://[REDACTED]")
    .replace(/(password|token|secret|key)=([^&\s]+)/gi, "$1=[REDACTED]");
}

export function extractErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const err = error as Record<string, any>;
  const candidates = [
    err.code,
    err.errorCode,
    err.cause?.code,
    err.cause?.originalCode,
    err.meta?.driverAdapterError?.cause?.originalCode,
    err.meta?.driverAdapterError?.cause?.code,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && /^[A-Za-z0-9_.-]{1,40}$/.test(candidate)) {
      return candidate;
    }
  }
  const msg =
    error instanceof Error
      ? `${error.message} ${String((error as any).cause?.message ?? "")}`
      : String(error ?? "");
  if (/timeout exceeded when trying to connect|connection timeout/i.test(msg)) {
    return "DB_CONNECT_TIMEOUT";
  }
  if (/query read timeout/i.test(msg)) {
    return "DB_QUERY_TIMEOUT";
  }
  if (/ETIMEDOUT/i.test(msg)) {
    return "ETIMEDOUT";
  }
  if (/ECONNRESET/i.test(msg)) {
    return "ECONNRESET";
  }
  if (/connection terminated|server has closed the connection|socket closed/i.test(msg)) {
    return "DB_CONN_DROPPED";
  }
  return undefined;
}

export function logError(operation: string, error: unknown): void {
  const code = extractErrorCode(error) ?? "UNEXPECTED";
  const name = error instanceof Error ? error.name : typeof error;
  if (name === "PrismaClientKnownRequestError") {
    console.error(operation, { code, name, message: "Database request error." });
    return;
  }
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as any).message)
        : String(error);
  const message = scrubSensitive(rawMessage).slice(0, 500);
  const stack =
    error instanceof Error && error.stack
      ? scrubSensitive(error.stack).split("\n").slice(0, 5).join("\n")
      : undefined;

  console.error(operation, { code, name, message, ...(stack ? { stack } : {}) });
}
