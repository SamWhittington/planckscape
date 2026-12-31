/* The dust of the star. It moves with space, so its grain is fixed in units of the star's radius. */
uniform sampler3D grain;
uniform float heat; /* the temperature of its glow (K) when the star has the radius 1 (M) */

/* The card blends neighbours in 256 steps, which show where a picture is stretched: `fine` blends them itself. */
float grained(vec3 x, bool fine) {
  if (!fine) return texture(grain, x).r;
  vec3 p = x * 64.0 - 0.5, i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  float sum = 0.0;
  for (int k = 0; k < 8; k++) {
    ivec3 e = ivec3(k & 1, (k >> 1) & 1, k >> 2);
    vec3 w = mix(1.0 - f, f, vec3(e));
    sum += w.x * w.y * w.z * texelFetch(grain, (ivec3(i) + e) & 63, 0).r;
  }
  return sum;
}
const vec3 SEAT = vec3(2.0, 6.0, 4.5);
/* Clouds of clouds: how much dust hides the glow at x. */
float clouds(vec3 x, bool fine) {
  x += SEAT; /* the rider sits at a place with a view */
  vec3 w = vec3(grained(x * 0.045, fine), grained(x * 0.045 + 0.37, fine), grained(x * 0.045 + 0.71, fine));
  vec3 q = x + 1.1 * (w - 0.5);
  float n = 0.0, k = 0.09, size = 0.5;
  for (int i = 0; i < 5; i++) {
    n += size * abs(2.0 * grained(q * k + 0.13 * float(i), fine) - 1.0);
    k *= 2.07;
    size *= 0.55;
  }
  return n;
}
/* Its colour at this temperature. Its brightness goes with a small power of it, for the eye's sake. */
vec3 glow(float T) {
  vec3 c = blackBody(clamp(T, 900.0, 40000.0));
  return 0.62 * c / max(luminance(c), 1e-9) * pow(T / 4000.0, 0.45) * smoothstep(300.0, 1100.0, T);
}
/* The clouds are cooler than the light that comes out between them. */
struct Flame { vec3 hot, cool; };
Flame flame(float T) { return Flame(3.2 * glow(1.15 * T), 0.17 * glow(0.72 * T)); }
vec3 burning(Flame f, float n) {
  float open = smoothstep(0.42, 0.1, n);
  return mix(f.cool, f.hot, open * open);
}
/* Its light on the way from x to x + far d, and how much shines through. */
vec4 through(vec3 x, vec3 d, float far, Flame light, float start) {
  const int STEPS = 48;
  /* What lies deeper than this is hidden. */
  float h = min(far, 0.75) / float(STEPS), free = 1.0;
  vec3 sum = vec3(0);
  for (int i = 0; i < STEPS && free > 0.01; i++) {
    vec3 at = x + d * h * (float(i) + start);
    float n = clouds(at, false);
    /* Clouds rise a little higher than the glow between them. */
    float full = smoothstep(0.0, 0.03, 1.0 - length(at) - 0.025 * (1.0 - smoothstep(0.1, 0.5, n)));
    float stay = exp(-34.0 * full * h);
    sum += free * (1.0 - stay) * burning(light, n);
    free *= stay;
  }
  return vec4(sum, free);
}
