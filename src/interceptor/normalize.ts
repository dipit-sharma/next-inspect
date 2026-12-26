export function normalizeHeaders(
  headers: HeadersInit | undefined,
): Record<string, string | number | boolean> {
  if (!headers) {
    return {};
  }

  const normalized: Record<string, string | number | boolean> = {};

  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      normalized[key] = value;
    });
    return normalized;
  }

  if (Array.isArray(headers)) {
    for (const [key, value] of headers) {
      normalized[key] = value;
    }
    return normalized;
  }

  for (const [key, value] of Object.entries(headers)) {
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      normalized[key] = value;
    }
  }

  return normalized;
}

export function normalizeRequestMethod(
  input: string | URL | Request,
  init: RequestInit | undefined,
): string {
  if (init?.method) {
    return init.method.toUpperCase();
  }

  if (input instanceof Request) {
    return input.method.toUpperCase();
  }

  return "GET";
}

export function normalizeRequestBody(
  input: string | URL | Request,
  init: RequestInit | undefined,
): unknown {
  if (typeof init?.body === "string") {
    return init.body;
  }

  if (
    input instanceof Request &&
    typeof input.bodyUsed === "boolean" &&
    !input.bodyUsed
  ) {
    return undefined;
  }

  return undefined;
}

export function normalizeRequestUrl(input: string | URL | Request): string {
  if (typeof input === "string") {
    return input;
  }

  if (input instanceof URL) {
    return input.toString();
  }

  return input.url;
}
