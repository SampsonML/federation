// Hand-drawn SVG icons. Resource icons are drawn in a 24 x 24 box.

const INK = '#2a2118';

export const ICON = {
  timber: `<g stroke="${INK}" stroke-width="1" stroke-linejoin="round">
    <rect x="2.5" y="12.5" width="17" height="7" rx="3.5" fill="#9a6a3c"/>
    <ellipse cx="18.5" cy="16" rx="3" ry="3.5" fill="#d9b382"/>
    <rect x="4.5" y="5.5" width="17" height="7" rx="3.5" fill="#b07a45"/>
    <ellipse cx="20" cy="9" rx="3" ry="3.5" fill="#e6c595"/></g>`,
  wool: `<g stroke="${INK}" stroke-width="1" stroke-linejoin="round" stroke-linecap="round">
    <path d="M8.5 17v4.5M14.5 17v4.5" fill="none" stroke-width="1.7"/>
    <path d="M5 13.5a3.6 3.6 0 0 1 1.8-6A4.2 4.2 0 0 1 14.2 6a3.7 3.7 0 0 1 4.3 4.6A3.5 3.5 0 0 1 17 17.5H8a3.7 3.7 0 0 1-3-4z" fill="#f7f3e8"/>
    <ellipse cx="19.3" cy="9.6" rx="2.5" ry="3" fill="#3b2f26"/></g>`,
  wheat: `<g stroke="${INK}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 22.5V8" fill="none" stroke="#7a5a12" stroke-width="1.7"/>
    <ellipse cx="12" cy="4.6" rx="2.1" ry="3.1" fill="#f2c94c"/>
    <ellipse cx="8.3" cy="9" rx="2.1" ry="3.1" transform="rotate(-38 8.3 9)" fill="#f2c94c"/>
    <ellipse cx="15.7" cy="9" rx="2.1" ry="3.1" transform="rotate(38 15.7 9)" fill="#f2c94c"/>
    <ellipse cx="8.3" cy="14.4" rx="2.1" ry="3.1" transform="rotate(-38 8.3 14.4)" fill="#f2c94c"/>
    <ellipse cx="15.7" cy="14.4" rx="2.1" ry="3.1" transform="rotate(38 15.7 14.4)" fill="#f2c94c"/></g>`,
  ore: `<g stroke="${INK}" stroke-width="1" stroke-linejoin="round">
    <path d="M2.5 17.5l3-8.5 6.5-4 7 3 2.5 8-5 4.5H7z" fill="#7b6f84"/>
    <path d="M12 5l-1.2 8.2L5.5 9z" fill="#b9aec2"/>
    <path d="M10.8 13.2l-3.6 7M10.8 13.2l5.8 7.2M10.8 13.2L19 8" fill="none" stroke-width=".8" opacity=".55"/></g>`,
  gold: `<g stroke="${INK}" stroke-width="1" stroke-linejoin="round">
    <path d="M3.5 15.5l2-6.5 5.5-3 6.5 1 3 5-2 6.5-6.5 2-6-2z" fill="#f4c430"/>
    <path d="M11 6l-1.2 6.2-4.3-3z" fill="#ffe98a"/>
    <path d="M9.8 12.2l8 1.4" fill="none" stroke-width=".8" opacity=".5"/></g>`,
  desert: `<g fill="none" stroke="#8a3520" stroke-width="1.5" stroke-linecap="round">
    <path d="M1.5 15q5.5-6 10.5 0t10.5 0"/>
    <path d="M4.5 20q4-4 7.5 0t7.5 0" opacity=".7"/>
    <circle cx="17.5" cy="6.5" r="3.2" fill="#f6c453" stroke-width="1"/></g>`,
  uluru: `<g stroke="${INK}" stroke-width=".7" stroke-linejoin="round">
    <path d="M1.5 18.5c.8-6 3.8-8.3 7-8.8 3-.5 6.4-.5 9.4.1 3 .8 4.3 4.2 4.6 8.7z" fill="#a23d25"/>
    <path d="M5.5 12v6.3M9.5 10.3v8M14 10.2v8.1M18.3 11.6v6.7" fill="none" stroke="#6f2515" stroke-width=".6"/></g>`,
};

export const resIcon = (name, size = 20) =>
  `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;

/** Pieces are drawn around the origin, in board pixels (a hex is 100 from centre to corner). */
export const stationGlyph = () =>
  `<path class="body" d="M-15 14V-3L0-17 15-3V14Z"/><path class="trim" d="M-4 14V4h8v10"/>`;

export const cityGlyph = () =>
  `<path class="body" d="M-23 16V-5H-8V-19L0-29 8-19V-5H23V16Z"/>
   <path class="trim" d="M-16 4h5M-16 10h5M11 4h5M11 10h5M-3-13h6M-3-5h6M-3 16V7h6v9"/>`;

export const emuGlyph = () =>
  `<g class="emu">
    <path d="M-6 8L-8 23M4 8L7 23M-8 23h-5M7 23h5" fill="none" stroke="#33261a" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M-14-3q-8 2-9 9 6-1 11-4z" fill="#57442f" stroke="${INK}" stroke-width="1"/>
    <ellipse cx="-2" cy="0" rx="14" ry="10" fill="#6d5640" stroke="${INK}" stroke-width="1.5"/>
    <path d="M-10-2q6-5 14-3M-11 3q7-4 16-2" fill="none" stroke="#4a3927" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M8-5C12-12 11-18 12-22" fill="none" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M8-5C12-12 11-18 12-22" fill="none" stroke="#8fa7b8" stroke-width="4" stroke-linecap="round"/>
    <circle cx="13" cy="-24" r="4.3" fill="#4a3a2c" stroke="${INK}" stroke-width="1.2"/>
    <path d="M16.5-25.8L23.5-23.5 16.5-22z" fill="${INK}"/>
    <circle cx="14.2" cy="-25" r="1.1" fill="#f6c453"/>
  </g>`;

const DIE_PIPS = {
  1: [[12, 12]],
  2: [[7, 7], [17, 17]],
  3: [[7, 7], [12, 12], [17, 17]],
  4: [[7, 7], [17, 7], [7, 17], [17, 17]],
  5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
  6: [[7, 6.5], [17, 6.5], [7, 12], [17, 12], [7, 17.5], [17, 17.5]],
};

export const dieSvg = n =>
  `<svg class="die" width="38" height="38" viewBox="0 0 24 24" role="img" aria-label="${n}">
    <rect x="1.5" y="1.5" width="21" height="21" rx="5"/>
    ${DIE_PIPS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2"/>`).join('')}
  </svg>`;
