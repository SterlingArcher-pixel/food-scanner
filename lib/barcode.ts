/* The arithmetic of barcodes. The last digit is worked out from the others, so a mistyped digit can be caught. */

/** True when the last digit agrees with the rest. The same sum covers 8, 12, 13 and 14 digit codes. */
export function checkDigitOk(code: string): boolean {
  let sum = 0;
  for (let i = code.length - 1, odd = true; i >= 0; i--, odd = !odd) sum += Number(code[i]) * (odd ? 1 : 3);
  return sum % 10 === 0;
}

/**
 * The full 12 digits behind a short UPC, the kind printed on cans and gum, or null when the code isn't one.
 * A code that is a valid EAN-8 is left alone: it is a different product's number, not a shortened one.
 */
export function expandShortUpc(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code) || checkDigitOk(code)) return null;
  const [system, a, b, c, d, e, how, check] = code;
  const middle =
    how <= "2" ? a + b + how + "0000" + c + d + e
    : how === "3" ? a + b + c + "00000" + d + e
    : how === "4" ? a + b + c + d + "00000" + e
    : a + b + c + d + e + "0000" + how;
  const full = system + middle + check;
  return checkDigitOk(full) ? full : null;
}

/** False for digits no product can carry: a wrong check digit, or one digit repeated all the way. */
export function couldBeProduct(code: string): boolean {
  if (/^(\d)\1+$/.test(code)) return false;
  return checkDigitOk(code) || expandShortUpc(code) !== null;
}
