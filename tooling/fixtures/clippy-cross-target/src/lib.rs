//! The planted warning of tooling/check-rust.mjs: `needless_return` in a test module that only
//! wasm32 compiles.

/// The value the planted test reads.
pub fn answer() -> u32 {
    42
}

#[cfg(all(test, target_arch = "wasm32"))]
mod tests {
    #[test]
    fn reads_the_answer() {
        assert_eq!(read(), 42);
    }

    fn read() -> u32 {
        return super::answer();
    }
}
