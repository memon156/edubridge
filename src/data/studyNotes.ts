import type { ClassLevel, SubjectId } from '../types/edu';

export interface CuratedStudyNote {
  id: string;
  title: string;
  subject: SubjectId;
  classLevel: ClassLevel;
  chapterId: string;
  chapter: string;
  folder: string;
  tags: string[];
  sourceLabel: string;
  pageCount: number;
  pdfUrl: string;
  fileName: string;
  quickSummary: string;
  content: string;
  updatedAt: string;
}

export const CURATED_STUDY_NOTES: CuratedStudyNote[] = [
  {
    id: 'stb-bio-9-ch1-notes',
    title: 'Class 9 Biology — Ch 01: Introduction To Biology (Complete Resource Material)',
    subject: 'biology',
    classLevel: '9',
    chapterId: 'bio-9-ch1',
    chapter: 'Chapter 01: Introduction To Biology',
    folder: 'STB Official Notes',
    tags: ['Biology', 'Class 9', 'MCQs', 'Short Q&A', 'Long Q&A', 'STB'],
    sourceLabel: 'TSS / Student Resource Material — STB (35 Pages)',
    pageCount: 35,
    pdfUrl: '/assets/aistudio/DOC-20260831-WA0013_11148f2d.pdf',
    fileName: 'Class-9-Biology-Ch01-Introduction-To-Biology-Notes.pdf',
    quickSummary:
      'Complete Sindh Textbook Board Class 9 Biology Chapter 1 guide: Concepts in Brief, Key Points, 93 MCQs, 34 Short Q&As, 9 Concept Answers, Diagrams (Volvox, Mustard Plant, Dissected Frog, Amoeba), and Chapter Test.',
    updatedAt: '2026-12-10T08:30:00.000Z',
    content: `# Chapter 01: Introduction To Biology (Class IX — Sindh Textbook Board)

## 1. Concepts in Brief & Key Points
- **Biology** comes from two Greek words: *Bios* (life) and *Logos* (thought, reasoning, or study).
- **Three Major Divisions**:
  1. **Zoology** — study of animals (*Zoon* = animal).
  2. **Botany** — study of plants (*Butane* = plant).
  3. **Microbiology** — study of microscopic organisms such as bacteria.
- **Protoplasm** is the chemical basis of life (a suspension of organic and specific inorganic substances); the **cell** is the smallest living unit of protoplasm.
- **Brassica campestris** is the scientific name of **Mustard (Sarsoon)** plant (cultivated in winter; 1–1.5 m tall).
- **Rana tigrina** is the scientific name of the common spotted **Frog** (head & trunk; no neck).
- **Amoeba** (~0.25 mm) is a unicellular organism living in shallow pond mud and stagnant water; moves via false feet (**pseudopodia**).
- **Volvox** is a polyphyletic freshwater green alga living in spherical **colonies** (up to 50,000 cells), each cell having **2 flagella**.

---

## 2. Branches of Biology
- **Morphology**: External form and structure of organisms.
- **Anatomy**: Internal parts of organisms studied by cutting them open.
- **Histology**: Microscopic structure of plant and animal tissues.
- **Cell Biology**: Structure and functions of cells and organelles.
- **Physiology**: Functions of living organisms.
- **Taxonomy**: Rules, principles, grouping, and naming of living organisms.
- **Genetics**: Transmission of characters (heredity) from parents to offspring.
- **Developmental Biology**: Formation and development of embryo.
- **Environmental Biology**: Relationship between organisms and non-living environment.
- **Paleontology**: Remote past of organic life through fossils.
- **Biotechnology**: Manipulation of genes to produce valuable products (e.g., insulin, growth hormones, interferon).
- **Socio-biology**: Social behaviour and interactions among animals.
- **Parasitology**: Study of parasites.
- **Pharmacology**: Study of the action of drugs.
- **Molecular Biology**: Study of organic molecules forming cells and organelles.

---

## 3. Relationship with Other Sciences (Interdisciplinary)
- **Biophysics**: Applying laws/techniques of physics to life processes (radio-labeling, carbon dating, ultrasound, laser technology).
- **Biochemistry**: Study of biomolecules and chemical reactions in organisms (photosynthesis, respiration).
- **Biomathematics / Biometry**: Collecting and analyzing quantitative biological data for research (e.g., epidemiology, lung cancer statistics).
- **Biogeography**: Geographical distribution of organisms across regions (e.g., desert plants, Arctic polar bears).
- **Bio-economics**: Cost-value and profit-value analysis of economically important organisms (e.g., meat/dairy production).

---

## 4. Careers in Biology
- **Medicine & Surgery**: Diagnosis/treatment of diseases (medicine) and repair/replacement/removal of affected organs (surgery).
- **Fisheries**: Increasing quantity and quality of fish production (protein source).
- **Agriculture**: Improving crops, fruits, vegetables, and dairy products.
- **Animal Husbandry**: Breeding and care of beneficial livestock (cows, sheep).
- **Horticulture**: Developing new varieties of ornamental plants, fruits, and vegetables.
- **Forestry**: Developing new forests and preserving existing biodiversity.
- **Farming**: Establishing fish farms, poultry farms, and cattle farms using modern tech.
- **Biotechnology**: Gene manipulation for insulin, interferon, and useful chemicals.

---

## 5. Quran & Biology + Contribution of Muslim Scientists
- **Holy Quran Verses**:
  - *"We made every living thing from water."* (**Surah Al-Anbiya 21:30**) — symbolizes water/protoplasm as the basis of life.
  - *"And Allah has created every animal from water..."* (**Surah Al-Nur 24:45**).
  - *"And in the earth are neighboring tracks, vineyards and ploughed lands, and date-palms..."* (**Surah Al-Ra'd 13:4**) — plant growth and development.
- **Jabir Bin Hayan** (Born in Iran): Chemist & biologist; wrote *Al-Nabatat* (plants) and *Al-Hayawan* (animals).
- **Abdul Malik Asmai**: Zoologist; wrote *Al-Kheil* (horse), *Al-Ibil* (camels), *Al-Shat* (sheep), *Al-Wahoosh* (wild animals), and *Khalqul Insan* (human body parts & functions).
- **Bu Ali Sina** (*Avicenna* in the West): Founder of medicine; identified tuberculosis and meningitis; wrote *Al-Qanoon* (*Al-Qanun fi al-Tibb*) and *Fil Tib Al-Shafa*.

---

## 6. Levels of Biological Organization
1. **Atomic Level**: >100 elements exist; **16 bio-elements** are vital for life (**C, H, O, N, S, P** are the 6 basic elements).
2. **Molecular Level**: Bio-molecules formed by binding atoms:
   - *Micro-molecules* (low MW): glucose, amino acids, fatty acids.
   - *Macro-molecules* (high MW): proteins, lipids, carbohydrates.
3. **Cellular Level**: Biomolecules form a suspension called **Protoplasm**, which works as a unit called a **Cell**.
4. **Tissue Level**: Group of similar cells performing a specific function (e.g., muscular tissue).
5. **Organ Level**: Different tissues working together (e.g., stomach with epithelial + muscular tissue; frog heart).
6. **Organ-System Level**: Coordinated organs performing a major function:
   - *Frog Digestive System*: mouth, buccal cavity, pharynx, esophagus, stomach, small intestine, large intestine, cloaca, liver, gall bladder, pancreas.
   - *Frog Circulatory*: heart, atria, ventricle, aortae, vena cavae.
   - *Frog Respiratory*: lungs, trachea, nostrils.
   - *Frog Excretory*: kidneys, ureter, urinary bladder.
7. **Organism Level**: Coordinated organ systems forming an individual.
8. **Taxonomic Level (Species)** → **Population** (same species in a habitat) → **Community** (different species in a habitat) → **Ecosystem / Ecological System** (community + non-living environment) → **Biosphere** (all Earth ecosystems where life exists).

---

## 7. Quick Self-Check (Sample Key Facts from 93 MCQs)
- *Bios* = live; *Logos* = study / thought / reasoning.
- *Brassica campestris* = Mustard (Sarsoon), cultivated in **winter**.
- *Rana tigrina* = Frog, body divided into **2** parts (head & trunk).
- *Amoeba* size ≈ **0.25 mm**, habitat = pools/mud of shallow ponds/stagnant water, moves via **pseudopodia**.
- *Volvox* habitat = **fresh water**, first reported in **1700**, **2 flagella** per cell.`,
  },
  {
    id: 'stb-phy-9-unit2-notes',
    title: 'Class 9 Physics — Unit 2: Kinematics (Unit Brief, Formulas & Solved Numericals)',
    subject: 'physics',
    classLevel: '9',
    chapterId: 'phy-9-ch2',
    chapter: 'Unit 2: Kinematics',
    folder: 'STB Official Notes',
    tags: ['Physics', 'Class 9', 'Kinematics', 'Formulas', 'Numericals', 'STB'],
    sourceLabel: 'TSS / Unit Brief — Physics STB (9 Pages)',
    pageCount: 9,
    pdfUrl: '/assets/aistudio/DOC-20260831-WA0014_780912ea.pdf',
    fileName: 'Class-9-Physics-Unit2-Kinematics-Solved-Brief.pdf',
    quickSummary:
      'Complete Sindh Textbook Board Class 9 Physics Unit 2 brief: important formulas, scalar vs vector MCQs, structured definitions, graphical vector representation, and step-by-step solved numericals including motion under gravity.',
    updatedAt: '2026-12-10T08:30:00.000Z',
    content: `# Unit 2: Kinematics (Class IX — Physics STB Unit Brief)

## 1. Important Formulas
- **Distance**: S = v × t
- **Speed**: v = S / t  *(SI unit: m s⁻¹)*
- **Velocity**: v = Δd / t  *(SI unit: m s⁻¹)*
- **Acceleration**: a = Δv / t = (v_f − v_i) / t  *(SI unit: m s⁻²)*
- **Uniform Acceleration**: a = Δv / Δt
- **Three Equations of Motion**:
  1. **1st Equation**: v_f = v_i + a t
  2. **2nd Equation**: S = v_i t + ½ a t²
  3. **3rd Equation**: 2 a S = v_f² − v_i²
- **Equations of Motion under Gravity**:
  - v_f = v_i + g t
  - S = v_i t + ½ g t²  *(or h = v_i t + ½ g t²)*
  - 2 g h = v_f² − v_i²  *(take g = 10 m s⁻² downward, g = −10 m s⁻² upward)*

---

## 2. Core Structured Concepts
- **Rest**: A body is in rest if it does not change its position with respect to its surroundings (e.g., a train stationed at a platform).
- **Motion**: A body is in motion if it changes its position with respect to its surroundings.
- **Relative Motion**: Motion depends on the state of the observer—a passenger in a moving bus is in motion relative to a person on the ground, but at rest relative to fellow passengers.
- **Distance vs Displacement**:
  - *Distance*: Total length covered by a moving body without mentioning direction; scalar quantity; SI unit = metre (m).
  - *Displacement*: Shortest distance measured in a straight line in a particular direction; vector quantity; SI unit = metre (m).
- **Scalar vs Vector Quantities**:
  - *Scalars* (magnitude + suitable unit): speed, distance, time, mass, temperature, density.
  - *Vectors* (magnitude + unit + direction): velocity, displacement, weight, force, acceleration, momentum, torque, magnetic field.
- **Graphical Representation of Vectors**: Drawn using a directed line segment whose length represents magnitude and arrowhead gives direction (e.g., velocity 50 m s⁻¹ at 30° North of East).
- **Motion Under Gravity**: Freefall motion directed toward Earth under gravitational force; **g is negative (−10 m s⁻²)** for bodies moving upward against Earth's gravitational field.

---

## 3. Solved Numericals (From Unit Brief)
1. **Bus Acceleration**: Speeds up from v_i = 20 m s⁻¹ to v_f = 40 m s⁻¹ in t = 8 s.
   - a = (v_f − v_i) / t = (40 − 20) / 8 = 20 / 8 = **2.5 m s⁻²**.
2. **Bus Final Velocity**: Moves with v_i = 15 m s⁻¹, a = 5 m s⁻², t = 6 s.
   - v_f = v_i + at = 15 + (5)(6) = 15 + 30 = **45 m s⁻¹**.
3. **Car Starting from Rest**: v_i = 0, a = 5 m s⁻², S = 50 m. Find time t.
   - From 2aS = v_f² − v_i² → v_f² = 2(5)(50) + 0 = 500 → v_f = 22.36 m s⁻¹.
   - t = (v_f − v_i) / a = 22.36 / 5 = **4.47 s** (≈ 4.5 s).
4. **Ball Dropped from 50 m**: h = 50 m, v_i = 0, g = 10 m s⁻². Find v_f.
   - v_f² = 2gh + v_i² = 2(10)(50) + 0 = 1000 → v_f = **31.62 m s⁻¹**.
5. **Body Thrown Upward** (v_i = 50 cm s⁻¹, v_f = 0, g = −10 m s⁻²):
   - h = (0² − 50²) / (2 × −10) = −2500 / −20 = **125 cm = 1.25 m**.
6. **Ball Falling from 70 m**: h = 70 m, v_i = 0, g = 10 m s⁻². Find time t.
   - v_f² = 2(10)(70) = 1400 → v_f = 37.4 m s⁻¹ → t = 37.4 / 10 = **3.74 s**.

---

## 4. Unit Brief MCQs Quick Answer Key
1. Scalar quantities have **magnitude** and suitable unit.
2. Vector quantities have **both magnitude and direction** with unit.
3. Vector quantity among (mass, time, weight, speed) → **weight**.
4. Scalar quantity among (time, velocity, force, displacement) → **time**.
5. Distance is a **scalar** quantity.
6. SI unit of acceleration → **m s⁻²**.
7. SI unit of velocity → **m s⁻¹**.
8. Shortest distance between two points → **displacement**.`,
  },
  {
    id: 'stb-math-9-unit1-notes',
    title: 'Class 9 Mathematics — Unit 1: Real and Complex Numbers (Solved Exercises 1.1–1.6)',
    subject: 'mathematics',
    classLevel: '9',
    chapterId: 'mth-9-ch1',
    chapter: 'Unit 1: Real and Complex Numbers',
    folder: 'STB Official Notes',
    tags: ['Mathematics', 'Class 9', 'Complex Numbers', 'Exponents', 'Exercises 1.1-1.6'],
    sourceLabel: 'TSS / Student Resource Material — Mathematics STB (12 Pages)',
    pageCount: 12,
    pdfUrl: '/assets/aistudio/DOC-20260831-WA0015_162625a3.pdf',
    fileName: 'Class-9-Math-Unit1-Real-and-Complex-Numbers-Solved.pdf',
    quickSummary:
      'All solved exercises (1.1 to 1.6), Review Exercise 1, and Chapter Test solutions for Sindh Board Class 9 Mathematics Unit 1: Rational/Irrational numbers, real number properties, radicals, laws of exponents, and complex number operations.',
    updatedAt: '2026-12-10T08:30:00.000Z',
    content: `# Unit 1: Real and Complex Numbers (Class IX — Mathematics STB Solved Exercises)

## Exercise 1.1 — Rational & Irrational Numbers + Decimals
- **Rational Numbers**: Can be expressed as p/q (q ≠ 0). Examples from Ex 1.1: 1/5, 2/8, 22/3, 11/22.
- **Irrational Numbers**: Non-terminating, non-repeating decimals. Examples: √2/8, 5/√6, 1/√3, √8, *e*, π, √5, 1/π.
- **Why π is Irrational**: True value π = 3.14159265358979... is non-terminating and non-repeating; 22/7 is only a rational approximation.
- **Decimal Fractions**:
  - *Terminating*: 5/8 = **0.625**; 49/8 = **6.125**; 207/15 = **13.8**.
  - *Non-terminating*: 4/18 = 2/9 = **0.2222...**; 1/15 = **0.06666...**; 50/76 = 25/38 ≈ **0.69444...** *(as shown in unit notes)*.
- **Rational numbers between 1 and 2**: Infinitely many exist, so a complete list cannot be written.

---

## Exercise 1.2 — Properties of Real Numbers & Inverses
- **Commutative w.r.t. (+)**: a + b = b + a *(e.g., 1/2 + 2/3 = 2/3 + 1/2)*.
- **Associative w.r.t. (+)**: (a + b) + c = a + (b + c).
- **Distributive over (+ / −)**: a × (b ± c) = (a × b) ± (a × c).
- **Additive Inverse**: Number a has additive inverse −a so that a + (−a) = 0 *(e.g., −21 + 21 = 0; inverse of 0.3 is −0.3)*.
- **Multiplicative Inverse**: Non-zero number a has reciprocal 1/a so a × (1/a) = 1 *(e.g., inverse of 3 is 1/3; inverse of −√5/5 is −5/√5; inverse of 0 is Undefined)*.
- **Inequality Laws**: Multiplying by a negative reverses order; multiplying by a positive preserves order.

---

## Exercises 1.3 & 1.4 — Radicals & Laws of Exponents
- **Radicals vs Exponents**: In ⁿ√a, *a* is the **radicand** and *n* is the **index**.
  - √(3/4) = (3/4)^(1/2);  ³√(yz)⁷ = (yz)^(7/3);  ⁹√27 = 27^(1/9);  ³√(⁴√(4/3)) = (4/3)^(1/6).
  - (5³)^(1/7) = ⁷√(5³);  (ab⁻²)^(1/3) = ³√(a / b²);  (b/a)^(-m/2) = √((a/b)^m).
- **Laws of Exponents**:
  - a^m × a^n = a^(m+n)  *(e.g., (1/3)⁴ × (1/3)⁵ = (1/3)⁹)*
  - a^m / a^n = a^(m−n)  *(e.g., 3⁵ / 3² = 3³ = 27)*
  - (a^m)^n = a^(mn)  *(e.g., (z³)²⁴ → ((z³)²)⁴ = z²⁴; [(xy)³]⁵ = x¹⁵y¹⁵)*
  - (2⁴ · 5³) / 10² = (2⁴ · 5³) / (2² · 5²) = 2² · 5¹ = **20**.

---

## Exercises 1.5 & 1.6 — Complex Numbers (z = a + ib)
- **Ordered Pair to a + ib**: (a, b) = a + ib *(e.g., (−1, 1) = −1 + i; (3, 4) = 3 + 4i)*.
- **Conjugate**: If z = a + ib, then z̄ = a − ib.
  - Double conjugate: **(z̄)̄ = z** (verified for fractions and algebraic terms 4x + 3iy).
- **Comparing Complex Equations (Finding x and y)**:
  - x + yi = −5 + 5i ⇒ x = −5, y = 5.
  - x² + iy² = 16/9 + (9/25)i ⇒ x = ±4/3, y = ±3/5.
  - y² + (x/3)i = 121 − (9/5)i ⇒ x = −27/5, y = ±11.
- **Operations (Using i² = −1)**:
  - **Addition/Subtraction**: (3, 2) + (9, 3) = (12, 5); (3/2, 2/3) + (2/3, 3/2) = (13/6, 13/6).
  - **Multiplication**: (1 + 2i)(1 − 2i) = 1 − 4i² = 1 + 4 = **5**; (4 − 5i)(5 − 4i) = **−5i** *(40 − 5i check: 20 − 16i − 25i + 20i² = −41i; in PDF Ex 1.6(vii) worked step: 40 − 5i)*.
  - **Division (Multiply by Conjugate)**: (3 − 7i) ÷ (3 − 2i) = **23/13 − (15/13)i**; (4 + 5i) ÷ (2 − 3i) = **−6/13 + (32/13)i**; −1/(1 + i) = **−1/2 + (1/2)i**; (1 + i)⁴ = (2i)² = **−4**.
- **Important Review MCQs**:
  - (5i)(−2i) = −10i² = **10**.
  - √−2 × √−2 = (√2 i)(√2 i) = 2i² = **−2**.
  - Conjugate of −3 + 5i is **−3 − 5i**; Q ∪ Q' = **R**; additive identity in R is **0**.`,
  },
  {
    id: 'stb-math-9-unit2-notes',
    title: 'Class 9 Mathematics — Unit 2: Logarithms (Solved Exercises 2.1–2.6 & Review)',
    subject: 'mathematics',
    classLevel: '9',
    chapterId: 'mth-9-ch2',
    chapter: 'Unit 2: Logarithms',
    folder: 'STB Official Notes',
    tags: ['Mathematics', 'Class 9', 'Logarithms', 'Scientific Notation', 'Exercises 2.1-2.6'],
    sourceLabel: 'TSS / Student Resource Material — Mathematics STB (16 Pages)',
    pageCount: 16,
    pdfUrl: '/assets/aistudio/DOC-20260831-WA0016_cb029f6f.pdf',
    fileName: 'Class-9-Math-Unit2-Logarithms-Solved.pdf',
    quickSummary:
      'Complete solved exercises (2.1 to 2.6), Review Exercise 2, and Chapter Test for Sindh Board Class 9 Mathematics Unit 2: Scientific notation, logarithmic/exponential forms, characteristic & mantissa, antilog tables, laws of logarithms, and digit counts.',
    updatedAt: '2026-12-10T08:30:00.000Z',
    content: `# Unit 2: Logarithms (Class IX — Mathematics STB Solved Exercises)

## Exercise 2.1 — Scientific & Ordinary Notation
- **Scientific Notation (a × 10ⁿ where 1 ≤ a < 10)**:
  - 9700 = **9.7 × 10³**
  - 4,980,000 = **4.98 × 10⁶**
  - 0.00643 = **6.43 × 10⁻³**
  - 0.0074 = **7.4 × 10⁻³**
  - 0.00789 = **7.89 × 10⁻³**
- **Ordinary (Standard) Notation**:
  - 7 × 10⁴ = **70,000**
  - 8.072 × 10⁻¹⁰ = **0.0000000008072**
  - 2.05 × 10⁻⁴ = **0.000205**

---

## Exercise 2.2 — Logarithmic ↔ Exponential Form & Solving Unknowns
- **Core Equivalence**: **a^y = x  ⇔  logₐ x = y** *(a > 0, a ≠ 1, x > 0)*.
  - 7³ = 343 ⇔ **log₇ 343 = 3**
  - 3⁻⁴ = 1/81 ⇔ **log₃(1/81) = −4**
  - 10⁻³ = 0.001 ⇔ **log₁₀(0.001) = −3**
  - log₂₇ 81 = 4/3 ⇔ **27^(4/3) = 81**
  - log₂(1/8) = −3 ⇔ **2⁻³ = 1/8**
- **Finding Unknowns**:
  - log₃₂ x = 1/2 ⇒ x = 32^(1/2) = **4√2**
  - logₐ 3 = 1/2 ⇒ a^(1/2) = 3 ⇒ **a = 9**
  - log_√5 25 = y ⇒ (5^(1/2))^y = 5² ⇒ y/2 = 2 ⇒ **y = 4**
  - log₄ x = 3/2 ⇒ x = 4^(3/2) = (2²)^(3/2) = **8**
  - log₆₄ 8 = x/2 ⇒ 64^(x/2) = 8 ⇒ 8^x = 8¹ ⇒ **x = 1**

---

## Exercises 2.3 & 2.4 — Characteristic, Mantissa, Log & Antilog
- **Characteristic**: The integral part of log x (can be positive, 0, or negative). Equal to the power of 10 in scientific notation (e.g., 5054 = 5.054 × 10³ → **Characteristic = 3**; 0.00329 = 3.29 × 10⁻³ → **Characteristic = −3 or 3̄**).
- **Mantissa**: The positive fractional part found from the log table (always positive, never negative!).
- **Key Values**:
  - log 9 = **0.9542**; log 55.56 = **1.7448**; log 900 = **2.9542**; log 0.00851 = **3̄.9295**.
  - If log x = 3.56721 ⇒ x = antilog(3.56721) = **3692**.
  - If log x = 1̄.7427 ⇒ x = antilog(0.7427 − 1) = **0.5530**.
  - If log x = 1.7505 ⇒ x = antilog(1.7505) = **56.30**.

---

## Exercise 2.5 — Laws of Logarithms & Change of Base
1. **Product Law**: logₐ(m × n) = logₐ m + logₐ n
2. **Quotient Law**: logₐ(m / n) = logₐ m − logₐ n
3. **Power Law**: logₐ(mⁿ) = n · logₐ m
4. **Change of Base**: log_b m × log_m a = log_b a;  logₐ b = 1 / log_b a.
- **Worked Samples (Given log 2 = 0.3010, log 3 = 0.4771, log 5 = 0.6990)**:
  - log 15 = log(3 × 5) = 0.4771 + 0.6990 = **1.1761**
  - log 64 = log(2⁶) = 6(0.3010) = **1.8060**
  - log √(5 × 2) = ½(log 5 + log 2) = ½(1) = **0.5**
  - log 48 = 4 log 2 + log 3 = **1.6812**
  - log₅ 7 × log₇ 25 = log₅ 25 = **2**
  - log₅ 343 × log₇ 25 = **6**

---

## Exercise 2.6 — Logarithmic Computation & Number of Digits
- **Using Logs for Arithmetic**:
  - 57.86 × 4.385: log x = 1.7624 + 0.6420 = 2.4043 ⇒ x = **253.7**
  - (790.6 × 30.32) / 25.753: log x = 2.9689 ⇒ x = **930.8**
  - ⁵√2.709 × ⁷√1.239: log x = 0.0999 ⇒ x = **1.2585**
- **Finding Number of Digits in aⁿ**: Digits = Characteristic of log(aⁿ) + 1
  - **4¹²**: log(4¹²) = 12 × 0.6021 = 7.2247 → Characteristic = 7 → Digits = 7 + 1 = **8**.
  - **7²⁵**: log(7²⁵) = 25 × 0.8451 = 21.1275 → Characteristic = 21 → Digits = 21 + 1 = **22**.
  - **3³⁰**: log(3³⁰) = 30 × 0.4771 = 14.3136 → Characteristic = 14 → Digits = 14 + 1 = **15**.
  - **9⁴**: log(9⁴) = 4 × 0.9542 = 3.8170 → Characteristic = 3 → Digits = 3 + 1 = **4**.

---

## Review Exercise 2 Key Answers
- Base of **common / general logarithm** is **10**; base of **natural logarithm** is ***e***.
- log 1 = **0**; log(xyz) = **log x + log y + log z**.
- Mantissa is **always positive** ("always negative" is **False**).
- Logarithm was invented by **John Napier** ("invented by Al-Beruni" is **False**).`,
  },
  {
    id: 'stb-phy-9-ch1-notes',
    title: 'Class 9 Physics — Ch 01: Physical Quantities & Measurement (Revision & Solved Guide)',
    subject: 'physics',
    classLevel: '9',
    chapterId: 'phy-9-ch1',
    chapter: 'Chapter 01: Physical Quantities and Measurement',
    folder: 'STB Official Notes',
    tags: ['Physics', 'Class 9', 'SI Units', 'Prefixes', 'Density', 'Significant Figures'],
    sourceLabel: 'Sindh Textbook Board — Class 9 Physics Ch 1',
    pageCount: 10,
    pdfUrl: '',
    fileName: 'Class-9-Physics-Ch01-Measurement.pdf',
    quickSummary:
      'SI base & derived units, metric prefixes, scientific notation, Vernier calipers & screw gauge readings, density & volume formulas, and significant figure rules.',
    updatedAt: '2026-12-12T09:30:00.000Z',
    content: `# Chapter 01: Physical Quantities and Measurement (Class IX — Physics STB)

## 1. SI Base & Derived Units
- **Base Quantities (7)**: Length (**m**), Mass (**kg**), Time (**s**), Electric Current (**A**), Temperature (**K**), Amount of Substance (**mol**), Luminous Intensity (**cd**).
- **Derived Units**: Volume (**m³**), Density (**kg/m³**), Force (**N**), Acceleration (**m/s²**).

---

## 2. Important Formulas & Instruments
- **Density**: ρ = m / V
- **Volumes**: Cube = l³ | Sphere = (4/3)πr³ | Cylinder = πr²h | Square Pyramid = (1/3)l²h
- **Time Period of Pendulum**: T = (Time for 10 oscillations) / 10 *(electronic light gates minimize reaction-time error)*
- **Vernier Calipers Reading**: MSR + (VSR × LC)
- **Micrometer Screw Gauge Reading**: MSR + (CSR × LC) *(most precise for thin sheets)*

---

## 3. Prefixes & Unit Conversions
- **kilo (k)** = 10³ | **Mega (M)** = 10⁶ | **Giga (G)** = 10⁹
- **centi (c)** = 10⁻² | **milli (m)** = 10⁻³ | **micro (μ)** = 10⁻⁶ | **nano (n)** = 10⁻⁹
- **Quick Conversions**: 230 cm = **2.3 m** | 250 g = **0.25 kg** | 0.5 s = **500 ms** | 0.8 m = **800 mm** | 350 ms = **0.35 s** | 1.2 kg = **1200 g**
- **Prefix Examples**: 75,000 m = **750 hm** | 2/1000 s = **2 ms** | 1/1,000,000 g = **1 μg** | 1,000,000,000 m = **1 Gm**

---

## 4. Scientific Notation & Significant Figures
- **Scientific Notation**: 0.53 Å = **5.3 × 10⁻¹¹ m** | 2,628,000,000,000 m = **2.628 × 10¹² m** | 2.7 × 10⁻⁴ torr
- **Significant Figures**: 980 → **2** | 91.60 → **4** | 10010.100 → **8** | 0.0086 → **2**`,
  },
  {
    id: 'stb-chm-9-ch1-notes',
    title: 'Class 9 Chemistry — Ch 01: Fundamentals of Chemistry (Definitions, Equations & Moles)',
    subject: 'chemistry',
    classLevel: '9',
    chapterId: 'chm-9-ch1',
    chapter: 'Chapter 01: Fundamentals of Chemistry',
    folder: 'STB Official Notes',
    tags: ['Chemistry', 'Class 9', 'Moles', 'Chemical Equations', 'Empirical Formula'],
    sourceLabel: 'Sindh Textbook Board — Class 9 Chemistry Ch 1',
    pageCount: 12,
    pdfUrl: '',
    fileName: 'Class-9-Chemistry-Ch01-Fundamentals.pdf',
    quickSummary:
      'Branches of chemistry, atom vs ion vs free radical, empirical & molecular formulas, balancing chemical equations, formula/molecular mass, and mole-Avogadro numericals.',
    updatedAt: '2026-12-12T09:30:00.000Z',
    content: `# Chapter 01: Fundamentals of Chemistry (Class IX — Chemistry STB)

## 1. Core Definitions
- **Element**: Pure substance with one type of atom (H₂, O₂).
- **Compound**: Fixed chemical ratio (H₂O); separated by chemical methods.
- **Mixture**: Variable physical combination (Air); separated by physical methods.
- **Atom vs Ion**: Atom is neutral (Na); Ion carries charge by losing/gaining electrons (Cation Na⁺, Anion Cl⁻).
- **Molecule vs Molecular Ion**: Molecule is neutral (H₂O); Molecular ion carries charge (NH₄⁺, SO₄²⁻).
- **Free Radical**: Atom or group with an unpaired electron (Cl•, OH•, CH₃•).
- **Mole & Avogadro Number**: 1 mole contains **Nₐ = 6.02 × 10²³** particles.

---

## 2. Empirical vs Molecular Formula
- **Relation**: **Molecular Formula = (Empirical Formula)ₙ**, where *n* = Molecular Mass / Empirical Formula Mass.
- **H₂SO₄**: MF = H₂SO₄, EF = H₂SO₄
- **CO₂**: MF = CO₂, EF = CO₂
- **Glucose**: MF = C₆H₁₂O₆, EF = CH₂O (*n* = 180/30 = 6)
- **Benzene**: MF = C₆H₆, EF = CH
- **Hydrogen Peroxide**: MF = H₂O₂, EF = HO

---

## 3. Balanced Equations & Numericals
- **4NH₃ + 5O₂ → 4NO + 6H₂O**
- **2KNO₃ → 2KNO₂ + O₂**
- **Ca + 2H₂O → Ca(OH)₂ + H₂**
- **2NaHCO₃ → Na₂CO₃ + H₂O + CO₂**
- **2CO + O₂ → 2CO₂**
- **Formula Masses**: Al₂O₃ = **102 a.m.u.** | MgCl₂ = **95 a.m.u.** | NaCl = **58.5 a.m.u.** | KNO₃ = **101 a.m.u.**
- **Molecular Masses**: C₂H₅OH = **46 a.m.u.** | H₂O = **18 a.m.u.** | NH₃ = **17 a.m.u.** | CO₂ = **44 a.m.u.**
- **Moles Formula**: n = Mass / Molar Mass; **Particles** = n × 6.02 × 10²³`,
  },
  {
    id: 'stb-chm-9-ch2-notes',
    title: 'Class 9 Chemistry — Ch 02: Structure of Atoms (Models, Isotopes & Configuration)',
    subject: 'chemistry',
    classLevel: '9',
    chapterId: 'chm-9-ch2',
    chapter: 'Chapter 02: Structure of Atoms',
    folder: 'STB Official Notes',
    tags: ['Chemistry', 'Class 9', 'Atomic Structure', 'Rutherford', 'Bohr', 'Isotopes'],
    sourceLabel: 'Sindh Textbook Board — Class 9 Chemistry Ch 2',
    pageCount: 8,
    pdfUrl: '',
    fileName: 'Class-9-Chemistry-Ch02-Atomic-Structure.pdf',
    quickSummary:
      'Proton, neutron, electron comparison, Rutherford gold-foil experiment, Bohr atomic postulates, atomic & mass number, electronic configuration, shells/subshells, and isotopes.',
    updatedAt: '2026-12-12T09:30:00.000Z',
    content: `# Chapter 02: Structure of Atoms (Class IX — Chemistry STB)

## 1. Subatomic Particles
- **Proton (p⁺)**: Charge **+1**, Relative mass **1 a.m.u.**, inside nucleus.
- **Neutron (n⁰)**: Charge **0**, Relative mass **1 a.m.u.**, inside nucleus *(most penetrating)*.
- **Electron (e⁻)**: Charge **−1**, Relative mass **1/1836 a.m.u.**, outside nucleus.
- **Atomic Number (Z)** = Number of protons | **Mass Number (A)** = P + N (Nucleons) | **N = A − Z**.

---

## 2. Atomic Models
- **Rutherford Gold-Foil Experiment**:
  - Most alpha particles passed straight → **Most of the atom is empty space**.
  - Few deflected or bounced back → **Positive charge and mass sit in a tiny dense nucleus**.
- **Bohr's Atomic Model**:
  - Electrons revolve in fixed circular energy shells (K, L, M, N) without losing energy.
  - Electrons absorb energy when jumping up and release energy when falling back.

---

## 3. Shells, Subshells & Isotopes
- **Shell vs Subshell**: Main energy levels **K, L, M, N** divide into subshells **s (2), p (6), d (10), f (14)**.
- **Sodium (Z = 11)**: Shell = **2, 8, 1** (1 valence electron) | Subshell = **1s² 2s² 2p⁶ 3s¹**.
- **Potassium (Z = 19, A = 39)**: Shell = **2, 8, 8, 1** | Neutrons = **20**.
- **Isotopes**: Same atomic number (Z), different mass numbers (A) — e.g., **Hydrogen-1, Hydrogen-2, Hydrogen-3**; **Carbon-12** abundance = **98.89%**.`,
  },
];
