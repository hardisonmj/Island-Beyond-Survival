// Item icons: an original SVG set drawn for ISLAND (no third-party art, see ASSET_INVENTORY.md).
// Style (docs/ART_DIRECTION.md): flat, earthy colours that match the in-game materials, one soft
// highlight from the top left, a warm dark outline, readable at 24 px on a phone.

import type { ItemId } from '../config/Items';

const O = '#2b2118'; // outline
const W = 'stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"';

// Every icon sits on a sand-coloured disc so it reads on the dark glass panels.
const svg = (body: string) =>
  `<svg viewBox="0 0 48 48" width="1em" height="1em" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
  `<circle cx="24" cy="24" r="23" fill="#eadcbc"/><circle cx="24" cy="24" r="22.2" fill="none" stroke="#b79d6c" stroke-width="1.6"/>` +
  `<g transform="translate(24 24) scale(0.86) translate(-24 -24)">${body}</g></svg>`;

const ICONS: Record<ItemId, string> = {
  // Driftwood: a pale, weathered branch with a small fork and grain lines.
  stick: svg(`
    <path d="M10 37 L37 11" stroke="${O}" stroke-width="10" stroke-linecap="round"/>
    <path d="M10 37 L37 11" stroke="#b89d78" stroke-width="7" stroke-linecap="round"/>
    <path d="M27 21 L34 25" stroke="${O}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M27 21 L34 25" stroke="#b89d78" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M12 33 L33 12" stroke="#dcc8a6" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M16 35 L22 29 M25 26 L30 21" stroke="#8a6f4e" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="37" cy="11" r="2.2" fill="#8a6f4e"/>`),

  // Beach stone: a rounded grey pebble with a soft highlight and a contact shadow.
  stone: svg(`
    <ellipse cx="24" cy="38" rx="15" ry="3" fill="#000" opacity="0.18"/>
    <path d="M8 29 C8 18 18 12 27 13 C36 14 41 21 40 28 C39 35 31 37 23 37 C15 37 8 35 8 29 Z" fill="#8a847b" stroke="${O}" ${W}/>
    <path d="M14 24 C16 19 21 17 26 17" fill="none" stroke="#b2aca2" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M30 31 C33 30 35 28 36 26" fill="none" stroke="#6d675f" stroke-width="1.4" stroke-linecap="round"/>`),

  // Palm frond: a curved midrib with leaflets, the yellow-green of a freshly fallen leaf.
  frond: svg(`
    <g fill="#8fa24a" stroke="${O}" stroke-width="1.5" stroke-linejoin="round">
      <path d="M13 35 L4 31 L6 36 L12 37 Z"/><path d="M13 35 L14 45 L18 42 L17 36 Z"/>
      <path d="M19 28 L8 22 L9 28 L17 31 Z"/><path d="M19 28 L22 40 L26 36 L23 30 Z"/>
      <path d="M25 22 L15 13 L15 20 L23 25 Z"/><path d="M25 22 L30 34 L33 29 L28 24 Z"/>
      <path d="M31 16 L24 6 L23 12 L29 18 Z"/><path d="M31 16 L38 26 L40 21 L34 17 Z"/>
      <path d="M36 12 L33 4 L31 8 L35 13 Z"/><path d="M36 12 L44 17 L44 13 L38 11 Z"/>
    </g>
    <path d="M8 41 C16 31 26 19 41 8" fill="none" stroke="${O}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M8 41 C16 31 26 19 41 8" fill="none" stroke="#c9d47a" stroke-width="1.4" stroke-linecap="round"/>`),

  // Coconut: a fibrous brown husk with the three eyes.
  coconut: svg(`
    <ellipse cx="24" cy="40" rx="13" ry="2.6" fill="#000" opacity="0.18"/>
    <path d="M24 8 C34 8 40 17 40 26 C40 34 33 39 24 39 C15 39 8 34 8 26 C8 17 14 8 24 8 Z" fill="#6b5a2c" stroke="${O}" ${W}/>
    <path d="M15 15 C17 12 20 11 23 11" fill="none" stroke="#9a8650" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M14 22 C14 28 16 32 19 35 M33 18 C35 23 35 29 32 34" fill="none" stroke="#4f4220" stroke-width="1.3" stroke-linecap="round"/>
    <circle cx="20" cy="22" r="2" fill="${O}"/><circle cx="28" cy="22" r="2" fill="${O}"/><circle cx="24" cy="28" r="2" fill="${O}"/>`),

  // Vine fiber: a loose green coil with a trailing end.
  fiber: svg(`
    <g fill="none" stroke-linecap="round">
      <ellipse cx="24" cy="26" rx="14" ry="9" stroke="${O}" stroke-width="5"/>
      <ellipse cx="24" cy="26" rx="14" ry="9" stroke="#4d6b2a" stroke-width="3"/>
      <ellipse cx="24" cy="25" rx="9" ry="5.5" stroke="${O}" stroke-width="5"/>
      <ellipse cx="24" cy="25" rx="9" ry="5.5" stroke="#6b8f3a" stroke-width="3"/>
      <path d="M38 27 C42 32 40 38 34 40" stroke="${O}" stroke-width="5"/>
      <path d="M38 27 C42 32 40 38 34 40" stroke="#4d6b2a" stroke-width="3"/>
    </g>
    <path d="M14 22 C17 19 21 18 25 18" fill="none" stroke="#9cbf5e" stroke-width="1.2" stroke-linecap="round"/>`),

  // Cordage: a tan rope coil with twist marks.
  rope: svg(`
    <ellipse cx="24" cy="40" rx="15" ry="2.6" fill="#000" opacity="0.18"/>
    <g fill="none" stroke-linecap="round">
      <circle cx="24" cy="25" r="13" stroke="${O}" stroke-width="6.5"/>
      <circle cx="24" cy="25" r="13" stroke="#c9a86a" stroke-width="4.5"/>
      <circle cx="24" cy="25" r="6.5" stroke="${O}" stroke-width="6.5"/>
      <circle cx="24" cy="25" r="6.5" stroke="#b8955a" stroke-width="4.5"/>
    </g>
    <g stroke="#8a6c3a" stroke-width="1.2" stroke-linecap="round">
      <path d="M22 11 L25 13 M30 13 L32 16 M36 19 L37 22 M37 28 L36 31 M33 35 L30 37 M24 39 L21 38 M15 35 L13 33 M11 27 L11 24 M13 18 L15 16"/>
      <path d="M22 18 L24 20 M29 22 L30 24 M28 30 L26 31 M20 29 L19 27"/>
    </g>`),

  // Lean-to: a thatched sloping roof on two posts.
  leanto_kit: svg(`
    <ellipse cx="24" cy="41" rx="18" ry="2.4" fill="#000" opacity="0.18"/>
    <path d="M10 40 L12 18 M38 40 L36 18" stroke="${O}" stroke-width="4" stroke-linecap="round"/>
    <path d="M10 40 L12 18 M38 40 L36 18" stroke="#8a6f4e" stroke-width="2" stroke-linecap="round"/>
    <path d="M6 22 L42 14 L44 26 L8 36 Z" fill="#b59a5a" stroke="${O}" ${W}/>
    <path d="M10 25 L42 18 M11 30 L43 22" stroke="#8c7440" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M8 22 L40 15" stroke="#d8c184" stroke-width="1.4" stroke-linecap="round"/>`),

  // Campfire: a ring of stones, crossed logs and a two-tone flame.
  campfire_kit: svg(`
    <path d="M12 37 L34 31 M14 31 L36 37" stroke="${O}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M12 37 L34 31 M14 31 L36 37" stroke="#8a6f4e" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M24 8 C30 15 33 20 31 26 C30 30 27 32 24 32 C20 32 17 30 17 26 C17 21 21 19 22 14 C24 17 25 19 24 22 C27 19 27 13 24 8 Z" fill="#e8743b" stroke="${O}" ${W}/>
    <path d="M24 18 C27 22 28 25 27 28 C26 30 25 30 24 30 C22 30 21 29 21 27 C21 24 23 23 24 18 Z" fill="#f6c453"/>
    <g fill="#8a847b" stroke="${O}" stroke-width="1.4">
      <ellipse cx="8" cy="39" rx="4" ry="3"/><ellipse cx="16" cy="41" rx="4" ry="3"/><ellipse cx="24" cy="42" rx="4" ry="3"/>
      <ellipse cx="32" cy="41" rx="4" ry="3"/><ellipse cx="40" cy="39" rx="4" ry="3"/>
    </g>`),
};

/** Inline SVG markup for an item, sized by the surrounding font-size. */
export function itemIcon(id: ItemId): string {
  return ICONS[id] ?? '';
}
