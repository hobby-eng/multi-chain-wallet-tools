//! A checked list of raw Orchard receivers, as unified addresses carry them.

use orchard::Address;

use crate::error::OrchardError;
use crate::{MAX_RECEIVERS, RECEIVER_BYTES};

/// A checked list of raw receivers d ‖ pk_d (protocol §5.6.4.2): 1 to `MAX_RECEIVERS` receivers
/// of `RECEIVER_BYTES` bytes each, whatever their bytes are.
pub struct Receivers<'a>(&'a [[u8; RECEIVER_BYTES]]);

impl<'a> Receivers<'a> {
    /// The receivers that `bytes` holds one after another; refuses `Receivers` unless it holds 1
    /// to `MAX_RECEIVERS` whole receivers.
    pub fn new(bytes: &'a [u8]) -> Result<Self, OrchardError> {
        let (receivers, rest) = bytes.as_chunks::<RECEIVER_BYTES>();
        if !rest.is_empty() || !(1..=MAX_RECEIVERS).contains(&receivers.len()) {
            return Err(OrchardError::Receivers);
        }
        Ok(Self(receivers))
    }

    /// How many receivers the list holds.
    pub(crate) fn count(&self) -> usize {
        self.0.len()
    }

    /// Each receiver as an Orchard address, or `None` where its pk_d is not the canonical encoding
    /// of a Pallas point other than the identity.
    pub(crate) fn addresses(&self) -> impl Iterator<Item = Option<Address>> + '_ {
        self.0
            .iter()
            .map(|raw| Option::from(Address::from_raw_address_bytes(raw)))
    }

    /// One byte per receiver: 1 where `Address::from_raw_address_bytes` accepts it, that is where
    /// its pk_d is the canonical encoding of a Pallas point other than the identity, else 0.
    pub fn checks(&self) -> Vec<u8> {
        self.addresses()
            .map(|address| u8::from(address.is_some()))
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::DIVERSIFIER_BYTES;

    /// The Orchard receiver of account 17 at j = 0, `unified_address.json` of zcash-test-vectors.
    const PUBLISHED: &str =
        "7c98b8f613f9ff02746bea2a167cfd1bd3a1862af9631bf61d9d604e0824e2cb8467a1e549db87a76e7a8a";

    #[test]
    fn receiver_lists_must_be_1_to_1000_multiples_of_43() {
        let too_many = RECEIVER_BYTES * (MAX_RECEIVERS + 1);
        for length in [0, RECEIVER_BYTES - 1, RECEIVER_BYTES + 1, too_many] {
            let refused = Receivers::new(&vec![0; length]).err();
            assert_eq!(refused, Some(OrchardError::Receivers), "{length} bytes");
        }
        for count in [1, 2, MAX_RECEIVERS] {
            let bytes = vec![0; RECEIVER_BYTES * count];
            assert_eq!(Receivers::new(&bytes).unwrap().checks().len(), count);
        }
    }

    #[test]
    fn the_identity_and_a_non_canonical_x_are_not_receivers() {
        let mut list = Vec::new();
        for pk_d in [[0x00; 32], [0xff; 32]] {
            // Any diversifier d, then the identity or an x of 2^255 − 1, out of range.
            list.extend_from_slice(&[0x5a; DIVERSIFIER_BYTES]);
            list.extend_from_slice(&pk_d);
        }
        list.extend(hex::decode(PUBLISHED).unwrap());
        assert_eq!(Receivers::new(&list).unwrap().checks(), [0, 0, 1]);
    }
}
