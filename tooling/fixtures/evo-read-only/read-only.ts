const addresses = sdk.addresses;
await addresses.getManyWithProof(values);
await sdk.identities?.byPublicKeyHashWithProof(hash);
await sdk.dpns.isNameTombstoned(name);
await sdk.decisionProposals.masternodeVote(proTxHash, proposalId);
await sdk.voting.masternodeYesNoVote(proTxHash, votePoll);
await sdk.privateDocuments.entries(contractId, documentType, position);
