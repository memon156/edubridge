import type { ClassLevel, SubjectId } from '../types/edu';

export interface CuratedStudyNote {
  id: string;
  title: string;
  subject: SubjectId;
  classLevel: ClassLevel;
  chapterId?: string;
  chapter: string;
  folder: string;
  tags: string[];
  quickSummary: string;
  sourceLabel: string;
  content: string;
  pdfUrl?: string;
  fileName?: string;
  pageCount?: number;
}

export const CURATED_STUDY_NOTES: CuratedStudyNote[] = [
  {
    id: 'cn-bio-10-ch1',
    title: 'Gaseous Exchange — Complete Revision Sheet',
    subject: 'biology',
    classLevel: '10',
    chapterId: 'bio-10-ch1',
    chapter: 'Gaseous Exchange',
    folder: 'Biology 10',
    tags: ['Alveoli', 'Breathing', 'STBB'],
    quickSummary: 'Airway pathway, mechanism of inhalation vs exhalation, and respiratory disorders.',
    sourceLabel: 'EduBridge STBB Curated Guide',
    pageCount: 4,
    content: `# Gaseous Exchange (Class 10 Biology)

## Airway Pathway
- Nostrils & Nasal Cavity (warmed, moistened, filtered by mucus & cilia)
- Pharynx → Larynx → Trachea (C-shaped cartilaginous rings)
- Bronchi → Bronchioles → **Alveoli**

## Mechanism of Breathing
- **Inspiration**: Diaphragm contracts (flattens), ribcage moves up/out, thoracic volume increases, pressure drops, air rushes in.
- **Expiration**: Diaphragm relaxes (dome-shaped), ribcage moves down/in, pressure increases, air exits.

## Exam Tip
Draw a neat labeled diagram of alveoli and capillaries for full Section C marks.`,
  },
  {
    id: 'cn-phy-9-ch2',
    title: 'Kinematics & Equations of Motion Notes',
    subject: 'physics',
    classLevel: '9',
    chapterId: 'phy-9-ch2',
    chapter: 'Kinematics',
    folder: 'Physics 9',
    tags: ['Graphs', 'Equations of Motion', 'Numericals'],
    quickSummary: 'Scalars vs vectors, slope/area of graphs, and all three equations of motion.',
    sourceLabel: 'EduBridge STBB Curated Guide',
    pageCount: 5,
    content: `# Kinematics (Class 9 Physics)

## Three Equations of Motion (Uniform Acceleration)
1. **v = u + at**
2. **s = ut + ½at²**
3. **2as = v² - u²**

## Graph Rules
- Slope of **distance-time** graph = Speed
- Slope of **velocity-time** graph = Acceleration
- Area under **velocity-time** graph = Distance / Displacement`,
  },
  {
    id: 'cn-chm-10-ch2',
    title: 'Acids, Bases, Salts & pH Scale Summary',
    subject: 'chemistry',
    classLevel: '10',
    chapterId: 'chm-10-ch2',
    chapter: 'Acids, Bases and Salts',
    folder: 'Chemistry 10',
    tags: ['pH', 'Arrhenius', 'Lewis'],
    quickSummary: 'Comparison of acid-base theories, neutralization reactions, and pH scale values.',
    sourceLabel: 'EduBridge STBB Curated Guide',
    pageCount: 3,
    content: `# Acids, Bases and Salts (Class 10 Chemistry)

## Acid-Base Theories
- **Arrhenius**: Acids produce H⁺ ions; bases produce OH⁻ ions in aqueous solution.
- **Bronsted-Lowry**: Acids donate protons (H⁺); bases accept protons.
- **Lewis**: Acids accept electron pairs; bases donate electron pairs.

## pH Scale
- pH < 7 → Acidic
- pH = 7 → Neutral (pure water)
- pH > 7 → Basic / Alkaline`,
  },
  {
    id: 'cn-mth-10-ch2',
    title: 'Quadratic Equations & Discriminant Guide',
    subject: 'mathematics',
    classLevel: '10',
    chapterId: 'mth-10-ch2',
    chapter: 'Theory of Quadratic Equations',
    folder: 'Mathematics 10',
    tags: ['Discriminant', 'Roots', 'Formula'],
    quickSummary: 'Formula derivation, nature of roots via Δ = b² - 4ac, and Vieta relations.',
    sourceLabel: 'EduBridge STBB Curated Guide',
    pageCount: 4,
    content: `# Theory of Quadratic Equations (Class 10 Maths)

## Standard Form & Quadratic Formula
For **ax² + bx + c = 0** (a ≠ 0):
- **x = (-b ± √(b² - 4ac)) / 2a**

## Nature of Roots (Δ = b² - 4ac)
- Δ > 0 and perfect square → Real, rational, unequal
- Δ > 0 and not perfect square → Real, irrational, unequal
- Δ = 0 → Real and equal
- Δ < 0 → Complex / imaginary conjugates`,
  },
];
