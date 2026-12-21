/* @ts-self-types="./dash_shielded_wasm.d.ts" */

/**
 * Derives one Dash Orchard account under ZIP 32 from `seed` (32 to 252 bytes), for coin type 5
 * (mainnet) or 1 (testnet) and an account below 2^31, and its external addresses at diversifier
 * indexes `start` to `start + count - 1` (`count` 1 to 50). Returns JSON with the official raw
 * encodings in hex: `spendingKey`, `fullViewingKey`, `incomingViewingKey`,
 * `outgoingViewingKey` and `rows` of `{ index, rawAddress }`; Dash's Bech32m display encoding is
 * applied in TypeScript. `seed` is overwritten before return, on success or refusal; a refusal is
 * thrown as its text.
 * @param {Uint8Array} seed
 * @param {number} coin_type
 * @param {number} account
 * @param {number} start
 * @param {number} count
 * @returns {string}
 */
export function derive_shielded_json(seed, coin_type, account, start, count) {
    let deferred7_0;
    let deferred7_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        const val2 = +coin_type;
        const val3 = +account;
        const val4 = +start;
        const val5 = +count;
        var ptr0 = passArray8ToWasm0(seed, wasm.__wbindgen_export);
        var len0 = WASM_VECTOR_LEN;
        wasm.derive_shielded_json(retptr, ptr0, len0, seed, val2, val3, val4, val5);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        var ptr6 = r0;
        var len6 = r1;
        if (r3) {
            ptr6 = 0; len6 = 0;
            throw takeFromExternrefTable0(r2);
        }
        deferred7_0 = ptr6;
        deferred7_1 = len6;
        return getStringFromWasm0(ptr6, len6);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export2(deferred7_0, deferred7_1, 1);
    }
}

/**
 * r" Trial-decrypts a Dash Platform DAPI page with a raw FullViewingKey, which has no spending
 * r" authority.
 * The page is one DAPI page of notes starting at `start_position`, its four fields side
 * by side: `cmx`, `nullifiers`, `cv_net` and `encrypted_notes`. Returns the JSON of the
 * notes the key finds. The key buffer is overwritten before return, on success or
 * refusal; a refusal is thrown as its text.
 * @param {Uint8Array} key
 * @param {bigint} start_position
 * @param {Uint8Array | number[]} cmx
 * @param {Uint8Array | number[]} nullifiers
 * @param {Uint8Array | number[]} cv_net
 * @param {Uint8Array | number[]} encrypted_notes
 * @returns {string}
 */
export function scan_shielded_batch_json(key, start_position, cmx, nullifiers, cv_net, encrypted_notes) {
    let deferred8_0;
    let deferred8_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        const val6 = BigInt.asIntN(64, start_position);
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4;
        try {
            ptr0 = passArray8ToWasm0(key, wasm.__wbindgen_export);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passArray8ToWasm0(cmx, wasm.__wbindgen_export);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passArray8ToWasm0(nullifiers, wasm.__wbindgen_export);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passArray8ToWasm0(cv_net, wasm.__wbindgen_export);
            len3 = WASM_VECTOR_LEN;
            ptr4 = passArray8ToWasm0(encrypted_notes, wasm.__wbindgen_export);
            len4 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr4) { wasm.__wbindgen_export2(ptr4, len4 * 1, 1); }
            if (ptr3) { wasm.__wbindgen_export2(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.__wbindgen_export2(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.__wbindgen_export2(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_export2(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.scan_shielded_batch_json(retptr, ptr0, len0, key, val6, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        var ptr7 = r0;
        var len7 = r1;
        if (r3) {
            ptr7 = 0; len7 = 0;
            throw takeFromExternrefTable0(r2);
        }
        deferred8_0 = ptr7;
        deferred8_1 = len7;
        return getStringFromWasm0(ptr7, len7);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export2(deferred8_0, deferred8_1, 1);
    }
}

/**
 * r" Scans a Dash Platform DAPI page with a raw IncomingViewingKey: outgoing notes and
 * r" nullifiers are not available.
 * The page is one DAPI page of notes starting at `start_position`, its four fields side
 * by side: `cmx`, `nullifiers`, `cv_net` and `encrypted_notes`. Returns the JSON of the
 * notes the key finds. The key buffer is overwritten before return, on success or
 * refusal; a refusal is thrown as its text.
 * @param {Uint8Array} key
 * @param {bigint} start_position
 * @param {Uint8Array | number[]} cmx
 * @param {Uint8Array | number[]} nullifiers
 * @param {Uint8Array | number[]} cv_net
 * @param {Uint8Array | number[]} encrypted_notes
 * @returns {string}
 */
export function scan_shielded_incoming_batch_json(key, start_position, cmx, nullifiers, cv_net, encrypted_notes) {
    let deferred8_0;
    let deferred8_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        const val6 = BigInt.asIntN(64, start_position);
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4;
        try {
            ptr0 = passArray8ToWasm0(key, wasm.__wbindgen_export);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passArray8ToWasm0(cmx, wasm.__wbindgen_export);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passArray8ToWasm0(nullifiers, wasm.__wbindgen_export);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passArray8ToWasm0(cv_net, wasm.__wbindgen_export);
            len3 = WASM_VECTOR_LEN;
            ptr4 = passArray8ToWasm0(encrypted_notes, wasm.__wbindgen_export);
            len4 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr4) { wasm.__wbindgen_export2(ptr4, len4 * 1, 1); }
            if (ptr3) { wasm.__wbindgen_export2(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.__wbindgen_export2(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.__wbindgen_export2(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_export2(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.scan_shielded_incoming_batch_json(retptr, ptr0, len0, key, val6, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        var ptr7 = r0;
        var len7 = r1;
        if (r3) {
            ptr7 = 0; len7 = 0;
            throw takeFromExternrefTable0(r2);
        }
        deferred8_0 = ptr7;
        deferred8_1 = len7;
        return getStringFromWasm0(ptr7, len7);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export2(deferred8_0, deferred8_1, 1);
    }
}

/**
 * r" Recovers the outgoing notes of a Dash Platform DAPI page with a raw OutgoingViewingKey:
 * r" balance and spent notes are not available.
 * The page is one DAPI page of notes starting at `start_position`, its four fields side
 * by side: `cmx`, `nullifiers`, `cv_net` and `encrypted_notes`. Returns the JSON of the
 * notes the key finds. The key buffer is overwritten before return, on success or
 * refusal; a refusal is thrown as its text.
 * @param {Uint8Array} key
 * @param {bigint} start_position
 * @param {Uint8Array | number[]} cmx
 * @param {Uint8Array | number[]} nullifiers
 * @param {Uint8Array | number[]} cv_net
 * @param {Uint8Array | number[]} encrypted_notes
 * @returns {string}
 */
export function scan_shielded_outgoing_batch_json(key, start_position, cmx, nullifiers, cv_net, encrypted_notes) {
    let deferred8_0;
    let deferred8_1;
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        const val6 = BigInt.asIntN(64, start_position);
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4;
        try {
            ptr0 = passArray8ToWasm0(key, wasm.__wbindgen_export);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passArray8ToWasm0(cmx, wasm.__wbindgen_export);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passArray8ToWasm0(nullifiers, wasm.__wbindgen_export);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passArray8ToWasm0(cv_net, wasm.__wbindgen_export);
            len3 = WASM_VECTOR_LEN;
            ptr4 = passArray8ToWasm0(encrypted_notes, wasm.__wbindgen_export);
            len4 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr4) { wasm.__wbindgen_export2(ptr4, len4 * 1, 1); }
            if (ptr3) { wasm.__wbindgen_export2(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.__wbindgen_export2(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.__wbindgen_export2(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_export2(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.scan_shielded_outgoing_batch_json(retptr, ptr0, len0, key, val6, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        var ptr7 = r0;
        var len7 = r1;
        if (r3) {
            ptr7 = 0; len7 = 0;
            throw takeFromExternrefTable0(r2);
        }
        deferred8_0 = ptr7;
        deferred8_1 = len7;
        return getStringFromWasm0(ptr7, len7);
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export2(deferred8_0, deferred8_1, 1);
    }
}

/**
 * Checks the canonical raw FullViewingKey encoding, offline; throws the refusal as its text. The
 * buffer is overwritten before return, on success or refusal.
 * @param {Uint8Array} full_viewing_key
 */
export function validate_full_viewing_key(full_viewing_key) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        var ptr0 = passArray8ToWasm0(full_viewing_key, wasm.__wbindgen_export);
        var len0 = WASM_VECTOR_LEN;
        wasm.validate_full_viewing_key(retptr, ptr0, len0, full_viewing_key);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        if (r1) {
            throw takeFromExternrefTable0(r0);
        }
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * Checks the canonical raw IncomingViewingKey encoding, offline; throws the refusal as its text.
 * The buffer is overwritten before return, on success or refusal.
 * @param {Uint8Array} incoming_viewing_key
 */
export function validate_incoming_viewing_key(incoming_viewing_key) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        var ptr0 = passArray8ToWasm0(incoming_viewing_key, wasm.__wbindgen_export);
        var len0 = WASM_VECTOR_LEN;
        wasm.validate_incoming_viewing_key(retptr, ptr0, len0, incoming_viewing_key);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        if (r1) {
            throw takeFromExternrefTable0(r0);
        }
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * Checks the fixed-width raw OutgoingViewingKey encoding: every 32-byte value is one. The buffer is
 * overwritten before return.
 * @param {Uint8Array} outgoing_viewing_key
 */
export function validate_outgoing_viewing_key(outgoing_viewing_key) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        var ptr0 = passArray8ToWasm0(outgoing_viewing_key, wasm.__wbindgen_export);
        var len0 = WASM_VECTOR_LEN;
        wasm.validate_outgoing_viewing_key(retptr, ptr0, len0, outgoing_viewing_key);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        if (r1) {
            throw takeFromExternrefTable0(r0);
        }
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_copy_to_typed_array_680b191e71920dc1: function(arg0, arg1, arg2) {
            new Uint8Array(arg2.buffer, arg2.byteOffset, arg2.byteLength).set(getArrayU8FromWasm0(arg0, arg1));
        },
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_generic_0000000000000001: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./dash_shielded_wasm_bg.js": import0,
    };
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__wbindgen_export3(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

export { initSync };
