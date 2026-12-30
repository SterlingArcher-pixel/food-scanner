/* Draws a retail barcode from its number, so the receipt shows the bars that were scanned. */
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const R = L.map((s) => s.replace(/./g, (b) => (b === "0" ? "1" : "0")));
const G = R.map((s) => [...s].reverse().join(""));
/** Which of the first six digits use the G set. The pattern spells the 13th digit. */
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

export interface Bar {
  /** How many units wide. */
  w: number;
  black: boolean;
}

/** The bars and gaps from left to right, or null for a number that isn't an 8, 12 or 13-digit code. */
export function bars(code: string): Bar[] | null {
  if (!/^\d+$/.test(code)) return null;
  const d = code.length === 12 ? "0" + code : code.length === 14 && code[0] === "0" ? code.slice(1) : code;
  let bits: string;
  if (d.length === 13) {
    const p = PARITY[+d[0]];
    bits = "101" + [...d.slice(1, 7)].map((n, i) => (p[i] === "L" ? L : G)[+n]).join("") + "01010" + [...d.slice(7)].map((n) => R[+n]).join("") + "101";
  } else if (d.length === 8) {
    bits = "101" + [...d.slice(0, 4)].map((n) => L[+n]).join("") + "01010" + [...d.slice(4)].map((n) => R[+n]).join("") + "101";
  } else return null;
  return bits.match(/0+|1+/g)!.map((run) => ({ w: run.length, black: run[0] === "1" }));
}
