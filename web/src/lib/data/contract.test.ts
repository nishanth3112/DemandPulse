/// <reference types="node" />
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { manifestSchema, PAGE_FILES, storeFileSchema } from "./schemas";

// CI runs `demandpulse web export` right before this test; locally, run it first (see README).
const dir = process.env.WEB_DATA_DIR ?? path.resolve(import.meta.dirname, "../../../public/data");
const read = (file: string): unknown => JSON.parse(readFileSync(path.join(dir, file), "utf8"));

beforeAll(() => {
  if (!existsSync(path.join(dir, "manifest.json"))) {
    throw new Error(
      `No exported data in ${dir}. Run: uv run demandpulse web export --snapshot <snapshot> --out web/public/data`,
    );
  }
});

test("manifest matches the schema", () => {
  manifestSchema.parse(read("manifest.json"));
});

test.each(Object.entries(PAGE_FILES))("%s matches its schema", (_name, { file, schema }) => {
  schema.parse(read(file));
});

test("every store file listed in the manifest exists and matches the schema", () => {
  const manifest = manifestSchema.parse(read("manifest.json"));
  const files = readdirSync(path.join(dir, "stores"));
  expect(files).toHaveLength(manifest.store_files);
  for (const { store_code } of manifest.stores) {
    storeFileSchema.parse(read(`stores/${store_code}.json`));
  }
});
