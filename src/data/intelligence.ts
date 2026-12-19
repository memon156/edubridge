import type { PaperIntelligenceDataset } from '../types/edu';

const SAMPLE_NOTE =
  'Illustrative syllabus-emphasis dataset modeled on STBB textbook weightage and typical BISE Hyderabad / BSEK Karachi paper patterns. Upload official past papers to analyze your local archive distribution.';

export const PAPER_INTELLIGENCE_DATASETS: PaperIntelligenceDataset[] = [
  {
    subject: 'biology',
    classLevel: '10',
    isSampleData: true,
    methodologyNote: SAMPLE_NOTE,
    topics: [
      { id: 'bi-10-1', topic: 'Human Respiratory System & Alveoli', chapter: 'Gaseous Exchange', frequencyScore: 92, appearancesInSample: 8, questionTypes: ['MCQ', 'Short', 'Long'], priority: 'High', revisionTip: 'Practice labeled diagram and inspiration vs expiration table.' },
      { id: 'bi-10-2', topic: 'Nephron Structure & Urine Formation', chapter: 'Homeostasis', frequencyScore: 88, appearancesInSample: 7, questionTypes: ['MCQ', 'Short', 'Long'], priority: 'High', revisionTip: 'Memorize ultrafiltration, reabsorption, and secretion steps.' },
      { id: 'bi-10-3', topic: 'Reflex Arc & Human Brain Lobes', chapter: 'Coordination and Control', frequencyScore: 80, appearancesInSample: 6, questionTypes: ['MCQ', 'Short'], priority: 'Medium', revisionTip: 'Trace sensory → interneuron → motor neuron pathway cleanly.' },
      { id: 'bi-10-4', topic: 'Stomatal Exchange in Plants', chapter: 'Gaseous Exchange', frequencyScore: 65, appearancesInSample: 4, questionTypes: ['MCQ', 'Short'], priority: 'Foundational', revisionTip: 'Contrast daytime photosynthesis with night-time respiration.' },
    ],
  },
  {
    subject: 'physics',
    classLevel: '9',
    isSampleData: true,
    methodologyNote: SAMPLE_NOTE,
    topics: [
      { id: 'ph-9-1', topic: 'Equations of Motion Derivations', chapter: 'Kinematics', frequencyScore: 94, appearancesInSample: 9, questionTypes: ['MCQ', 'Short', 'Long'], priority: 'High', revisionTip: 'Sketch velocity-time graph clearly before splitting rectangle/triangle area.' },
      { id: 'ph-9-2', topic: 'Newton’s Laws & Momentum Numericals', chapter: 'Dynamics', frequencyScore: 86, appearancesInSample: 7, questionTypes: ['MCQ', 'Short', 'Long'], priority: 'High', revisionTip: 'Always list Given, Formula, Substitution, and SI Units.' },
      { id: 'ph-9-3', topic: 'Kinetic & Potential Energy', chapter: 'Work and Energy', frequencyScore: 76, appearancesInSample: 5, questionTypes: ['MCQ', 'Short'], priority: 'Medium', revisionTip: 'Verify unit conversions from g/km to kg/m before calculating KE.' },
    ],
  },
  {
    subject: 'physics',
    classLevel: '10',
    isSampleData: true,
    methodologyNote: SAMPLE_NOTE,
    topics: [
      { id: 'ph-10-1', topic: 'Ohm’s Law & Resistor Combinations', chapter: 'Current Electricity', frequencyScore: 91, appearancesInSample: 8, questionTypes: ['MCQ', 'Short', 'Long'], priority: 'High', revisionTip: 'Solve both series and parallel equivalent resistance circuits.' },
      { id: 'ph-10-2', topic: 'Wave Equation (v = fλ) & SHM', chapter: 'SHM and Waves', frequencyScore: 84, appearancesInSample: 6, questionTypes: ['MCQ', 'Short'], priority: 'High', revisionTip: 'Distinguish transverse vs longitudinal waves with examples.' },
    ],
  },
  {
    subject: 'chemistry',
    classLevel: '10',
    isSampleData: true,
    methodologyNote: SAMPLE_NOTE,
    topics: [
      { id: 'ch-10-1', topic: 'Acid-Base Theories & pH Scale', chapter: 'Acids, Bases and Salts', frequencyScore: 90, appearancesInSample: 8, questionTypes: ['MCQ', 'Short', 'Long'], priority: 'High', revisionTip: 'Prepare a comparison chart for Arrhenius, Bronsted-Lowry, and Lewis.' },
      { id: 'ch-10-2', topic: 'Solvay & Haber Processes', chapter: 'Chemical Industries', frequencyScore: 82, appearancesInSample: 6, questionTypes: ['Short', 'Long'], priority: 'Medium', revisionTip: 'Revise balanced chemical equations and raw materials.' },
    ],
  },
  {
    subject: 'mathematics',
    classLevel: '10',
    isSampleData: true,
    methodologyNote: SAMPLE_NOTE,
    topics: [
      { id: 'mt-10-1', topic: 'Quadratic Formula & Discriminant', chapter: 'Theory of Quadratic Equations', frequencyScore: 95, appearancesInSample: 9, questionTypes: ['MCQ', 'Short', 'Long'], priority: 'High', revisionTip: 'Double-check negative signs inside b² - 4ac.' },
      { id: 'mt-10-2', topic: 'De Morgan’s Laws & Venn Diagrams', chapter: 'Algebraic Manipulation and Sets', frequencyScore: 83, appearancesInSample: 6, questionTypes: ['Short', 'Long'], priority: 'Medium', revisionTip: 'Shade LHS and RHS Venn diagrams neatly side by side.' },
    ],
  },
];
