/**
 * FNV-1a. Lets the catalog recognise another lab's answer without listing the answers. It hides
 * nothing from a determined reader: answers are checked in the browser.
 */
export function answerHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
