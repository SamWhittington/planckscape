/* Rays that walk through a foam from bubble to bubble, in the tables of tables.ts. */
uniform highp sampler2D bubbles; /* five texels each: (first side, how many), (its middle, scale), the way back to its first copy */
uniform highp sampler2D sides;   /* three each: (b, a), (c, neighbour, film, colour), (middle of the film, scale; minus from behind) */
uniform bool curled;             /* the universe is S2 x S1, seen as space with a middle */

const int ROW = 1024;
vec4 part(int side, int k) { int i = 3 * side + k; return texelFetch(sides, ivec2(i % ROW, i / ROW), 0); }
vec4 bubble(int i) { return texelFetch(bubbles, ivec2(i % ROW, i / ROW), 0); }
/* The last number of a side is minus the fourth, except in S2 x S1. */
float last(int side, vec4 q) { return curled ? part(side, 1).x : -q.w; }

/* How deep a place is within its bubble, seen from one side: 0 on the film. And how that grows. */
float within(vec4 q, float c, vec3 x) { return q.w * dot(x, x) + dot(q.xyz, x) + c; }
vec3 grows(vec4 q, vec3 x) { return 2.0 * q.w * x + q.xyz; }
/* Lengths of the picture in units of the universe. */
float scaleAt(vec3 x) { return curled ? length(x) : 0.5 * (1.0 + dot(x, x)); }

/* The side through which the ray o + t d leaves a bubble after t, which becomes that place: -1 if it stays. */
int leaves(int first, int count, vec3 o, vec3 d, inout float t) {
  float oo = dot(o, o), od = dot(o, d), best = 1e6;
  int at = -1;
  for (int j = first; j < first + count; j++) {
    vec4 q = part(j, 0);
    /* Each side has one place at most where the ray goes out through it. */
    float a = q.w, b = 2.0 * a * od + dot(q.xyz, d), c = a * oo + dot(q.xyz, o) + last(j, q), D = b * b - 4.0 * a * c;
    if (D <= 0.0) continue;
    float r = sqrt(D), s = b <= 0.0 ? 2.0 * c / (r - b) : (b + r) / (-2.0 * a);
    if (s > t - 1e-5 && s < best) { best = s; at = j; }
  }
  t = max(t, best);
  return at;
}
