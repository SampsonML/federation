// The numbers and names that define Federation's rules.

export const RESOURCES = ['timber', 'wool', 'wheat', 'ore', 'gold'];

export const RESOURCE_LABEL = { timber: 'Timber', wool: 'Wool', wheat: 'Wheat', ore: 'Ore', gold: 'Gold' };

export const TERRAIN = {
  forest: { label: 'Forest', produces: 'timber' },
  pasture: { label: 'Pasture', produces: 'wool' },
  wheat: { label: 'Wheatfields', produces: 'wheat' },
  ranges: { label: 'Ranges', produces: 'ore' },
  goldfield: { label: 'Goldfields', produces: 'gold' },
  desert: { label: 'Desert', produces: null },
  uluru: { label: 'Uluru', produces: null },
};

export const STATES = {
  WA: 'Western Australia',
  NT: 'Northern Territory',
  SA: 'South Australia',
  QLD: 'Queensland',
  NSW: 'New South Wales',
  VIC: 'Victoria',
  TAS: 'Tasmania',
};

export const COSTS = {
  track: { timber: 1, ore: 1 },
  station: { timber: 1, wool: 1, wheat: 1 },
  city: { wheat: 2, ore: 1, wool: 1, gold: 1 },
  drovers: { wool: 2, wheat: 1 },
};

/** Most pieces of each kind one player may have on the board. */
export const LIMITS = { track: 20, station: 6, city: 5 };

/** Cards you may keep when your turn ends. */
export const HAND_LIMIT = 8;

/** Bank rates: how many of one resource buy one of another. */
export const BANK_RATE = 4;
export const PORT_RATE = 3;
export const SPECIAL_PORT_RATE = 2;
export const GOLD_RATE = 2;

/** A state needs this much presence (station 1, city 2) before it elects a Premier. */
export const MIN_PREMIER_PRESENCE = 3;

/** The Rail Baron needs one network touching at least this many ports. */
export const MIN_BARON_PORTS = 3;
export const BARON_SEATS = 2;

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const DEFAULT_TARGET = 10;

/** Chance weight of a number token: how many of the 36 two-dice rolls hit it. */
export const pips = n => (n ? 6 - Math.abs(7 - n) : 0);

export const emptyHand = () => ({ timber: 0, wool: 0, wheat: 0, ore: 0, gold: 0 });
export const handSize = hand => RESOURCES.reduce((n, r) => n + hand[r], 0);
export const canAfford = (hand, cost) => RESOURCES.every(r => hand[r] >= (cost[r] || 0));
export const bundleSize = b => RESOURCES.reduce((n, r) => n + (b[r] || 0), 0);
