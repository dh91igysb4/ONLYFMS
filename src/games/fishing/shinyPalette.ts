// 색이 다른 물고기의 고유색. 픽셀 그림과 3D 모형이 같은 sRGB 안료를 쓴다.
// 바탕 그늘, 옆구리, 밝은 비늘, 지느러미, 금속 장식, 보석·잔광 순서.
function pigments(deep: string, body: string, light: string, fin: string, gold: string, gem: string) {
  return { deep, body, light, fin, gold, gem }
}

type ShinyPalette = ReturnType<typeof pigments>
export const SHINY_PALETTES: Readonly<Record<string, ShinyPalette>> = {
  'dragon-king': pigments('#091750', '#126ecb', '#a1faff', '#38e4ed', '#ffd17a', '#f2a8ff'),
  'white-dragon': pigments('#100f24', '#30263e', '#a28aa6', '#ee2445', '#ffc370', '#ff573d'),
  imugi: pigments('#391557', '#ad3e98', '#ffd6e1', '#ff888d', '#ffcf7c', '#72ffec'),
  grouper: pigments('#082241', '#007e90', '#89ffd3', '#21b78d', '#ecbf78', '#5effd6'),
  'golden-mandarin': pigments('#320a38', '#b51755', '#ff95a7', '#771352', '#ffe5ae', '#ff9f6f'),
  'century-snakehead': pigments('#211326', '#7f2b27', '#ff984f', '#d54820', '#ffbb32', '#ff752c'),
  'silver-king-trout': pigments('#481b3a', '#e56564', '#ffdc95', '#a42957', '#ffefba', '#ff956e'),
  'fire-dragonfish': pigments('#181262', '#5836da', '#a6edff', '#1eb7ff', '#91fbe9', '#71f7ff'),
  'rainbow-marlin': pigments('#240b38', '#8a246c', '#fbd5f6', '#ff7f4c', '#ffefa7', '#aaffeb'),
  'king-croaker': pigments('#120d46', '#2753af', '#a1eaff', '#21b6b1', '#fff4c0', '#48f4e1'),
  'thousand-turtle': pigments('#291433', '#643074', '#f6ade4', '#a14e95', '#ffae69', '#ff5e80'),
  'snowwhite-taimen': pigments('#081e28', '#11604d', '#bfffd9', '#68dc96', '#ffc951', '#e5ff86'),
  oarfish: pigments('#051834', '#125064', '#88eced', '#d99629', '#ffed89', '#65ffb1'),
  'moon-eoreumchi': pigments('#221543', '#6c39ae', '#ffe2fa', '#e187dc', '#fff3ac', '#dc87ff'),
  'storm-kingfish': pigments('#421632', '#c24228', '#ffc561', '#ff9935', '#88feff', '#ffbf4e'),
  'glacier-king': pigments('#490e35', '#c61847', '#ffe2aa', '#fd7967', '#ffc44e', '#301545'),
}

// 픽셀 기호의 뜻은 그림마다 다르다. 바꿀 색만 골라 눈과 외곽선은 보존한다.
const channels: Record<string, Partial<Record<keyof ShinyPalette, string>>> = {
  'dragon-king': { deep: 'b', body: 'r', light: 's', fin: 'RB', gold: 'gG', gem: 'y' },
  'white-dragon': { deep: 's', body: 'W', light: 'y', fin: 'm', gold: 'h', gem: 'eM' },
  imugi: { deep: 'd', body: 'b', light: 'h', fin: 'Bf', gold: 'y', gem: 'e' },
  grouper: { deep: 'd', body: 'b', light: 'Bw', fin: 'f', gold: 'm' },
  'golden-mandarin': { deep: 'd', body: 'b', light: 'Bw', fin: 'f', gold: 'Y' },
  'century-snakehead': { deep: 'd', body: 'b', light: 'Bw', fin: 'f', gold: 'g', gem: 'S' },
  'silver-king-trout': { deep: 'B', body: 'b', light: 'w', fin: 'f', gold: 'YS', gem: 'p' },
  'fire-dragonfish': { deep: 'd', body: 'g', light: 'Gw', fin: 'r', gold: 'ho', gem: 'e' },
  'rainbow-marlin': { deep: 'N', body: 'n', light: 'pg', fin: 'c', gold: 'o', gem: 'ry' },
  'king-croaker': { deep: 'd', body: 'g', light: 'Gw', fin: 'r', gold: 'y' },
  'thousand-turtle': { deep: 'g', body: 'm', light: 'sY', gold: 'y', gem: 'w' },
  'snowwhite-taimen': { deep: 's', body: 'W', light: 'w', fin: 'i', gold: 'y', gem: 'I' },
  oarfish: { deep: 'b', body: 's', light: 'S', fin: 'r', gold: 'R', gem: 'y' },
  'moon-eoreumchi': { deep: 'd', body: 'B', light: 'w', fin: 'b', gold: 'y', gem: 'f' },
  'storm-kingfish': { deep: 'B', body: 'bw', light: 'l', fin: 'f', gold: 'y' },
  'glacier-king': { deep: 'd', body: 'b', light: 's', fin: 'B', gold: 'y' },
}

export function shinySpritePalette(id: string, palette: Record<string, string>): Record<string, string> {
  if (!Object.hasOwn(channels, id)) return palette
  const colors = SHINY_PALETTES[id]
  const result = { ...palette }
  for (const key of Object.keys(colors) as (keyof ShinyPalette)[]) {
    for (const pixel of channels[id][key] ?? '') if (Object.hasOwn(palette, pixel)) result[pixel] = colors[key]
  }
  return result
}
