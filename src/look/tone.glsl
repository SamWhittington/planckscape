/* From light without bounds to the screen. */

/* For light that is itself the subject: discs, skies, embers. The ACES film curve in the fit of
   Narkowicz (2015): hot gas goes from red through gold to white, as on film. */
vec3 filmic(vec3 c) { return clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); }

/* The neutral curve of the Khronos group (Apache 2.0): paint keeps its hue, only highlights bend. */
vec3 neutral(vec3 c) {
  float low = min(c.r, min(c.g, c.b));
  c -= low < 0.08 ? low - 6.25 * low * low : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float bent = 1.0 - 0.0576 / (peak - 0.52);
  return mix(c * bent / peak, vec3(bent), 1.0 - 1.0 / (0.15 * (peak - bent) + 1.0));
}

vec3 encoded(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
