import type { GenericExtrinsicSignatureV4 } from "@polkadot/types/extrinsic/v4/ExtrinsicSignature";
import type { CodecClass, Registry } from "@polkadot/types/types";

// Canonical copy: novasamatech/subquery-accounts, chainTypes/metadataExtrinsic.ts
// (SignedBitExtrinsicSignatureV4). Keep both copies in sync; see AGENTS.md for
// the removal criteria.

/**
 * Overrides ExtrinsicSignatureV4 so that a signed v4 extrinsic stays signed when
 * its signature bytes are all zero. polkadot-js decodes the signature when the
 * version byte's signed bit is set, but reports `isSigned` (and a zero encoded
 * length) from whether the signature is empty; the call is then read from the
 * signer: `findMetaCall: Unable to find Call with index [0, 0]` (Hydration
 * 17730305-2). Keep the signed bit as the source of truth by overriding
 * `isSigned` on the stock instance. Its encodedLength and toU8a read it, and so
 * do GenericExtrinsic.isSigned (inner.signature.isSigned) and
 * GenericExtrinsic.version, which rebuilds the 0x84 byte the hash covers. Every
 * other signature is the stock instance unchanged.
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
