/* A picture of fewer pixels than the screen has. Each pixel of the screen is a mean of the twelve round it that
   reaches along an edge and not across it, so that edges stay edges: after EASU of AMD's FidelityFX Super
   Resolution 1 (Lottes, 2021). */
#include "./grain.glsl"
uniform sampler2D from;
uniform vec2 used, size; /* pixels of `from` that hold the picture, and of what is drawn */
out vec4 colour;
vec3 at(ivec2 p) { return texelFetch(from, clamp(p, ivec2(0), ivec2(used) - 1), 0).rgb; }
float luma(vec3 c) { return dot(c, vec3(0.5, 1, 0.5)); }
/* The slope at a pixel from those left, right, below and above it, and how much it is an edge, not a line or noise. */
void slope(inout vec2 way, inout float edge, float share, float c, float l, float r, float b, float a) {
  vec2 d = vec2(r - l, a - b), most = max(abs(vec2(r, a) - c), abs(c - vec2(l, b)));
  vec2 e = clamp(abs(d) / max(most, 1e-5), 0.0, 1.0);
  way += d * share;
  edge += dot(e, e) * share;
}
void main() {
  vec2 p = gl_FragCoord.xy / size * used - 0.5, f = fract(p);
  ivec2 o = ivec2(floor(p));
  /* Row by row from below, without the four corners. */
  ivec2 places[12] = ivec2[](ivec2(0, -1), ivec2(1, -1), ivec2(-1, 0), ivec2(0, 0), ivec2(1, 0), ivec2(2, 0), ivec2(-1, 1),
    ivec2(0, 1), ivec2(1, 1), ivec2(2, 1), ivec2(0, 2), ivec2(1, 2));
  vec3 c[12];
  float y[12];
  for (int i = 0; i < 12; i++) { c[i] = at(o + places[i]); y[i] = luma(c[i]); }
  vec2 way = vec2(0);
  float edge = 0.0;
  slope(way, edge, (1.0 - f.x) * (1.0 - f.y), y[3], y[2], y[4], y[0], y[7]);
  slope(way, edge, f.x * (1.0 - f.y), y[4], y[3], y[5], y[1], y[8]);
  slope(way, edge, (1.0 - f.x) * f.y, y[7], y[6], y[8], y[3], y[10]);
  slope(way, edge, f.x * f.y, y[8], y[7], y[9], y[4], y[11]);
  float steep = length(way);
  way = steep < 1.0 / 128.0 ? vec2(1, 0) : way / steep;
  edge *= edge * 0.25;
  /* Narrow across the edge and wide along it; its lobes are deeper where there is an edge. */
  vec2 shape = vec2(1.0 + (1.0 / max(abs(way.x), abs(way.y)) - 1.0) * edge, 1.0 - 0.5 * edge);
  float lobe = 0.5 - 0.29 * edge;
  vec4 sum = vec4(0);
  for (int i = 0; i < 12; i++) {
    vec2 d = vec2(places[i]) - f;
    d = vec2(dot(d, way), dot(d, vec2(-way.y, way.x))) * shape;
    float r = min(dot(d, d), 1.0 / lobe), a = 0.4 * r - 1.0, b = lobe * r - 1.0;
    sum += vec4(c[i], 1) * ((1.5625 * a * a - 0.5625) * b * b);
  }
  /* No brighter and no darker than the four pixels round it: no ringing. */
  vec3 low = min(min(c[3], c[4]), min(c[7], c[8])), high = max(max(c[3], c[4]), max(c[7], c[8]));
  colour = vec4(clamp(sum.rgb / sum.a, low, high) + grain(), 1);
}
