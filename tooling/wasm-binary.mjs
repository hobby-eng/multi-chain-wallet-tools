// Readers of the WebAssembly binary format (https://webassembly.github.io/spec/core/binary/) for
// the checks of the generated modules: their producers section and their exports.

/**
 * Reads the unsigned LEB128 value of at most 32 bits at `state.offset` of `bytes` and moves the
 * offset past it; `what` names the data in the refusal of a truncated or overlong value.
 */
export function readUleb(bytes, state, what = "WASM data") {
  let value = 0;
  let shift = 0;
  for (let count = 0; count < 5; count += 1) {
    if (state.offset >= bytes.length) throw new Error(`Truncated ${what}.`);
    const byte = bytes[state.offset++];
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return value >>> 0;
    shift += 7;
  }
  throw new Error(`Invalid ULEB128 value in ${what}.`);
}

/** Reads the length-prefixed UTF-8 name at `state.offset` of `bytes` and moves the offset past it. */
export function readString(bytes, state, what = "WASM data") {
  const length = readUleb(bytes, state, what);
  const end = state.offset + length;
  if (end > bytes.length) throw new Error(`Truncated string in ${what}.`);
  const value = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(state.offset, end));
  state.offset = end;
  return value;
}

/** The TypeScript type wasm-bindgen declares for each value type of the binary format. */
const VALUE_TYPES = new Map([
  [0x7f, "number"], // i32
  [0x7e, "bigint"], // i64
  [0x7d, "number"], // f32
  [0x7c, "number"], // f64
  [0x6f, "any"], // externref
]);
const EXPORT_KINDS = ["function", "table", "memory", "global", "tag"];
const WHAT = "WASM module";

function readByte(bytes, state) {
  if (state.offset >= bytes.length) throw new Error(`Truncated ${WHAT}.`);
  return bytes[state.offset++];
}

function readVector(bytes, state, readItem) {
  const count = readUleb(bytes, state, WHAT);
  return Array.from({ length: count }, () => readItem());
}

function readValueType(bytes, state) {
  const code = readByte(bytes, state);
  const type = VALUE_TYPES.get(code);
  if (type === undefined) throw new Error(`Unsupported value type 0x${code.toString(16)}.`);
  return type;
}

function readLimits(bytes, state) {
  const flags = readByte(bytes, state);
  if (flags > 0x03) throw new Error(`Unsupported limits 0x${flags.toString(16)}.`);
  readUleb(bytes, state, WHAT);
  if ((flags & 0x01) !== 0) readUleb(bytes, state, WHAT);
}

function readFunctionType(bytes, state) {
  const form = readByte(bytes, state);
  if (form !== 0x60) throw new Error(`Unsupported type form 0x${form.toString(16)}.`);
  return {
    parameters: readVector(bytes, state, () => readValueType(bytes, state)),
    results: readVector(bytes, state, () => readValueType(bytes, state)),
  };
}

/** The type indexes of the imported functions; the other imports are read past. */
function readImportedFunctions(bytes, state) {
  const functions = [];
  readVector(bytes, state, () => {
    readString(bytes, state, WHAT);
    readString(bytes, state, WHAT);
    const kind = readByte(bytes, state);
    if (kind === 0x00) {
      functions.push(readUleb(bytes, state, WHAT));
    } else if (kind === 0x01) {
      readByte(bytes, state); // the reference type of the table
      readLimits(bytes, state);
    } else if (kind === 0x02) {
      readLimits(bytes, state);
    } else if (kind === 0x03) {
      readValueType(bytes, state);
      readByte(bytes, state); // mutability
    } else if (kind === 0x04) {
      readByte(bytes, state); // the attribute of the tag
      readUleb(bytes, state, WHAT);
    } else {
      throw new Error(`Unsupported import kind 0x${kind.toString(16)}.`);
    }
  });
  return functions;
}

const HEADER = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];

/**
 * The exports of the WebAssembly module `bytes`, by name: the kind and, for a function, the
 * TypeScript types wasm-bindgen gives its parameters and results. The declarations of a module's
 * raw interface are checked against this, the module's own record (AUD-040-API002).
 */
export function readWasmExports(bytes) {
  const state = { offset: HEADER.length };
  if (HEADER.some((byte, index) => bytes[index] !== byte))
    throw new Error(`Not a version 1 ${WHAT}.`);
  let types = [];
  let imported = [];
  let defined = [];
  let exports = [];
  while (state.offset < bytes.length) {
    const id = readByte(bytes, state);
    const end = readUleb(bytes, state, WHAT) + state.offset;
    if (id === 1) types = readVector(bytes, state, () => readFunctionType(bytes, state));
    else if (id === 2) imported = readImportedFunctions(bytes, state);
    else if (id === 3) defined = readVector(bytes, state, () => readUleb(bytes, state, WHAT));
    else if (id === 7)
      exports = readVector(bytes, state, () => {
        const name = readString(bytes, state, WHAT);
        const code = readByte(bytes, state);
        const kind = EXPORT_KINDS[code];
        if (kind === undefined) throw new Error(`Unsupported export kind 0x${code.toString(16)}.`);
        return { name, kind, index: readUleb(bytes, state, WHAT) };
      });
    if (state.offset > end) throw new Error(`Section ${id} of the ${WHAT} overruns its size.`);
    state.offset = end;
  }
  const functionTypes = [...imported, ...defined].map((typeIndex) => types[typeIndex]);
  return new Map(
    exports.map(({ name, kind, index }) => [
      name,
      kind === "function" ? { kind, ...functionTypes[index] } : { kind },
    ]),
  );
}
