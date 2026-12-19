// node valley-blockout/travel-check.mjs (Node 22.18+)
import assert from 'node:assert/strict'
import {area,ids,mineFloor,names,source} from './areas.mjs'
import {center,navigation} from './free-walk.mjs'
import {route,walkGrid} from './layout.mjs'
import {exits} from './travel.mjs'

const worlds=Object.fromEntries(ids.map(id=>[id,area(id,true)]))
const tested=new Set()
function checkWalks(id,w,links,arrivals){
  const g=walkGrid(w),nav=navigation(g)
  for(const from of [w.start||[24,19],...arrivals]){
    for(const {x,z} of links){
      const to=[x,z],key=id+' '+from+' → '+to
      if(tested.has(key))continue
      assert.ok([...from,...to].every(Number.isInteger),key)
      assert.ok(route(g,from,to).length,key)
      let point=center(from)
      const path=nav.path(point,center(to))
      assert.ok(path.length,key)
      for(const p of path){
        assert.ok(nav.clear(point,p),key)
        point=p
      }
      assert.deepEqual(point,center(to),key)
      tested.add(key)
    }
  }
}

const reached=new Set()
for(const layout of ['crescent','twin'])for(const home of ['home1','home2','home3','home4']){
  const graph=new Map(),arrivals=new Map(ids.map(id=>[id,[]]))
  const queue=new Set(['village'])
  for(const id of queue){
    const links=exits(id,worlds[id],layout,home)
    reached.add(id)
    graph.set(id,links)
    assert.equal(new Set(links.map(e=>[e.x,e.z].join())).size,links.length,id+' overlapping exits')
    for(const {to,spawn,label} of links){
      assert.ok(label.includes(names[to]),id+' → '+to)
      arrivals.get(to).push(spawn)
      queue.add(to)
    }
  }
  const active=ids.filter(id=>id.startsWith('home')?id===home:['crescent','twin'].includes(id)?id===layout:true)
  assert.deepEqual(queue,new Set(active))
  for(const [id,links] of graph){
    for(const {to,spawn,kind} of links){
      // Mine lifts are one-way shortcuts to the cave. All floors also have stairs.
      if(kind==='lift'&&id.startsWith('mine')){
        assert.equal(to,'cave')
        continue
      }
      assert.ok(graph.get(to).some(e=>e.to===id&&Math.abs(e.x-spawn[0])+Math.abs(e.z-spawn[1])<=3),
        id+' → '+to+' has no nearby return')
    }
    checkWalks(id,worlds[id],links,arrivals.get(id))
  }
  const high={...worlds.tideflat,lowTide:false}
  checkWalks('tideflat high tide',high,exits('tideflat',high),arrivals.get('tideflat'))
}
assert.deepEqual(reached,new Set(ids))
for(let n=1;n<=40;n++){
  const id='mine'+n,m=source(id,true),original=mineFloor(id)
  assert.deepEqual(m.mineExit?[m.mineExit.tx,m.mineExit.ty]:null,original.hidden,id)
  assert.equal(source(id).mineExit,undefined)
  const destinations=exits(id,worlds[id]).map(e=>e.to)
  const expected=[n===1?'cave':'mine'+(n-1)]
  if(n<40)expected.push('mine'+(n+1))
  if(n%5===0)expected.push('cave')
  assert.deepEqual(destinations.sort(),expected.sort(),id)
}
console.log('Verified',reached.size,'layouts and',tested.size,'walks including both tides and all 8 island/home combinations')
