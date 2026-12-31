/* A cut stone, traced exactly: a convex polyhedron with its corners on the unit sphere. Light is bent at the
   surface, thrown back inside as often as the angles ask, and split into its colours. */
#include "../../gpu/eye.glsl"
#include "../../look/surface.glsl"
uniform highp sampler2D facets, cells, lists;
uniform vec3 veil;    /* what the stone swallows of each colour on a way of length 1 */
uniform float spread; /* where in its band each colour of this sample lies, from -1 to 1 */
uniform bool rings;
out vec4 colour;
const vec3 GOLD = vec3(1, .71, .29);
const int GRID = 64;
const float INDEX = 1.9, FIRE = .05;

vec4 texel(sampler2D t, int i) { int w = textureSize(t, 0).x; return texelFetch(t, ivec2(i % w, i / w), 0); }
/* The list of the planes whose caps may hold this direction: where it begins, and how long it is. */
ivec2 near(vec3 q) {
  q /= abs(q.x) + abs(q.y) + abs(q.z);
  vec2 p = q.z >= 0.0 ? q.xy : (1.0 - abs(q.yx)) * vec2(q.x >= 0.0 ? 1 : -1, q.y >= 0.0 ? 1 : -1);
  ivec2 c = clamp(ivec2((.5 * p + .5) * float(GRID)), 0, GRID - 1);
  return ivec2(texelFetch(cells, c, 0).xy);
}

/* From x on along d: the way to the first plane that leads out, and its number. */
float leaves(vec3 x, vec3 d, out int facet) {
  float b = dot(x, d), far = -b + sqrt(max(0.0, b * b - dot(x, x) + 1.0));
  ivec2 list = near(normalize(x + far * d));
  facet = -1;
  vec4 four;
  for (int i = 0; i < list.y; i++) {
    if (i % 4 == 0) four = texel(lists, (list.x + i) / 4);
    int f = int(four[i % 4]);
    vec4 plane = texelFetch(facets, ivec2(0, f), 0);
    float c = dot(plane.xyz, d), t = (plane.w - dot(plane.xyz, x)) / c;
    if (c > 1e-6 && t < far) { far = t; facet = f; }
  }
  return far;
}
/* From the eye: the way to the last plane that leads in, if the ray is not out again by then. */
float enters(vec3 x, vec3 d, out int facet) {
  float b = dot(x, d), h = b * b - dot(x, x) + 1.0;
  facet = -1;
  if (h <= 0.0) return -1.0;
  float t = -b - sqrt(h);
  ivec2 list = near(normalize(x + t * d));
  vec4 four;
  for (int i = 0; i < list.y; i++) {
    if (i % 4 == 0) four = texel(lists, (list.x + i) / 4);
    int f = int(four[i % 4]);
    vec4 plane = texelFetch(facets, ivec2(0, f), 0);
    float c = dot(plane.xyz, d), s = (plane.w - dot(plane.xyz, x)) / c;
    /* A ray along a plane, on its outer side, never comes in. */
    if (c > -1e-6 && dot(plane.xyz, x) > plane.w) { facet = -1; return -1.0; }
    if (c < -1e-6 && s > t) { t = s; facet = f; }
  }
  int other;
  if (facet < 0 || leaves(x, d, other) <= t) { facet = -1; return -1.0; }
  return t;
}

/* On a facet: how far the nearest edge is, and the hyperbolic distance from the middle of the ideal triangle. */
vec2 drawn(int f, vec3 x) {
  vec4 a = texelFetch(facets, ivec2(1, f), 0), b = texelFetch(facets, ivec2(2, f), 0), c = texelFetch(facets, ivec2(3, f), 0);
  vec3 n = cross(b.xyz - a.xyz, c.xyz - a.xyz);
  vec3 s = vec3(dot(cross(c.xyz - b.xyz, x - b.xyz), n), dot(cross(a.xyz - c.xyz, x - c.xyz), n), dot(cross(b.xyz - a.xyz, x - a.xyz), n)) / dot(n, n);
  float area = length(n);
  vec3 edge = s * area / vec3(distance(b.xyz, c.xyz), distance(c.xyz, a.xyz), distance(a.xyz, b.xyz));
  /* The point as a sum of three vectors of the light cone, each pair with the product -1. */
  vec3 m = max(s, 0.0) * vec3(a.w, b.w, c.w);
  float q = (m.x + m.y + m.z) / sqrt(max(3.0 * (m.x * m.y + m.y * m.z + m.z * m.x), 1e-20));
  return vec2(min(edge.x, min(edge.y, edge.z)), log(q + sqrt(max(q * q - 1.0, 0.0))));
}
/* The circle that touches all three sides has the radius log(3)/2 in every facet. */
float ring(float far, float wide) { return rings ? smoothstep(wide, .6 * wide, abs(far - .54930614)) : 0.0; }

/* The share of light that a surface throws back (Fresnel). */
float mirror(float c, float n) {
  float g = sqrt(max(0.0, n * n - 1.0 + c * c)), a = (g - c) / (g + c), b = (c * (g + c) - 1.0) / (c * (g - c) + 1.0);
  return .5 * a * a * (1.0 + b * b);
}

/* What comes to the eye from inside, for one colour. */
float inside(vec3 x, vec3 d, vec3 n, float index, int band) {
  vec3 v = refract(d, n, 1.0 / index);
  float left = 1.0 - mirror(-dot(d, n), index), light = 0.0;
  for (int k = 0; k < 12; k++) {
    int f;
    float t = leaves(x, v, f);
    left *= exp(-veil[band] * t);
    if (f < 0) return light + left * studio(v, .02)[band];
    x += t * v;
    vec3 m = texelFetch(facets, ivec2(0, f), 0).xyz;
    /* The gold of the rings, from behind. */
    float gold = ring(drawn(f, x).y, .034);
    light += left * gold * GOLD[band] * (.03 + .35 * studio(reflect(v, m), .5)[band]);
    left *= 1.0 - gold;
    float c = dot(v, m), back = 1.0;
    vec3 r = refract(v, -m, index);
    if (dot(r, r) > 0.0) {
      back = mirror(dot(r, m), index);
      light += left * (1.0 - back) * studio(r, .02)[band];
    }
    left *= back;
    if (left < .004) break;
    v = reflect(v, m);
  }
  return light;
}

void main() {
  vec3 d = eyeRay();
  int f;
  float t = enters(eyePlace, d, f);
  if (f < 0) { colour = vec4(backdrop(place()), 1); return; }
  vec3 x = eyePlace + t * d, n = texelFetch(facets, ivec2(0, f), 0).xyz;
  vec2 mark = drawn(f, x);
  /* The edges are ground a little: there the surface turns towards the corner outside. */
  float px = eyePixel() * t, rim = smoothstep(.0045 + px, .0045 - px, mark.x);
  vec3 m = normalize(mix(n, normalize(x), .8 * rim));
  if (dot(m, d) > -.02) m = n;
  vec3 light;
  for (int band = 0; band < 3; band++)
    light[band] = inside(x, d, m, INDEX + FIRE * (float(band - 1) + .5 * spread), band);
  /* Its own polish is coated, as that of a lens, so that the lamps in it do not hide what is inside. */
  light += .3 * mirror(-dot(d, m), INDEX) * studio(reflect(d, m), .3);
  float gold = ring(mark.y, .034);
  Surface g = Surface(GOLD, 1.0, .3, 0.0, GOLD * .05);
  colour = vec4(mix(light, .6 * shade(g, n, -d, vec3(1), 1.0), gold), 1);
}
