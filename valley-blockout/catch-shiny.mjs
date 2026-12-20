import * as T from 'three'
import {SHINY_PALETTES} from '../src/games/fishing/shinyPalette.ts'

// Each sculptor starts with a different range of pigment values. Locate the
// back, flanks and belly on that scale to preserve the relief on the scales,
// even when pearl white turns into obsidian. Levels are in sqrt(linear RGB).
const levels={
  'dragon-king':[.29,.56,.91],
  'white-dragon':[.61,.854,1],
  imugi:[.21,.41,.91],
  'century-snakehead':[.072,.224,.68],
  'snowwhite-taimen':[.73,.937,1],
  'silver-king-trout':[.44,.778,.97],
  'moon-eoreumchi':[.25,.69,.99],
  grouper:[.14,.34,.81],
  oarfish:[.49,.754,.957],
  'glacier-king':[.31,.674,.916],
}
const {smoothstep,clamp}=T.MathUtils

// The seven finish classes come from the carvings. Dye each vertex once,
// leaving the swimming, enamel and shadow shaders (and draw count) intact.
export function dyeShiny(id,geometry,profile){
  const {color,finish}=geometry.attributes
  const {deep,body,light,fin,gold,gem}=SHINY_PALETTES[id]
  const shade=new T.Color(deep),scale=new T.Color(body),pearl=new T.Color(light)
  const silk=new T.Color(fin),gilt=new T.Color(gold),jewel=new T.Color(gem)
  const [low,mid,high]=levels[id]??[.23,.58,.94]
  const king=id==='dragon-king',night=id==='white-dragon'
  const marlin=id==='rainbow-marlin'
  const plated=id==='golden-mandarin'||id==='king-croaker'||id==='fire-dragonfish'
  const dark=shade.clone().multiplyScalar(.24)
  profile.sea.copy(shade).multiplyScalar(.62)
  profile.tint.copy(silk).lerp(gilt,.2)
  profile.flash.copy(jewel)

  const paint=new T.Color(),white=new T.Color(0xffffff)
  for(let i=0;i<color.count;i++){
    const r=color.getX(i),g=color.getY(i),b=color.getZ(i)
    const l=Math.sqrt(.27*r+.6*g+.13*b)
    const kind=finish.getX(i)
    if(l<.122)continue // pupils and incised linework
    const t=clamp((l-low)/(mid-low),0,1)
    const bright=clamp((l-mid)/(high-mid),0,1)
    if(kind===6){
      paint.copy(dark).lerp(shade,l)
    }else if(kind===4){
      paint.copy(jewel).lerp(pearl,smoothstep(l,.74,1)).multiplyScalar(.34+.78*l)
    }else if(kind===5){
      // Inset lights on the fins and the eye's white catchlight.
      paint.copy(jewel).lerp(pearl,smoothstep(l,.57,.94)).multiplyScalar(.32+.66*l)
      if(l>.962)paint.lerp(white,.9)
      else if(!profile.mythic)paint.lerp(scale,.4)
    }else if(kind===3){
      // The marlin's six coloured streamers stay distinct after dyeing.
      if(marlin)paint.setRGB(b,r,g).lerp(pearl,.21)
      else if(king)paint.copy(scale).lerp(silk,smoothstep(l,.58,.92)).lerp(pearl,smoothstep(l,.91,1))
      else paint.copy(silk).multiplyScalar(.25+.95*l).lerp(gilt,smoothstep(l,.69,1)*.61)
    }else if(kind===1&&!plated){
      paint.copy(gilt).multiplyScalar(.18+.95*l*l)
    }else{
      paint.copy(shade).lerp(scale,t*t).lerp(pearl,bright*bright)
      // Midnight scales have a silver edge and warm horns. Keep the swept
      // blue tufts in the original's cheek and belly distinct from its skin.
      if(night&&b>r+.62)paint.copy(silk).lerp(gilt,l*.41)
      if(marlin&&kind===0&&r>.085&&l<.95)paint.setRGB(b,r,g).lerp(scale,.27)
      if(id==='glacier-king'&&kind===2)paint.copy(l<.5?shade:gilt)
      if(king&&kind===2)paint.lerp(pearl,smoothstep(l,.45,.82))
    }
    color.setXYZ(i,paint.r,paint.g,paint.b)
  }
}
