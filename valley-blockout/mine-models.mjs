import {workshop} from './hall.mjs'
import {mineFixtureKeys,makeMineFixture} from './mine-fixtures.mjs'
import {support,siding,cart,lamp} from './mine-haul.mjs'
import {cliff,crystal,flowstone} from './mine-geology.mjs'
import {landscapePaint} from './coast-paint.mjs'

export const mineAssets=['siding','support','hoist','lamp','seam',...mineFixtureKeys,'cart','cliff','flowstone']
export function mineModel(key,quality='game'){
  if(mineFixtureKeys.includes(key))return makeMineFixture(key,quality)
  const k=workshop()
  k.quality=quality
  k.master=quality==='master'
  if(key==='siding')siding(k,0,0,0)
  else if(key==='cart')cart(k,0,0,0)
  else if(key==='lamp')lamp(k,0,0,0)
  else if(key==='seam')crystal(k)
  else if(key==='cliff')cliff(k)
  else if(key==='flowstone')flowstone(k,1)
  else if(key==='support'||key==='hoist')support(k,0,0,2.96,3.5,[],key==='hoist')
  else throw new RangeError(key)
  return landscapePaint(k.finish(key))
}
