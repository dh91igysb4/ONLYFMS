// Keep the settings codec independent of the renderer, storage and UI. Outfits
// are intentionally absent so the same face works in both the shop and town.
import {isFaceCode} from '../src/games/fishing/portrait.ts'
const ids=['B','C','D','E','F']
const features=['body','shape','hair','eyes','brows','nose','mouth','skin']
const switches=['beard','glasses','freckles']
const sliders=['eyeSize','eyeGap','eyeY','eyeTilt','browY','browTilt','noseSize','noseY','mouthSize','mouthY','smile']

// The first five swatches match the existing B–F models in order.
export const hairPalette=Object.freeze([
  0x493029,0x643424,0x42312e,0x282534,0x783b2b,
  0x211e20,0x675d53,0xa39a8d,0xa45a31,0xd0a461
])
export const irisPalette=Object.freeze([
  0x493326,0x335145,0x443624,0x423231,0x4f3326,
  0x26242b,0x4b6573,0x707b74,0x87502d,0xa67537
])

export function preset(id='B'){
  if(!ids.includes(id))id='B'
  const index=ids.indexOf(id)
  return {
    body:id,shape:id,hair:id,eyes:id,brows:id,nose:id,mouth:id,skin:id,
    hairColor:hairPalette[index],irisColor:irisPalette[index],
    beard:id==='D',glasses:false,freckles:id==='C'||id==='F',
    eyeSize:0,eyeGap:0,eyeY:0,eyeTilt:0,browY:0,browTilt:0,
    noseSize:0,noseY:0,mouthSize:0,mouthY:0,smile:0
  }
}

export function normalizeFace(source){
  if(!source||typeof source!=='object'||Array.isArray(source))return preset()
  const face=preset(source.body)
  for(const key of features)if(ids.includes(source[key]))face[key]=source[key]
  for(const key of ['hairColor','irisColor']){
    const value=source[key]
    if(Number.isInteger(value)&&value>=0&&value<=0xffffff)face[key]=value||0
  }
  for(const key of switches)if(typeof source[key]==='boolean')face[key]=source[key]
  for(const key of sliders){
    const value=source[key]
    if(Number.isFinite(value))face[key]=Math.max(-5,Math.min(5,Math.round(value)))||0
  }
  return face
}

// Version 1 stores eight model letters, two RGB hex values, three flags
// packed into one digit and eleven offsets. No palette indices in URLs.
export function encodeFace(source){
  const face=normalizeFace(source)
  const hex=value=>value.toString(16).padStart(6,'0')
  const flags=switches.reduce((mask,key,i)=>mask|(Number(face[key])<<i),0)
  return '1'+features.map(key=>face[key]).join('')+hex(face.hairColor)+hex(face.irisColor)+flags+
    sliders.map(key=>(face[key]+5).toString(11)).join('')
}

export function decodeFace(code){
  if(!isFaceCode(code))return null
  const face=preset(code[1])
  features.forEach((key,i)=>{face[key]=code[i+1]})
  face.hairColor=parseInt(code.slice(9,15),16)
  face.irisColor=parseInt(code.slice(15,21),16)
  const flags=Number(code[21])
  switches.forEach((key,i)=>{face[key]=!!(flags&(1<<i))})
  sliders.forEach((key,i)=>{face[key]=parseInt(code[22+i],11)-5})
  return face
}

export function randomFace(current,rng=Math.random){
  const pick=list=>list[Math.floor(rng()*list.length)]
  const face=preset(current?.body)
  for(const key of features)if(key!=='body')face[key]=pick(ids)
  if(rng()<.5)face.brows=face.eyes
  face.hairColor=pick(hairPalette)
  face.irisColor=pick(irisPalette)
  face.beard=rng()<.18
  face.glasses=rng()<.25
  face.freckles=rng()<.32
  // Bias adjustments toward each feature's original contours. Leave more
  // pronounced changes at the ends of the sliders for deliberate choices.
  for(const key of sliders)face[key]=Math.floor(rng()*3)-Math.floor(rng()*3)
  return face
}
