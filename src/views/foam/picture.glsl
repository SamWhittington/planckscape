/* The foam that fills a closed universe. Every ray walks from bubble to bubble, so the films come in
   order and nothing is sorted. */
#include "../../gpu/eye.glsl"
#include "../../polytope/walk.glsl"
#include "../../look/soap.glsl"

uniform int start;              /* the bubble in which the eye is */
uniform float clock;
uniform float thickness;        /* of the films, in nanometres */
uniform float thread;           /* radius of the borders */
uniform float sheet;            /* height of the sheet of light, or far away */
uniform int held;               /* the bubble in the hand, or -1 */
uniform int outer;              /* the bubble that holds what is infinitely far away */
uniform bool spins;             /* print the spins on the films */
uniform sampler2D digits;       /* how spins are written, one beside the other */
uniform vec3 tints[8];
out vec4 colour;

/* Light of a small lamp of radius r that passes a ray at the distance b. */
float gleam(float b2, float r) { float k = r * r / (b2 + r * r); return k * k; }

void main() {
  vec3 o = eyePlace, d = eyeRay(), light = vec3(0), through = vec3(1);
  float t = 0.0, px = eyePixel();
  float cut = abs(d.z) > 1e-6 ? (sheet - o.z) / d.z : -1.0;
  int cell = start;
  for (int i = 0; i < 64; i++) {
    vec2 head = bubble(5 * cell).xy;
    vec4 lamp = bubble(5 * cell + 1) * vec4(1, 1, 1, 0.011);
    int first = int(head.x), count = min(int(head.y), 40);
    float end = t;
    int at = leaves(first, count, o, d, end);

    /* The lamp of this bubble, where the ray passes it. */
    vec3 e = lamp.xyz - o;
    float s = clamp(dot(e, d), t, end);
    light += through * vec3(1.0, 0.72, 0.40) * (cell == held ? 5.0 : 2.4) * gleam(max(0.0, dot(e, e) - 2.0 * s * dot(e, d) + s * s), max(lamp.w, 0.8 * s * px));

    /* The sheet of light: a spin network where films cut it. */
    if (cut > t && cut <= end) {
      vec3 x = o + cut * d;
      float near = 1e6, spin = 0.0;
      for (int j = first; j < first + count; j++) {
        vec4 q = part(j, 0);
        float far = within(q, last(j, q), x) / max(length(grows(q, x).xy), 1e-5);
        if (far < near) { near = far; spin = part(j, 1).w; }
      }
      /* Outside the foam there is nothing that the sheet could light up. */
      float w = min(0.012 * sqrt(scaleAt(x)), 0.006 * cut), pixel = cut * px / max(0.2, abs(d.z)), body = max(w, 0.7 * pixel);
      vec3 tint = spins ? tints[int(spin)] * (spin < 0.5 ? 0.12 : 1.3) : vec3(0.72, 1.0, 0.94);
      float haze = cell == start && start == outer ? 0.0 : 1.0;
      light += through * tint * (2.2 * exp(-near * near / (body * body)) * w / body + 0.09 * exp(-near / (5.0 * w)) + 0.012 * haze);
      through *= 1.0 - 0.10 * haze;
    }
    if (at < 0) break;

    t = end;
    vec3 x = o + t * d;
    vec4 q = part(at, 0), info = part(at, 1), label = part(at, 2);
    vec3 n = normalize(grows(q, x));
    /* The nearest border, as a distance along the film. */
    float rim = 1e6;
    vec3 out_ = vec3(0);
    for (int j = first; j < first + count; j++) {
      if (j == at) continue;
      vec4 p = part(j, 0);
      vec3 g = grows(p, x);
      g -= dot(g, n) * n;
      float size = max(length(g), 1e-6), far = within(p, last(j, p), x) / size;
      if (far < rim) { rim = far; out_ = -g / size; }
    }
    float scale = scaleAt(x), cosine = max(abs(dot(n, d)), 1e-3), pixel = t * px;
    vec3 front = dot(n, d) > 0.0 ? -n : n;

    /* The soap swirls in coordinates of the universe, so every copy of a film is the same film. */
    int home = 5 * (label.w > 0.0 || info.y < 0.0 ? cell : int(info.y)) + 2;
    vec4 place_ = curled ? vec4(x, 0) : vec4(0.5 * (dot(x, x) - 1.0), x) / scale;
    vec3 own = vec3(dot(bubble(home), place_), dot(bubble(home + 1), place_), dot(bubble(home + 2), place_));
    vec4 u = textureLod(swirl, 0.30 * own + vec3(0.0, 0.004, 0.007) * clock, 0.0);
    vec4 v = textureLod(swirl, 0.50 * own + 0.35 * (u.xyz - 0.5) + vec3(0.006, 0.0, -0.005) * clock, 0.0);
    float thick = thickness * (0.72 + 0.9 * (v.w - 0.5) + 0.5 * (u.w - 0.5) + 0.55 * exp(-11.0 * rim / scale));
    vec3 mirrored = filmed(max(thick, 0.0), cosine), r = reflect(d, front);
    vec3 film = mirrored * room(r);
    e = lamp.xyz - x;
    s = max(0.0, dot(e, r));
    film += mirrored * vec3(1.0, 0.72, 0.40) * 60.0 * gleam(dot(e, e) - s * s, max(0.7 * lamp.w, 0.8 * pixel));

    if (spins) {
      /* The film takes the colour of its spin, which is written across its middle, readable from either
         side. A film of spin 0 is as if it were not there. */
      vec3 tint = tints[int(info.w)];
      bool none = info.w < 0.5;
      film = none ? 0.1 * film : tint * (0.012 + 0.75 * dot(film, vec3(0.3, 0.5, 0.2)));
      vec3 a = normalize(eyeAxes[0] - dot(eyeAxes[0], n) * n), b = cross(front, a);
      float high = min(0.176 * abs(label.w), 64.0 * pixel);
      vec2 uv = vec2(dot(x - label.xyz, a), dot(x - label.xyz, b)) / high;
      float seen = none ? 0.0 : smoothstep(9.0, 18.0, high / pixel) * smoothstep(0.2, 0.45, cosine);
      float ink = max(abs(uv.x), abs(uv.y)) < 0.5 ? seen * textureLod(digits, vec2((floor(info.w) + uv.x + 0.5) / 8.0, uv.y + 0.5), max(0.0, log2(128.0 * pixel / high))).r : 0.0;
      film = mix(film, tint * 1.5, ink);
      mirrored = none ? vec3(0) : min(mirrored + 0.8 * ink, 1.0);
    }

    /* A thread of water where films meet; one close to the eye is drawn no wider than this. */
    float wide = min(thread * scale, 0.006 * t), body = max(wide, 0.55 * pixel);
    float cover = smoothstep(body + 0.6 * pixel, body - 0.6 * pixel, rim) * min(1.0, wide / (0.55 * pixel));
    if (cover > 0.0) {
      vec3 round_ = normalize(front - out_ * clamp(rim / body, 0.0, 1.0) * 1.6);
      vec3 border = 0.06 * room(refract(d, round_, 0.75)) + 0.5 * room(reflect(d, round_)) * (0.05 + 0.95 * pow(1.0 - max(0.0, -dot(round_, d)), 5.0));
      film = mix(film, border, cover);
      mirrored = mix(mirrored, vec3(0.45), cover);
    }
    light += through * film;
    through *= (1.0 - mirrored) * 0.9;
    cell = int(info.y);
    if (cell < 0 || max(through.r, max(through.g, through.b)) < 0.03) break;
  }
  colour = vec4(light + through * vec3(0.003, 0.004, 0.007), 1);
}
