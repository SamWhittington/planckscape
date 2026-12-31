/* Spheres of a Gibbons-Hawking space as films of soap, between beads of gold. Each is a surface of
   revolution r² = R(z), and R is a parabola between any two knots of its table: so a ray meets it where
   a quadratic equation says, and all films along the ray are put in order. */
#include "../../gpu/eye.glsl"
#include "../../look/soap.glsl"
#include "../../look/studio.glsl"

const int KNOTS = 48, MOST = 24;
uniform highp sampler2D knots;   /* two texels for a knot, a row for a bubble: see picture.ts */
uniform int bubbles, beads, rods;
uniform vec4 from[15], to[15];   /* the ends of each bubble, and in w the square of its greatest radius */
uniform vec4 bead[6];            /* place and radius */
uniform float clock, rungs;      /* the distance between the marks on a line, and between the rings above them */
out vec4 colour;
const vec3 GOLD = vec3(1.0, 0.62, 0.20);

struct Film { float t; int which; float knot; }; /* the place in its table, as a whole and a part */

vec4 row(int which, int k, int part) { return texelFetch(knots, ivec2(2 * k + part, which), 0); }
float knotAt(float share) { return clamp(acos(clamp(1.0 - 2.0 * share, -1.0, 1.0)) * float(KNOTS) / 3.14159265, 0.0, float(KNOTS)); }

/* Every place where the ray meets the bubble comes into the list, nearest first. */
void meet(int which, vec3 o, vec3 d, inout Film films[MOST], inout int count) {
  vec3 a = from[which].xyz, e = to[which].xyz - a;
  float tall = length(e);
  e /= tall;
  vec3 p = o - a;
  float z0 = dot(p, e), dz = dot(d, e);
  p -= z0 * e;
  vec3 q = d - dz * e;
  float A = dot(q, q), B = dot(p, q), C = dot(p, p);
  /* The table knows the greatest radius only as well as its places lie. */
  float D = B * B - A * (C - 1.004 * to[which].w);
  if (D <= 0.0) return;
  float s = sqrt(D), t0 = (-B - s) / max(A, 1e-9), t1 = (-B + s) / max(A, 1e-9);
  if (abs(dz) > 1e-7) {
    float u = -z0 / dz, v = (tall - z0) / dz;
    t0 = max(t0, min(u, v));
    t1 = min(t1, max(u, v));
  }
  t0 = max(t0, 1e-3);
  if (t0 >= t1) return;
  int k = min(int(knotAt((z0 + t0 * dz) / tall)), KNOTS - 1), way = dz > 0.0 ? 1 : -1;
  for (int i = 0; i <= KNOTS; i++) {
    vec4 low = row(which, k, 0), high = row(which, k + 1, 0);
    /* R = low.y + u (b + u c), u from 0 to 1 between the knots, and r² - R along the ray. */
    float wide = high.x - low.x, c = 2.0 * (low.y + high.y) - 4.0 * low.w, b = high.y - low.y - c;
    float u0 = (z0 - low.x) / wide, du = dz / wide;
    float a2 = A - c * du * du, a1 = B - 0.5 * (b + 2.0 * c * u0) * du, a0 = C - low.y - u0 * (b + c * u0);
    float disc = a1 * a1 - a2 * a0;
    if (disc > 0.0) {
      float w = -a1 - (a1 < 0.0 ? -1.0 : 1.0) * sqrt(disc);
      vec2 roots = vec2(w / a2, a0 / w);
      for (int j = 0; j < 2; j++) {
        float t = roots[j], u = u0 + t * du;
        if (t > t0 - 1e-4 && t < t1 + 1e-4 && u >= 0.0 && u < 1.0 && count < MOST) {
          int at = count++;
          for (; at > 0 && films[at - 1].t > t; at--) films[at] = films[at - 1];
          films[at] = Film(t, which, float(k) + u);
        }
      }
    }
    float z = z0 + t1 * dz;
    if (way > 0 ? z <= high.x : z >= low.x) break;
    k += way;
    if (k < 0 || k >= KNOTS) break;
  }
}

/* Gold: beads, and the lines between them with a mark at every step. The nearest place, or far away. */
float metal(vec3 o, vec3 d, float far, out vec3 n) {
  float t = far;
  for (int i = 0; i < beads; i++) {
    vec3 p = o - bead[i].xyz;
    float b = dot(p, d), D = b * b - dot(p, p) + bead[i].w * bead[i].w;
    if (D > 0.0 && -b - sqrt(D) > 1e-3 && -b - sqrt(D) < t) { t = -b - sqrt(D); n = (p + t * d) / bead[i].w; }
  }
  for (int i = 0; i < rods; i++) {
    vec3 a = from[i].xyz, e = to[i].xyz - a, p = o - a;
    float tall = length(e);
    e /= tall;
    float z0 = dot(p, e), dz = dot(d, e);
    p -= z0 * e;
    vec3 q = d - dz * e;
    float A = dot(q, q), B = dot(p, q), C = dot(p, p);
    for (int j = 0; j < 2; j++) {
      float r = j == 0 ? 0.021 : 0.007, D = B * B - A * (C - r * r);
      if (D <= 0.0) continue;
      float s = (-B - sqrt(D)) / A, z = z0 + s * dz;
      float mark = abs(z / rungs - round(z / rungs)) * rungs;
      if (s < 1e-3 || s >= t || z < 0.0 || z > tall || (j == 0 && (mark > 0.006 || z < 0.5 * rungs))) continue;
      t = s;
      n = (p + s * q) / r;
    }
  }
  return t;
}
vec3 gilded(vec3 d, vec3 n) {
  float graze = pow(1.0 - max(0.0, -dot(n, d)), 5.0);
  return mix(GOLD, vec3(1), 0.6 * graze) * (0.42 * studio(reflect(d, n), 0.22) + 0.05);
}

void main() {
  vec3 o = eyePlace, d = eyeRay(), light = vec3(0), through = vec3(1), m;
  float px = eyePixel(), end = metal(o, d, 1e6, m);
  Film films[MOST];
  int count = 0;
  for (int i = 0; i < bubbles; i++) meet(i, o, d, films, count);
  for (int i = 0; i < count; i++) {
    float t = films[i].t;
    if (t > end) break;
    int which = films[i].which, k = min(int(films[i].knot), KNOTS - 1);
    float u = films[i].knot - float(k);
    vec4 low = row(which, k, 0), high = row(which, k + 1, 0), low1 = row(which, k, 1), high1 = row(which, k + 1, 1);
    vec3 x = o + t * d, a = from[which].xyz, e = normalize(to[which].xyz - a), p = x - a;
    p -= dot(p, e) * e;
    float slope = mix(low.z, high.z, u);
    vec3 n = normalize(p - 0.5 * slope * e);
    float facing = dot(n, d), cosine = max(abs(facing), 1e-3);
    vec3 front = facing > 0.0 ? -n : n, r = reflect(d, front);

    /* The film is as thick as the sphere is curved there, and drifts a little. */
    vec4 v = textureLod(swirl, 0.11 * x + 0.05 * textureLod(swirl, 0.07 * x + vec3(0.003, 0.0, -0.002) * clock, 0.0).xyz + vec3(0.0, 0.004, 0.003) * clock, 0.0);
    float thick = mix(low1.x, high1.x, u) * (1.0 + 0.5 * (v.w - 0.5));
    vec3 mirrored = filmed(thick, cosine), glint;
    float away = metal(x, r, 1e6, glint);
    vec3 film = mirrored * (away < 1e6 ? gilded(r, glint) : room(r));

    /* A ring over each mark on the line. */
    float l = mix(low1.y, high1.y, u), near = abs(l / rungs - round(l / rungs)) * rungs;
    float climb = (high.x - low.x) / max(high1.y - low1.y, 1e-9);
    float along = near * climb * sqrt(1.0 + slope * slope / max(4.0 * dot(p, p), 1e-6));
    float pixel = t * px / max(0.25, cosine), body = max(0.0045, 0.5 * pixel);
    float ring = smoothstep(body + 0.5 * pixel, body - 0.5 * pixel, along) * 0.0045 / body;
    if (l < 0.5 * rungs || l > low1.z - 0.25 * rungs) ring = 0.0;
    film = mix(film, gilded(d, normalize(front + 0.6 * e)) * 0.6 + GOLD * 0.05, 0.7 * ring);
    mirrored = mix(mirrored, vec3(0.75), ring);
    light += through * film;
    through *= (1.0 - mirrored) * 0.97;
  }
  colour = vec4(light + through * (end < 1e6 ? gilded(d, m) : 0.85 * backdrop(place())), 1);
}
