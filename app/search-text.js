// Les noms affichés et enregistrés conservent leurs accents.
export function searchText(value) {
  return String(value || '').normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
export function searchVariants(value) {
  return [...new Set([String(value || '').normalize('NFC').trim(), searchText(value)])].filter(Boolean);
}
