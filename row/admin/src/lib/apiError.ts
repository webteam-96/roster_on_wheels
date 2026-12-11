const FALLBACK = "Something went wrong. Please try again.";

/** "NonMemberName" to "Non member name". */
const words = (field: string) => {
  const spaced = field.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/** The framework's validation sentences in plain words; any other text is returned as it is. */
export function plainValidationText(text: string): string {
  const tooLong = /^The field (\w+) must be a string(?: or array type)? with a maximum length of '?(\d+)'?\.?$/.exec(text);
  if (tooLong) return `${words(tooLong[1])} must be at most ${tooLong[2]} characters.`;
  const required = /^The (\w+) field is required\.?$/.exec(text);
  if (required) return `${words(required[1])} is required.`;
  // "NonMemberEmail must be a valid email address." keeps its sentence, with the field name in words.
  return text.replace(/^([A-Z][a-z0-9]+(?:[A-Z][a-z0-9]+)+)(?= )/, (name) => words(name));
}

/**
 * Pages show `err.response.data.message || err.response.data || "..."`. An ASP.NET validation error has no `message`, so
 * they would hand React the whole object and crash. This gives every such error a text message before any page sees it.
 */
export function ensureErrorMessage(error: unknown): void {
  const response = (error as { response?: { data?: unknown } } | null)?.response;
  const data = response?.data;
  if (!response || data === null || typeof data !== "object") return;
  if (Object.getPrototypeOf(data) !== Object.prototype) return; // Blob or ArrayBuffer from a file download
  const body = data as { message?: unknown; title?: unknown; errors?: unknown };
  if (typeof body.message === "string" && body.message) return;

  let first: unknown;
  if (body.errors && typeof body.errors === "object") {
    const value = Object.values(body.errors as Record<string, unknown>)[0];
    first = Array.isArray(value) ? value[0] : value;
  }
  body.message = typeof first === "string" && first ? plainValidationText(first) : typeof body.title === "string" && body.title ? body.title : FALLBACK;
}
