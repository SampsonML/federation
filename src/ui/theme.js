// Colours and default names.

export const PLAYER_COLORS = [
  { name: 'Red', hex: '#d7263d' },
  { name: 'Blue', hex: '#2a62c9' },
  { name: 'White', hex: '#f6f2e9' },
  { name: 'Black', hex: '#2e2b28' },
  { name: 'Purple', hex: '#8a4fc7' },
  { name: 'Teal', hex: '#17b5b0' },
];

/** Pieces in dark colours get a light outline so they stay visible. */
export const isDark = hex => hex === '#2e2b28';

// Bush-ballad names from the decade before Federation.
export const DEFAULT_NAMES = ['Matilda', 'Banjo', 'Clancy', 'Dusty', 'Mulga', 'Snowy'];

export const TERRAIN_FILL = {
  forest: '#4d8556',
  pasture: '#b3cf6f',
  wheat: '#f0d67c',
  ranges: '#8d7f93',
  goldfield: '#c08a2d',
  desert: '#cf6f47',
  uluru: '#cf6f47',
};
