/** One description of each cup, shared by the quick add cards and Mochi's paws. */
export type MugShape = {
  /** Half the width at the foot. */
  base: number;
  handle: boolean;
  height: number;
  kind: 'cup' | 'mug' | 'big' | 'jug';
  /** Mouthfuls Mochi needs to finish it. */
  sips: number;
  /** Half the width at the rim. */
  top: number;
};

export const mugShapes: readonly (MugShape & { upTo: number })[] = [
  { kind: 'cup', upTo: 300, top: 27, base: 22, height: 44, handle: false, sips: 2 },
  { kind: 'mug', upTo: 600, top: 35, base: 31, height: 56, handle: true, sips: 3 },
  { kind: 'big', upTo: 900, top: 43, base: 38, height: 66, handle: true, sips: 4 },
  { kind: 'jug', upTo: Infinity, top: 47, base: 42, height: 74, handle: true, sips: 5 },
];

export const getMugShape = (amountMl: number): MugShape =>
  mugShapes.find((shape) => amountMl <= shape.upTo) ?? mugShapes[1];

/** Paths are drawn around the center of the rim. */
export const getMugPaths = ({ base, height, top }: MugShape) => {
  const middle = height * 0.56;
  const half = (top + base) / 2 - 1;
  const bumps = 4;
  const step = (half * 2) / bumps;
  let wave = `M${-half} ${middle}`;
  for (let i = 0; i < bumps; i += 1) {
    wave += ` q${step / 2} ${i % 2 ? -8 : 8} ${step} 0`;
  }
  return {
    body: `M${-top} 0 L${-base} ${height - 8} Q${-base} ${height + 2} 0 ${height + 2} Q${base} ${height + 2} ${base} ${height - 8} L${top} 0Z`,
    handle: `M${top - 4} ${height * 0.18} C${top + 25} ${height * 0.02} ${top + 23} ${height * 0.82} ${base - 1} ${height * 0.66}`,
    shine: `M${-top + 11} ${height * 0.2} L${-top + 12} ${height * 0.38}`,
    wave,
  };
};

/** Drawing width, so cups keep their real size next to each other. */
export const getMugWidth = ({ handle, top }: MugShape) => top * 2 + (handle ? 25 : 8);
