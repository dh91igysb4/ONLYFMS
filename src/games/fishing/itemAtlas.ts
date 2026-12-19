// Order is the baked texture layout, independent of save data and shop order.
// Regenerate with valley-blockout/audit/build-items.mjs when changing a cell.
export const ITEM_COLUMNS = 10
export const ITEM_KEYS = [
  'rod-1', 'rod-2', 'rod-3', 'rod-4', 'rod-5', 'rod-6', 'tool-axe', 'tool-pick', 'tool-shovel', 'bomb',
  'tackle-cork', 'tackle-trap', 'tackle-barbed', 'tackle-spinner', 'tackle-curious',
  'buff-imugi-scale', 'buff-dragon-breath', 'buff-dragon-pearl', 'mythic-badge', 'meal',
  'bag-1', 'bag-2', 'bag-3', 'bag-4', 'bag-5', 'shoes-1', 'shoes-2', 'shoes-3', 'shoes-4', 'mat-wood',
  'mat-stone', 'mat-iron', 'mat-crystal', 'mat-goldOre', 'gem-amethyst', 'gem-ruby', 'gem-diamond',
  'farm-radish', 'farm-wheat', 'farm-potato', 'farm-pumpkin', 'farm-carrot', 'farm-onion', 'farm-tomato', 'farm-berry',
  'farm-egg', 'farm-milk', 'farm-pork', 'farm-pickle', 'farm-soup', 'farm-stew', 'farm-sauce', 'farm-bread',
  'farm-pie', 'farm-tart', 'farm-gratin', 'farm-cheese', 'farm-yogurt', 'farm-smoked', 'farm-porkStew',
  'farm-chickenFeed', 'farm-cowFeed', 'farm-pigFeed', 'furn-bed', 'furn-chair', 'furn-table', 'furn-shelf',
  'furn-plant', 'furn-lamp', 'furn-stove', 'furn-wardrobe', 'furn-clock', 'furn-chest',
  'deco-path', 'deco-stonePath', 'deco-lawn', 'deco-flowers', 'deco-fence', 'deco-bench', 'deco-lamp',
  'deco-mailbox', 'deco-pot', 'deco-flag', 'deco-statue', 'deco-fountain', 'deco-crystalLamp', 'deco-memorialLamp',
  'bait-attractor', 'bait-legend', 'bait-mythic', 'potion-luck', 'potion-gold', 'potion-calm',
  'extract-village', 'extract-river', 'extract-forest', 'extract-lake', 'extract-cave',
  'extract-island', 'extract-tideflat', 'extract-swamp', 'extract-summit', 'extract-wreck',
  'seed-radish', 'seed-wheat', 'seed-potato', 'seed-pumpkin', 'seed-carrot', 'seed-onion', 'seed-tomato', 'seed-berry',
  'fridge-1', 'fridge-2', 'fridge-3', 'fridge-4',
  'deco-cherryTree', 'deco-parasol', 'deco-mapleTree', 'deco-snowman',
] as const
export const ITEM_ROWS = Math.ceil(ITEM_KEYS.length / ITEM_COLUMNS)
