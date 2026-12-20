export interface MathStepSolution {
  title: string;
  equation: string;
  answer: string;
  steps: string[];
  verification: string;
  verified: boolean;
  error?: string;
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return 'NaN';
  const rounded = Math.abs(n) < 1e-9 ? 0 : Number(n.toFixed(4));
  return Number.isInteger(rounded) ? String(rounded) : String(Number(rounded.toFixed(3)));
}

function fmtSignedTerm(coeff: number, variable = ''): string {
  const abs = fmt(Math.abs(coeff));
  if (coeff === 0) return '';
  if (variable && abs === '1') return `${coeff < 0 ? '-' : ''}${variable}`;
  return `${coeff < 0 ? '-' : ''}${abs}${variable}`;
}

function fmtPlusTerm(coeff: number, variable = ''): string {
  if (coeff === 0) return '';
  const abs = fmt(Math.abs(coeff));
  const body = variable && abs === '1' ? variable : `${abs}${variable}`;
  return coeff < 0 ? ` - ${body}` : ` + ${body}`;
}

/**
 * Solves a linear equation of the form a*x + b = c step by step and verifies the result.
 */
export function solveLinearEquation(a: number, b: number, c: number): MathStepSolution {
  const equation = `${fmtSignedTerm(a, 'x') || '0'}${fmtPlusTerm(b)} = ${fmt(c)}`;
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) {
    return {
      title: 'Linear Equation',
      equation,
      answer: 'Invalid input',
      steps: [],
      verification: 'Please enter valid numbers.',
      verified: false,
      error: 'Please enter valid numbers for a, b, and c.',
    };
  }

  if (a === 0) {
    if (Math.abs(b - c) < 1e-9) {
      return {
        title: 'Linear Equation',
        equation,
        answer: 'Infinitely many solutions',
        steps: [
          `Start with ${fmt(b)} = ${fmt(c)}`,
          'Because a = 0 and both sides are equal, every value of x satisfies the equation.',
        ],
        verification: `Check: ${fmt(b)} = ${fmt(c)} (always true).`,
        verified: true,
      };
    }
    return {
      title: 'Linear Equation',
      equation,
      answer: 'No solution',
      steps: [
        `Start with ${fmt(b)} = ${fmt(c)}`,
        'Because a = 0 and the two sides are not equal, no value of x works.',
      ],
      verification: `${fmt(b)} ≠ ${fmt(c)}.`,
      verified: false,
      error: 'Coefficient a cannot be 0 when b ≠ c.',
    };
  }

  const rhs = c - b;
  const x = rhs / a;
  const lhsCheck = a * x + b;
  const verified = Math.abs(lhsCheck - c) < 1e-6;

  const steps: string[] = [`Start with: ${equation}`];
  if (b !== 0) {
    steps.push(
      `${b > 0 ? 'Subtract' : 'Add'} ${fmt(Math.abs(b))} ${b > 0 ? 'from' : 'to'} both sides: ${fmt(a)}x = ${fmt(c)} ${b > 0 ? '-' : '+'} ${fmt(Math.abs(b))} = ${fmt(rhs)}`
    );
  } else {
    steps.push(`No constant term on the left side: ${fmt(a)}x = ${fmt(rhs)}`);
  }
  steps.push(`Divide both sides by ${fmt(a)}: x = ${fmt(rhs)} ÷ ${fmt(a)} = ${fmt(x)}`);

  const verification = `Check: (${fmt(a)})(${fmt(x)})${fmtPlusTerm(b)} = ${fmt(a * x)}${fmtPlusTerm(b)} = ${fmt(lhsCheck)} ${verified ? '=' : '≠'} ${fmt(c)}`;

  return {
    title: 'Linear Equation',
    equation,
    answer: `x = ${fmt(x)}`,
    steps,
    verification,
    verified,
  };
}

/**
 * Solves a quadratic equation a*x² + b*x + c = 0 with discriminant, every step, and verification.
 */
export function solveQuadraticEquation(a: number, b: number, c: number): MathStepSolution {
  const parts = [
    a !== 0 ? fmtSignedTerm(a, 'x²') : '',
    b !== 0 ? (a !== 0 ? fmtPlusTerm(b, 'x').trimStart() : fmtSignedTerm(b, 'x')) : '',
    c !== 0 ? (a !== 0 || b !== 0 ? fmtPlusTerm(c).trimStart() : fmt(c)) : '',
  ]
    .filter(Boolean)
    .join(' ');
  const equation = `${parts || '0'} = 0`;

  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) {
    return {
      title: 'Quadratic Equation',
      equation,
      answer: 'Invalid input',
      steps: [],
      verification: 'Please enter valid numbers.',
      verified: false,
      error: 'Please enter valid numbers for a, b, and c.',
    };
  }

  if (a === 0) {
    const linear = solveLinearEquation(b, c, 0);
    return {
      ...linear,
      title: 'Quadratic Equation (reduces to linear because a = 0)',
      equation,
      steps: ['Since a = 0, there is no x² term. Solving as a linear equation:', ...linear.steps],
    };
  }

  const bSquared = b * b;
  const fourAC = 4 * a * c;
  const discriminant = bSquared - fourAC;
  const twoA = 2 * a;

  const steps: string[] = [
    `Identify coefficients: a = ${fmt(a)}, b = ${fmt(b)}, c = ${fmt(c)}`,
    `Find discriminant: Δ = b² - 4ac = (${fmt(b)})² - 4(${fmt(a)})(${fmt(c)}) = ${fmt(bSquared)} - (${fmt(fourAC)}) = ${fmt(discriminant)}`,
  ];

  if (discriminant > 0) {
    const sqrtD = Math.sqrt(discriminant);
    const x1 = (-b + sqrtD) / twoA;
    const x2 = (-b - sqrtD) / twoA;
    const check1 = a * x1 * x1 + b * x1 + c;
    const check2 = a * x2 * x2 + b * x2 + c;
    const verified = Math.abs(check1) < 1e-4 && Math.abs(check2) < 1e-4;

    steps.push('Since Δ > 0, there are two distinct real roots.');
    steps.push(`Apply quadratic formula: x = (-b ± √Δ) ÷ (2a) = (${fmt(-b)} ± √${fmt(discriminant)}) ÷ ${fmt(twoA)}`);
    steps.push(`√${fmt(discriminant)} = ${fmt(sqrtD)}`);
    steps.push(`x₁ = (${fmt(-b)} + ${fmt(sqrtD)}) ÷ ${fmt(twoA)} = ${fmt(-b + sqrtD)} ÷ ${fmt(twoA)} = ${fmt(x1)}`);
    steps.push(`x₂ = (${fmt(-b)} - ${fmt(sqrtD)}) ÷ ${fmt(twoA)} = ${fmt(-b - sqrtD)} ÷ ${fmt(twoA)} = ${fmt(x2)}`);

    return {
      title: 'Quadratic Equation (2 Real Roots)',
      equation,
      answer: `x₁ = ${fmt(x1)}, x₂ = ${fmt(x2)}`,
      steps,
      verification: `Check x₁: ${fmt(a)}(${fmt(x1)})² + ${fmt(b)}(${fmt(x1)}) + ${fmt(c)} = ${fmt(check1)}. Check x₂: ${fmt(check2)}.`,
      verified,
    };
  }

  if (Math.abs(discriminant) < 1e-9) {
    const x = -b / twoA;
    const check = a * x * x + b * x + c;
    const verified = Math.abs(check) < 1e-4;

    steps.push('Since Δ = 0, there is one repeated real root.');
    steps.push(`x = -b ÷ (2a) = ${fmt(-b)} ÷ ${fmt(twoA)} = ${fmt(x)}`);

    return {
      title: 'Quadratic Equation (1 Repeated Real Root)',
      equation,
      answer: `x = ${fmt(x)}`,
      steps,
      verification: `Check: ${fmt(a)}(${fmt(x)})² + ${fmt(b)}(${fmt(x)}) + ${fmt(c)} = ${fmt(check)}.`,
      verified,
    };
  }

  const real = -b / twoA;
  const imag = Math.sqrt(Math.abs(discriminant)) / Math.abs(twoA);
  // Plug back complex root z = real + imag*i: a(z²) + b(z) + c = 0
  const zSqReal = real * real - imag * imag;
  const zSqImag = 2 * real * imag;
  const checkReal = a * zSqReal + b * real + c;
  const checkImag = a * zSqImag + b * imag;
  const verified = Math.abs(checkReal) < 1e-4 && Math.abs(checkImag) < 1e-4;

  steps.push('Since Δ < 0, there are no real roots — only two complex conjugate roots.');
  steps.push(`Real part = -b ÷ (2a) = ${fmt(-b)} ÷ ${fmt(twoA)} = ${fmt(real)}`);
  steps.push(`Imaginary part = √|Δ| ÷ |2a| = √${fmt(Math.abs(discriminant))} ÷ ${fmt(Math.abs(twoA))} = ${fmt(imag)}`);

  return {
    title: 'Quadratic Equation (Complex Roots)',
    equation,
    answer: `x = ${fmt(real)} ± ${fmt(imag)}i`,
    steps,
    verification: `Check (real + imag·i): ${fmt(checkReal)} + ${fmt(checkImag)}i ≈ 0.`,
    verified,
  };
}

export type PythagorasTarget = 'c' | 'a' | 'b';

/**
 * Solves any missing side of a right-angled triangle using Pythagoras' theorem: a² + b² = c².
 */
export function solvePythagoras(params: {
  find: PythagorasTarget;
  a?: number;
  b?: number;
  c?: number;
}): MathStepSolution {
  const { find } = params;
  const aVal = Number(params.a);
  const bVal = Number(params.b);
  const cVal = Number(params.c);

  if (find === 'c') {
    if (!Number.isFinite(aVal) || !Number.isFinite(bVal) || aVal <= 0 || bVal <= 0) {
      return {
        title: 'Pythagoras Theorem',
        equation: 'a² + b² = c²',
        answer: 'Invalid input',
        steps: [],
        verification: 'Both legs a and b must be positive numbers.',
        verified: false,
        error: 'Enter positive numbers for both side a and side b.',
      };
    }
    const cSq = aVal * aVal + bVal * bVal;
    const c = Math.sqrt(cSq);
    const verified = Math.abs(aVal * aVal + bVal * bVal - c * c) < 1e-4;
    return {
      title: 'Pythagoras Theorem (Find Hypotenuse c)',
      equation: 'c² = a² + b²',
      answer: `c = ${fmt(c)}`,
      steps: [
        `Write formula: c² = a² + b²`,
        `Substitute a = ${fmt(aVal)}, b = ${fmt(bVal)}: c² = (${fmt(aVal)})² + (${fmt(bVal)})²`,
        `Square both sides: c² = ${fmt(aVal * aVal)} + ${fmt(bVal * bVal)} = ${fmt(cSq)}`,
        `Take square root: c = √${fmt(cSq)} = ${fmt(c)}`,
      ],
      verification: `Check: ${fmt(aVal)}² + ${fmt(bVal)}² = ${fmt(cSq)}, and ${fmt(c)}² = ${fmt(c * c)}.`,
      verified,
    };
  }

  const knownLeg = find === 'a' ? bVal : aVal;
  const knownLegName = find === 'a' ? 'b' : 'a';
  if (!Number.isFinite(knownLeg) || !Number.isFinite(cVal) || knownLeg <= 0 || cVal <= 0) {
    return {
      title: 'Pythagoras Theorem',
      equation: 'a² + b² = c²',
      answer: 'Invalid input',
      steps: [],
      verification: 'Both entered sides must be positive numbers.',
      verified: false,
      error: `Enter positive numbers for ${knownLegName} and hypotenuse c.`,
    };
  }
  if (cVal <= knownLeg) {
    return {
      title: 'Pythagoras Theorem',
      equation: 'a² + b² = c²',
      answer: 'No real right triangle',
      steps: [],
      verification: `Hypotenuse c (${fmt(cVal)}) must be longer than side ${knownLegName} (${fmt(knownLeg)}).`,
      verified: false,
      error: `Hypotenuse c must be greater than side ${knownLegName}.`,
    };
  }

  const legSq = cVal * cVal - knownLeg * knownLeg;
  const leg = Math.sqrt(legSq);
  const verified = Math.abs(leg * leg + knownLeg * knownLeg - cVal * cVal) < 1e-4;

  return {
    title: `Pythagoras Theorem (Find Side ${find})`,
    equation: `${find}² = c² - ${knownLegName}²`,
    answer: `${find} = ${fmt(leg)}`,
    steps: [
      `Rearrange formula: ${find}² = c² - ${knownLegName}²`,
      `Substitute c = ${fmt(cVal)}, ${knownLegName} = ${fmt(knownLeg)}: ${find}² = (${fmt(cVal)})² - (${fmt(knownLeg)})²`,
      `Subtract squares: ${find}² = ${fmt(cVal * cVal)} - ${fmt(knownLeg * knownLeg)} = ${fmt(legSq)}`,
      `Take square root: ${find} = √${fmt(legSq)} = ${fmt(leg)}`,
    ],
    verification: `Check: ${fmt(leg)}² + ${fmt(knownLeg)}² = ${fmt(leg * leg + knownLeg * knownLeg)}, and c² = ${fmt(cVal * cVal)}.`,
    verified,
  };
}
