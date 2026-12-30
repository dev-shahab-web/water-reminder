import type { SkImage, SkPaint, SkPicture, Skia as SkiaValue } from '@shopify/react-native-skia';

import type { Sky } from './mochi-sky';
import { riverShader } from './river-shader';

type SkiaApi = typeof SkiaValue;

const painting = { height: 1024, width: 1536 };

export type RiverImages = { art: SkImage; mask: SkImage; sky: SkImage };
export const createRiverArt = (Skia: SkiaApi, { art, mask, sky }: RiverImages) => {
  const effect = Skia.RuntimeEffect.Make(riverShader);
  if (!effect) return null;
  // Clamp, clamp, linear, no mipmaps.
  const layers = [art, mask, sky].map((image) => image.makeShaderOptions(0, 0, 1, 0));
  const glow = Skia.Paint();
  glow.setAntiAlias(true);
  glow.setColor(Skia.Color('#f6e27a'));
  return { effect, glow, layers, water: Skia.Paint() };
};
export type RiverArt = NonNullable<ReturnType<typeof createRiverArt>>;

/** Fills the box with the painting, like an image that covers it. */
export const getCrop = (width: number, height: number) => {
  const scale = Math.max(height / painting.height, width / painting.width);
  return {
    left: (painting.width - width / scale) * 0.62,
    scale,
    top: (painting.height - height / scale) / 2,
  };
};

export type RiverFrame = {
  dim: number;
  height: number;
  /** x and y in the box, and when it started in seconds. */
  ripple: { at: number; x: number; y: number };
  sky: Sky;
  time: number;
  veil: SkPaint | null;
  veilHeight: number;
  width: number;
};

const between = (value: number) => {
  'worklet';
  return Math.min(1, Math.max(0, value));
};

export const drawRiver = (
  Skia: SkiaApi,
  art: RiverArt,
  crop: ReturnType<typeof getCrop>,
  { dim, height, ripple, sky, time, veil, veilHeight, width }: RiverFrame,
): SkPicture => {
  'worklet';
  const recorder = Skia.PictureRecorder();
  const box = Skia.XYWHRect(0, 0, width, height);
  const canvas = recorder.beginRecording(box);
  const span = width / crop.scale;
  const sun = between(sky.sun);
  const moon = between(sky.moon);
  art.water.setShader(
    art.effect.makeShaderWithChildren(
      [
        ...[crop.left, crop.top, crop.scale],
        time,
        ...[sky.day, sky.golden, sky.night, sky.night],
        ...[crop.left + span * (0.14 + 0.72 * sun), 262 - 122 * Math.sin(sun * Math.PI)],
        ...[crop.left + span * (0.2 + 0.62 * moon), 236 - 96 * Math.sin(moon * Math.PI)],
        ...[
          crop.left + ripple.x / crop.scale,
          crop.top + ripple.y / crop.scale,
          ripple.at < 0 ? -1 : time - ripple.at,
          0,
        ],
        ...[1, dim],
      ],
      art.layers,
    ),
  );
  canvas.drawRect(box, art.water);
  // Fireflies wander over the grass after dark.
  if (sky.night > 0.3) {
    for (let i = 0; i < 6; i += 1) {
      const x = width * ((0.13 + i * 0.29) % 1) + 16 * Math.sin(time * 0.33 + i * 4);
      const y = height * (0.42 + 0.3 * ((i * 0.37) % 1)) + 12 * Math.sin(time * 0.47 + i * 1.7);
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.9 + i * 2.4);
      const light = pulse * pulse * between((sky.night - 0.3) * 2);
      art.glow.setAlphaf(light * 0.16);
      canvas.drawCircle(x, y, 7, art.glow);
      canvas.drawCircle(x, y, 4, art.glow);
      art.glow.setAlphaf(light * 0.95);
      canvas.drawCircle(x, y, 1.6, art.glow);
    }
  }
  if (veil) canvas.drawRect(Skia.XYWHRect(0, 0, width, veilHeight), veil);
  return recorder.finishRecordingAsPicture();
};
