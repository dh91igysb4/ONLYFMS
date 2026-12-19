import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {shadowCache} from './shadow-cache.mjs'

// A stand-in renderer: records what each shadow pass draws and every copy.
function fake(){
  const log=[]
  const renderer={
    clear(){log.push('clear')},
    initRenderTarget(){},
    copyTextureToTexture(src,dst){log.push(src===light.shadow.map.depthTexture?'save':'restore');assert.ok(dst)},
    shadowMap:{enabled:true,autoUpdate:false,needsUpdate:false,
      render(lights,scene){
        if(!this.autoUpdate&&!this.needsUpdate)return
        renderer.clear()
        const drawn=[]
        scene.children.forEach(c=>c.visible&&drawn.push(c.name))
        log.push(drawn.join('+'))
        this.needsUpdate=false
      }}
  }
  const light=new T.DirectionalLight()
  light.castShadow=true
  light.shadow.map={width:4,height:4,depthTexture:{}}
  const scene=new T.Scene()
  const tree=Object.assign(new T.Object3D(),{name:'tree'}),house=Object.assign(new T.Object3D(),{name:'house'})
  const player=Object.assign(new T.Object3D(),{name:'player'})
  scene.add(tree,house,player)
  scene.userData.fixedShadow=new Set([tree,house])
  return {renderer,light,scene,tree,player,log}
}

test('scenery is drawn once, then only the movers over the saved depth', () => {
  const {renderer,light,scene,log}=fake()
  shadowCache(renderer)
  const map=renderer.shadowMap
  map.needsUpdate=true
  map.render([light],scene)
  assert.deepEqual(log,['clear','tree+house','save','player'])
  log.length=0
  map.movers=scene
  map.render([light],scene)
  assert.deepEqual(log,['restore','player'])
  assert.equal(map.movers,null)
  log.length=0
  map.render([light],scene)
  assert.deepEqual(log,[],'nothing moved, nothing drawn')
})

test('a full redraw hides the movers and puts them back', () => {
  const {renderer,light,scene,player,log}=fake()
  shadowCache(renderer)
  renderer.shadowMap.needsUpdate=true
  renderer.shadowMap.render([light],scene)
  assert.equal(player.visible,true)
  assert.equal(log[1],'tree+house')
})

test('scenery that disappears forces a full redraw', () => {
  const {renderer,light,scene,tree,log}=fake()
  shadowCache(renderer)
  const map=renderer.shadowMap
  map.needsUpdate=true
  map.render([light],scene)
  tree.visible=false
  log.length=0
  map.movers=scene
  map.render([light],scene)
  assert.deepEqual(log,['clear','house','save','player'])
})

test('a scene without the scenery set is drawn as before', () => {
  const {renderer,light,scene,log}=fake()
  delete scene.userData.fixedShadow
  shadowCache(renderer)
  renderer.shadowMap.needsUpdate=true
  renderer.shadowMap.render([light],scene)
  assert.deepEqual(log,['clear','tree+house+player'])
})
