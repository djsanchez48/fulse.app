/**
 * Colombian addresses are numbers, and dictation writes words.
 *
 * David said "sesenta y cuatro con cuarta" and the list showed exactly that,
 * which is useless for finding a place: here it is written "64 con 4". The
 * model is also told to do this, and this is the net underneath — it is free,
 * it is deterministic, and it does nothing when the model already got it right.
 */

const UNITS: Record<string, number> = {
  cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4,
  cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
};

const TEENS: Record<string, number> = {
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiun: 21, veintiuna: 21, veintidos: 22,
  veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26,
  veintisiete: 27, veintiocho: 28, veintinueve: 29,
};

const TENS: Record<string, number> = {
  treinta: 30, cuarenta: 40, cincuenta: 50,
  sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
};

const HUNDREDS: Record<string, number> = {
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400,
  quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800,
  novecientos: 900,
};

/** "con la cuarta" is carrera 4; ordinals are how streets get said out loud. */
const ORDINALS: Record<string, number> = {
  primero: 1, primera: 1, segundo: 2, segunda: 2, tercero: 3, tercera: 3,
  cuarto: 4, cuarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6,
  septimo: 7, septima: 7, octavo: 8, octava: 8, noveno: 9, novena: 9,
  decimo: 10, decima: 10,
};

/** Accents are optional when people type, and absent when they dictate badly. */
function plain(word: string): string {
  return word.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

interface Phrase {
  value: number;
  words: number;
}

/**
 * Read one number out of the words starting at `at`, or null if there is none.
 *
 * Handles "ciento cuarenta y dos" as one number, and stops as soon as the
 * number is complete so that "cuatro con cuarta" stays two numbers.
 */
function readNumber(words: string[], at: number): Phrase | null {
  let value = 0;
  let used = 0;
  let word = words[at];

  if (word in HUNDREDS) {
    value += HUNDREDS[word];
    used++;
    word = words[at + used];
    if (word === undefined) return { value, words: used };
  }

  if (word in TENS) {
    value += TENS[word];
    used++;
    // "sesenta y cuatro", but not "sesenta y pico".
    if (words[at + used] === "y" && words[at + used + 1] in UNITS) {
      value += UNITS[words[at + used + 1]];
      used += 2;
    }
    return { value, words: used };
  }

  if (word in TEENS) return { value: value + TEENS[word], words: used + 1 };
  if (word in UNITS) return { value: value + UNITS[word], words: used + 1 };
  if (word in ORDINALS) return { value: value + ORDINALS[word], words: used + 1 };

  return used > 0 ? { value, words: used } : null;
}

/**
 * Whether this word may start a number at all.
 *
 * Note what is missing from the tables above: "un" and "una" are not numbers
 * here. In an address they are almost always an article — "a una cuadra del
 * parque" — and turning that into "a 1 cuadra" is worse than leaving it.
 * "primero de mayo" is excluded here for the same kind of reason: that is the
 * name of the street, not its number.
 */
function canStart(words: string[], at: number): boolean {
  const word = words[at];
  if (word in ORDINALS && words[at + 1] === "de") return false;
  return word in UNITS || word in TEENS || word in TENS || word in HUNDREDS || word in ORDINALS;
}

/**
 * The same text with its spoken numbers written as digits.
 *
 * Everything that is not a number is left exactly as it was, spacing and
 * punctuation included.
 */
export function addressToDigits(text: string | null | undefined): string | null {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (trimmed === "") return null;

  // Words and the gaps between them, kept apart so the gaps survive untouched.
  const pieces = trimmed.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu) ?? [];
  const isWord = pieces.map((p) => /[\p{L}\p{N}]/u.test(p));
  const wordIndexes = pieces.map((_, i) => i).filter((i) => isWord[i]);
  const words = wordIndexes.map((i) => plain(pieces[i]));

  const out: string[] = [];
  let piece = 0;
  let word = 0;

  while (piece < pieces.length) {
    if (!isWord[piece]) {
      out.push(pieces[piece]);
      piece++;
      continue;
    }

    const found = canStart(words, word) ? readNumber(words, word) : null;
    if (!found) {
      out.push(pieces[piece]);
      piece++;
      word++;
      continue;
    }

    out.push(String(found.value));
    // Skip the words this number ate, and the gaps between them.
    const lastPiece = wordIndexes[word + found.words - 1];
    piece = lastPiece + 1;
    word += found.words;
  }

  return out.join("").replace(/\s+/g, " ").trim();
}
