/* Barcodes printed in a recall notice. About half of FDA's open food recalls print one, spelled in several ways. */
import { checkDigitOk, couldBeProduct, expandShortUpc } from "@/lib/barcode";

const digitsOf = (raw: string) => raw.replace(/[\s-]+/g, "");
const pad = (digits: string) => digits.padStart(14, "0");

/** One form for a barcode however it was scanned or printed: 14 digits, a short UPC spelled out. "" when it isn't a barcode. */
export function codeKey(raw: string | undefined): string {
  const s = digitsOf(String(raw ?? ""));
  if (!/^(?:\d{8}|\d{12,14})$/.test(s) || !couldBeProduct(s)) return "";
  return pad(expandShortUpc(s) ?? s);
}

/** Digits with the spaces and hyphens a notice puts between them: "0 71828 00211 8", "7-27242-00334-6". */
const RUN = /\d(?:[\d\s\u2010-\u2015-]*\d)?/g;
/** Eight digits are as likely to be a date or a lot number, so they count only where the notice calls them a barcode. */
const SHORT = /(?:upc|ean|gtin|bar ?code)[^0-9a-z]{0,6}(\d{8})(?!\d)/gi;

/**
 * Every barcode printed in a text, as `codeKey` gives them. A neighbor such as "12" in "0 71828 00211 8 12 oz" can sit
 * right after one, so each start is tried until the length and the check digit agree. A chance hit does no harm:
 * it would also have to be the very code that was scanned.
 */
export function printedCodes(text: string): string[] {
  const out = new Set<string>();
  for (const [run] of String(text || "").matchAll(RUN)) {
    const parts = run.split(/[^\d]+/).filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      let s = "";
      for (let j = i; j < parts.length && s.length < 14; j++) {
        s += parts[j];
        if (s.length >= 12 && s.length <= 14 && checkDigitOk(s) && couldBeProduct(s)) out.add(pad(s));
      }
    }
  }
  for (const m of String(text || "").matchAll(SHORT)) if (codeKey(m[1])) out.add(codeKey(m[1]));
  return [...out];
}
