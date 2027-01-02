// District identity is data shared by architecture, wayfinding, and gameplay.
export const DISTRICTS = Object.freeze({
  lower: {
    id: 'lower',
    name: 'Lower Grid',
    architecture: 'Repair housing / stacked service terraces',
    economy: 'Independent repair, street food, mutual aid',
    landmark: 'Water-bank roofs',
    accent: '#ffb75d',
    security: 'Community witnesses',
    busyHours: [6, 23],
  },
  neon: {
    id: 'neon',
    name: 'Neon Mile',
    architecture: 'Media slabs / billboard canyons',
    economy: 'Broadcasting, advertising, overnight retail',
    landmark: 'Suspended broadcast',
    accent: '#ff4eae',
    security: 'Commercial patrols',
    busyHours: [17, 5],
  },
  kabuki: {
    id: 'kabuki',
    name: 'Kabuki Ward',
    architecture:
      'Cascading pagodas / timber tea houses / lantern courtyards',
    economy: 'Specialist fabrication, dining, craft',
    landmark: 'Thousand Eaves / Lantern Court',
    accent: '#ff765a',
    security: 'Private guards',
    busyHours: [16, 3],
  },
  federal: {
    id: 'federal',
    name: 'Federal District',
    architecture: 'Axial towers / terraced ceremonial crowns',
    economy: 'Private governance, capital, executive services',
    landmark: 'Civic Reserve',
    accent: '#f7d899',
    security: 'Restricted corporate precinct',
    busyHours: [7, 20],
  },
  glass: {
    id: 'glass',
    name: 'Glass Quarter',
    architecture: 'Braced glass / research atria',
    economy: 'Research, clinical care, data exchange',
    landmark: 'Diagonal glass braces',
    accent: '#8affdc',
    security: 'Campus patrols',
    busyHours: [6, 22],
  },
  central: {
    id: 'central',
    name: 'Central Grid',
    architecture: 'Civic colonnades / shaded concourses',
    economy: 'Transit interchange and distribution',
    landmark: 'Metro interchange',
    accent: '#79d4f1',
    security: 'Transit officers',
    busyHours: [5, 24],
  },
  signal: {
    id: 'signal',
    name: 'Old Signal',
    architecture: 'Relay towers / reused industrial estates',
    economy: 'Communications repair, independent broadcasting',
    landmark: 'Stepped relay crown',
    accent: '#d68aff',
    security: 'Light patrols',
    busyHours: [12, 4],
  },
  residential: {
    id: 'residential',
    name: 'Eastern Stacks',
    architecture: 'Planted terraces / inhabited balcony bands',
    economy: 'Housing, childcare, neighborhood services',
    landmark: 'Terrace gardens',
    accent: '#b0e6bb',
    security: 'Residential watches',
    busyHours: [6, 22],
  },
});

export function districtAt(x, z) {
  if (x > 170 && z < -170) return DISTRICTS.federal;
  if (x < -170 && z > 170) return DISTRICTS.lower;
  if (x < -170 && z < -170) return DISTRICTS.kabuki;
  if (Math.abs(x - 66) < 48 && Math.abs(z) < 238) return DISTRICTS.neon;
  if (Math.abs(x) < 125 && Math.abs(z) < 125) return DISTRICTS.central;
  if (x > 0 && z < 0) return DISTRICTS.glass;
  // Kitsune's market uses the mixed-use Lower Grid kit but keeps its local name.
  if (x < 0 && z > 0) return { ...DISTRICTS.lower, name: 'Kitsune Market' };
  if (x < 0 && z < 0) return DISTRICTS.signal;
  return DISTRICTS.residential;
}
