// Original authored route: a neighborhood water meter reaches the public registry.
// Coordinates are feet positions; every street leg follows a clear road corridor.
export const FIRST_SHIFT = Object.freeze({
  title: 'THE LAST CLEAN LITRE', deadline: 300,
  dispatch: { x: 80, y: 0, z: 66, name: 'NIGHT DISPATCH / STORY ROUTES' },
  pickup: { x: -198, y: 0, z: 188, name: 'MARA / LOWER GRID WATER CO-OP' },
  handover: { x: 78, y: 0, z: 58, name: 'JUN / NEON MILE EXCHANGE' },
  lift: { x: 341, y: 0, z: -207, top: 96, name: 'FEDERAL ANNEX / PUBLIC ROOF LIFT' },
  roof: { x: 341, y: 96, z: -222, name: 'INEZ / FEDERAL ROOF REGISTRY' },
  streetPaths: {
    pickup: [{x:80,z:66},{x:66,z:66},{x:66,z:198},{x:-198,z:198},{x:-198,z:188}],
    handover: [{x:-198,z:188},{x:-198,z:198},{x:66,z:198},{x:66,z:66},{x:78,z:58}],
    roof: [{x:78,z:58},{x:66,z:58},{x:66,z:-198},{x:330,z:-198},{x:341,z:-198},{x:341,z:-207}],
    grappleExit:[{x:336,y:96,z:-207},{x:336,y:96,z:-216},{x:341,y:96,z:-222}],
    landing: [{x:341,y:96,z:-207},{x:341,y:96,z:-216},{x:341,y:96,z:-222}],
  },
  grappleStart:{x:330,y:0,z:-134},
  grappleLandings: [
    {x:330,y:18,z:-162,name:'RELAY 01'},
    {x:330,y:40,z:-183,name:'RELAY 02'},
    {x:330,y:66,z:-204,name:'RELAY 03'},
    {x:336,y:96,z:-207,name:'FEDERAL ROOF'},
  ],
  metroAccess: [
    {id:'lower',x:-198,z:214,name:'LOWER GRID / WATER CO-OP'},
    {id:'neon',x:78,z:-180,name:'NEON MILE / EXCHANGE'},
    {id:'federal',x:330,z:-198,name:'FEDERAL / ANNEX'},
  ],
});
export function createFirstShift(saved = {}) {
  return {stage:0,completed:false,elapsed:0,integrity:100,padding:0,route:'street',choice:'community',communityRep:0,corporateRep:0,...saved,unlocks:[...(saved.unlocks || [])]};
}
export function shiftGoal(story) {
  return story.stage === 1 ? FIRST_SHIFT.pickup : story.stage === 2 ? FIRST_SHIFT.handover : story.stage === 3 ? FIRST_SHIFT.roof : null;
}
export function shiftPayout(story) {
  const base = story.choice === 'corporate' ? 920 : 720;
  const condition = 0.35 + Math.max(0, Math.min(100, story.integrity)) / 100 * 0.65;
  const late = story.elapsed > FIRST_SHIFT.deadline;
  return {credits:Math.round(base * condition * (late ? .65 : 1)), late, base};
}
export function finishShift(story) {
  if (story.stage !== 3) return null;
  const payment = shiftPayout(story);
  story.stage = 4; story.completed = true;
  const community = story.choice === 'community';
  story.communityRep = Math.min(100, story.communityRep + (community ? 12 : 2));
  story.corporateRep = Math.min(100, story.corporateRep + (community ? 2 : 12));
  for (const unlock of [community ? 'skybridge' : 'priority-transit']) if (!story.unlocks.includes(unlock)) story.unlocks.push(unlock);
  return payment;
}
