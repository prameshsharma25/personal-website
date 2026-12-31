export const cellStructures = {
  nucleus: {
    name: 'Nucleus',
    category: 'NUCLEAR ORGANELLE',
    color: '#b89af2',
    colorName: 'Lavender · Nuclear compartment',
    symbol: '◉',
    lead: 'The cell’s information center, where most of its genetic material is stored and used to direct cellular activity.',
    function:
      'The nucleus houses DNA and regulates gene expression. It helps coordinate processes such as growth, metabolism, and cell division.',
    structure:
      'A double-membrane nuclear envelope surrounds chromatin and the nucleolus. Nuclear pores control traffic between the nucleus and cytoplasm.',
    fact: 'The nuclear envelope is continuous with the membrane of the endoplasmic reticulum.',
  },
  nucleolus: {
    name: 'Nucleolus',
    category: 'NUCLEAR SUBSTRUCTURE',
    color: '#e5a1bd',
    colorName: 'Rose · Nuclear substructure',
    symbol: '●',
    lead: 'A dense region inside the nucleus where the molecular components of ribosomes are assembled.',
    function:
      'The nucleolus produces ribosomal RNA (rRNA) and combines it with ribosomal proteins to form the small and large ribosomal subunits.',
    structure:
      'It is a membrane-free compartment formed around ribosomal DNA regions. Its appearance and number can change with cellular activity.',
    fact: 'Cells making large amounts of protein often have prominent nucleoli.',
  },
  roughER: {
    name: 'Rough ER',
    category: 'ENDOMEMBRANE SYSTEM',
    color: '#70b9d5',
    colorName: 'Blue · Endomembrane system',
    symbol: '⌁',
    lead: 'A network of membrane sheets covered with ribosomes that helps produce proteins destined for membranes, organelles, or secretion.',
    function:
      'Ribosomes translate messenger RNA into proteins. As many proteins are made, they enter the ER lumen or membrane, where folding and early processing begin.',
    structure:
      'The rough endoplasmic reticulum consists of interconnected flattened membrane sacs called cisternae. Ribosomes attached to its cytosolic surface give it a “rough” appearance.',
    fact: 'Not every protein is made on the rough ER. Many proteins that remain in the cytosol are synthesized on free ribosomes.',
  },
  smoothER: {
    name: 'Smooth ER',
    category: 'ENDOMEMBRANE SYSTEM',
    color: '#4fc6b0',
    colorName: 'Teal · Endomembrane system',
    symbol: '≈',
    lead: 'A membrane network involved in lipid metabolism, detoxification, and calcium storage.',
    function:
      'The smooth ER synthesizes many lipids, participates in the metabolism of certain compounds, and stores calcium ions. Its exact roles vary by cell type.',
    structure:
      'Unlike rough ER, it lacks ribosomes on its surface and often forms a branching tubular network.',
    fact: 'In muscle cells, a specialized smooth ER called the sarcoplasmic reticulum stores and releases calcium to help control contraction.',
  },
  golgi: {
    name: 'Golgi apparatus',
    category: 'ENDOMEMBRANE SYSTEM',
    color: '#e7b66c',
    colorName: 'Amber · Endomembrane system',
    symbol: '≋',
    lead: 'The cell’s processing and distribution center for many proteins and lipids.',
    function:
      'The Golgi modifies, sorts, and packages proteins and lipids received from the ER. It helps direct these molecules to the plasma membrane, lysosomes, or other destinations.',
    structure:
      'It is made of stacks of flattened, membrane-bound sacs called cisternae. Transport vesicles deliver cargo to and from its different regions.',
    fact: 'The Golgi has a receiving side (cis) and a shipping side (trans), giving the organelle a distinct direction of traffic.',
  },
  mitochondrion: {
    name: 'Mitochondrion',
    category: 'ENERGY CONVERSION',
    color: '#ed9270',
    colorName: 'Coral · Energy conversion',
    symbol: 'ϟ',
    lead: 'A membrane-bound organelle that converts energy from nutrients into ATP, the cell’s widely used energy currency.',
    function:
      'Mitochondria carry out key stages of aerobic cellular respiration, including the citric acid cycle and oxidative phosphorylation. They also participate in signaling and programmed cell death.',
    structure:
      'Two membranes enclose the organelle. The inner membrane folds into cristae, which increase the area available for the protein complexes involved in ATP production.',
    fact: 'Mitochondria contain their own small genome and have a bacterial evolutionary origin.',
  },
  lysosome: {
    name: 'Lysosome',
    category: 'CELLULAR RECYCLING',
    color: '#d58cda',
    colorName: 'Orchid · Cellular recycling',
    symbol: '✳',
    lead: 'An acidic compartment containing enzymes that break down cellular waste and material brought into the cell.',
    function:
      'Lysosomes digest macromolecules, worn-out organelles, and material taken up by endocytosis. Their components can then be reused by the cell.',
    structure:
      'A single membrane encloses hydrolytic enzymes. Proton pumps help maintain the acidic interior where many of these enzymes work best.',
    fact: 'Lysosomes are sometimes described as the cell’s recycling centers because breakdown products can be reused.',
  },
  peroxisome: {
    name: 'Peroxisome',
    category: 'METABOLIC ORGANELLE',
    color: '#a8c875',
    colorName: 'Green · Metabolic organelle',
    symbol: '✣',
    lead: 'A small metabolic organelle that helps break down fatty acids and handle reactive oxygen species.',
    function:
      'Peroxisomes carry out oxidation reactions, including the breakdown of certain fatty acids. Enzymes such as catalase help convert hydrogen peroxide into water and oxygen.',
    structure:
      'A single membrane surrounds a concentrated collection of oxidative enzymes. Peroxisomes can vary in size and number depending on cell type and conditions.',
    fact: 'The name comes from their role in reactions that produce or consume peroxide.',
  },
  ribosome: {
    name: 'Ribosome',
    category: 'PROTEIN SYNTHESIS',
    color: '#e5d08b',
    colorName: 'Sand · Protein synthesis',
    symbol: '⁙',
    lead: 'A molecular machine that reads messenger RNA and links amino acids together to build proteins.',
    function:
      'Ribosomes translate the genetic instructions carried by mRNA into a polypeptide chain. They can be free in the cytosol or attached to the rough ER.',
    structure:
      'Each ribosome consists of a small and a large subunit, both made of ribosomal RNA and proteins. Ribosomes are not surrounded by a membrane.',
    fact: 'Ribosomes are found in all forms of cellular life, although their sizes and molecular details vary.',
  },
  cytoskeleton: {
    name: 'Cytoskeleton',
    category: 'CELL SUPPORT & MOVEMENT',
    color: '#8caedc',
    colorName: 'Periwinkle · Structural support',
    symbol: '⌘',
    lead: 'A dynamic network of protein filaments that gives the cell shape, organization, and the ability to move materials internally.',
    function:
      'The cytoskeleton supports cell shape, helps position organelles, enables cell movement, and provides tracks for motor proteins that transport cargo.',
    structure:
      'It includes actin filaments (thin and flexible), intermediate filaments (rope-like and mechanically resilient), and microtubules (larger hollow tubes). Their networks overlap but perform different structural and transport roles.',
    fact: 'Microtubules help form the mitotic spindle that separates chromosomes during cell division.',
  },
  centrosome: {
    name: 'Centrosome',
    category: 'CELL SUPPORT & MOVEMENT',
    color: '#93b8c2',
    colorName: 'Pale blue · Microtubule organization',
    symbol: '✣',
    lead: 'A major microtubule-organizing center in many animal cells.',
    function:
      'The centrosome helps organize microtubules and contributes to the formation of the mitotic spindle during cell division.',
    structure:
      'In many animal cells, it contains a pair of centrioles arranged roughly perpendicular to one another. Each centriole is built from nine microtubule triplets and is surrounded by protein-rich pericentriolar material.',
    fact: 'Centrosomes duplicate before cell division so that each daughter cell can receive a spindle-organizing center.',
  },
  vesicle: {
    name: 'Transport vesicle',
    category: 'CELLULAR TRANSPORT',
    color: '#7dd0c5',
    colorName: 'Sea glass · Cellular transport',
    symbol: '○',
    lead: 'A small membrane-bound carrier that moves cargo between compartments or to and from the cell surface.',
    function:
      'Vesicles shuttle proteins, lipids, and other molecules through the endomembrane system. They can bud from one membrane and fuse with another.',
    structure:
      'A lipid-bilayer membrane encloses a small lumen. Coat proteins and targeting factors help control vesicle formation and delivery.',
    fact: 'Vesicle trafficking helps maintain the distinct compositions of organelles while still allowing them to exchange material.',
  },
  membrane: {
    name: 'Plasma membrane',
    category: 'CELL BOUNDARY',
    color: '#67cbb9',
    colorName: 'Mint · Cell boundary',
    symbol: '◌',
    lead: 'A selectively permeable boundary that separates the cell from its surroundings and controls exchange with the environment.',
    function:
      'The plasma membrane regulates the movement of ions and molecules, receives signals, and supports cell recognition and adhesion.',
    structure:
      'It is primarily a phospholipid bilayer with embedded proteins, cholesterol, and carbohydrate-containing molecules. Its components are dynamic rather than fixed in place.',
    fact: 'The membrane is selectively permeable: some substances cross readily, while others require channels, carriers, or energy-dependent transport.',
  },
} as const;

export type CellStructureId = keyof typeof cellStructures;
export const cellStructureIds = Object.keys(
  cellStructures
) as CellStructureId[];
