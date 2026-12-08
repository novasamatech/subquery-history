import type { GenericExtrinsicSignatureV4 } from "@polkadot/types/extrinsic/v4/ExtrinsicSignature";
import type { CodecClass, Registry } from "@polkadot/types/types";

/**
 * Stock v4 signature whose `isSigned` follows the version byte's signed bit.
 * polkadot-js (16.5.x through 17.0.2 and master) derives `isSigned` from a
 * non-empty signature, so a signed extrinsic with an all-zero signature gets a
 * zero encoded length and its call is read from the signer bytes (Hydration
 * 17730305-2). Every reader of `isSigned` (encodedLength, toU8a,
 * Extrinsic.version, hence the hash) then sees the chain's bytes.
 * Copy of SignedBitExtrinsicSignatureV4 in subquery-accounts
 * chainTypes/metadataExtrinsic.ts (subquery-accounts PR #101); keep in sync.
 * Removal condition: AGENTS.md.
 */
export const SignedBitExtrinsicSignatureV4 = class {
  constructor(
    registry: Registry,
    value?: unknown,
    options?: { isSigned?: boolean },
  ) {
    const Signature = registry.createClassUnsafe<GenericExtrinsicSignatureV4>(
      "GenericExtrinsicSignatureV4",
    );
    // ExtrinsicV4's Struct re-wraps the decoded signature without options.
    if (value instanceof Signature) return value;
    const signature = new Signature(registry, value as Uint8Array, options);
    if (options?.isSigned && !signature.isSigned) {
      Object.defineProperty(signature, "isSigned", { value: true });
    }
    return signature;
  }
} as unknown as CodecClass;
