// The shape check of a provider answer against a schema of an OpenAPI excerpt (such as the
// Blockfrost excerpt that tooling/blockfrost-openapi-excerpt.mjs writes), for the unit tests' fixtures
// and the live checks alike (openapi-shapes.d.mts gives the types). A value conforms when every
// required key is present (a deprecated one may be absent: Blockfrost's own example of
// /accounts/{stake_address}/utxos leaves out the deprecated tx_index), each value has its declared
// type, null stands only where the schema says nullable, an enum's value is one of its values, and
// no key appears that the schema does not declare, so that a fixture cannot carry a made-up field.

/** The problems of `value` against `schema`, each naming where it is (from `where`); none when it conforms. */
export function shapeProblems(schema, value, where = "$") {
  if (value === null) return schema.nullable === true ? [] : [`${where}: null where not nullable`];
  for (const key of ["oneOf", "anyOf"]) {
    if (Array.isArray(schema[key])) {
      const fits = schema[key].some((option) => shapeProblems(option, value, where).length === 0);
      return fits ? [] : [`${where}: matches no ${key} option`];
    }
  }
  if (Array.isArray(schema.allOf))
    return schema.allOf.flatMap((part) => shapeProblems(part, value, where));
  const type = schema.type ?? (schema.properties ? "object" : schema.items ? "array" : undefined);
  const problems = [...typeProblems(schema, type, value, where)];
  if (Array.isArray(schema.enum) && !schema.enum.includes(value))
    problems.push(`${where}: not one of ${JSON.stringify(schema.enum)}`);
  return problems;
}

/** The problems of `value` against the declared `type` of `schema`. */
function typeProblems(schema, type, value, where) {
  switch (type) {
    case "integer":
      return Number.isSafeInteger(value) ? [] : [`${where}: not an integer`];
    case "number":
      return typeof value === "number" ? [] : [`${where}: not a number`];
    case "string":
      return typeof value === "string" ? [] : [`${where}: not a string`];
    case "boolean":
      return typeof value === "boolean" ? [] : [`${where}: not a boolean`];
    case "array":
      if (!Array.isArray(value)) return [`${where}: not an array`];
      return value.flatMap((item, at) =>
        shapeProblems(schema.items ?? {}, item, `${where}[${at}]`),
      );
    case "object":
      return objectProblems(schema, value, where);
    default:
      return [];
  }
}

/** The problems of `value` against an object schema: its required keys and its declared ones. */
function objectProblems(schema, value, where) {
  if (typeof value !== "object" || Array.isArray(value)) return [`${where}: not an object`];
  const properties = schema.properties ?? {};
  const problems = [];
  for (const key of schema.required ?? [])
    if (!(key in value) && properties[key]?.deprecated !== true)
      problems.push(`${where}.${key}: required key missing`);
  for (const [key, inner] of Object.entries(value)) {
    if (key in properties)
      problems.push(...shapeProblems(properties[key], inner, `${where}.${key}`));
    else if (schema.additionalProperties === undefined || schema.additionalProperties === false)
      problems.push(`${where}.${key}: key not in the schema`);
  }
  return problems;
}

/** The JSON schema of the `status` answer of `path` in `excerpt`; fails where it has none. */
export function answerSchema(excerpt, path, status = "200") {
  const schema = excerpt.paths[path]?.responses[status]?.content?.["application/json"]?.schema;
  if (schema === undefined) throw new Error(`No ${status} schema for ${path} in the excerpt.`);
  return schema;
}
