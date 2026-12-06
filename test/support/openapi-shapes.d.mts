// The types of openapi-shapes.mjs for the unit tests; the live checks import the module itself.

/** A schema of an OpenAPI excerpt, as JSON. */
export type OpenApiSchema = Readonly<Record<string, unknown>>;

/** An OpenAPI excerpt: its paths, each with its answers by status. */
export interface OpenApiExcerpt {
  readonly paths: Readonly<
    Record<string, { readonly responses: Readonly<Record<string, unknown>> } | undefined>
  >;
}

/** The problems of `value` against `schema`, each naming where it is (from `where`); none when it conforms. */
export function shapeProblems(schema: OpenApiSchema, value: unknown, where?: string): string[];

/** The JSON schema of the `status` answer of `path` in `excerpt`; fails where it has none. */
export function answerSchema(excerpt: OpenApiExcerpt, path: string, status?: string): OpenApiSchema;
