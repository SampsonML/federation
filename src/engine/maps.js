// Hex maps of Australia.
//
// Each row is a line of two-letter cells; odd rows sit half a hex to the right.
//   ..  sea
//   first letter  = terrain: F forest, P pasture, W wheatfields, O ranges (ore),
//                            G goldfields, D desert, U Uluru
//   second letter = state:   w WA, n NT, s SA, q QLD, x NSW, v VIC, t TAS
//
// The land masks were drafted by tools/rasterize.js from a simplified coastline and
// then tuned by hand. Tasmania is pushed one row south so Bass Strait is a real gap,
// crossed by a single ferry lane.

export const TERRAIN_CODES = { F: 'forest', P: 'pasture', W: 'wheat', O: 'ranges', G: 'goldfield', D: 'desert', U: 'uluru' };
export const STATE_CODES = { w: 'WA', n: 'NT', s: 'SA', q: 'QLD', x: 'NSW', v: 'VIC', t: 'TAS' };

export const MAPS = {
  compact: {
    name: 'Compact',
    rows: [
      '.. .. Pw Fn .. Fq ..',
      'Ow Dw Gn Pn Oq Gq ..',
      'Pw Dw Dw Un Pq Pq Fq',
      'Ww Gw Ds Os Ox Wx Wq',
      'Fw Ww .. .. Ws Px Ox',
      '.. .. .. .. Gv Fv ..',
      '.. .. .. .. .. .. ..',
      '.. .. .. .. .. Ft ..',
    ],
    names: {
      '2,0': 'Kimberley', '3,0': 'Top End', '5,0': 'Cape York',
      '0,1': 'Pilbara', '1,1': 'Great Sandy Desert', '2,1': 'Tanami', '3,1': 'Barkly Tableland', '4,1': 'Mount Isa', '5,1': 'Charters Towers',
      '0,2': 'Gascoyne', '1,2': 'Gibson Desert', '2,2': 'Great Victoria Desert', '3,2': 'Uluru', '4,2': 'Channel Country', '5,2': 'Longreach', '6,2': 'Capricornia',
      '0,3': 'Wheatbelt', '1,3': 'Kalgoorlie', '2,3': 'Nullarbor Plain', '3,3': 'Flinders Ranges', '4,3': 'Broken Hill', '5,3': 'Liverpool Plains', '6,3': 'Darling Downs',
      '0,4': 'Karri Country', '1,4': 'Esperance', '4,4': 'Adelaide Plains', '5,4': 'Riverina', '6,4': 'Hunter Valley',
      '4,5': 'Ballarat', '5,5': 'Gippsland',
      '5,7': 'Tasmania',
    },
    ferries: [{ name: 'Bass Strait', between: [[5, 6], [6, 6]] }],
    emuStart: [1, 2],
    ports: [
      { name: 'Darwin', kind: 'any', at: [3, 0], side: 'NW' },
      { name: 'Port Hedland', kind: 'ore', at: [0, 1], side: 'NW' },
      { name: 'Fremantle', kind: 'wheat', at: [0, 3], side: 'W' },
      { name: 'Adelaide', kind: 'any', at: [4, 4], side: 'SW' },
      { name: 'Melbourne', kind: 'wool', at: [4, 5], side: 'SE' },
      { name: 'Hobart', kind: 'timber', at: [5, 7], side: 'SE' },
      { name: 'Sydney', kind: 'any', at: [6, 4], side: 'SE' },
      { name: 'Brisbane', kind: 'any', at: [6, 3], side: 'E' },
      { name: 'Townsville', kind: 'any', at: [5, 1], side: 'NE' },
    ],
    // Sea names: x in hex widths (as for an even row), y in rows.
    labels: [
      { text: 'Timor Sea', at: [0.8, -0.5] },
      { text: 'Gulf of\nCarpentaria', at: [4, -0.1], size: 0.85 },
      { text: 'CORAL\nSEA', at: [6.8, 0.6], size: 1.25 },
      { text: 'INDIAN\nOCEAN', at: [0.15, 5.7], size: 1.25 },
      { text: 'Great Australian Bight', at: [2.5, 4.35], size: 0.9 },
      { text: 'SOUTHERN OCEAN', at: [3.0, 6.5], size: 1.25 },
      { text: 'Bass Strait', at: [6.35, 6.15], size: 0.85 },
      { text: 'TASMAN\nSEA', at: [7.05, 7.0], size: 1.25 },
    ],
  },

  grand: {
    name: 'Grand',
    rows: [
      '.. .. .. .. .. .. .. .. .. ..',
      '.. .. .. .. Fn .. Oq .. .. ..',
      '.. .. .. Ow Pn Fn .. Fq .. ..',
      '.. .. Pw Pw Gn Pn Pq Gq .. ..',
      '.. Ow Ow Dw Dn On Oq Pq Fq ..',
      'Pw Gw Dw Dw Un Ds Pq Wq Wq ..',
      '.. Ww Gw Dw Ds Gs Os Px Wx Fx',
      '.. Fw Ww .. .. Ws Ws Wx Ox ..',
      '.. .. .. .. .. .. .. Gv Fv ..',
      '.. .. .. .. .. .. .. .. .. ..',
      '.. .. .. .. .. .. .. .. Ft ..',
    ],
    names: {
      '4,1': 'Top End', '6,1': 'Cape York',
      '3,2': 'Kimberley', '4,2': 'Victoria River', '5,2': 'Arnhem Land', '7,2': 'Daintree',
      '2,3': 'Roebuck Plains', '3,3': 'Halls Creek', '4,3': 'Tanami', '5,3': 'Barkly Tableland', '6,3': 'Gulf Country', '7,3': 'Charters Towers',
      '1,4': 'Pilbara', '2,4': 'Hamersley Range', '3,4': 'Gibson Desert', '4,4': 'Western Desert', '5,4': 'MacDonnell Ranges', '6,4': 'Mount Isa', '7,4': 'Longreach', '8,4': 'Capricornia',
      '0,5': 'Gascoyne', '1,5': 'Murchison', '2,5': 'Little Sandy Desert', '3,5': 'Great Victoria Desert', '4,5': 'Uluru', '5,5': 'Simpson Desert', '6,5': 'Channel Country', '7,5': 'Maranoa', '8,5': 'Darling Downs',
      '1,6': 'Wheatbelt', '2,6': 'Kalgoorlie', '3,6': 'Nullarbor Plain', '4,6': 'Nullarbor Plain', '5,6': 'Coober Pedy', '6,6': 'Flinders Ranges', '7,6': "Back o' Bourke", '8,6': 'Liverpool Plains', '9,6': 'Northern Rivers',
      '1,7': 'Karri Country', '2,7': 'Esperance', '5,7': 'Eyre Peninsula', '6,7': 'Adelaide Plains', '7,7': 'Riverina', '8,7': 'Hunter Valley',
      '7,8': 'Ballarat', '8,8': 'Gippsland',
      '8,10': 'Tasmania',
    },
    ferries: [{ name: 'Bass Strait', between: [[7, 9], [8, 9]] }],
    emuStart: [2, 5],
    ports: [
      { name: 'Darwin', kind: 'any', at: [4, 1], side: 'NW' },
      { name: 'Broome', kind: 'any', at: [2, 3], side: 'W' },
      { name: 'Port Hedland', kind: 'ore', at: [1, 4], side: 'NW' },
      { name: 'Fremantle', kind: 'wheat', at: [1, 6], side: 'W' },
      { name: 'Albany', kind: 'any', at: [1, 7], side: 'SW' },
      { name: 'Adelaide', kind: 'any', at: [6, 7], side: 'SW' },
      { name: 'Melbourne', kind: 'wool', at: [7, 8], side: 'SE' },
      { name: 'Hobart', kind: 'timber', at: [8, 10], side: 'SE' },
      { name: 'Sydney', kind: 'any', at: [8, 7], side: 'E' },
      { name: 'Brisbane', kind: 'any', at: [8, 5], side: 'E' },
      { name: 'Townsville', kind: 'any', at: [7, 3], side: 'NE' },
    ],
    labels: [
      { text: 'INDIAN OCEAN', at: [0.55, 2.55], size: 1.25 },
      { text: 'Timor Sea', at: [2.75, 0.95] },
      { text: 'Arafura Sea', at: [5.55, 0.35] },
      { text: 'Gulf of\nCarpentaria', at: [6, 1.9], size: 0.85 },
      { text: 'CORAL SEA', at: [9.1, 2.6], size: 1.25 },
      { text: 'Great Australian Bight', at: [4, 7.15], size: 0.9 },
      { text: 'SOUTHERN OCEAN', at: [3.4, 9.1], size: 1.25 },
      { text: 'Bass Strait', at: [6.55, 9.5], size: 0.85 },
      { text: 'TASMAN\nSEA', at: [9.55, 8.2], size: 1.25 },
    ],
  },
};

/** The map a given player count gets by default. */
export const defaultMapFor = players => (players >= 5 ? 'grand' : 'compact');

/** Number of land hexes on a map. */
export const landCount = id => MAPS[id].rows.join(' ').split(/\s+/).filter(cell => cell !== '..').length;
