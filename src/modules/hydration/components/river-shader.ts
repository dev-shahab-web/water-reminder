/**
 * Brings the river painting to life. The mask marks sky (red), water (green) and leaves (blue).
 * `riverUniforms` lists the values in the order they are declared here.
 */
export const riverShader = `
uniform shader art;
uniform shader mask;
uniform shader plate;
uniform float3 crop;     // left edge, top edge and scale of the painting
uniform float time;      // seconds
uniform float4 light;    // day, golden, night, moonlight on the water
uniform float4 orb;      // sun x, y, moon x, y in painting pixels
uniform float4 ripple;   // x, y in painting pixels, age, unused
uniform float wind;
uniform float dim;

float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
float noise(float2 p) {
  float2 i = floor(p); float2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1, 0)), f.x),
             mix(hash(i + float2(0, 1)), hash(i + float2(1, 1)), f.x), f.y);
}
half4 zones(float2 p) { return mask.eval(p * 0.5); }

half4 main(float2 xy) {
  float2 p = crop.xy + xy / crop.z;
  // Gusts travel across the leaves instead of moving them all at once.
  float gust = 0.55 + 0.45 * sin(time * 0.42 - p.x * 0.004) + 0.35 * sin(time * 0.17 + 1.3);
  float sway = zones(p).b * wind;
  p.x += sway * gust * (7.0 * sin(time * 0.95 - p.x * 0.011 - p.y * 0.006) + 2.4 * sin(time * 2.1 + p.y * 0.05));
  p.y += sway * gust * 2.6 * sin(time * 1.25 - p.x * 0.016);
  half4 zone = zones(p);
  float3 c = art.eval(p).rgb;

  float w = zone.g;
  float glint = 0.0;
  if (w > 0.01) {
    float near = clamp((p.y - 400.0) / 330.0, 0.0, 1.0);
    float reach = mix(1.2, 6.0, near);
    // Waves lie closer together towards the far shore.
    float q = p.y - 400.0;
    float away = q - q * q * 0.00095;
    float2 bend = float2(
      sin(away * 0.36 + time * 1.15) + 0.6 * sin(p.y * 0.07 - p.x * 0.013 + time * 0.7),
      0.35 * sin(p.x * 0.021 + time * 0.8) + 0.3 * sin(p.x * 0.047 - time * 0.55)) * reach;
    // Two copies of the painting drift and trade places, so the current never jumps back.
    float a = fract(time * 0.045), b = fract(time * 0.045 + 0.5);
    float drift = mix(26.0, 90.0, near);
    float2 qa = p + bend + float2((0.5 - a) * drift, 0);
    float2 qb = p + bend + float2((0.5 - b) * drift, 0);
    float3 ca = mix(c, art.eval(qa).rgb, zones(qa).g);
    float3 cb = mix(c, art.eval(qb).rgb, zones(qb).g);
    float3 flow = mix(ca, cb, abs(a * 2.0 - 1.0));
    float rows = noise(float2(p.x * 0.035 - time * 0.22, away * 0.3));
    float twinkle = smoothstep(0.70, 0.94, rows * (0.72 + 0.4 * noise(float2(p.x * 0.012 + time * 0.12, p.y * 0.03 - time * 0.2))) + 0.1);
    float lum = dot(flow, float3(0.3, 0.59, 0.11));
    // Pale stones mirrored near the far shore are not glitter.
    glint = max(smoothstep(0.62, 0.86, lum) * smoothstep(-0.05, 0.25, flow.r - flow.b + 0.2) * smoothstep(0.15, 0.5, near), twinkle * 0.8) * w;
    if (ripple.z > 0.0 && ripple.z < 3.0) {
      float2 d = (p - ripple.xy) * float2(1.0, 2.7);
      float r = length(d), front = ripple.z * 78.0;
      float ring = sin((r - front) * 0.16) * exp(-abs(r - front) * 0.035) * smoothstep(3.0, 0.6, ripple.z);
      flow += ring * 0.26; glint += max(ring, 0.0) * 0.35 * w;
    }
    c = mix(c, flow + twinkle * float3(0.16, 0.17, 0.12), w);
  }

  // Relight the painting. It was painted at sunset, so daylight cools it first.
  float grey = dot(c, float3(0.3, 0.59, 0.11));
  float3 day = pow(max(c, 0.0), float3(0.98, 0.9, 0.9)) * float3(0.96, 1.05, 1.07);
  float3 night = mix(float3(grey), c, 0.55) * float3(0.24, 0.34, 0.56) + float3(0.012, 0.022, 0.055);
  float3 lit = day * light.x + c * light.y + night * light.z;
  // Moonlight and the last sun catch the ripples.
  float off = (p.x - orb.z) / 150.0;
  float path = exp(-off * off) * w;
  lit += glint * light.w * (0.18 + path * 0.8) * float3(0.62, 0.74, 0.95);

  if (zone.r > 0.01) {
    float2 s = float2(p.x + time * 3.2, p.y);
    float span = 1535.0 - abs(fract(s.x / 3072.0) * 2.0 - 1.0) * 1535.0;
    float3 paint = plate.eval(float2(span, s.y) * 0.5).rgb;
    float up = clamp(p.y / 270.0, 0.0, 1.0);
    float cloud = smoothstep(0.80, 0.97, paint.r) * smoothstep(300.0, 170.0, p.y);
    float grain = dot(paint, float3(0.33)) - 0.76;
    float3 blue = mix(float3(0.42, 0.70, 0.92), float3(0.80, 0.92, 0.95), up) + grain * 0.25;
    blue = mix(blue, float3(1.0, 0.985, 0.95), cloud * 0.85);
    float3 deep = mix(float3(0.055, 0.085, 0.21), float3(0.16, 0.22, 0.40), up) + grain * 0.10;
    deep = mix(deep, float3(0.24, 0.29, 0.46), cloud * 0.55);
    float2 cell = floor(p / 21.0); float seed = hash(cell);
    float2 at = (cell + 0.2 + 0.6 * float2(hash(cell + 7.0), hash(cell + 13.0))) * 21.0;
    float star = step(0.80, seed) * smoothstep(2.6, 0.4, length(p - at)) * (0.55 + 0.45 * sin(time * (0.8 + seed) + seed * 90.0));
    deep += star * (1.0 - cloud) * (1.0 - up * 0.7) * float3(1.0, 0.96, 0.85);
    float3 sky = blue * light.x + paint * light.y + deep * light.z;
    float sun = length(p - orb.xy);
    float warm = light.x + light.y;
    sky += exp(-sun / 95.0) * warm * mix(float3(0.42, 0.24, 0.05), float3(0.22, 0.20, 0.12), light.x);
    sky = mix(sky, mix(float3(1.0, 0.90, 0.60), float3(1.0, 0.97, 0.80), light.x), smoothstep(47.0, 44.0, sun) * warm);
    float moon = length(p - orb.zw);
    float shade = length(p - orb.zw - float2(17.0, -9.0));
    sky += exp(-moon / 70.0) * light.z * float3(0.17, 0.20, 0.27);
    float3 face = float3(0.97, 0.95, 0.86) * (0.93 + 0.09 * noise(p * 0.09));
    sky = mix(sky, face, smoothstep(40.0, 37.0, moon) * smoothstep(33.0, 36.0, shade) * light.z);
    lit = mix(lit, sky, zone.r);
  }

  return half4(clamp(lit * dim, 0.0, 1.0), 1.0);
}
`;
