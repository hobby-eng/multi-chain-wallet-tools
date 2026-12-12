// What a fake fetch reads from its arguments, without relying on Object's default text form.

/** The URL of a request that fetch was given. */
export function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

/** The text body of a request that fetch was given; the fakes here only ever receive text. */
export function requestBodyText(body: BodyInit | null | undefined): string {
  if (typeof body !== "string") throw new Error("The fake fetch expects a text body.");
  return body;
}
