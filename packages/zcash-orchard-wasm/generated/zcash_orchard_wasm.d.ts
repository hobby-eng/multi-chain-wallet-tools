/* tslint:disable */
/* eslint-disable */

/**
 * The account `account` of `seed` with its receivers at the `count` diversifier indexes from
 * `start`: the Orchard FVK item ak ‖ nk ‖ rivk (96 bytes) and the external IVK item dk ‖ ivk (64),
 * then d ‖ pk_d (43) for each index. `seed` holds 32 to 252 bytes and is zero on return. Throws
 * zcash.orchard.count, .range, .seed, .account or .key.
 */
export function orchard_account(seed: Uint8Array, account: number, start: number, count: number): Uint8Array;

/**
 * For each raw receiver d ‖ pk_d of `receivers` (1 to 1,000 of 43 bytes each), whether the
 * account `account` of `seed` owns it in its external scope: 12 bytes each, the status (0 not
 * owned, 1 owned, 2 not an Orchard receiver) and j in 11 little-endian bytes, zero unless owned.
 * `seed` is zero on return. Throws zcash.orchard.receivers, .seed, .account or .key.
 */
export function orchard_owned_indexes(seed: Uint8Array, account: number, receivers: Uint8Array | number[]): Uint8Array;

/**
 * For each raw receiver of `receivers` (1 to 1,000 of 43 bytes each), 1 when its bytes are an
 * Orchard receiver, its pk_d a Pallas point other than the identity, else 0. Throws
 * zcash.orchard.receivers.
 */
export function orchard_receiver_checks(receivers: Uint8Array | number[]): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly orchard_account: (a: number, b: number, c: number, d: any, e: number, f: number, g: number) => void;
  readonly orchard_owned_indexes: (a: number, b: number, c: number, d: any, e: number, f: number, g: number) => void;
  readonly orchard_receiver_checks: (a: number, b: number, c: number) => void;
  readonly __wbindgen_externrefs: WebAssembly.Table;
  readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
  readonly __wbindgen_export: (a: number, b: number) => number;
  readonly __wbindgen_export2: (a: number, b: number, c: number) => void;
  readonly __wbindgen_export3: (a: number) => void;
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
