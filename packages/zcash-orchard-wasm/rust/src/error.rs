//! The refusals of the module, each with its stable code.

use core::fmt;

/// A refusal of the module, written as its stable code; TypeScript builds the person's text from
/// the code. No refusal carries the input it refused.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OrchardError {
    /// The seed is not 32 to 252 bytes long (ZIP-32, "Wallet seeds").
    Seed,
    /// The account is not below 2^31; so is a coin type from 2^31, which only a test can pass.
    Account,
    /// The number of diversifier indexes asked for is not 1 to `MAX_ROWS`.
    Count,
    /// The last diversifier index asked for passes 2^32 − 1.
    Range,
    /// The seed gives no valid Orchard spending key for the account: ZIP-32 discards a key whose
    /// ask is 0 or whose ivk is 0 or ⊥.
    Key,
    /// The receivers are not 1 to `MAX_RECEIVERS` raw receivers of 43 bytes each.
    Receivers,
}

impl OrchardError {
    /// The stable code of the refusal, such as `zcash.orchard.seed`: the only text the module
    /// gives for it.
    pub fn code(self) -> &'static str {
        match self {
            Self::Seed => "zcash.orchard.seed",
            Self::Account => "zcash.orchard.account",
            Self::Count => "zcash.orchard.count",
            Self::Range => "zcash.orchard.range",
            Self::Key => "zcash.orchard.key",
            Self::Receivers => "zcash.orchard.receivers",
        }
    }
}

impl fmt::Display for OrchardError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.code())
    }
}

impl std::error::Error for OrchardError {}
