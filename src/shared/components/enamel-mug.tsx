import Svg, { Ellipse, Path } from 'react-native-svg';

import { getMugPaths, getMugShape, getMugWidth } from './mug-shape';

/** Mochi's blue camping mugs. The amount picks the same cup Mochi drinks from. */
export function EnamelMug({ amountMl = 500, size }: { amountMl?: number; size: number }) {
  const shape = getMugShape(amountMl);
  const paths = getMugPaths(shape);
  const { height, top } = shape;
  const rim = top * 0.23;
  const left = -top - 4;
  const width = getMugWidth(shape);
  const tall = height + rim + 9;
  return (
    <Svg
      accessible={false}
      width={size}
      height={(size * tall) / width}
      viewBox={`${left} ${-rim - 4} ${width} ${tall}`}
    >
      {shape.handle && (
        <>
          <Path d={paths.handle} fill="none" stroke="#50382d" strokeWidth="10" />
          <Path d={paths.handle} fill="none" stroke="#86a4c2" strokeWidth="5" />
        </>
      )}
      <Path d={paths.body} fill="#527eaa" stroke="#50382d" strokeWidth="3" />
      <Path d={paths.shine} stroke="#8db4ce" strokeWidth="5" strokeLinecap="round" />
      <Path d={paths.wave} fill="none" stroke="#fff4db" strokeWidth="4" strokeLinecap="round" />
      <Ellipse rx={top} ry={rim} fill="#fff4db" stroke="#50382d" strokeWidth="3" />
      <Ellipse cy="1" rx={top * 0.78} ry={rim * 0.6} fill="#79c1d6" />
    </Svg>
  );
}
