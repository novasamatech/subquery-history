import { Metadata, TypeRegistry } from "@polkadot/types";
import type { Extrinsic, EventRecord } from "@polkadot/types/interfaces";
import { SubstrateEvent, SubstrateExtrinsic } from "@subql/types";
import chainTypes from "../chainTypes/hydraChaintypes";
import zero17730305 from "./fixtures/hydradx-zero-signature-17730305.json";
import zero17730801 from "./fixtures/hydradx-zero-signature-17730801.json";
import zero17731049 from "./fixtures/hydradx-zero-signature-17731049.json";
import signed from "./fixtures/hydradx-signed-v4-17731049.json";
import { HistoryElement } from "../src/types";
import { handleHistoryElement } from "../src/mappings/HistoryElements";
import { handleTokenTransfer } from "../src/mappings/Transfers";
import { SubstrateTestEventBuilder } from "./utils/mockFunctions";

// Real signed-v4 Hydration transactions (spec 462) with an all-zero Ed25519
// signature, accepted by the chain, and a real signed transaction of the same
// runtime. Fixtures and reduced metadata come from subquery-accounts.
type Fixture = typeof zero17730305;

const SIGNER = "0x" + "00".repeat(31) + "80";
const ZERO_SIGNATURE = "0x" + "00".repeat(64);
const incidents = [
  { fixture: zero17730305, call: "evm.call", nonce: 5, success: false },
  {
    fixture: zero17730801,
    call: "dispatcher.dispatchWithExtraGas",
    nonce: 6,
    success: false,
  },
  { fixture: zero17731049, call: "utility.batchAll", nonce: 7, success: true },
];

function createRegistry(fixture: Fixture, override: boolean) {
  const registry = new TypeRegistry();
  if (override) {
    registry.setKnownTypes(chainTypes);
    registry.register(chainTypes.types);
  }
  registry.setMetadata(new Metadata(registry, fixture.metadata));
  return registry;
}

function substrateExtrinsic(
  fixture: Fixture,
  override: boolean,
): SubstrateExtrinsic {
  const registry = createRegistry(fixture, override);
  const events = fixture.events.map((hex) =>
    registry.createType<EventRecord>("EventRecord", hex),
  );
  const { block } = new SubstrateTestEventBuilder()
    .withBlock(new Date(1800000000000), fixture.source.block)
    .build();
  return {
    block,
    extrinsic: registry.createType<Extrinsic>("Extrinsic", fixture.extrinsic),
    idx: fixture.source.extrinsicIndex,
    success: events.some(
      ({ event }) =>
        event.section === "system" && event.method === "ExtrinsicSuccess",
    ),
    events,
  } as unknown as SubstrateExtrinsic;
}

function captureSaves(): HistoryElement[] {
  const saved: HistoryElement[] = [];
  jest
    .spyOn(HistoryElement.prototype, "save")
    .mockImplementation(async function (this: HistoryElement) {
      saved.push(this);
    });
  return saved;
}

const plain = (elements: HistoryElement[]) =>
  JSON.parse(
    JSON.stringify(elements, (_, value) =>
      typeof value === "bigint" ? value.toString() : value,
    ),
  );

describe("Hydration signed v4 extrinsics with an all-zero signature", () => {
  beforeEach(() => {
    (global as any).logger = { warn: jest.fn() };
  });

  afterEach(() => jest.restoreAllMocks());

  it.each(incidents)(
    "stock codec reproduces findMetaCall [0, 0] ($call)",
    ({ fixture }) => {
      const registry = createRegistry(fixture, false);
      expect(() => registry.createType("Extrinsic", fixture.extrinsic)).toThrow(
        /findMetaCall: Unable to find Call with index \[0, 0\]/,
      );
    },
  );

  it.each(incidents)(
    "decodes $call with its signed origin, fields, bytes and hash",
    ({ fixture, call, nonce }) => {
      const registry = createRegistry(fixture, true);
      const extrinsic = registry.createType("Extrinsic", fixture.extrinsic);

      expect(extrinsic.type).toBe(4);
      expect(extrinsic.version).toBe(0x84);
      expect(extrinsic.isSigned).toBe(true);
      expect(extrinsic.signer.toString()).toBe(
        registry.createType("AccountId", SIGNER).toString(),
      );
      expect(extrinsic.signature.toHex()).toBe(ZERO_SIGNATURE);
      expect(`${extrinsic.method.section}.${extrinsic.method.method}`).toBe(
        call,
      );
      expect(extrinsic.nonce.toNumber()).toBe(nonce);
      expect(extrinsic.era.isImmortalEra).toBe(true);
      expect(extrinsic.tip.toNumber()).toBe(0);
      expect(extrinsic.mode.toNumber()).toBe(0);
      expect(extrinsic.toHex()).toBe(fixture.extrinsic);
      expect(extrinsic.hash.toHex()).toBe(fixture.extrinsicHash);
      expect(
        registry.hash(Buffer.from(fixture.extrinsic.slice(2), "hex")).toHex(),
      ).toBe(fixture.extrinsicHash);
      expect(registry.createType("Extrinsic", extrinsic).toHex()).toBe(
        fixture.extrinsic,
      );
    },
  );

  it("decodes ordinary signed and unsigned v4 exactly as the stock codec", () => {
    const registry = createRegistry(signed, true);
    const stock = createRegistry(signed, false);
    const extrinsic = registry.createType("Extrinsic", signed.extrinsic);
    const before = stock.createType("Extrinsic", signed.extrinsic);
    expect(`${extrinsic.method.section}.${extrinsic.method.method}`).toBe(
      "bonds.redeem",
    );
    expect(extrinsic.isSigned).toBe(true);
    expect(extrinsic.signer.toString()).toBe(before.signer.toString());
    expect(extrinsic.signature.toHex()).toBe(before.signature.toHex());
    expect(extrinsic.toHex()).toBe(before.toHex());
    expect(extrinsic.hash.toHex()).toBe(signed.extrinsicHash);
    expect(extrinsic.toJSON()).toEqual(before.toJSON());
    expect(extrinsic.toHuman()).toEqual(before.toHuman());

    const body = Buffer.concat([Buffer.from([4]), before.method.toU8a()]);
    const bytes = Buffer.concat([
      registry.createType("Compact<u32>", body.length).toU8a(),
      body,
    ]);
    const unsigned = registry.createType("Extrinsic", bytes);
    const stockUnsigned = stock.createType("Extrinsic", bytes);
    expect(unsigned.isSigned).toBe(false);
    expect(unsigned.toHex()).toBe(stockUnsigned.toHex());
    expect(unsigned.hash.toHex()).toBe(stockUnsigned.hash.toHex());
    expect(unsigned.toJSON()).toEqual(stockUnsigned.toJSON());
  });

  it("saves the same history for an ordinary signed transaction", async () => {
    const saved = captureSaves();
    await handleHistoryElement(substrateExtrinsic(signed, false));
    const stockHistory = plain(saved.splice(0));
    await handleHistoryElement(substrateExtrinsic(signed, true));
    expect(stockHistory).toHaveLength(1);
    expect(stockHistory[0].id).toBe("17731049-3-extrinsic");
    expect(plain(saved)).toEqual(stockHistory);
  });

  it.each(incidents)(
    "indexes $call as a signed extrinsic of its signer",
    async ({ fixture, call, success }) => {
      const saved = captureSaves();
      const source = substrateExtrinsic(fixture, true);
      expect(source.success).toBe(success);
      await handleHistoryElement(source);

      const fee = source.events.find(
        ({ event }) =>
          event.section === "transactionPayment" &&
          event.method === "TransactionFeePaid",
      ).event.data;
      expect(fee[0].toString()).toBe(source.extrinsic.signer.toString());
      const { block, extrinsicIndex } = fixture.source;
      expect(plain(saved)).toEqual([
        expect.objectContaining({
          id: `${block}-${extrinsicIndex}-extrinsic`,
          blockNumber: block,
          address: source.extrinsic.signer.toString(),
          extrinsicHash: fixture.extrinsicHash,
          extrinsicIdx: extrinsicIndex,
          extrinsic: {
            hash: fixture.extrinsicHash,
            module: call.split(".")[0],
            call: call.split(".")[1],
            success,
            fee: fee[1].toString(),
          },
        }),
      ]);
      expect(logger.warn).not.toHaveBeenCalled();
    },
  );

  it("links the batchAll token transfers to the zero-signature extrinsic", async () => {
    const saved = captureSaves();
    const source = substrateExtrinsic(zero17731049, true);
    const transfers = source.events.filter(
      ({ event }) => event.section === "tokens" && event.method === "Transfer",
    );
    expect(transfers).toHaveLength(2);
    for (const [idx, record] of transfers.entries()) {
      await handleTokenTransfer({
        event: record.event,
        phase: record.phase,
        topics: record.topics,
        idx,
        block: source.block,
        extrinsic: source,
      } as unknown as SubstrateEvent);
    }
    const signer = source.extrinsic.signer.toString();
    expect(saved).toHaveLength(4);
    expect(saved.map((element) => element.address)).toContain(signer);
    for (const element of saved) {
      expect(element.extrinsicHash).toBe(zero17731049.extrinsicHash);
      expect(element.extrinsicIdx).toBe(4);
      // Currency 20 in the existing ORML currency-id format.
      expect(element.assetTransfer.assetId).toBe("0x14000000");
      expect(element.assetTransfer.success).toBe(true);
    }
  });
});
