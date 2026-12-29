import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, expect, test } from "vitest";
import { isPublicAddress, openPage, PageError, recipeLink, type Fetched } from "@/lib/open-page";

test("a link is found in whatever was pasted, and made into one address", () => {
  const ok = (raw: string) => recipeLink(raw)?.href;
  expect(ok("https://arcticgrub.com/spring-salad/")).toBe("https://arcticgrub.com/spring-salad/");
  expect(ok("  arcticgrub.com/spring-salad  ")).toBe("https://arcticgrub.com/spring-salad");
  expect(ok("http://arcticgrub.com/a?x=1#comments")).toBe("https://arcticgrub.com/a?x=1");
  expect(ok("Check out this recipe! https://www.seriouseats.com/caesar-salad. So good")).toBe("https://www.seriouseats.com/caesar-salad");
  for (const bad of ["", "caesar salad", "2 cups milk", "ftp://a.com/x", "file:///etc/passwd", "javascript:alert(1)", "https://", "1.5 cups"]) expect(recipeLink(bad), bad).toBeNull();
});

test("a link into a private network, or with a login or a port in it, is refused before anything is opened", () => {
  for (const bad of [
    "http://localhost/x", "https://localhost.localdomain/", "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "https://10.0.0.5/", "https://169.254.169.254/latest/meta-data/",
    "https://8.8.8.8/", "https://user:pass@example.com/", "https://example.com:8443/", "https://intranet/", "https://printer.local/", "https://db.internal/", "https://a.home.arpa/", "https://x.onion/",
  ]) expect(recipeLink(bad), bad).toBeNull();
});

test("which addresses count as the public internet", () => {
  for (const a of ["140.82.112.4", "1.1.1.1", "2606:4700:4700::1111", "2a00:1450:4001:81b::200e"]) expect(isPublicAddress(a), a).toBe(true);
  for (const a of [
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.0.0.1", "192.0.2.1", "192.168.1.1", "198.18.0.1", "198.51.100.1", "203.0.113.9", "224.0.0.1", "255.255.255.255",
    "::", "::1", "fe80::1", "fc00::1", "fd12::1", "ff02::1", "::ffff:10.0.0.1", "::ffff:7f00:1", "64:ff9b::7f00:1", "2001:db8::1", "2002:7f00:1::", "2001:0:1::1", "", "nonsense",
  ]) expect(isPublicAddress(a), a).toBe(false);
});

const html = (body: string, extra: Partial<Fetched> = {}): Fetched => ({ status: 200, type: "text/html; charset=utf-8", location: "", body, ...extra });
const why = async (p: Promise<unknown>) => p.then(() => "opened", (e) => (e instanceof PageError ? e.why : String(e)));

test("redirects are followed a few times, and each new address is checked like the first", async () => {
  const seen: string[] = [];
  const hops: Record<string, Fetched> = {
    "https://a.com/": html("", { status: 301, location: "http://www.a.com/r" }),
    "https://www.a.com/r": html("", { status: 302, location: "/recipe" }),
    "https://www.a.com/recipe": html("<p>here</p>"),
    "https://evil.com/": html("", { status: 302, location: "http://169.254.169.254/latest/" }),
    "https://loop.com/": html("", { status: 302, location: "https://loop.com/" }),
  };
  const get = async (u: URL) => (seen.push(u.href), hops[u.href]);
  expect(await openPage(new URL("https://a.com/"), { get })).toMatchObject({ body: "<p>here</p>", url: "https://www.a.com/recipe" });
  expect(await why(openPage(new URL("https://evil.com/"), { get }))).toBe("bad_link");
  expect(seen.some((u) => u.includes("169.254"))).toBe(false);
  expect(await why(openPage(new URL("https://loop.com/"), { get }))).toBe("unreachable");
  expect(seen.filter((u) => u.includes("loop")).length).toBeLessThanOrEqual(6);
});

test("what a site answers is sorted by what the person can do about it, and a refusal is never retried", async () => {
  let asked = 0;
  const says = (f: Fetched) => openPage(new URL("https://a.com/"), { get: async () => (asked++, f) });
  for (const status of [401, 402, 403, 406, 429, 451]) expect(await why(says(html("", { status }))), String(status)).toBe("refused");
  for (const status of [404, 410]) expect(await why(says(html("", { status })))).toBe("not_found");
  for (const status of [500, 503]) expect(await why(says(html("", { status })))).toBe("unreachable");
  expect(asked).toBe(10);
  expect(await why(says(html("%PDF", { type: "application/pdf" })))).toBe("not_page");
  expect(await why(openPage(new URL("https://a.com/"), { get: async () => { throw new Error("socket"); } }))).toBe("unreachable");
});

/* The real reader, against a server on this machine. `trust` stands in for the address check, which would refuse it. */
let base = "";
const server = createServer((req, res) => {
  const send = (body: Buffer | string, headers: Record<string, string> = {}) => res.writeHead(200, { "content-type": "text/html", ...headers }).end(body);
  if (req.url === "/gzip") send(gzipSync("<p>zipped</p>"), { "content-encoding": "gzip" });
  else if (req.url === "/br") send(brotliCompressSync("<p>brotli</p>"), { "content-encoding": "br" });
  else if (req.url === "/latin") send(Buffer.from("<p>Gruy\xe8re</p>", "latin1"), { "content-type": "text/html; charset=iso-8859-1" });
  else if (req.url === "/bomb") send(gzipSync(Buffer.alloc(60_000_000, "a")), { "content-encoding": "gzip" });
  else if (req.url === "/slow") res.writeHead(200, { "content-type": "text/html" }).write("<p>");
  else if (req.url === "/agent") send(String(req.headers["user-agent"]) + "|" + String(req.headers.cookie ?? "no cookie"));
  else send("<p>plain</p>");
});
beforeAll(async () => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.closeAllConnections());

test("the reader unpacks a page, reads its alphabet, says who is asking, and stops at its size and time limits", async () => {
  const { getPage } = await import("@/lib/open-page");
  const read = (path: string, limitMs = 3000) => getPage(new URL(base + path), { limitMs, trust: () => true });
  expect((await read("/gzip")).body).toBe("<p>zipped</p>");
  expect((await read("/br")).body).toBe("<p>brotli</p>");
  expect((await read("/latin")).body).toBe("<p>Gruyère</p>");
  expect((await read("/agent")).body).toMatch(/^food-scanner\/.*\|no cookie$/);
  expect((await read("/bomb")).body.length).toBeLessThanOrEqual(6_000_000);
  await expect(read("/slow", 300)).rejects.toThrow();
});

test("a public name that points into a private network is refused at the moment of connecting", async () => {
  const { getPage } = await import("@/lib/open-page");
  // `localhost` stands in for any name whose address turns out to be private. The check is on the address used, so a name can't pass and then change.
  await expect(getPage(new URL(base.replace("127.0.0.1", "localhost")), { limitMs: 2000 })).rejects.toThrow(/private/);
});
