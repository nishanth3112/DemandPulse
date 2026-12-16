import { csvFileName, toCsv } from "./csv";

test("toCsv quotes commas, quotes and line breaks, and leaves blanks for missing values", () => {
  const csv = toCsv(
    [{ key: "a", label: "Name" }, { key: "b", label: "Value" }],
    [{ a: 'Store "1", East', b: 1.5 }, { a: null, b: "n/a" }, { a: "two\nlines", b: undefined }],
  );
  expect(csv).toBe('Name,Value\r\n"Store ""1"", East",1.5\r\n,n/a\r\n"two\nlines",\r\n');
});

test("file names carry the page, the view and the filters, but not the drawer or story", () => {
  expect(csvFileName("/", "Weekly revenue", "")).toBe("demandpulse_overview_weekly-revenue.csv");
  expect(csvFileName("/risk", "Stores most at risk", "?target=flat_yoy&store=STORE00001&origin=17&story=5")).toBe(
    "demandpulse_risk_stores-most-at-risk_origin-17_target-flat-yoy.csv",
  );
  expect(csvFileName("/compare", "Side by side", "?stores=STORE00001,STORE00002")).toBe(
    "demandpulse_compare_side-by-side_stores-store00001-store00002.csv",
  );
});
