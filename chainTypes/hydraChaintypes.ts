import { SignedBitExtrinsicSignatureV4 } from "./signedBitExtrinsicSignature";

// Hydration has accepted signed v4 extrinsics with an all-zero signature, which
// the stock codec cannot decode. Its runtime types otherwise come from metadata.
export default {
  types: {
    ExtrinsicSignatureV4: SignedBitExtrinsicSignatureV4,
  },
};
