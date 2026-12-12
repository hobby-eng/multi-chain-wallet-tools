/* tslint:disable */
/* eslint-disable */
export const memory: WebAssembly.Memory;
export const create_seed_envelope: (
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
export const create_seed_envelope_advanced: (
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
  g: number,
  h: number,
  i: number,
  j: number,
  k: number,
  l: number,
  m: number,
  n: number,
  o: number,
  p: number,
) => void;
export const derive_seed_recipient_keys: (a: number, b: number, c: number) => void;
export const recover_seed_envelope: (a: number, b: number, c: number, d: number, e: number) => void;
export const recover_seed_envelope_advanced: (
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
  g: number,
) => void;
export const recover_seed_envelope_bundle_advanced: (
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
  g: number,
) => void;
export const rustsecp256k1_v0_11_context_create: (a: number) => number;
export const rustsecp256k1_v0_11_context_destroy: (a: number) => void;
export const rustsecp256k1_v0_11_default_error_callback_fn: (a: number, b: number) => void;
export const rustsecp256k1_v0_11_default_illegal_callback_fn: (a: number, b: number) => void;
export const __wbindgen_export: (a: number) => void;
export const __wbindgen_export2: () => number;
export const __wbindgen_externrefs: WebAssembly.Table;
export const __wbindgen_add_to_stack_pointer: (a: number) => number;
export const __wbindgen_export3: (a: number, b: number) => number;
export const __wbindgen_export4: (a: number, b: number, c: number) => void;
export const __wbindgen_export5: (a: number, b: number, c: number, d: number) => number;
export const __wbindgen_export6: (a: number) => void;
export const __wbindgen_start: () => void;
