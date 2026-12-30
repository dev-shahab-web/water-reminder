import type {
  SkCanvas,
  SkImage,
  SkPaint,
  SkRect,
  Skia as SkiaValue,
} from '@shopify/react-native-skia';

type SkiaApi = typeof SkiaValue;

type Ink = {
  /** Skips the round ends of an open line. */
  blunt?: boolean;
  fill?: string;
  line?: string;
  /** Lower color of a fill that shades from top to bottom, between two heights. */
  shade?: readonly [to: string, top: number, bottom: number];
  width?: number;
};
export type InkPart = readonly [d: string, ink: Ink];
export type Layer = { box: SkRect; image: SkImage; paint: SkPaint; source: SkRect };

export const oval = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;

export const createPaint = (Skia: SkiaApi, color: string) => {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(color));
  return paint;
};

/**
 * Turns vector parts into small images, once. Moving images is far less work than drawing
 * curves again for every frame, and the graphics cache does not fill up with their outlines.
 * `scale` is the number of pixels in one artboard unit.
 */
export const createInker =
  (Skia: SkiaApi, scale: number) =>
  (...parts: readonly InkPart[]): Layer => {
    const strokes = parts.flatMap(([d, { blunt, fill, line, shade, width = 3 }]) => {
      const path = Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
      const { height, width: across, x, y } = path.computeTightBounds();
      const edge = (line ? width / 2 : 0) + 1.5;
      const bounds = [x - edge, y - edge, x + across + edge, y + height + edge] as const;
      const inks: SkPaint[] = [];
      if (fill) {
        const paint = createPaint(Skia, fill);
        if (shade) {
          const [to, top, bottom] = shade;
          const colors = [fill, to].map((color) => Skia.Color(color));
          paint.setShader(
            Skia.Shader.MakeLinearGradient({ x: 0, y: top }, { x: 0, y: bottom }, colors, null, 0),
          );
        }
        inks.push(paint);
      }
      if (line) {
        const paint = createPaint(Skia, line);
        paint.setStyle(1);
        paint.setStrokeWidth(width);
        paint.setStrokeCap(blunt ? 0 : 1);
        paint.setStrokeJoin(1);
        inks.push(paint);
      }
      return inks.map((paint) => ({ bounds, paint, path }));
    });
    const left = Math.min(...strokes.map(({ bounds }) => bounds[0]));
    const top = Math.min(...strokes.map(({ bounds }) => bounds[1]));
    const right = Math.max(...strokes.map(({ bounds }) => bounds[2]));
    const bottom = Math.max(...strokes.map(({ bounds }) => bounds[3]));
    const width = Math.ceil((right - left) * scale);
    const height = Math.ceil((bottom - top) * scale);
    const surface = Skia.Surface.Make(width, height);
    if (!surface) throw new Error('Mochi could not be drawn.');
    const canvas = surface.getCanvas();
    canvas.scale(scale, scale);
    canvas.translate(-left, -top);
    strokes.forEach(({ paint, path }) => canvas.drawPath(path, paint));
    surface.flush();
    return {
      box: Skia.XYWHRect(left, top, width / scale, height / scale),
      image: surface.makeImageSnapshot(),
      paint: Skia.Paint(),
      source: Skia.XYWHRect(0, 0, width, height),
    };
  };

export const drawLayer = (canvas: SkCanvas, layer: Layer, alpha = 1) => {
  'worklet';
  if (alpha <= 0.01) return;
  layer.paint.setAlphaf(Math.min(1, alpha));
  // Linear filtering, no mipmaps.
  canvas.drawImageRectOptions(layer.image, layer.source, layer.box, 1, 0, layer.paint);
};
