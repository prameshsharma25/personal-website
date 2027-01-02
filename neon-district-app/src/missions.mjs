export const DISPATCH = Object.freeze({ x: 62, z: 62 });
export const FIRST_HANDOVER = Object.freeze({ x: 66, z: -42, frontX: 66, frontZ: -42 });
export function buildCourierContracts(entries) {
  return [
    { id: 'first-light', title: 'FIRST LIGHT', kind: 'neighborhood', origin: 'MEDIA ROW DISPATCH', destination: FIRST_HANDOVER, destinationName: 'PUBLIC CLINIC / MEDIA ROW', seconds: 150, payout: 180, fragile: false, brief: 'A community clinic needs a sealed medical kit. Follow the amber marker north along Media Row. Street and rooftop approaches are both valid. This first shift has a generous deadline.' },
    { id: 'cold-chain', title: 'COLD CHAIN', kind: 'medical', origin: 'GUILD DISPATCH', destination: entries.clinic, destinationName: 'SYN//TH CLINIC', seconds: 145, payout: 480, fragile: false, brief: 'A temperature-sensitive organ-print cartridge. Its cold sleeve lasts 145 seconds; after that the clinic reduces payment.' },
    { id: 'white-glove', title: 'WHITE GLOVE', kind: 'confidential', origin: 'GUILD DISPATCH', destination: entries.federal, destinationName: 'FEDERAL TOWER / CIVIC RESERVE', seconds: 240, payout: 1250, fragile: false, brief: 'A sealed arbitration wafer for the Federal District. Deliver without drawing a police warrant for the discretion bonus.' },
    { id: 'memory-parcel', title: 'MEMORY PARCEL', kind: 'fragile', origin: 'GUILD DISPATCH', destination: entries.apartment, destinationName: 'STACK 09 RESIDENCES', seconds: 155, payout: 560, fragile: true, brief: 'A family memory cassette. Hard landings and injuries damage its fragile recording. Deliver intact for full payment.' },
    { id: 'last-transmission', title: 'LAST TRANSMISSION', kind: 'urgent', origin: 'GUILD DISPATCH', destination: entries.lab, destinationName: 'HELIOS RESEARCH', seconds: 95, payout: 700, fragile: false, brief: 'Signed laboratory records must reach the night shift before the archive closes. The elevated metro and a borrowed bike offer alternatives to the street.' },
    { id: 'mutual-aid', title: 'MUTUAL AID', kind: 'neighborhood', origin: 'GUILD DISPATCH', destination: entries.market, destinationName: 'KITSUNE NIGHT MARKET', seconds: 220, payout: 360, fragile: false, brief: 'Deliver a replacement water regulator to the market cooperative. A careful route matters more than speed.' },
  ].filter(job => job.destination);
}
export function deliveryPayout(job, { elapsed = 0, integrity = 100, route = [], heat = 0 }) {
  const onTime = elapsed <= job.seconds;
  const condition = job.fragile ? Math.max(0.2, integrity / 100) : 1;
  const discretion = job.kind === 'confidential' && heat <= 0 ? 80 : 0;
  const routeBonus = Math.min(60, Math.max(0, new Set(route).size - 1) * 20);
  return { payout: Math.round(job.payout * (onTime ? 1 : 0.58) * condition + discretion + routeBonus), onTime, routeBonus, discretion };
}
