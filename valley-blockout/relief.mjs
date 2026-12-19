import {shelf,trailRise,stream} from './watershed.mjs'
// All heights in tile units. The water surface of a connected basin stays
// horizontal. The mountain paths descend one short flight per rock shelf.
export function terrace(id,z){
  return shelf(id,z+.5)
}
export function noise(x,z){
  return ((Math.imul(x+31,413)+Math.imul(z+87,293)+x*z*73)>>>0)%17/16
}
export function relief(s,x,z,t){
  const id=s.id, hill=terrace(id,z)+trailRise(id,x+.5,z+.5), n=noise(x,z)
  // One level timber frame straddles the start of the descending gorge.
  if(id==='river'&&t==='plank'&&(z===2||z===3))return shelf(id,3)
  // Behind the lip of the falls the stream needs banks on both sides.
  // This row is a closed treeline, also sampled by the distant terrain.
  if(id==='forest'&&z===0&&t==='lawn'){
    const bank=Math.max(0,Math.min(1,(13-Math.abs(x-23))/7))
    return bank*bank*(3-2*bank)*(2.98+n*.24)
  }
  if(t==='ridge'||t==='frost'){
    if(z>=35&&(id==='lake'||id==='summit')){
      // Vary the crest on both sides of each pass. Lower shelves read as
      // sloping scree instead of two continuous rows of retaining walls.
      const back=z%6===(id==='lake'?0:3)
      const crest=.5+.29*Math.sin(x*.43+z*.71)+.21*Math.cos(x*.75-z)
      return hill-1.22+(back?1.64:1.15)*crest+n*.3
    }
    return hill+.37*Math.sin(x*.67)+.28*Math.cos(x*.36+z*.45)+n*.44+Math.max(0,4-z)*.37
  }
  if(t==='falls'){
    const end=id==='forest'?5:3
    return hill+Math.max(0,end-z)*.36
  }
  if(t==='cavern'){
    // Recess the wall facing the player; build up deeper, darker bedrock.
    const edge=s.tiles[z-1]?.[x]
    const near=['stone','cavepool','crystal','lava'].includes(edge)
    return near?-.64+n*.18:.25*Math.sin(x*.55+z*.27)+.29*Math.cos(z*.81)+n*.42
  }
  if(t==='wall'&&z===s.tiles.length-1)return -.82
  return hill
}

// Recess reeds and rocks that had a square of dry grass sticking out of
// the water. Preserve the original obstacle mask and the 31 harvest trees.
export function shorelines(s){
  const {id,tiles,items}=s
  const around=(x,z)=>[[x+1,z],[x-1,z],[x,z+1],[x,z-1]].map(([u,v])=>tiles[v]?.[u])
  const wet=['marsh','bog','pond','river','pool','lake','deep','shore','cavepool','crystal','lava','creek']
  for(const a of items){
    const {x,z}=a
    const near=around(x,z).filter(t=>wet.includes(t))
    if(a.kind==='snag'||a.kind==='reed'&&id==='swamp'&&near.length>=2)tiles[z][x]='marsh'
    if(a.kind==='rock'&&near.length>=2)tiles[z][x]=near[0]
    if(a.kind==='reed'&&id==='tideflat')tiles[z][x]=near.length>=2?'river':'mud'
  }
  if(id==='farm'){
    // Keep the working plots and all dry tiles. Extend the headlands into
    // the unwalkable fringe with low intertidal rocks, clear of the pier.
    for(const [z,l,r] of [[1,9,12],[2,6,15],[2,22,29],[3,4,4],[3,35,35],
      [24,3,3],[24,36,37],[25,4,4],[25,35,36],[26,6,8],[26,12,16],[26,26,35],
      [27,28,32],[28,29,30]]){
      for(let x=l;x<=r;x++)tiles[z][x]='reef'
    }
    for(const [x,lo,hi] of [[1,15,17],[2,5,7],[2,12,19],[37,6,12],[37,20,23],[38,8,10]]){
      for(let z=lo;z<=hi;z++)tiles[z][x]='reef'
    }
    for(const [x,z] of [[7,4],[8,4],[10,4],[16,4],[17,4],[25,4],[26,4],[27,4],
      [4,15],[4,16],[4,20],[35,7],[35,8],[35,16],[9,24],[10,24],[11,24],[27,24],[32,24]]){
      if(tiles[z][x]==='lawn')tiles[z][x]='beach'
    }
  }
  if(id==='forest'){
    // The southern boundary used to be a ruler-straight canal. Bend within
    // the existing blocked strip, keeping the forest exits in place.
    for(let x=8;x<=42;x++){
      const bend=Math.sin((x-8)*.37)+.3*Math.cos(x*.81)
      for(const sign of [-1,1]){
        const tree=items.find(a=>a.x===x&&a.z===34+sign*2&&a.name==='나무')
        if(!tree)continue
        if(bend*sign>.28){
          tiles[tree.z][x]='river'
          items.splice(items.indexOf(tree),1)
        }else if(bend*sign<-.5){
          const z=34+sign
          tiles[z][x]='lawn'
          items.push({...tree,z,h:1.45+noise(x,z)*.74})
        }else if(noise(x,tree.z)<.45){
          tiles[tree.z][x]='river'
          Object.assign(tree,{kind:'reed',name:'갈대',h:.78,color:0xbead61})
        }
      }
    }
    // Carry the waterfall feed through the top map boundary.
    for(let x=22;x<=24;x++){
      const a=items.find(a=>a.x===x&&a.z===0)
      if(a){items.splice(items.indexOf(a),1);tiles[0][x]='falls'}
    }
  }
  if(id==='tideflat'){
    // Inland reeds on dry grass do not flood with the sea. Keep the
    // original reed obstacle and give it the neighbouring bank material.
    for(const a of items)if(a.kind==='reed'&&tiles[a.z][a.x]==='mud'){
      const near=around(a.x,a.z)
      if(!near.some(t=>['river','creek','shore','mud','deep'].includes(t)))
        tiles[a.z][a.x]=near.includes('beach')?'beach':'lawn'
    }
    // Widen the estuary on its forested bank towards the sea.
    for(const a of items)if(a.kind==='pine'&&a.x===2&&a.z>5&&
      (Math.sin(a.z*.55)>.15||a.z>19)){
      tiles[a.z][a.x]='river'
      Object.assign(a,{kind:'reed',name:'갈대',h:.63+noise(a.x,a.z)*.45,color:0xc2ae69})
    }
  }
  if(id==='swamp'){
    // Break up the uniform outer row while keeping the swamp enclosed.
    for(const a of items)if(a.kind==='pine'&&a.x>0&&a.x<47&&a.z>0&&a.z<35&&around(a.x,a.z).some(t=>t==='marsh'||t==='bog')&&noise(a.x,a.z)<.47+.29*Math.cos(a.x*.58+a.z*.43)){
      a.kind='reed';a.h=.9;a.name='갈대';a.color=0xb1a359;tiles[a.z][a.x]='marsh'
    }
  }
  if(id==='lake'||id==='summit'){
    for(const a of items){
      if(a.kind!=='pine')continue
      const run=stream(id,a.x+.5,a.z+.5)
      if(run?.dist<.37){
        // A submerged boulder retains the former tree's entire collision cell.
        tiles[a.z][a.x]='river'
        Object.assign(a,{kind:'rock',h:.29+noise(a.x,a.z)*.24,name:'바위',color:0x777977})
      }
    }
  }
  if(id==='summit'){
    // Packed snow through the two passes and the traverse between them.
    for(const [z,x0,x1] of [[38,34,36],[39,34,36],[40,34,36],[41,34,36],[42,25,36],[43,25,26],[44,25,26],[45,25,26],[46,25,26],[47,25,26],[48,25,46],[49,45,46]]){
      for(let x=x0;x<=x1;x++)if(tiles[z][x]==='snow')tiles[z][x]='packed'
    }
  }
  if(id==='wreck'){
    // Smooth bathymetric break rather than a perfectly straight colour split.
    for(let x=0;x<tiles[0].length;x++)for(let z=24;z<31;z++){
      if(!['deep','abyss'].includes(tiles[z][x]))continue
      const depth=z-27+1.5*Math.sin(x*.31)+.8*Math.cos(x*.67)
      tiles[z][x]=depth>=1?'abyss':depth>=-1?'slope':'deep'
    }
  }
  return s
}
