import { expect, test } from "vitest";
import type { DsldProduct } from "@/lib/dsld";
import type { FdcProduct } from "@/lib/fdc";
import type { ProductInfo } from "@/lib/product";
import { findProduct } from "@/lib/product-sources";

const code = "708118010804";
const found: ProductInfo = { status: "found", code, name: "Crackers", brand: "Acme", ingredients: "Flour, salt", url: "off" };
const noList: ProductInfo = { status: "no_ingredients", code, name: "SJW caps", brand: "", ingredients: "", url: "off" };
const missing: ProductInfo = { status: "not_found", code, name: "", brand: "", ingredients: "", url: "off" };
const usda: FdcProduct = { name: "CRACKERS", brand: "ACME", ingredients: "FLOUR, SALT.", listed: "2023-09-14", url: "usda" };
const nih: DsldProduct = { name: "St. John's Wort", brand: "Vitanica", ingredients: "St. John's wort flower extract.", listed: "2014-06-25", offMarket: false, url: "nih" };
const boom = async () => {
  throw new Error("unreachable: down");
};

/** Stand-ins for the three services, recording which were asked. */
function sources(off: () => Promise<ProductInfo>, fdc: (() => Promise<FdcProduct | null>) | undefined, dsld: () => Promise<DsldProduct | null>) {
  const asked: string[] = [];
  const wrap = <T,>(name: string, f: () => Promise<T>) => () => (asked.push(name), f());
  return { asked, deps: { off: wrap("off", off), fdc: fdc && wrap("usda", fdc), dsld: wrap("nih", dsld), log: () => {} } };
}

test("an ingredient list from Open Food Facts ends the search", async () => {
  const s = sources(async () => found, async () => usda, async () => nih);
  expect(await findProduct(code, s.deps)).toEqual({ status: 200, body: found });
  expect(s.asked).toEqual(["off"]);
});

test("USDA is asked second, and NIH is not asked when USDA has the list", async () => {
  const s = sources(async () => noList, async () => usda, async () => nih);
  const r = await findProduct(code, s.deps);
  expect(r.body).toMatchObject({ status: "found", source: "usda", name: "SJW caps", usda: "found" });
  expect(s.asked).toEqual(["off", "usda"]);
});

test("NIH's supplement labels are asked third, when neither of the others has a list", async () => {
  const s = sources(async () => missing, async () => null, async () => nih);
  const r = await findProduct(code, s.deps);
  expect(r).toEqual({ status: 200, body: { status: "found", code, name: "St. John's Wort", brand: "Vitanica", ingredients: nih.ingredients, url: "nih", source: "dsld", listed: "2014-06-25", usda: "none", nih: "found" } });
  expect(s.asked).toEqual(["off", "usda", "nih"]);
});

test("with no USDA key on the server, NIH is still asked and the phone is told USDA wasn't", async () => {
  const s = sources(async () => noList, undefined, async () => null);
  const r = await findProduct(code, s.deps);
  expect(r).toEqual({ status: 200, body: { ...noList, usda: "not_asked", nih: "none" } });
  expect(s.asked).toEqual(["off", "nih"]);
});

test("an NIH outage is reported as an outage and the rest of the answer stands", async () => {
  const s = sources(async () => noList, async () => null, boom);
  expect((await findProduct(code, s.deps)).body).toEqual({ ...noList, usda: "none", nih: "error" });
});

test("when Open Food Facts is down, the other two can still answer", async () => {
  const s = sources(boom, boom, async () => nih);
  const r = await findProduct(code, s.deps);
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ status: "found", source: "dsld", usda: "error", nih: "found" });
});

test("when nothing answers at all, that is an outage, not a missing product", async () => {
  const s = sources(boom, boom, boom);
  expect(await findProduct(code, s.deps)).toEqual({ status: 502, body: { error: "unreachable", usda: "error", nih: "error" } });
  const noKey = sources(boom, undefined, async () => null);
  expect(await findProduct(code, noKey.deps)).toEqual({ status: 502, body: { error: "unreachable", usda: "not_asked", nih: "none" } });
});
