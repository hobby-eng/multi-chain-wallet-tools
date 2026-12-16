/* tslint:disable */
/* eslint-disable */

/**
 * The record's limits as JSON, for the page's fields: the seed lengths, the share indices and the
 * threshold range, with the refusal of a seed of another length.
 */
export function codex32_parameters_json(): string;

/**
 * The data of the Codex32 string `value`, the seed of a secret; refuses a string that is not
 * valid Codex32 with the `ms1` prefix.
 */
export function decode_codex32_seed(value: string): Uint8Array;

/**
 * A random share of a new set from the host's `random` bytes, which are wiped before it returns.
 */
export function encode_codex32_random_share(
  random: Uint8Array | number[],
  threshold: number,
  identifier: string,
  share_index: string,
  padding: number,
): string;

/**
 * The Codex32 string of `seed` with `threshold`, `identifier` and `share_index`; the seed's bytes
 * are wiped before it returns. Refuses a seed length, threshold, identifier or index Codex32 lacks.
 */
export function encode_codex32_seed(
  seed: Uint8Array | number[],
  threshold: number,
  identifier: string,
  share_index: string,
): string;

/**
 * The share at `target_index`, or the secret at `s`, from the newline-separated `shares_text` of
 * one threshold set. Refuses an invalid share, an invalid index and shares that the reference
 * implementation cannot interpolate.
 */
export function interpolate_codex32(shares_text: string, target_index: string): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly codex32_parameters_json: (a: number) => void;
  readonly decode_codex32_seed: (a: number, b: number, c: number) => void;
  readonly encode_codex32_random_share: (
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number,
    g: number,
    h: number,
    i: number,
  ) => void;
  readonly encode_codex32_seed: (
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number,
    g: number,
    h: number,
  ) => void;
  readonly interpolate_codex32: (a: number, b: number, c: number, d: number, e: number) => void;
  readonly __wbindgen_externrefs: WebAssembly.Table;
  readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
  readonly __wbindgen_export: (a: number, b: number, c: number) => void;
  readonly __wbindgen_export2: (a: number, b: number) => number;
  readonly __wbindgen_export3: (a: number, b: number, c: number, d: number) => number;
  readonly __wbindgen_export4: (a: number) => void;
  readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;
