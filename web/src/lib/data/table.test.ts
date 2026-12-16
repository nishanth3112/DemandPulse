import { z } from "zod";
import { tableOf } from "./table";

const schema = tableOf({ store_code: z.string(), revenue: z.number().nullable() });

test("turns columns and rows into typed objects", () => {
  const parsed = schema.parse({ columns: ["store_code", "revenue"], rows: [["S1", 10.5], ["S2", null]] });
  expect(parsed).toEqual([
    { store_code: "S1", revenue: 10.5 },
    { store_code: "S2", revenue: null },
  ]);
});

test("extra columns are ignored and column order does not matter", () => {
  const parsed = schema.parse({ columns: ["x", "revenue", "store_code"], rows: [[1, 2, "S1"]] });
  expect(parsed).toEqual([{ store_code: "S1", revenue: 2 }]);
});

test("a missing column fails with the column name", () => {
  const result = schema.safeParse({ columns: ["store_code"], rows: [["S1"]] });
  expect(result.success).toBe(false);
  expect(JSON.stringify(result.error?.issues)).toContain("revenue");
});

test("a row of the wrong length fails", () => {
  expect(schema.safeParse({ columns: ["store_code", "revenue"], rows: [["S1"]] }).success).toBe(false);
});

import { DataError, loadJson } from "./load";

describe("loadJson", () => {
  afterEach(() => vi.unstubAllGlobals());

  test("returns parsed data", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ columns: ["store_code", "revenue"], rows: [["S1", 1]] }))));
    await expect(loadJson("x.json", schema)).resolves.toEqual([{ store_code: "S1", revenue: 1 }]);
  });

  test("names the file on HTTP failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    await expect(loadJson("risk.json", schema)).rejects.toMatchObject({ name: "DataError", file: "risk.json" });
  });

  test("names the file when the data does not match", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ columns: [], rows: [] }))));
    const error = await loadJson("stores.json", schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DataError);
    expect((error as DataError).message).toContain("stores.json");
  });

  test("names the file when the body is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<!doctype html><html></html>", { status: 200 })));
    const error = await loadJson("overview.json", schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DataError);
    expect((error as DataError).file).toBe("overview.json");
    expect((error as DataError).message).toContain("overview.json");
  });

  test("names the file when fetch itself fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const error = await loadJson("manifest.json", schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DataError);
    expect((error as DataError).file).toBe("manifest.json");
    expect((error as DataError).message).toContain("manifest.json");
  });
});
