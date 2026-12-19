import test from 'node:test'
import assert from 'node:assert/strict'
import {tones} from './fitting-face.mjs'
import {preset,normalizeFace,encodeFace,decodeFace,randomFace,hairPalette,irisPalette} from './portrait-settings.mjs'

const sliders=['eyeSize','eyeGap','eyeY','eyeTilt','browY','browTilt','noseSize','noseY','mouthSize','mouthY','smile']

test('presets match the existing bareheaded models and the five swatches',()=>{
  for(const [i,id] of Array.from('BCDEF').entries()){
    const face=preset(id)
    for(const key of ['body','shape','hair','eyes','brows','nose','mouth','skin'])assert.equal(face[key],id)
    assert.equal(face.hairColor,tones[id][2])
    assert.equal(face.irisColor,tones[id][4])
    assert.equal(hairPalette[i],face.hairColor)
    assert.equal(irisPalette[i],face.irisColor)
    assert.equal(face.beard,id==='D')
    assert.equal(face.glasses,false)
    assert.equal(face.freckles,id==='C'||id==='F')
    assert.deepEqual(decodeFace(encodeFace(face)),face)
  }
})

test('normalization clamps offsets, rejects unsafe values and drops clothes',()=>{
  for(const invalid of [null,undefined,123,'C',[],{body:'A'}])assert.deepEqual(normalizeFace(invalid),preset('B'))
  const input=Object.freeze({
    body:'D',eyes:'C',nose:'BC',skin:'A',hairColor:-1,irisColor:0x1000000,
    glasses:'true',beard:false,freckles:1,eyeSize:Infinity,eyeY:-10,mouthY:25,
    browTilt:1.73,noseSize:NaN,mouthSize:-.3,look:'outfit'
  })
  const expected={...preset('D'),eyes:'C',beard:false,eyeY:-5,mouthY:5,browTilt:2}
  assert.deepEqual(normalizeFace(input),expected)
  assert.deepEqual(decodeFace(encodeFace(input)),expected)
})

test('a stable v1 code keeps mixed features, hex colors, booleans and all offset values',()=>{
  const custom={
    body:'F',shape:'E',hair:'D',eyes:'C',brows:'B',nose:'F',mouth:'C',skin:'D',
    hairColor:0x000001,irisColor:0x39b67f,beard:true,glasses:false,freckles:true,
    eyeSize:-5,eyeGap:-4,eyeY:-3,eyeTilt:-2,browY:-1,browTilt:0,
    noseSize:1,noseY:2,mouthSize:3,mouthY:4,smile:5
  }
  const known='1FEDCBFCD00000139b67f50123456789a'
  assert.equal(encodeFace(custom),known)
  assert.deepEqual(decodeFace(known),custom)
  for(const hairColor of [0,...hairPalette,0xffffff])for(const irisColor of irisPalette){
    const face={...custom,hairColor,irisColor}
    assert.deepEqual(decodeFace(encodeFace(face)),face)
  }
  for(let flags=0;flags<8;flags++){
    const face={...custom,beard:!!(flags&1),glasses:!!(flags&2),freckles:!!(flags&4)}
    assert.deepEqual(decodeFace(encodeFace(face)),face)
  }
})

test('malformed links and unknown versions return null instead of a different character',()=>{
  const code=encodeFace(preset('C'))
  for(const value of [null,undefined,{},[code],'',code.slice(1),code+'0',code+'\n']){
    assert.equal(decodeFace(value),null)
  }
  for(const [index,bad] of [[0,'2'],[3,'A'],[8,'G'],[10,'g'],[20,'#'],[21,'8'],[22,'b'],[32,'-']]){
    assert.equal(decodeFace(code.slice(0,index)+bad+code.slice(index+1)),null)
  }
})

test('random faces vary while keeping the chosen body and moderate adjustments',()=>{
  const current=Object.freeze(preset('E'))
  const codes=new Set()
  let seed=37
  const rng=()=>((seed=seed*16807%2147483647)/2147483647)
  for(let i=0;i<100;i++){
    const face=randomFace(current,rng)
    const code=encodeFace(face)
    assert.equal(face.body,'E')
    assert.deepEqual(decodeFace(code),face)
    assert.ok(hairPalette.includes(face.hairColor)&&irisPalette.includes(face.irisColor))
    assert.ok(sliders.every(key=>Math.abs(face[key])<=2))
    codes.add(code)
  }
  assert.ok(codes.size>90)
})
