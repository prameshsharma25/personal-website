import * as THREE from 'three/webgpu';
import { FIRST_SHIFT } from './first-shift.mjs';

// Small authored route kit. Shared materials and merged instances keep it cheap;
// all platforms have explicit feet-height collision volumes.
export function createFirstShiftWorld({ world, collisionBoxes, addBillboard }) {
  const root = new THREE.Group(); root.name = 'first-shift-route'; world.add(root);
  const steel = new THREE.MeshStandardMaterial({color:0x293d49,roughness:.62,metalness:.7});
  const stone = new THREE.MeshStandardMaterial({color:0x777d77,roughness:.82});
  const light = new THREE.MeshBasicMaterial({color:0xffc36d,toneMapped:false});
  const teal = new THREE.MeshBasicMaterial({color:0x68ffe7,toneMapped:false});
  const glass = new THREE.MeshStandardMaterial({color:0x14313d,metalness:.65,roughness:.23});
  const geometry = new THREE.BoxGeometry(1,1,1);
  function box(w,h,d,x,y,z,material=steel,parent=root) {
    const mesh=new THREE.Mesh(geometry,material); mesh.scale.set(w,h,d);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function collider(x,y,z,w,h,d,label,walkableTop=true) {
    const b={minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:y-h/2,maxY:y+h/2,roofY:y+h/2,walkableTop,label};collisionBoxes.push(b);return b;
  }
  function kiosk(point,title,subtitle,side=1) {
    const x=point.x+side*5.5,z=point.z;
    box(2.3,3.2,1.5,x,1.6,z);box(2.15,1.6,.1,x,2.0,z-0.81,light);
    collider(x,1.6,z,2.3,3.2,1.5,title,false);
    addBillboard(root,8,2.0,x,5.1,z,0,title,subtitle,'#ffc36d');
    box(3,.035,3,point.x,.03,point.z,teal);
  }
  kiosk(FIRST_SHIFT.dispatch,'NIGHT DISPATCH','E / ORIGINAL STORY ROUTES');
  kiosk(FIRST_SHIFT.pickup,'WATER CO-OP','MARA / FRAGILE CARGO',-1);
  kiosk(FIRST_SHIFT.handover,'JUN / EXCHANGE','NEON MILE / PUBLIC EVIDENCE');
  // A narrow Federal service annex, with a real street-to-roof exterior lift.
  const f=FIRST_SHIFT.roof,l=FIRST_SHIFT.lift;
  const annex=box(12,95,18,341,47.5,-221,stone);annex.userData.hookableBuilding=true;collider(341,47.5,-221,12,95,18,'FEDERAL SERVICE ANNEX');
  for(const x of [337,339,341,343,345])box(.38,89,.25,x,46,-211.85,glass);
  // Roof wraps an open 6×6 lift shaft: the moving cabin never passes through a solid deck.
  for(const [x,z,w,d] of [[341,-220.5,14,21],[336,-206.5,4,7],[346,-206.5,4,7],[341,-203.5,6,1]]) {
    const deck=box(w,1,d,x,95.5,z,steel);
    if(x===336){deck.userData.hookableBuilding=true;deck.userData.grappleLanding={...FIRST_SHIFT.grappleLandings[3]};}
    collider(x,95.5,z,w,1,d,'FEDERAL ROOF / DELIVERY');
  }
  for(const x of [334.3,347.7])box(.22,1.0,28,x,96.5,-217,steel);
  box(14,1,.22,341,96.5,-230.8,steel);
  box(10,.12,.2,342,97,-203.2,light);
  box(2.5,1.2,1.6,f.x,96.6,f.z-2,glass);
  addBillboard(root,10,2.1,341,100,-227,0,'PUBLIC ROOF REGISTRY','INEZ / LAST CLEAN LITRE','#f7d899');
  for (const x of [l.x-3.3,l.x+3.3]) box(.32,100,.32,x,50,l.z-3,steel);
  const cabin=new THREE.Group();root.add(cabin);cabin.position.set(l.x,0,l.z);
  box(6,.22,6,0,-.11,0,steel,cabin);
  for (const x of [-2.9,2.9]) {box(.14,2.8,.14,x,1.4,-2.9,steel,cabin);box(.14,2.8,.14,x,1.4,2.9,steel,cabin);box(.14,1.0,5.8,x,.5,0,steel,cabin);}
  box(6,.15,6,0,2.9,0,steel,cabin);box(5.5,.06,.12,0,2.75,-2.9,teal,cabin);
  const liftFloor=collider(l.x,-.11,l.z,6,.22,6,'PUBLIC LIFT');
  addBillboard(root,12,2.4,341,6,-211,0,'FEDERAL ANNEX / LIFT','E / ROOF REGISTRY · 96m','#f7d899');
  // Wide landing pads provide forgiving, visible intermediate grapple targets.
  const anchors=[];
  for(const [i,p] of FIRST_SHIFT.grappleLandings.entries()) {
    const relayRoot=new THREE.Group();relayRoot.userData.hookableBuilding=true;relayRoot.userData.grappleLanding={...p};root.add(relayRoot);
    if(i<3) {box(8,.6,8,p.x,p.y-.3,p.z,steel,relayRoot);collider(p.x,p.y-.3,p.z,8,.6,8,p.name);box(.35,p.y,.35,p.x-3.5,p.y/2,p.z+3.5,steel,relayRoot);}
    const anchor=box(3.6,.5,1.0,p.x,p.y+4.6,p.z,teal,relayRoot);anchor.userData.hookableBuilding=true;anchor.userData.grappleLanding={...p};anchors.push(anchor);
    box(.22,4.6,.22,p.x+2.3,p.y+2.3,p.z,steel,relayRoot);
    addBillboard(relayRoot,5,1.2,p.x,p.y+6,p.z,0,p.name,'F / GRAPPLE · SAFE LANDING','#68ffe7');
  }
  const launch=FIRST_SHIFT.grappleStart;
  box(5,.035,5,launch.x,.035,launch.z,teal);
  addBillboard(root,9,2,launch.x+7,4.5,launch.z,0,'ROOFTOP RELAY ROUTE','STAND ON CYAN / AIM UP AT RELAY 01 / F','#68ffe7');
  // Community reputation opens an actual elevated service route. The switchback
  // staircase has 20 cm risers; the return walkway reaches the annex roof.
  const skybridge=new THREE.Group();skybridge.name='community-skybridge';root.add(skybridge);
  const unlockColliders=[];
  const stairInstances=new THREE.InstancedMesh(geometry,steel,150);skybridge.add(stairInstances);
  const matrix=new THREE.Matrix4(),scale=new THREE.Vector3(),position=new THREE.Vector3(),rotation=new THREE.Quaternion();
  for(let i=0;i<150;i++) {
    const x=329.82-i*.36,y=66+(i+1)*.2;
    matrix.compose(position.set(x,y-.1,-204),rotation,scale.set(.37,.2,3));stairInstances.setMatrixAt(i,matrix);
    const c=collider(x,y-.1,-204,.37,.2,3,'COMMUNITY SKYBRIDGE / STEP');c.enabled=false;c.step=true;unlockColliders.push(c);
  }
  stairInstances.instanceMatrix.needsUpdate=true;
  for(const [x,z,w,d] of [[274.8,-206.5,3,11],[308.5,-209,67.4,6],[339.5,-208.5,4,6]]) {
    box(w,.3,d,x,95.85,z,steel,skybridge);
    const c=collider(x,95.85,z,w,.3,d,'COMMUNITY SKYBRIDGE');c.enabled=false;c.step=true;unlockColliders.push(c);
  }
  for(const z of [-211.9,-206.1]) {
    const width=54,x=306; // Open west stair entrance and east roof exit.
    box(width,1,.18,x,96.5,z,steel,skybridge);
    const rail=collider(x,96.5,z,width,1,.18,'COMMUNITY SKYBRIDGE / GUARDRAIL',false);rail.enabled=false;unlockColliders.push(rail);
  }
  box(65,.12,.15,308.5,96.6,-210.4,teal,skybridge);
  skybridge.visible=false;
  const metroEntries=[];
  for(const point of FIRST_SHIFT.metroAccess) {
    // Open portal faces south. Its sides sit outside the five-metre approach.
    for(const side of [-1,1]) {box(.35,4.4,4,point.x+side*3.0,2.2,point.z+5,steel);collider(point.x+side*3,2.2,point.z+5,.35,4.4,4,'METRO PORTAL',false);}
    box(6.5,.25,4,point.x,4.4,point.z+5,steel);
    addBillboard(root,8,1.7,point.x,5.7,point.z+4,0,point.name,'ENTRANCE A ↓ / E TO ENTER / PLATFORM 01','#68ffe7');
    box(5.2,.04,3,point.x,.04,point.z+3,teal);
    metroEntries.push({...point,frontX:point.x,frontZ:point.z});
  }
  return {root,cabin,liftFloor,anchors,metroEntries, liftY:0,
    setUnlocks(unlocks){const open=unlocks.includes('skybridge');skybridge.visible=open;for(const c of unlockColliders)c.enabled=open;},
    setLiftHeight(y){this.liftY=y;cabin.position.y=y;liftFloor.minY=y-.22;liftFloor.maxY=y;liftFloor.roofY=y;},
    fixtures(){return {...FIRST_SHIFT,metroAccess:metroEntries.map(p=>({...p}))};}
  };
}
