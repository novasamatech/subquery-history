import fs from "fs";
import path from "path";
import { load } from "js-yaml";
import { Metadata, TypeRegistry } from "@polkadot/types";
import zero17730305 from "./fixtures/hydradx-zero-signature-17730305.json";
import zero17730801 from "./fixtures/hydradx-zero-signature-17730801.json";
import zero17731049 from "./fixtures/hydradx-zero-signature-17731049.json";

// Loads the bundle that hydra.yaml names, with the chain-types VM loader of the
// pinned @subql/node runtime (the Docker image's version), as the indexer does.
// Requires `yarn build` first; the PR workflow builds before testing.
// node-core needs its logger before the loader module is imported.
require("@subql/node-core/dist/logger").initLogger(undefined, "json", "error");
const { loadChainTypesFromJs } = require("@subql/node/dist/utils/project");
const root = path.resolve(__dirname, "..");
const manifest = load(
  fs.readFileSync(path.join(root, "hydra.yaml"), "utf8"),
) as { network: { chaintypes?: { file: string } } };

describe("hydra.yaml chain types bundle in the SubQuery VM", () => {
  const file = manifest.network.chaintypes?.file;
  const bundle = file && path.resolve(root, file);

  it("is registered in hydra.yaml and built", () => {
    expect(file).toBe("./dist/hydraChaintypes.js");
    expect(fs.existsSync(bundle)).toBe(true);
  });

  it.each([zero17730305, zero17730801, zero17731049])(
    "decodes zero-signature extrinsic $source.block-$source.extrinsicIndex as signed with exact bytes and hash",
    (fixture) => {
      if (!fs.existsSync(bundle)) {
        throw new Error(`${file} is missing: run yarn build before yarn test`);
      }
      const chainTypes = loadChainTypesFromJs(bundle, root);
      expect(Object.keys(chainTypes.types)).toEqual(["ExtrinsicSignatureV4"]);
      const registry = new TypeRegistry();
      registry.setKnownTypes(chainTypes);
      registry.register(chainTypes.types);
      registry.setMetadata(new Metadata(registry, fixture.metadata));
      const extrinsic = registry.createType("Extrinsic", fixture.extrinsic);
      expect(extrinsic.isSigned).toBe(true);
      expect(extrinsic.toHex()).toBe(fixture.extrinsic);
      expect(extrinsic.hash.toHex()).toBe(fixture.extrinsicHash);
    },
  );
});
