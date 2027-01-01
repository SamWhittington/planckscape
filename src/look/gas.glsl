/* Hot gas that goes round a hole in circles: a thin disc as Page and Thorne computed it, with threads that are drawn.
   It needs sky.glsl. `gasAt` holds temperature, clock and speed of the gas by radius (orbits.ts). */
uniform highp sampler2D gasAt;
uniform float heat; /* its greatest temperature (K) */
uniform float clock;

vec4 along(highp sampler2D t, float x) {
  float n = float(textureSize(t, 0).x - 1), at = clamp(x, 0.0, 1.0) * n;
  int i = min(int(at), int(n) - 1);
  return mix(texelFetch(t, ivec2(i, 0), 0), texelFetch(t, ivec2(i + 1, 0), 0), at - float(i));
}

float noise(vec3 x) {
  vec3 i = floor(x), f = x - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec4 a = vec4(hash4(i).x, hash4(i + vec3(1, 0, 0)).x, hash4(i + vec3(0, 1, 0)).x, hash4(i + vec3(1, 1, 0)).x);
  vec4 b = vec4(hash4(i + vec3(0, 0, 1)).x, hash4(i + vec3(1, 0, 1)).x, hash4(i + vec3(0, 1, 1)).x, hash4(i + vec3(1, 1, 1)).x);
  vec4 c = mix(a, b, f.z);
  vec2 d = mix(c.xz, c.yw, f.x);
  return mix(d.x, d.y, f.y);
}

/* Threads of gas: born as trailing spirals, wound up by the orbits, and replaced before they are too thin. */
float threads(float r, float phi, float speed) {
  const float LIFE = 26.0;
  float sum = 0.0;
  for (int k = 0; k < 2; k++) {
    float t = clock / LIFE + 0.5 * float(k), age = fract(t);
    float v = phi - speed * age * LIFE + 2.2 * log(r), seed = floor(t) * 7.31 + 3.7 * float(k);
    vec2 ring = vec2(cos(v), sin(v));
    float u = log(r) * 9.0, f = 0.0, w = 0.5;
    for (int i = 0; i < 5; i++) {
      f += w * noise(vec3(ring * (1.4 + 1.5 * float(i)), u + seed));
      u *= 2.1;
      w *= 0.56;
    }
    sum += (1.0 - abs(2.0 * age - 1.0)) * f;
  }
  return sum;
}

/* Light beyond this is white with a halo, however much more there is. */
const float MOST = 400.0;
/* Its light where a ray with the energy and the angular momentum `keep` passes it, and how much of what lies behind it covers. */
vec4 shine(float r, float phi, vec2 keep, float inner, float outer) {
  vec4 g = along(gasAt, (sqrt(r) - sqrt(inner)) / (sqrt(outer) - sqrt(inner)));
  float sent = g.y * (keep.x - g.z * keep.y);
  if (sent <= 0.0) return vec4(0); /* rounding, next to light that hugs the horizon */
  float shift = 1.0 / sent;
  float body = threads(r, phi, g.z), end = smoothstep(outer, 0.55 * outer, r);
  float dense = mix(0.25, 1.0, smoothstep(0.32, 0.78, body)) * end;
  float T = shift * g.x * heat;
  vec3 c = blackBody(max(T, 900.0));
  /* The colour of a black body, and the brightness of all that it radiates. */
  vec3 light = c / max(luminance(c), 1e-9) * pow(T / heat, 4.0) * dense;
  return vec4(light * 2.6, smoothstep(0.0, 0.35, dense) * 0.97);
}
