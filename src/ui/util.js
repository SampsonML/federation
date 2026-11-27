const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape text for use in HTML or SVG markup. Player names are user input. */
export const esc = text => String(text).replace(/[&<>"']/g, c => ENTITIES[c]);

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
