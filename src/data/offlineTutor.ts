import type { ClassLevel, StudentNote, SubjectId } from '../types/edu';
import { MCQ_BANK, SOLVED_QA } from './curriculum';
import { FORMULAS } from './formulas';

export type AnswerStyle = 'simple' | 'short' | 'long' | 'step-by-step' | 'mcq';

interface TopicKnowledge {
  keywords: string[];
  title: string;
  classHint: string;
  simple: string;
  short: string;
  long: string;
  steps: string;
  sampleMcq: string;
}

const OFFLINE_TOPICS: TopicKnowledge[] = [
  {
    keywords: ['photosynthesis', 'chlorophyll', 'calvin', 'glucose', 'bioenergetics'],
    title: 'Photosynthesis (Bioenergetics)',
    classHint: 'Class 9 Biology · Chapter 7',
    simple:
      'Photosynthesis is how green plants make food (glucose) from carbon dioxide and water using sunlight captured by chlorophyll. Oxygen is released as a helpful byproduct.',
    short:
      'Photosynthesis is an anabolic process in chloroplasts where 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂ in the presence of sunlight and chlorophyll.',
    long:
      '1. Definition & Equation: 6CO₂ + 6H₂O —(Light/Chlorophyll)→ C₆H₁₂O₆ + 6O₂.\n2. Light-Dependent Reactions (Thylakoid membranes): Chlorophyll absorbs photons, splits water (photolysis) releasing O₂, and generates ATP and NADPH.\n3. Light-Independent Reactions / Calvin Cycle (Stroma): ATP and NADPH reduce CO₂ into glucose without requiring direct light.\n4. Limiting Factors: Light intensity, CO₂ concentration, and temperature.',
    steps:
      'Step 1: Write balanced equation 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂.\nStep 2: Identify site — Chloroplast (Thylakoid for Light phase, Stroma for Dark phase).\nStep 3: Note ATP & NADPH carry energy from light reaction to Calvin cycle.',
    sampleMcq: 'MCQ Practice: Light-independent (Calvin cycle) reactions occur in the:\nA) Cristae  B) Thylakoid  C) Stroma ✓  D) Cytosol',
  },
  {
    keywords: ['cell', 'organelle', 'plant cell', 'mitochondria', 'vacuole', 'ribosome', 'nucleus'],
    title: 'Cell Structure & Organelles',
    classHint: 'Class 9 Biology · Chapter 4',
    simple:
      'A cell is the smallest living building block. Plant cells have a stiff cellulose cell wall, chloroplasts for making food, and one big central vacuole; animal cells lack cell walls and chloroplasts.',
    short:
      'Cells are structural and functional units of life. Key organelles include the nucleus (DNA control), mitochondria (ATP energy), ribosomes (protein synthesis), and in plants, cellulose cell walls and chloroplasts.',
    long:
      '• Nucleus: Double-membraned control center storing chromatin/DNA.\n• Mitochondria: Powerhouse carrying out aerobic respiration on inner cristae.\n• Ribosomes: Non-membranous 70S/80S granules synthesizing proteins.\n• Plant-Specific Features: Cellulose cell wall, large central vacuole (turgor pressure), and plastids (chloroplasts).',
    steps:
      'Step 1: Distinguish Prokaryotic (no true nucleus, e.g., bacteria) vs Eukaryotic cells.\nStep 2: Match organelle to function: Mitochondria → ATP, Ribosome → Protein, Lysosome → Digestion.\nStep 3: Remember 3 plant-only structures: Cell wall, Chloroplasts, Large central vacuole.',
    sampleMcq: 'MCQ Practice: Which organelle synthesizes proteins?\nA) Golgi body  B) Ribosome ✓  C) Lysosome  D) Centriole',
  },
  {
    keywords: ['respiration', 'breathing', 'alveoli', 'gaseous exchange', 'lungs', 'diaphragm', 'trachea'],
    title: 'Human Respiration & Gaseous Exchange',
    classHint: 'Class 10 Biology · Chapter 1',
    simple:
      'When you breathe in, your diaphragm flattens and ribs lift up so air rushes into tiny lung air-sacs called alveoli. Oxygen enters the blood while carbon dioxide leaves when you breathe out.',
    short:
      'Human air pathway: Nostrils → Pharynx → Larynx → Trachea → Bronchi → Bronchioles → Alveoli. Alveoli exchange O₂ and CO₂ with capillary blood by diffusion.',
    long:
      '1. Airway Anatomy: Trachea has C-shaped cartilage rings; epiglottis guards the glottis.\n2. Inhalation: Diaphragm contracts (flattens) + external intercostal muscles lift ribs → thoracic volume rises → pressure drops → air enters.\n3. Exhalation: Diaphragm relaxes to dome shape → thoracic volume decreases → CO₂-rich air exits.\n4. Cellular Respiration: C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + 36–38 ATP.',
    steps:
      'Step 1: Trace path: Nose → Pharynx → Larynx → Trachea → Bronchi → Alveoli.\nStep 2: Recall Boyle-style pressure rule: Larger chest volume = lower pressure = air moves IN.\nStep 3: Distinguish breathing (physical) from cellular respiration (ATP release).',
    sampleMcq: 'MCQ Practice: Actual site of gas exchange in human lungs is:\nA) Bronchi  B) Trachea  C) Alveoli ✓  D) Pleura',
  },
  {
    keywords: ['sound', 'wave', 'frequency', 'wavelength', 'shm', 'pendulum', 'audible'],
    title: 'Sound & Waves',
    classHint: 'Class 10 Physics · Chapters 10 & 11',
    simple:
      'Sound is a longitudinal mechanical wave caused by vibrating objects. It needs air, water, or a solid to travel—it cannot travel through a vacuum.',
    short:
      'Waves transfer energy without net transfer of matter. Wave speed obeys v = f × λ, and human audible sound ranges from 20 Hz to 20,000 Hz.',
    long:
      '• Transverse vs Longitudinal: Sound waves in air are longitudinal (compressions and rarefactions).\n• Wave Formula: v = fλ, and time period T = 1/f.\n• Characteristics of Sound: Loudness (depends on amplitude), Pitch (depends on frequency), Quality/Timbre (waveform).\n• Speed of Sound: Fastest in solids, slower in liquids, ~343 m/s in air at 20°C.',
    steps:
      'Step 1: List given frequency f (Hz) and wavelength λ (m).\nStep 2: Apply v = f × λ.\nStep 3: Check units — convert cm to m (÷ 100) and kHz to Hz (× 1000) before multiplying.',
    sampleMcq: 'MCQ Practice: Audible frequency range for humans is:\nA) 2–200 Hz  B) 20–20,000 Hz ✓  C) > 20 kHz  D) < 20 Hz',
  },
  {
    keywords: ['force', 'motion', 'newton', 'inertia', 'momentum', 'kinematics', 'acceleration', 'velocity'],
    title: 'Force, Motion & Newton’s Laws',
    classHint: 'Class 9 Physics · Chapters 2 & 3',
    simple:
      'Objects keep doing what they are already doing unless a push or pull (force) changes them. Bigger force gives more acceleration, while heavier mass resists acceleration (F = ma).',
    short:
      "Newton's 1st Law defines inertia; 2nd Law gives F = m × a; 3rd Law states action and reaction are equal and opposite on two different bodies.",
    long:
      '1. Kinematics Equations: vf = vi + at, S = vit + ½at², 2aS = vf² - vi².\n2. Dynamics: Momentum p = mv (unit N·s). Rate of change of momentum equals net applied force.\n3. Newton’s Second Law: F = ma (1 N = 1 kg·m/s²).\n4. Friction opposes relative motion and is reduced using ball bearings or lubrication.',
    steps:
      'Step 1: Write knowns (vi, vf, a, t, m, F) in SI units.\nStep 2: Select F = ma or the kinematics equation lacking the unknown variable.\nStep 3: Include SI unit (N, m/s², m/s) in the final answer.',
    sampleMcq: 'MCQ Practice: SI unit of force is:\nA) Joule  B) Watt  C) Newton ✓  D) Pascal',
  },
  {
    keywords: ['ohm', 'electricity', 'current', 'voltage', 'resistance', 'circuit', 'resistor', 'parallel', 'series'],
    title: "Electricity & Ohm's Law",
    classHint: 'Class 10 Physics · Chapter 14',
    simple:
      'Voltage pushes electric charge (current) through a wire, while resistance slows it down. Doubling voltage doubles current if resistance stays constant (V = I × R).',
    short:
      "Ohm's Law states V = I × R at constant temperature. Series circuits share the same current (Req = R₁ + R₂); parallel circuits share the same voltage (1/Req = 1/R₁ + 1/R₂).",
    long:
      '• Electric Current: I = Q / t (Ampere).\n• Ohm’s Law: V = I R (V in Volts, I in Amperes, R in Ohms Ω).\n• Series Resistors: Same current flows through each; Req = R₁ + R₂ + ... (increases total resistance).\n• Parallel Resistors: Same voltage across each branch; 1/Req = 1/R₁ + 1/R₂ (decreases total resistance).\n• Electric Power & Energy: P = VI = I²R, 1 kWh = 3.6 × 10⁶ J.',
    steps:
      'Step 1: Identify whether resistors are in Series (add directly) or Parallel (sum reciprocals).\nStep 2: Find Req first.\nStep 3: Use I = V / Req to calculate total circuit current.',
    sampleMcq: 'MCQ Practice: Two 4 Ω resistors in parallel yield equivalent resistance:\nA) 8 Ω  B) 4 Ω  C) 2 Ω ✓  D) 1 Ω',
  },
  {
    keywords: ['acid', 'base', 'salt', 'ph', 'arrhenius', 'bronsted', 'lewis', 'neutralization'],
    title: 'Acids, Bases & pH',
    classHint: 'Class 10 Chemistry · Chapter 2',
    simple:
      'Acids taste sour and turn blue litmus red (pH < 7); bases feel soapy and turn red litmus blue (pH > 7). Mixing them neutralizes both into salt and water.',
    short:
      'Arrhenius acids yield H⁺ in water and bases yield OH⁻; Bronsted-Lowry acids donate protons (H⁺); Lewis acids accept electron pairs. Pure water has pH = 7.',
    long:
      '1. Arrhenius Theory: Acid → H⁺(aq); Base → OH⁻(aq).\n2. Bronsted-Lowry: Proton donor (acid) and proton acceptor (base); explains conjugate pairs.\n3. Lewis Theory: Electron-pair acceptor (acid, e.g., BF₃) and donor (base, e.g., NH₃).\n4. pH Scale: pH = -log[H⁺] from 0 to 14; each 1-unit drop increases acidity 10×.',
    steps:
      'Step 1: Check [H⁺] concentration (e.g., 10⁻³ M).\nStep 2: Apply pH = -log₁₀(10⁻³) = 3.\nStep 3: Classify (<7 Acidic, =7 Neutral, >7 Basic).',
    sampleMcq: 'MCQ Practice: Bronsted-Lowry acid is a:\nA) Proton acceptor  B) Proton donor ✓  C) Electron donor  D) OH⁻ donor',
  },
  {
    keywords: ['atom', 'bohr', 'rutherford', 'isotope', 'shell', 'electron', 'proton', 'mole', 'avogadro'],
    title: 'Atomic Structure & Moles',
    classHint: 'Class 9 Chemistry · Chapters 1 & 2',
    simple:
      'Atoms have a tiny positive nucleus (protons + neutrons) in the middle and negative electrons orbiting in shells (K, L, M, N) around it.',
    short:
      'Atomic number Z = protons; Mass number A = protons + neutrons. Shell electron capacity follows 2n² (2, 8, 18, 32). Number of moles n = given mass / molar mass.',
    long:
      '• Rutherford Gold Foil: Proved atom is mostly empty space with a dense positive nucleus.\n• Bohr Model: Electrons occupy quantized orbits without radiating energy until jumping between levels.\n• Isotopes: Same atomic number Z, different neutron count (e.g., ¹²C, ¹³C, ¹⁴C).\n• Mole Concept: 1 mole = 6.022 × 10²³ particles; n = m / M.',
    steps:
      'Step 1: Determine protons (= Z) and neutrons (= A - Z).\nStep 2: Fill shells using 2n² (K=2, L=8, M=18).\nStep 3: For stoichiometry, compute n = mass (g) ÷ molar mass (g/mol).',
    sampleMcq: 'MCQ Practice: Maximum electrons in M-shell (n=3) is:\nA) 2  B) 8  C) 18 ✓  D) 32',
  },
  {
    keywords: ['bond', 'ionic', 'covalent', 'octet', 'duplet', 'hydrogen bond', 'molecule'],
    title: 'Chemical Bonding',
    classHint: 'Class 9 Chemistry · Chapter 4',
    simple:
      'Atoms form bonds to get a full outer shell (usually 8 electrons). Ionic bonds happen when electrons are given away; covalent bonds happen when electrons are shared.',
    short:
      'Ionic bonds transfer electrons between metals and non-metals (e.g., NaCl). Covalent bonds share electron pairs between non-metals (single H₂, double O₂, triple N₂).',
    long:
      '• Octet/Duplet Rule: Atoms attain noble-gas stability.\n• Ionic Bond: Electrostatic attraction between cation (Na⁺) and anion (Cl⁻); high melting points, conduct electricity when molten/aqueous.\n• Covalent Bond: Mutual sharing of 1, 2, or 3 electron pairs (H₂O, CO₂, N₂).\n• Coordinate Covalent Bond: Shared electron pair donated solely by one atom (e.g., NH₄⁺).',
    steps:
      'Step 1: Check element types: Metal + Non-metal → Ionic; Non-metal + Non-metal → Covalent.\nStep 2: Count valence electrons needed for octet.\nStep 3: Draw dot-and-cross pairs accordingly.',
    sampleMcq: 'MCQ Practice: Nitrogen molecule (N₂) contains:\nA) Single bond  B) Double bond  C) Triple covalent bond ✓  D) Ionic bond',
  },
  {
    keywords: ['quadratic', 'discriminant', 'factorization', 'roots', 'completing square'],
    title: 'Quadratic Equations',
    classHint: 'Class 10 Mathematics · Chapter 17',
    simple:
      'A quadratic equation has x² as its highest power (ax² + bx + c = 0). You can solve it by factoring, completing the square, or plugging a, b, c into the quadratic formula.',
    short:
      'Standard form: ax² + bx + c = 0 (a ≠ 0). Formula: x = (-b ± √(b² - 4ac)) / (2a). Discriminant Δ = b² - 4ac determines if roots are real, equal, or complex.',
    long:
      '1. Factorization: Split bx into two terms whose product equals ac·x².\n2. Completing the Square: Divide by a, move c/a to RHS, add (b/2a)² to both sides.\n3. Quadratic Formula: x = (-b ± √(b² - 4ac)) / (2a).\n4. Discriminant Nature: Δ > 0 (two distinct real roots), Δ = 0 (equal real roots), Δ < 0 (imaginary roots).',
    steps:
      'Step 1: Arrange into standard form ax² + bx + c = 0.\nStep 2: Read coefficients a, b, and c carefully with signs.\nStep 3: Compute Δ = b² - 4ac, substitute into formula, and write Solution Set {x₁, x₂}.',
    sampleMcq: 'MCQ Practice: If b² - 4ac = 0, the roots are:\nA) Imaginary  B) Real and unequal  C) Real and equal ✓  D) Undefined',
  },
  {
    keywords: ['trigonometry', 'sin', 'cos', 'tan', 'radian', 'elevation', 'pythagoras', 'algebra'],
    title: 'Trigonometry, Algebra & Pythagoras',
    classHint: 'Class 9 & 10 Mathematics',
    simple:
      'Trigonometry connects the angles and side lengths of right-angled triangles using sine, cosine, and tangent ratios.',
    short:
      'In a right triangle: sinθ = Opp/Hyp, cosθ = Adj/Hyp, tanθ = Opp/Adj. Key identity: sin²θ + cos²θ = 1. Pythagoras theorem: c² = a² + b².',
    long:
      '• Angle Conversions: π radians = 180° (1° = π/180 rad).\n• Fundamental Identities: sin²θ + cos²θ = 1; 1 + tan²θ = sec²θ; 1 + cot²θ = csc²θ.\n• Standard Values: sin30° = ½, cos60° = ½, sin45° = cos45° = 1/√2, tan45° = 1.\n• Algebra Essentials: (a+b)² = a²+2ab+b²; a²-b² = (a-b)(a+b).',
    steps:
      'Step 1: Identify right triangle sides (Hypotenuse opposite 90°, Perpendicular opposite θ, Base adjacent θ).\nStep 2: Choose sin, cos, or tan linking known and unknown sides.\nStep 3: Substitute exact trigonometric values and simplify.',
    sampleMcq: 'MCQ Practice: Value of sin²θ + cos²θ is always:\nA) 0  B) 1 ✓  C) 2  D) -1',
  },
  {
    keywords: ['exam', 'revision', 'past paper', 'preparation', 'study plan', 'board'],
    title: 'Sindh Board Examination Revision Strategy',
    classHint: 'BISE Hyderabad & BSEK Karachi Matric',
    simple:
      'Focus on textbook definitions, labeled diagrams, numerical formulas, and timed 20-MCQ practice tests rather than memorizing random guides.',
    short:
      'Sindh Board papers divide into Section A (MCQs ~20%), Section B (Short Answers ~40%), and Section C (Detailed Long Questions/Theorems ~40%).',
    long:
      '1. Section A Mastery: Practice chapter MCQs from Sindh Textbook Board exercises and past model papers.\n2. Section B Precision: Write 3–5 crisp points with units and balanced chemical equations.\n3. Section C Presentation: Use clear subheadings, labeled pencil/ink diagrams, and boxed final answers with units.\n4. Weak-Topic Loop: Send missed quiz questions directly to your Study Planner and review within 48 hours.',
    steps:
      'Step 1: Take a 10-question diagnostic quiz in Practice Tests.\nStep 2: Send missed topics to your Study Planner.\nStep 3: Revise matching Solved Q&A and Diagrams before retesting.',
    sampleMcq: 'Exam Tip: Always show formula + substitution + SI unit in Physics/Math numericals to earn partial step marks.',
  },
];

export function runOfflineTutor(params: {
  query: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  style: AnswerStyle;
  notes: StudentNote[];
}): string {
  const q = params.query.trim().toLowerCase();

  // 1. Search saved student notes first
  const matchingNotes = params.notes.filter(
    (n) =>
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      n.chapter.toLowerCase().includes(q) ||
      q.split(/\s+/).some((w) => w.length > 3 && (n.title.toLowerCase().includes(w) || n.content.toLowerCase().includes(w)))
  );

  // 2. Match built-in topic engine
  const matchedTopic = OFFLINE_TOPICS.find((t) =>
    t.keywords.some((kw) => q.includes(kw))
  );

  // 3. Search built-in Solved Q&A, MCQs, Formulas
  const words = q.split(/\s+/).filter((w) => w.length > 2);
  const matchingQa = SOLVED_QA.filter(
    (item) =>
      (item.subject === params.subject || words.some((w) => item.question.toLowerCase().includes(w) || item.answer.toLowerCase().includes(w))) &&
      words.some((w) => item.question.toLowerCase().includes(w) || item.chapterTitle.toLowerCase().includes(w))
  ).slice(0, 2);

  const matchingMcq = MCQ_BANK.filter((m) =>
    words.some((w) => m.question.toLowerCase().includes(w) || m.topic.toLowerCase().includes(w))
  ).slice(0, 2);

  const matchingFormula = FORMULAS.find((f) =>
    words.some((w) => f.name.toLowerCase().includes(w) || f.plainDescription.toLowerCase().includes(w))
  );

  const sections: string[] = [];

  if (matchedTopic) {
    sections.push(`**${matchedTopic.title}** (${matchedTopic.classHint})`);
    if (params.style === 'simple') sections.push(matchedTopic.simple);
    else if (params.style === 'short') sections.push(matchedTopic.short);
    else if (params.style === 'long') sections.push(matchedTopic.long);
    else if (params.style === 'step-by-step') sections.push(matchedTopic.steps);
    else sections.push(matchedTopic.sampleMcq);
  }

  if (matchingFormula) {
    sections.push(
      `**Relevant Formula — ${matchingFormula.name}:** \`${matchingFormula.equation}\`\n${matchingFormula.plainDescription}\nExample: ${matchingFormula.workedExample}`
    );
  }

  if (matchingQa.length > 0 && !matchedTopic) {
    matchingQa.forEach((qa) => {
      sections.push(`**Solved Question (${qa.chapterTitle}):** ${qa.question}\n\n${qa.answer}`);
    });
  }

  if (matchingMcq.length > 0 && params.style === 'mcq') {
    matchingMcq.forEach((m) => {
      sections.push(
        `**MCQ (${m.chapterTitle}):** ${m.question}\nOptions: ${m.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join(' | ')}\n**Answer:** ${m.options[m.correctIndex]} — ${m.explanation}`
      );
    });
  }

  if (matchingNotes.length > 0) {
    const notePreview = matchingNotes
      .slice(0, 2)
      .map((n) => `• **${n.title}** (${n.subject} · Class ${n.classLevel}): ${n.content.slice(0, 180)}${n.content.length > 180 ? '...' : ''}`)
      .join('\n');
    sections.push(`**From Your Saved Notes:**\n${notePreview}`);
  }

  if (sections.length === 0) {
    return (
      `**Offline Built-in Study Tutor (Class ${params.classLevel} · ${params.subject.toUpperCase()})**\n\n` +
      `No exact offline match was found for "${params.query}". Try asking about topics such as:\n` +
      `• Biology: Photosynthesis, Cell structure, Human respiration, Neuron, Kidney\n` +
      `• Physics: Force and motion, Sound and waves, Electricity, Ohm's law\n` +
      `• Chemistry: Acids and bases, Atomic structure, Chemical bonding, Moles\n` +
      `• Mathematics: Quadratic equations, Trigonometry, Pythagoras theorem, Algebra\n\n` +
      `When connected with Gemini AI enabled on the server, full open-ended Sindh Board explanations and custom solutions are generated automatically.`
    );
  }

  return sections.join('\n\n---\n\n');
}
