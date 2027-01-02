import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Local +X is the nose. Dimensions are metres. The same manufactured body kit
// serves aerial traffic and wheeled expressway traffic, with different running gear.
export const SKY_DESIGNS = Object.freeze([
  { id: 'kestrel', name: 'KESTREL S4', length: 6.8, width: 2.58, roof: 1.32, rear: -1.25, front: .58, paint: 0x79949e },
  { id: 'taxi', name: 'MORROW CITY CAB', length: 7.1, width: 2.7, roof: 1.62, rear: -1.65, front: .76, paint: 0xc49653 },
  { id: 'courier', name: 'HAUL H6', length: 7.6, width: 2.82, roof: 1.92, rear: -2.23, front: .7, paint: 0x76897d },
  { id: 'police', name: 'AEGIS P4 / AIR SUPPORT', length: 7.2, width: 2.8, roof: 1.35, rear: -1.42, front: .6, paint: 0xd0d9dc },
]);
export const PATROL_LAMP_EMITTER = Object.freeze([.4, -1.075, 0]);
const cache = new Map(), paints = new Map();
const glassMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: .17, metalness: .48 });
const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
export const SKY_BRAKE_DIM = new THREE.MeshBasicMaterial({ color: 0xa22c27, toneMapped: false });
export const SKY_BRAKE_BRIGHT = new THREE.MeshBasicMaterial({ color: 0xff6854, toneMapped: false });
const fanMaterial = new THREE.MeshStandardMaterial({ color: 0x8b9ba1, metalness: .7, roughness: .4 });
const transform = new THREE.Object3D();
let decalMaterial;

function paintMaterial(color) {
  if (!paints.has(color)) paints.set(color, new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: .34, metalness: .48 }));
  return paints.get(color);
}
function markings() {
  if (decalMaterial) return decalMaterial;
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const c = canvas.getContext('2d');
  ['KESTREL / S4', 'CITY CAB / 24H', 'NIGHT FREIGHT / H6', 'POLICE / AIR SUPPORT'].forEach((text, i) => {
    c.fillStyle = '#0b1e2a'; c.fillRect(0, i * 64, 1024, 64);
    c.fillStyle = i === 3 ? '#dfeced' : '#e1c591'; c.font = '700 45px sans-serif';
    c.textAlign = 'center'; c.fillText(text, 512, i * 64 + 48);
  });
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  decalMaterial = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  return decalMaterial;
}

// Smooth, tapered cross-sections give the hull a hood, shoulders and chamfered
// lower sill. All opaque detail is baked by material, not left as separate meshes.
function loft(sections) {
  const points = [], indices = [], ring = 8;
  for (const [x, w, low, high] of sections) {
    const b = Math.min(.16, (high - low) * .28);
    for (const [y, z] of [[high,w*.76],[high,-w*.76],[high-b,-w],[low+b,-w],[low,-w*.72],[low,w*.72],[low+b,w],[high-b,w]]) points.push(x, y, z);
  }
  for (let s = 0; s < sections.length - 1; s++) for (let k = 0; k < ring; k++) {
    const a = s * ring + k, b = s * ring + (k + 1) % ring, c = a + ring, d = b + ring;
    indices.push(a,b,c,b,d,c);
  }
  for (let k = 1; k < ring - 1; k++) { indices.push(0,k+1,k); const a = (sections.length-1)*ring; indices.push(a,a+k,a+k+1); }
  // The ring winds clockwise when seen from +X; reverse to outward normals.
  for (let i = 0; i < indices.length; i += 3) [indices[i+1],indices[i+2]] = [indices[i+2],indices[i+1]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points,3)); g.setIndex(indices); g.computeVertexNormals();
  return g;
}
function builder() {
  const parts = new Map();
  function add(key, geometry, color = 0xffffff, position = [0,0,0], rotation = [0,0,0]) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute('uv');
    transform.position.set(...position); transform.rotation.set(...rotation); transform.scale.set(1,1,1); transform.updateMatrix(); g.applyMatrix4(transform.matrix);
    const rgb = new THREE.Color(color), colors = new Float32Array(g.attributes.position.count * 3);
    for (let i=0;i<colors.length;i+=3) { colors[i]=rgb.r; colors[i+1]=rgb.g; colors[i+2]=rgb.b; }
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    if (!parts.has(key)) parts.set(key,[]); parts.get(key).push(g);
  }
  function box(key, dimensions, position, color = 0xffffff, rotation) { add(key,new THREE.BoxGeometry(...dimensions),color,position,rotation); }
  function beam(key, from, to, radius, color) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), direction = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(radius,radius,direction.length(),5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize()));
    add(key,g,color,a.add(b).multiplyScalar(.5).toArray());
  }
  return { add,box,beam, finish() {
    return Object.fromEntries([...parts].map(([key,list]) => {
      const merged = mergeGeometries(list); list.forEach(g=>g.dispose()); merged.computeBoundingSphere(); return [key,merged];
    }));
  }};
}

function buildKit(spec, aerial, detailed) {
  const key = `${spec.id}-${aerial?'air':'road'}-${detailed?'near':'far'}`;
  if (cache.has(key)) return cache.get(key);
  const b = builder(), L = spec.length, w = spec.width / 2, roof = spec.roof, r = spec.rear, f = spec.front;
  const bodySections = [ [-L*.5,w*.61,-.24,.1],[-L*.44,w*.91,-.49,.37],[-L*.28,w,-.57,.48],[L*.18,w,-.56,.47],[L*.37,w*.93,-.45,.31],[L*.5,w*.63,-.22,.08] ];
  b.add('body',loft(detailed ? bodySections : bodySections.filter((_,i)=>i!==1&&i!==4)));
  b.add('body',loft([[-L*.44,w*.7,-.66,-.35],[-L*.24,w*.91,-.7,-.34],[L*.28,w*.88,-.65,-.3],[L*.43,w*.62,-.49,-.2]]),0x283139);
  b.add('glass',loft([[-L*.34,w*.77,.39,.44],[r,w*.77,.4,roof],[f,w*.68,.4,roof-.04],[L*.275,w*.77,.4,.45]]),0x244452);
  b.add('body',loft([[r-.05,w*.6,roof-.06,roof+.02],[r+.15,w*.73,roof-.04,roof+.08],[f-.09,w*.66,roof-.07,roof+.04],[f+.06,w*.55,roof-.09,roof-.03]]));
  const frontX = L*.5-.02, rearX = -L*.5-.015;
  for (const side of [-1,1]) {
    b.box('glow',[.055,.12,w*.5],[frontX,-.03,side*w*.34],0xcfe6df);
    b.box('brakes',[.055,.13,w*.5],[rearX,-.05,side*w*.34]);
    if (detailed) {
      // Black window surrounds, B pillars, mirrors, handles and stamped door seams.
      const sideZ = side*w*.79;
      b.beam('body',[-L*.34,.46,sideZ],[r,roof,side*w*.76],.043,0x273039);
      b.beam('body',[f,roof-.02,side*w*.68],[L*.275,.45,sideZ],.052,0x273039);
      b.beam('body',[-.42,.46,sideZ],[-.42,roof-.02,side*w*.745],.065,0x273039);
      b.beam('body',[-L*.32,.43,sideZ],[L*.27,.44,sideZ],.038,0xb4c5cc);
      b.beam('body',[f+.28,.51,side*w*.87],[f+.35,.49,side*(w+.17)],.045,0x29353c);
      b.box('body',[.38,.17,.22],[f+.39,.54,side*(w+.18)],0x6c7a82);
      for (const x of [-1.7,.03]) {
        b.beam('body',[x,.29,side*(w+.005)],[x,-.34,side*(w*.986)],.016,0x243039);
        b.box('body',[.28,.055,.045],[x-.27,.22,side*(w+.016)],0xa3b5be);
      }
      b.beam('body',[-L*.28,-.34,side*w*.988],[L*.18,-.34,side*w*.988],.018,0x243039);
      // Side marker: aviation port red / starboard green, or road amber.
      b.box('glow',[.19,.065,.045],[L*.33,.12,side*w*.95],aerial ? side>0?0x77cba1:0xe77b67 : 0xe5ae54);
      b.box('body',[L*.39,.1,.08],[-.25,-.43,side*(w+.04)],0x81939b);
    }
  }
  if (detailed) {
    // Recessed nose intake, hood creases, wipers and exposed rear heat exchanger.
    b.box('body',[.045,.2,w*.9],[frontX+.012,-.21,0],0x15242c);
    for (let z=-.45;z<=.45;z+=.15) b.box('body',[.05,.12,.035],[frontX+.04,-.21,z],0x83959b);
    for (const side of [-1,1]) b.beam('body',[L*.29,.365,side*.6],[L*.43,.235,side*.52],.014,0xa6b8bf);
    b.beam('body',[L*.269,.47,-w*.52],[L*.237,.57,-.06],.025,0x111a20);
    b.beam('body',[L*.269,.47,.08],[L*.237,.57,w*.54],.025,0x111a20);
    for (let z=-.65;z<=.66;z+=.22) b.box('body',[.09,.2,.11],[rearX-.01,-.26,z],0x17242c);
    if (spec.id === 'courier') {
      for (const side of [-1,1]) b.box('body',[2.05,roof-.53,.055],[-1.15,(roof+.4)/2,side*w*.775],0xb4c2bc);
      for (let x=-1.9;x<-.3;x+=.24) b.box('body',[.08,.035,w*.96],[x,roof+.09,0],0x38484d);
    }
    if (spec.id === 'police') {
      for (const side of [-1,1]) {
        b.box('body',[2.7,.28,.045],[-.55,.05,side*(w+.022)],0x17354a);
        b.add('body',loft([[-L*.44,.08,.25,.44],[-L*.33,.1,.32,.95],[-L*.27,.08,.38,.42]]),0x52636e,[0,0,side*w*.76]);
      }
      b.box('body',[.85,.13,1.6],[-.4,roof+.19,0],0x263845);
      b.add('body',new THREE.SphereGeometry(.38,10,6),0x253542,[.4,-.69,0]);
      b.add('glow',new THREE.CircleGeometry(.24,12),0xb6dfe1,PATROL_LAMP_EMITTER,[Math.PI/2,0,0]);
    }
    if (spec.id === 'taxi') {
      b.box('body',[.85,.23,.8],[-.5,roof+.2,0],0x29353b);
      b.box('glow',[.64,.15,.81],[-.5,roof+.2,0],0xe5c47f);
    }
  }
  const fanPositions = [];
  if (aerial) {
    if (detailed) {
      // The underside is the primary street-level view: separate battery cases,
      // structural rails, cooling ribs, power conduits and folded landing skids.
      for (const x of [-L*.15,L*.15]) {
        b.add('body',loft([[x-.77,.6,-.8,-.62],[x-.64,.73,-.86,-.62],[x+.64,.73,-.86,-.62],[x+.77,.6,-.8,-.62]]),0x63747e);
        b.box('body',[1.12,.025,.66],[x,-.875,0],0x1c2c37);
      }
      for (const side of [-1,1]) {
        b.box('body',[L*.58,.12,.12],[0,-.78,side*.84],0xb1c0c7);
        for(const x of [-L*.29,L*.29]) b.beam('body',[x,-.59,side*(w+.23)],[x*.6,-.8,side*.83],.055,0xbcaa82);
        b.box('body',[L*.39,.1,.13],[-.15,-.99,side*.93],0xa4b3bb);
        for(const x of [-L*.17,L*.14]) b.beam('body',[x,-.61,side*.87],[x+.16,-.95,side*.93],.065,0x485b68);
      }
      for(const x of [-L*.21,-L*.07,L*.07,L*.21]) b.box('body',[.085,.07,1.5],[x,-.89,0],0x9bafb9);
    }
    // Four short ducts attach to real pylons. Intake lips, dark fan wells and
    // downward outlets read from below; there is no luminous slab under the car.
    for (const x of [-L*.29,L*.29]) for (const side of [-1,1]) {
      const z = side*(w+.23), y = -.27;
      b.box('body',[.72,.25,.62],[x,-.3,side*w*.91],0x6b7b85);
      b.add('body',new THREE.CylinderGeometry(.59,.51,.56,detailed?16:8,1,true),0x8898a0,[x,y,z]);
      if (detailed) {
        b.add('body',new THREE.TorusGeometry(.55,.08,5,16),0xcbd9df,[x,y+.27,z],[Math.PI/2,0,0]);
        b.add('body',new THREE.CylinderGeometry(.48,.43,.49,12,1,true),0x18242c,[x,y,z]);
        b.add('body',new THREE.TorusGeometry(.46,.045,4,12),0x71838e,[x,y-.31,z],[Math.PI/2,0,0]);
        b.add('glow',new THREE.CircleGeometry(.34,12),0x365568,[x,y-.31,z],[Math.PI/2,0,0]);
        for(const offset of [-.2,0,.2]) b.box('body',[.62,.045,.045],[x,y-.35,z+offset],0x6c818f);
        fanPositions.push([x,y+.12,z]);
      } else b.add('body',new THREE.CylinderGeometry(.48,.43,.05,8),0x18242c,[x,y+.19,z]);
    }
  } else {
    for (const x of [-L*.29,L*.29]) for (const side of [-1,1]) {
      const z=side*w*.93;
      b.add('body',new THREE.CylinderGeometry(.46,.46,.29,detailed?16:8),0x14202a,[x,-.53,z],[Math.PI/2,0,0]);
      if (detailed) {
        b.add('body',new THREE.CylinderGeometry(.28,.28,.035,10),0xb9c5cc,[x,-.53,z+side*.16],[Math.PI/2,0,0]);
        for (let i=0;i<5;i++) {
          const angle=i*Math.PI*2/5;
          b.beam('body',[x,-.53,z+side*.185],[x+Math.cos(angle)*.24,-.53+Math.sin(angle)*.24,z+side*.185],.032,0x43535d);
        }
      }
    }
  }
  const geometry = b.finish();
  if (detailed) {
    const panels=[];
    for (const side of [-1,1]) {
      const g=new THREE.PlaneGeometry(1.85,.24), uv=g.attributes.uv, row=SKY_DESIGNS.indexOf(spec);
      for(let i=0;i<uv.count;i++)uv.setY(i,(3-row+uv.getY(i))/4);
      if(side<0)g.rotateY(Math.PI);
      g.translate(-.45,.035,side*(w+.051));panels.push(g);
    }
    geometry.markings=mergeGeometries(panels); panels.forEach(g=>g.dispose());
  }
  const result={geometry,fanPositions}; cache.set(key,result); return result;
}
let fanGeometry;
function rotorGeometry() {
  if (fanGeometry) return fanGeometry;
  const b=builder(); b.add('rotor',new THREE.CylinderGeometry(.11,.13,.13,10));
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    b.box('rotor',[.37,.025,.11],[Math.cos(a)*.23,0,Math.sin(a)*.23],0xffffff,[.12,-a,0]);
  }
  fanGeometry=b.finish().rotor; return fanGeometry;
}

export function createSkyVehicle({ index=0, police=false, aerial=true, length }={}) {
  const spec=SKY_DESIGNS[police?3:index%3], group=new THREE.Group(); group.name=spec.name;
  group.userData.skyVehicle={design:spec.id,aerial};
  const tint=police?spec.paint:index%3===0?[0x79949e,0x9c666b,0x6c8197][Math.floor(index/3)%3]:spec.paint;
  const levels=[], brakeMeshes=[];
  let fans=null,fanPositions=[];
  for(const detailed of [true,false]) {
    const kit=buildKit(spec,aerial,detailed), level=new THREE.Group();
    level.name=detailed?'detailed-body':'distant-body';
    for(const [part,geometry] of Object.entries(kit.geometry)) {
      const material=part==='glass'?glassMaterial:part==='glow'?glowMaterial:part==='brakes'?SKY_BRAKE_DIM:part==='markings'?markings():paintMaterial(tint);
      const mesh=new THREE.Mesh(geometry,material); mesh.name=part; level.add(mesh);
      if(part==='brakes')brakeMeshes.push(mesh);
    }
    if(detailed&&aerial) {
      fanPositions=kit.fanPositions;
      fans=new THREE.InstancedMesh(rotorGeometry(),fanMaterial,fanPositions.length); fans.name='lift-fans';
      fans.instanceMatrix.setUsage(THREE.DynamicDrawUsage);level.add(fans);
    }
    group.add(level);levels.push(level);
  }
  levels[1].visible=false;
  let sirenRed=null,sirenBlue=null;
  if(police) {
    const geometry=new THREE.BoxGeometry(.62,.16,.65);
    sirenRed=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0xff2d4f,toneMapped:false}));
    sirenBlue=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0x2d8cff,toneMapped:false}));
    sirenRed.position.set(-.4,spec.roof+.33,-.42);sirenBlue.position.set(-.4,spec.roof+.33,.42);
    group.add(sirenRed,sirenBlue);
  }
  // Highway dimensions continue to match the traffic simulation's safety gaps.
  if(!aerial) { group.scale.set((length||spec.length)/spec.length,.78,.74); group.position.y=.99*.78; }
  let far=false,spin=0,updates=0;
  function update(distance,dt=0,quality='BALANCED',braking=false) {
    const cutoff=quality==='PERFORMANCE'?105:quality==='QUALITY'?190:145;
    // Hysteresis avoids flicker and rebuilds when hovering at the LOD boundary.
    far=distance>cutoff+(far?-12:12);levels[0].visible=!far;levels[1].visible=far;
    for(const mesh of brakeMeshes)mesh.material=braking?SKY_BRAKE_BRIGHT:SKY_BRAKE_DIM;
    if(fans&&!far&&group.visible) {
      spin=(spin+Math.min(dt,.1)*38)%(Math.PI*2);
      fanPositions.forEach((p,i)=>{transform.position.set(...p);transform.rotation.set(0,spin*(i%2?1:-1),0);transform.scale.set(1,1,1);transform.updateMatrix();fans.setMatrixAt(i,transform.matrix);});
      fans.instanceMatrix.needsUpdate=true;
      if(!fans.boundingSphere)fans.computeBoundingSphere();
      updates++;
    }
  }
  update(0);
  return {group,sirenRed,sirenBlue,update,diagnostics() {
    const visible=levels[far?1:0];let triangles=police?24:0;
    for(const mesh of visible.children)triangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3*(mesh.isInstancedMesh?mesh.count:1);
    return {design:spec.id,aerial,lod:far?'far':'near',draws:visible.children.length+(police?2:0),triangles,rotorUpdates:updates,visible:group.visible};
  }};
}

export function skyVehicleInventory() {
  return [...cache].map(([key,kit])=>({key,parts:Object.keys(kit.geometry),triangles:Object.values(kit.geometry).reduce((sum,g)=>sum+(g.index?.count??g.attributes.position.count)/3,0)}));
}
