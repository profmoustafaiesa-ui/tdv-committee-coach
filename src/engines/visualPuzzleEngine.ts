import type { DifficultyLevel, VisualGameType } from '../types';

export type ShapeKind = 'circle' | 'triangle' | 'square' | 'diamond' | 'pentagon' | 'hex' | 'star' | 'cross';
export type FillKind = 'solid' | 'outline' | 'striped' | 'dot';

export interface GlyphSpec {
  kind: 'single' | 'compound' | 'grid3x3' | 'orbit';
  // For 'single'
  shape?: ShapeKind;
  color?: string;
  fill?: FillKind;
  rotation?: number; // degrees
  count?: number; // 1..3
  innerDot?: boolean;
  // For 'compound' (rotation / mirror / odd-one-out)
  armAngles?: number[]; // e.g., [0, 90]
  markerAngle?: number; // colored marker ball angle
  markerColor?: string;
  secondaryShape?: 'triangle' | 'square' | 'circle';
  secondaryPos?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  mirrored?: boolean;
  // For 'grid3x3' (xor / union overlay)
  cells?: boolean[]; // length 9
  cellColor?: string;
  cellShape?: 'square' | 'circle' | 'diamond';
  // For 'orbit' (sequence)
  orbitPos?: number; // 0..7 around ring
  centerShape?: ShapeKind;
  centerRot?: number;
  ringDots?: number; // 0 = hidden, 1..4 = visible dot count
}

export interface VisualPuzzle {
  id: string;
  type: VisualGameType;
  typeLabel: string;
  difficulty: DifficultyLevel;
  promptHint: string;
  matrixCells?: (GlyphSpec | null)[]; // length 9, index 8 is null (?)
  referenceGlyph?: GlyphSpec;
  mirrorAxis?: 'vertical' | 'horizontal';
  rotationLabel?: string; // e.g., "↻ 90°"
  sequenceGlyphs?: GlyphSpec[]; // length 4, predict 5th
  gridOp?: {
    left: GlyphSpec;
    right: GlyphSpec;
    operator: 'XOR' | 'UNION';
  };
  options: GlyphSpec[]; // strictly length 4
  correctIndex: number; // 0..3
  explanation: string;
}

export const VISUAL_GAME_META: Record<
  VisualGameType,
  { label: string; shortLabel: string; subtitle: string }
> = {
  matrix: {
    label: 'مصفوفات رافن (3×3)',
    shortLabel: 'مصفوفات رافن',
    subtitle: 'استنتاج الشكل الناقص من منطق الصفوف والأعمدة',
  },
  rotation: {
    label: 'التدوير الفراغي (2D)',
    shortLabel: 'التدوير الفراغي',
    subtitle: 'تمييز الشكل بعد دورانه دون انعكاس مرآتي',
  },
  mirror: {
    label: 'التماثل والمرآة',
    shortLabel: 'المرآة والتماثل',
    subtitle: 'توقع انعكاس الشكل الهندسي حول محور أفقي أو رأسي',
  },
  sequence: {
    label: 'إكمال التسلسل البصري',
    shortLabel: 'التسلسل البصري',
    subtitle: 'اكتشاف حركة النقاط والدوران لتوقع الخطوة الخامسة',
  },
  odd_one_out: {
    label: 'اكتشف الشكل المختلف',
    shortLabel: 'الشكل المختلف',
    subtitle: '3 أشكال تتبع قاعدة بصرية واحدة وشكل واحد يكسرها',
  },
  xor_grid: {
    label: 'تركيب الشبكات (XOR)',
    shortLabel: 'تركيب الشبكات',
    subtitle: 'دمج شبكتين بصريتين لاكتشاف الناتج الهندسي الدقيق',
  },
};

const PALETTE = ['#0F4C3A', '#C59638', '#1F5E8A', '#B84A39'];
const SHAPES: ShapeKind[] = ['circle', 'triangle', 'square', 'diamond', 'hex', 'cross'];
const FILLS: FillKind[] = ['solid', 'outline', 'striped'];

function randInt(max: number): number {
  return Math.floor(Math.random() * max);
}

function pick<T>(arr: T[]): T {
  return arr[randInt(arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function glyphSignature(g: GlyphSpec): string {
  return JSON.stringify(g);
}

function buildUniqueOptions(
  correct: GlyphSpec,
  candidates: GlyphSpec[]
): { options: GlyphSpec[]; correctIndex: number } {
  const seen = new Set<string>([glyphSignature(correct)]);
  const distractors: GlyphSpec[] = [];
  for (const c of candidates) {
    const sig = glyphSignature(c);
    if (!seen.has(sig)) {
      seen.add(sig);
      distractors.push(c);
      if (distractors.length === 3) break;
    }
  }
  const combined = shuffle([correct, ...distractors]);
  const correctSig = glyphSignature(correct);
  const correctIndex = combined.findIndex((o) => glyphSignature(o) === correctSig);
  return { options: combined, correctIndex };
}

// 1. RAVEN 3x3 MATRIX (Audited: LTR-accurate explanations, 100% visually distinct attributes)
function generateMatrixPuzzle(difficulty: DifficultyLevel): VisualPuzzle {
  const rowShapes = shuffle(SHAPES).slice(0, 3);
  const colColors = shuffle(PALETTE).slice(0, 3);
  const fills = shuffle(FILLS);

  const mode = difficulty === 'easy' ? 0 : difficulty === 'medium' ? randInt(2) : 2;
  const cells: (GlyphSpec | null)[] = [];
  let correct: GlyphSpec;
  let explanation = '';

  if (mode === 0) {
    // Row determines shape, Column determines color, uniform fill
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        cells.push({
          kind: 'single',
          shape: rowShapes[r],
          color: colColors[c],
          fill: fills[0],
          count: 1,
          rotation: 0,
        });
      }
    }
    correct = cells[8] as GlyphSpec;
    cells[8] = null;
    explanation =
      'في كل صف يتكرر نفس الشكل الهندسي، وفي كل عمود يتكرر نفس اللون. لذلك الخانة الأخيرة تجمع بين شكل الصف الثالث ولون العمود الثالث.';
  } else if (mode === 1) {
    // Latin square shapes + left-to-right column count (1 -> 2 -> 3) + row color + column fill
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        cells.push({
          kind: 'single',
          shape: rowShapes[(r + c) % 3],
          color: colColors[r],
          fill: fills[c],
          count: c + 1,
          rotation: 0,
        });
      }
    }
    correct = cells[8] as GlyphSpec;
    cells[8] = null;
    explanation =
      'كل صف يحتوي الأشكال الثلاثة بدون تكرار (مربع لاتيني)، واللون ثابت في كل صف، وعدد العناصر يزيد من اليسار إلى اليمين (1 ← 2 ← 3)، ونمط التعبئة ثابت في كل عمود.';
  } else {
    // Committee level: Full Latin square across 4 unmistakable visual axes (shape, color, fill, count) + innerDot parity
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        cells.push({
          kind: 'single',
          shape: rowShapes[(r + c) % 3],
          color: colColors[(r + 2 * c) % 3],
          fill: fills[(r + c) % 3],
          count: ((r + 2 * c) % 3) + 1,
          rotation: 0,
          innerDot: (r + c) % 2 === 0,
        });
      }
    }
    correct = cells[8] as GlyphSpec;
    cells[8] = null;
    explanation =
      'قاعدة مركبة بمستوى اللجنة: كل صف وكل عمود يحتوي الأشكال الثلاثة والألوان الثلاثة وأنماط التعبئة الثلاثة والأعداد (1، 2، 3) دون تكرار (توزيع لاتيني كامل)، مع تناوب النقطة الداخلية.';
  }

  const otherShape = rowShapes.find((s) => s !== correct.shape) || 'circle';
  const otherColor = colColors.find((cl) => cl !== correct.color) || PALETTE[0];
  const otherFill = fills.find((f) => f !== correct.fill) || 'outline';
  const otherCount = correct.count === 3 ? 2 : (correct.count || 1) + 1;

  const distractors: GlyphSpec[] = [
    { ...correct, shape: otherShape },
    { ...correct, color: otherColor },
    { ...correct, fill: otherFill, count: mode === 0 ? 1 : otherCount },
    { ...correct, shape: otherShape, color: otherColor },
    { ...correct, count: otherCount },
  ];

  const { options, correctIndex } = buildUniqueOptions(correct, distractors);
  return {
    id: `mat_${Date.now()}_${randInt(9999)}`,
    type: 'matrix',
    typeLabel: VISUAL_GAME_META.matrix.label,
    difficulty,
    promptHint: 'اختر الشكل الصحيح لإكمال المصفوفة (؟)',
    matrixCells: cells,
    options,
    correctIndex,
    explanation,
  };
}

// 2. SPATIAL ROTATION (2D) — Mathematically verified clockwise rotation with chirality traps
function generateRotationPuzzle(difficulty: DifficultyLevel): VisualPuzzle {
  const baseAngles = pick([
    [0, 90],
    [0, 90, 180],
    [0, 120],
    [45, 135],
    [0, 90, 225],
  ]);
  const mainColor = pick(PALETTE);
  const markerColor = PALETTE.find((c) => c !== mainColor) || '#C59638';
  const secShape = pick(['triangle', 'square', 'circle'] as const);
  const secPos = pick(['top-right', 'top-left', 'bottom-right', 'bottom-left'] as const);
  const baseRot = randInt(4) * 90;
  const deltaRot =
    difficulty === 'easy'
      ? 90
      : difficulty === 'medium'
      ? pick([90, 180, 270])
      : pick([90, 270]);

  const ref: GlyphSpec = {
    kind: 'compound',
    color: mainColor,
    armAngles: baseAngles,
    markerAngle: baseAngles[0],
    markerColor,
    secondaryShape: secShape,
    secondaryPos: secPos,
    rotation: baseRot,
    mirrored: false,
  };

  const correct: GlyphSpec = {
    ...ref,
    rotation: (baseRot + deltaRot) % 360,
    mirrored: false,
  };

  const distractors: GlyphSpec[] = [
    { ...ref, rotation: (baseRot + deltaRot) % 360, mirrored: true },
    { ...ref, rotation: (baseRot + deltaRot + 90) % 360, mirrored: false },
    { ...ref, rotation: (baseRot + deltaRot + 180) % 360, mirrored: true },
    { ...ref, rotation: (baseRot + deltaRot + 270) % 360, mirrored: false },
  ];

  const { options, correctIndex } = buildUniqueOptions(correct, distractors);
  return {
    id: `rot_${Date.now()}_${randInt(9999)}`,
    type: 'rotation',
    typeLabel: VISUAL_GAME_META.rotation.label,
    difficulty,
    promptHint: `أدر الشكل مع عقارب الساعة بزاوية ${deltaRot}° دون قلبه`,
    referenceGlyph: ref,
    rotationLabel: `↻ ${deltaRot}°`,
    options,
    correctIndex,
    explanation: `تتبّع الكرة الملونة واتجاه العَلَم الصغير والمثلث الجانبي أثناء الدوران ${deltaRot}° مع عقارب الساعة؛ التدوير لا يقلب الشكل كالمرآة (الأشكال المقلوبة هي فخ اللجنة الأشهر).`,
  };
}

// 3. MIRROR / REFLECTION — Mathematically verified against SVG right-to-left transform order
function generateMirrorPuzzle(difficulty: DifficultyLevel): VisualPuzzle {
  const axis: 'vertical' | 'horizontal' =
    difficulty === 'easy' ? 'vertical' : pick(['vertical', 'horizontal']);
  const baseAngles = pick([
    [0, 90],
    [0, 135],
    [45, 180],
    [0, 90, 225],
  ]);
  const mainColor = pick(PALETTE);
  const markerColor = PALETTE.find((c) => c !== mainColor) || '#C59638';
  const secShape = pick(['triangle', 'square', 'circle'] as const);
  const secPos = pick(['top-right', 'top-left', 'bottom-right', 'bottom-left'] as const);
  const rot = pick([0, 90, 180, 270]);

  const ref: GlyphSpec = {
    kind: 'compound',
    color: mainColor,
    armAngles: baseAngles,
    markerAngle: baseAngles[0],
    markerColor,
    secondaryShape: secShape,
    secondaryPos: secPos,
    rotation: rot,
    mirrored: false,
  };

  // In VisualGlyphSvg, mirrored=true applies translate(100,0) scale(-1,1) AFTER rotate(phi):
  //   Vertical mirror of R(rot)(B)   = M_v(R(rot)(B))          => mirrored: true, rotation: rot
  //   Horizontal mirror of R(rot)(B) = M_v(R(rot + 180)(B))    => mirrored: true, rotation: (rot + 180) % 360
  const correct: GlyphSpec =
    axis === 'vertical'
      ? { ...ref, mirrored: true, rotation: rot }
      : { ...ref, mirrored: true, rotation: (rot + 180) % 360 };

  const distractors: GlyphSpec[] = [
    { ...ref, mirrored: false, rotation: (rot + 180) % 360 },
    { ...ref, mirrored: false, rotation: (rot + 90) % 360 },
    { ...ref, mirrored: true, rotation: (correct.rotation! + 90) % 360 },
    { ...ref, mirrored: true, rotation: (correct.rotation! + 180) % 360 },
  ];

  const { options, correctIndex } = buildUniqueOptions(correct, distractors);
  return {
    id: `mir_${Date.now()}_${randInt(9999)}`,
    type: 'mirror',
    typeLabel: VISUAL_GAME_META.mirror.label,
    difficulty,
    promptHint:
      axis === 'vertical'
        ? 'اختر انعكاس الشكل في المرآة الرأسية'
        : 'اختر انعكاس الشكل في المرآة الأفقية',
    referenceGlyph: ref,
    mirrorAxis: axis,
    options,
    correctIndex,
    explanation:
      axis === 'vertical'
        ? 'المرآة الرأسية تعكس اليمين إلى يسار واليسار إلى يمين، مع بقاء الأعلى أعلى والأسفل أسفل.'
        : 'المرآة الأفقية تعكس الأعلى إلى أسفل والأسفل إلى أعلى، مع بقاء اليمين يميناً واليسار يساراً.',
  };
}

// 4. VISUAL SEQUENCE (5th step) — Audited: consistent ringDots (0 when off, 1..4 when on) + clear 1->2->3->4->? order
function generateSequencePuzzle(difficulty: DifficultyLevel): VisualPuzzle {
  const startPos = randInt(8);
  const posStep = difficulty === 'easy' ? 1 : pick([1, 2, 3]);
  const centerShape = pick(['triangle', 'square', 'diamond', 'cross'] as ShapeKind[]);
  const mainColor = pick(PALETTE);
  const rotStep = difficulty === 'easy' ? 0 : 90;
  const dotCycle = difficulty === 'committee';

  const makeStep = (i: number): GlyphSpec => ({
    kind: 'orbit',
    orbitPos: (startPos + i * posStep) % 8,
    centerShape,
    centerRot: (i * rotStep) % 360,
    color: mainColor,
    ringDots: dotCycle ? (i % 4) + 1 : 0,
  });

  const seq = [0, 1, 2, 3].map(makeStep);
  const correct = makeStep(4);

  const distractors: GlyphSpec[] = [
    { ...correct, orbitPos: (correct.orbitPos! + 1) % 8 },
    { ...correct, orbitPos: (correct.orbitPos! + 7) % 8 },
    dotCycle
      ? { ...correct, ringDots: (correct.ringDots! % 4) + 1 }
      : { ...correct, centerRot: (correct.centerRot! + 90) % 360 },
    { ...correct, orbitPos: (correct.orbitPos! + 2) % 8 },
  ];

  const { options, correctIndex } = buildUniqueOptions(correct, distractors);
  return {
    id: `seq_${Date.now()}_${randInt(9999)}`,
    type: 'sequence',
    typeLabel: VISUAL_GAME_META.sequence.label,
    difficulty,
    promptHint: 'اقرأ التسلسل من اليسار لليمين (1 → 2 → 3 → 4) واختر الخطوة 5',
    sequenceGlyphs: seq,
    options,
    correctIndex,
    explanation: `اقرأ من الخطوة 1 إلى 4: الكرة الخارجية تتحرك بمقدار ${posStep} ${posStep === 1 ? 'خطوة' : 'خطوات'} مع عقارب الساعة في كل مرة${rotStep ? '، والشكل المركزي ونقطته الذهبية يدوران 90° في كل خطوة' : ''}${dotCycle ? '، وعدد النقاط أسفل الدائرة يتكرر بنمط (1 ← 2 ← 3 ← 4 ← 1)' : ''}.`,
  };
}

// 5. ODD-ONE-OUT VISUAL LOGIC — Strictly chiral 3-rotations-vs-1-mirror OR clear fill oddity
function generateOddOneOutPuzzle(difficulty: DifficultyLevel): VisualPuzzle {
  const mainColor = pick(PALETTE);
  const markerColor = PALETTE.find((c) => c !== mainColor) || '#C59638';
  const baseAngles = pick([
    [0, 90],
    [0, 90, 225],
    [0, 135],
  ]);
  const secShape = pick(['triangle', 'square', 'circle'] as const);
  const secPos = pick(['top-right', 'bottom-left'] as const);

  // For easy mode, allow a clean fill oddity 40% of the time
  if (difficulty === 'easy' && Math.random() < 0.4) {
    const sh = pick(['triangle', 'square', 'diamond', 'hex'] as ShapeKind[]);
    const normal3: GlyphSpec[] = [0, 90, 180].map((r) => ({
      kind: 'single',
      shape: sh,
      color: mainColor,
      fill: 'solid',
      count: 3,
      rotation: r,
    }));
    const odd: GlyphSpec = {
      kind: 'single',
      shape: sh,
      color: mainColor,
      fill: 'outline',
      count: 3,
      rotation: 270,
    };
    const { options, correctIndex } = buildUniqueOptions(odd, normal3);
    return {
      id: `odd_${Date.now()}_${randInt(9999)}`,
      type: 'odd_one_out',
      typeLabel: VISUAL_GAME_META.odd_one_out.label,
      difficulty,
      promptHint: 'ثلاثة أشكال تتبع نفس القاعدة — اكتشف الشكل المختلف',
      options,
      correctIndex,
      explanation:
        'ثلاثة أشكال ممتلئة بالكامل ولها نفس العدد والنوع مع اختلاف الزاوية فقط، بينما الشكل المختلف مُفرّغ من الداخل.',
    };
  }

  // 3 items are pure rotations of the SAME chiral glyph; 1 item is MIRRORED (impossible by rotation!)
  const rots = shuffle([0, 90, 180, 270]);
  const oddGlyph: GlyphSpec = {
    kind: 'compound',
    color: mainColor,
    armAngles: baseAngles,
    markerAngle: baseAngles[0],
    markerColor,
    secondaryShape: secShape,
    secondaryPos: secPos,
    rotation: rots[0],
    mirrored: true,
  };

  const normalGlyphs: GlyphSpec[] = [1, 2, 3].map((idx) => ({
    kind: 'compound',
    color: mainColor,
    armAngles: baseAngles,
    markerAngle: baseAngles[0],
    markerColor,
    secondaryShape: secShape,
    secondaryPos: secPos,
    rotation: rots[idx],
    mirrored: false,
  }));

  const { options, correctIndex } = buildUniqueOptions(oddGlyph, normalGlyphs);
  return {
    id: `odd_${Date.now()}_${randInt(9999)}`,
    type: 'odd_one_out',
    typeLabel: VISUAL_GAME_META.odd_one_out.label,
    difficulty,
    promptHint: 'ثلاثة أشكال متطابقة بعد الدوران — اكتشف الشكل المقلوب المختلف',
    options,
    correctIndex,
    explanation:
      'ثلاثة أشكال هي نفس الشكل تماماً لكن بعد تدويره بزوايا مختلفة (لاحظ اتجاه العَلَم الذهبي بالنسبة للذراع)، أما الشكل المختلف فهو معكوس بالمرآة ولا يمكن الوصول إليه بالتدوير أبداً.',
  };
}

// 6. 3x3 GRID OVERLAY (XOR / UNION) — Audited: guaranteed non-empty result, guaranteed overlap, guaranteed 4 distinct options
function generateXorGridPuzzle(difficulty: DifficultyLevel): VisualPuzzle {
  const operator: 'XOR' | 'UNION' = difficulty === 'easy' ? 'UNION' : 'XOR';
  const color = pick(PALETTE);
  const cellShape = pick(['square', 'circle', 'diamond'] as const);

  const randomCells = (activeCount: number): boolean[] => {
    const arr = Array(9).fill(false);
    const idxs = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, activeCount);
    idxs.forEach((i) => (arr[i] = true));
    return arr;
  };

  let leftCells: boolean[] = [];
  let rightCells: boolean[] = [];
  let resultCells: boolean[] = [];

  for (let attempt = 0; attempt < 20; attempt++) {
    leftCells = randomCells(difficulty === 'easy' ? 3 : 4);
    rightCells = randomCells(difficulty === 'easy' ? 3 : 4);
    // Ensure at least 1 overlapping cell so XOR cancels something visibly
    const firstTrue = leftCells.findIndex(Boolean);
    if (firstTrue >= 0) rightCells[firstTrue] = true;

    const overlapCount = leftCells.filter((l, i) => l && rightCells[i]).length;
    resultCells = leftCells.map((l, i) =>
      operator === 'UNION' ? l || rightCells[i] : l !== rightCells[i]
    );
    const resCount = resultCells.filter(Boolean).length;
    if (overlapCount >= 1 && overlapCount <= 2 && resCount >= 2 && resCount <= 7) {
      break;
    }
  }

  const left: GlyphSpec = { kind: 'grid3x3', cells: leftCells, cellColor: color, cellShape };
  const right: GlyphSpec = { kind: 'grid3x3', cells: rightCells, cellColor: color, cellShape };
  const correct: GlyphSpec = { kind: 'grid3x3', cells: resultCells, cellColor: color, cellShape };

  const flipCell = (base: boolean[], idx: number): boolean[] => {
    const c = [...base];
    c[idx] = !c[idx];
    return c;
  };

  const unionCells = leftCells.map((l, i) => l || rightCells[i]);
  const andCells = leftCells.map((l, i) => l && rightCells[i]);

  // Build rich guaranteed-unique candidate pool (no chance of <4 options!)
  const candidates: GlyphSpec[] = [];
  if (operator === 'XOR') {
    candidates.push({ kind: 'grid3x3', cells: unionCells, cellColor: color, cellShape });
  }
  if (andCells.some(Boolean)) {
    candidates.push({ kind: 'grid3x3', cells: andCells, cellColor: color, cellShape });
  }
  for (const idx of shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8])) {
    candidates.push({ kind: 'grid3x3', cells: flipCell(resultCells, idx), cellColor: color, cellShape });
  }

  const { options, correctIndex } = buildUniqueOptions(correct, candidates);
  return {
    id: `xor_${Date.now()}_${randInt(9999)}`,
    type: 'xor_grid',
    typeLabel: VISUAL_GAME_META.xor_grid.label,
    difficulty,
    promptHint:
      operator === 'UNION'
        ? 'ادمج الشبكتين معاً (كل نقطة موجودة في أي منهما تظهر في الناتج)'
        : 'ادمج الشبكتين بقاعدة الحذف عند التطابق (النقاط المشتركة تلغي بعضها!)',
    gridOp: { left, right, operator },
    options,
    correctIndex,
    explanation:
      operator === 'UNION'
        ? 'قاعدة الدمج (الاتحاد ∪): نضع الشبكتين فوق بعضهما فيظهر كل مربع مُلوّن في الشبكة الأولى أو الثانية.'
        : 'قاعدة الإلغاء (XOR ⊕ — شهيرة جداً في اختبارات الذكاء التركية): إذا تكرر نفس المربع في الشبكتين يُلغى ويختفي، وتبقى المربعات غير المتكررة فقط.',
  };
}

export function generateVisualPuzzle(
  type: VisualGameType | 'mixed',
  difficulty: DifficultyLevel
): VisualPuzzle {
  const actualType: VisualGameType =
    type === 'mixed'
      ? pick(['matrix', 'rotation', 'mirror', 'sequence', 'odd_one_out', 'xor_grid'])
      : type;

  switch (actualType) {
    case 'matrix':
      return generateMatrixPuzzle(difficulty);
    case 'rotation':
      return generateRotationPuzzle(difficulty);
    case 'mirror':
      return generateMirrorPuzzle(difficulty);
    case 'sequence':
      return generateSequencePuzzle(difficulty);
    case 'odd_one_out':
      return generateOddOneOutPuzzle(difficulty);
    case 'xor_grid':
      return generateXorGridPuzzle(difficulty);
  }
}

export function generateCommitteeExamSet(): VisualPuzzle[] {
  const plan: { type: VisualGameType; diff: DifficultyLevel }[] = [
    { type: 'matrix', diff: 'easy' },
    { type: 'rotation', diff: 'easy' },
    { type: 'mirror', diff: 'easy' },
    { type: 'sequence', diff: 'easy' },
    { type: 'xor_grid', diff: 'easy' },
    { type: 'matrix', diff: 'medium' },
    { type: 'rotation', diff: 'medium' },
    { type: 'mirror', diff: 'medium' },
    { type: 'odd_one_out', diff: 'medium' },
    { type: 'sequence', diff: 'medium' },
    { type: 'xor_grid', diff: 'medium' },
    { type: 'matrix', diff: 'committee' },
    { type: 'rotation', diff: 'committee' },
    { type: 'odd_one_out', diff: 'committee' },
    { type: 'xor_grid', diff: 'committee' },
  ];
  return plan.map((p) => generateVisualPuzzle(p.type, p.diff));
}
