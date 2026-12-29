/*
 * Opens one web page on the server, for a recipe link someone pasted. Only the server uses this file.
 *
 * A server that opens any address it is given can be pointed at things only it can reach. So the address must be an
 * ordinary public one, and the check is made on the network address actually being connected to, at every redirect.
 */
import { lookup } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { USER_AGENT } from "@/lib/fetching";

/** How long the whole visit may take, redirects included. */
export const PAGE_LIMIT_MS = 12_000;
/** The most of a page that is read, unpacked. The largest of 1,168 real recipe pages was 4.4 million. */
const PAGE_CHARS = 6_000_000;
const REDIRECTS = 5;

export type PageProblem = "bad_link" | "refused" | "not_found" | "not_page" | "unreachable";
export class PageError extends Error {
  constructor(
    readonly why: PageProblem,
    /** The site's status code, for the log. 0 when there was none. */
    readonly status = 0,
  ) {
    super(why);
  }
}

/** Ranges that aren't the public internet: this machine, private and shared networks, documentation, multicast. */
const CLOSED = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as const) CLOSED.addSubnet(net, bits, "ipv4");
/** Inside the public IPv6 range, but tunnels to an IPv4 address or set aside. */
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) CLOSED.addSubnet(net, bits, "ipv6");
const OPEN6 = new BlockList();
OPEN6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(address: string): boolean {
  const kind = isIP(address);
  if (kind === 4) return !CLOSED.check(address, "ipv4");
  if (kind === 6) return OPEN6.check(address, "ipv6") && !CLOSED.check(address, "ipv6");
  return false;
}

const PRIVATE_NAME = /(?:^|\.)(?:localhost|localdomain|local|internal|intranet|lan|home|corp|private|home\.arpa|arpa|onion|test|invalid)\.?$/i;

/** An address a recipe could be at, always over https, or null. The part after # stays on the phone, so it is dropped. */
function publicLink(raw: string, base?: URL): URL | null {
  let u: URL;
  try {
    u = new URL(raw, base);
  } catch {
    return null;
  }
  if (u.protocol === "http:") {
    if (u.port) return null;
    u.protocol = "https:";
  }
  const host = u.hostname;
  if (u.protocol !== "https:" || u.port || u.username || u.password) return null;
  if (!host.includes(".") || host.startsWith("[") || isIP(host) || PRIVATE_NAME.test(host)) return null;
  u.hash = "";
  return u;
}

/** The link in what someone pasted. Phones often share a sentence with the link in it, or leave off the https. */
export function recipeLink(raw: string): URL | null {
  const text = String(raw || "").trim().slice(0, 2000);
  const inText = text.match(/https?:\/\/[^\s<>"']+/i);
  if (inText) return publicLink(inText[0].replace(/[.,;:!?)\]]+$/, ""));
  return /^(?:[a-z0-9-]+\.)+[a-z]{2,24}(?:[/?]\S*)?$/i.test(text) ? publicLink("https://" + text) : null;
}

export interface Fetched {
  status: number;
  type: string;
  /** Where a redirect points. */
  location: string;
  body: string;
  /** True when the page was longer than is read. */
  partial?: boolean;
}

/** One request, with no redirects followed. `trust` decides which network addresses may be connected to. */
export function getPage(url: URL, opts: { limitMs: number; trust?: (address: string) => boolean }): Promise<Fetched> {
  const trust = opts.trust ?? isPublicAddress;
  const closed = () => new Error("private address");
  return new Promise((resolve, reject) => {
    if (isIP(url.hostname) && !trust(url.hostname)) return reject(closed());
    const send = url.protocol === "http:" ? httpRequest : httpsRequest;
    const req = send(
      url,
      {
        agent: false,
        headers: { Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1", "Accept-Encoding": "gzip, br", "Accept-Language": "en", "User-Agent": USER_AGENT },
        // The name is looked up here, and only the addresses that pass are handed on to connect to.
        lookup: (host, options, done) =>
          lookup(host, { ...options, all: true }, (err, found) => {
            if (err) return done(err, "", 0);
            if (!found.length || !found.every((a) => trust(a.address))) return done(closed(), "", 0);
            if (options.all) (done as unknown as (e: null, a: typeof found) => void)(null, found);
            else done(null, found[0].address, found[0].family);
          }),
      },
      (res) => {
        arrived = res;
        const type = String(res.headers["content-type"] || "");
        const head = { status: res.statusCode || 0, type, location: String(res.headers.location || "") };
        const packed = String(res.headers["content-encoding"] || "").toLowerCase();
        // Only a page that was found is worth reading.
        if (head.status !== 200 || !isPage(type)) {
          finish(() => resolve({ ...head, body: "" }));
          return res.destroy();
        }
        const unpack = packed === "br" ? createBrotliDecompress() : packed === "gzip" ? createGunzip() : packed === "deflate" ? createInflate() : null;
        const body = unpack ? res.pipe(unpack) : res;
        const parts: Buffer[] = [];
        let size = 0;
        const done = (partial: boolean) => finish(() => resolve({ ...head, body: text(Buffer.concat(parts), type).slice(0, PAGE_CHARS), ...(partial ? { partial } : {}) }));
        body.on("data", (chunk: Buffer) => {
          const room = PAGE_CHARS - size;
          parts.push(chunk.length > room ? chunk.subarray(0, room) : chunk);
          size += chunk.length;
          if (size >= PAGE_CHARS) {
            done(true);
            res.destroy();
            unpack?.destroy();
          }
        });
        body.on("end", () => done(false));
        body.on("error", fail);
        res.on("error", fail);
      },
    );
    const timer = setTimeout(() => req.destroy(new Error("too slow")), opts.limitMs);
    let over = false;
    let arrived: IncomingMessage | undefined;
    const finish = (then: () => void) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      then();
    };
    const fail = (e: Error) => finish(() => reject(e));
    req.on("error", fail);
    // A page that arrived whole may still be unpacking when the connection closes.
    req.on("close", () => {
      if (!arrived?.complete) fail(new Error("closed early"));
    });
    req.end();
  });
}

const isPage = (type: string) => !type || /html|xml/i.test(type);

/** The page's text, in the alphabet it says it is in. */
function text(bytes: Buffer, type: string): string {
  const said = type.match(/charset\s*=\s*["']?([\w-]+)/i) || bytes.subarray(0, 4096).toString("latin1").match(/<meta[^>]{0,200}charset\s*=\s*["']?([\w-]+)/i);
  try {
    return new TextDecoder(said ? said[1] : "utf-8").decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** Open a link and follow it to its page. Throws a PageError that says what went wrong. A site that says no isn't asked again. */
export async function openPage(link: URL, opts: { get?: (u: URL, left: number) => Promise<Fetched>; limitMs?: number } = {}): Promise<{ url: string; body: string; partial: boolean }> {
  const get = opts.get ?? ((u: URL, left: number) => getPage(u, { limitMs: left }));
  const until = Date.now() + (opts.limitMs ?? PAGE_LIMIT_MS);
  let at = link;
  for (let hop = 0; hop <= REDIRECTS; hop++) {
    const left = until - Date.now();
    if (left <= 0) break;
    let page: Fetched;
    try {
      page = await get(at, left);
    } catch {
      throw new PageError("unreachable");
    }
    const { status } = page;
    if (status >= 300 && status < 400 && page.location) {
      const next = publicLink(page.location, at);
      if (!next) throw new PageError("bad_link", status);
      at = next;
      continue;
    }
    if (status === 200) {
      if (!isPage(page.type)) throw new PageError("not_page", status);
      return { url: at.href, body: page.body, partial: Boolean(page.partial) };
    }
    throw new PageError(status === 404 || status === 410 ? "not_found" : status >= 400 && status < 500 ? "refused" : "unreachable", status);
  }
  throw new PageError("unreachable");
}
