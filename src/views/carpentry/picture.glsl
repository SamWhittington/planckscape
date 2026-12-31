/* A hyperboloid of glass, cut by planes. Whatever is drawn lies on it, and is found where the ray meets it. */
#include "../../gpu/eye.glsl"
#include "../../look/surface.glsl"
#include "./kernel.ts"
uniform float C, K, far; /* the planes; how far up the glass is drawn */
uniform vec3 message;    /* T + x of its ray, where it was sent, and where it is now */
uniform float now, came; /* the time at which the ends are marked; when the message arrives, or 0 */
out vec4 colour;

/* The part of a pixel that a line of this half width covers, for a function with this slope across it. */
float line(float f, float slope, float wide, float pixel) {
  float d = abs(f) / slope, w = max(wide, pixel);
  return smoothstep(w + pixel, w - pixel, d) * min(1., wide / w);
}
float periodic(float f, float n) { float x = f * n; return (x - round(x)) / n; }

/* What one meeting with the glass adds: its light, and how much it hides. */
vec4 pane(vec3 p, vec3 v, float t) {
  vec2 at = angles(p.x, p.z, p.y);
  float T = at.x, x = at.y;
  float inside = kept(p.x, p.z, C, K);
  vec3 n = normalize(vec3(p.x, -p.y, p.z));
  float facing = min(1., abs(dot(n, v))), pixel = .75 * t * eyePixel() / max(facing, .12);
  float rim2 = p.x * p.x + p.z * p.z;
  vec3 dT = vec3(-p.z, 0, p.x) / rim2, dx = vec3(0, 1. / (1. + p.y * p.y), 0);
  /* The ends: thick golden edges, which are seen from outside too. */
  vec3 plane = p.z < 0. ? vec3(1, 0, 0) : vec3(cos(K), 0, sin(K));
  float cut = inside / length(plane - n * dot(plane, n));
  float fade = smoothstep(far, far - .5, T) * smoothstep(-far, -far + .5, T);
  if (T > K + 1.5708 || T < -1.5708) cut = 9.;
  float edge = line(cut, 1., .022, pixel);
  if (inside < 0. && edge <= 0.) return vec4(0);
  vec3 light = vec3(0);
  float hides = 0.;
  if (inside >= 0.) {
    float su = length(dT + dx), sv = length(dT - dx);
    /* Rulings: light that runs to the left and to the right. Through the middle go the horizons; a kick parts
       each in two, and what runs between them comes through. */
    float rule = max(line(periodic(T + x, 8. / 3.14159265), su, .0035, pixel), line(periodic(T - x, 8. / 3.14159265), sv, .0035, pixel));
    float wall = max(line(min(abs(T + x), abs(T + x - K)), su, .007, pixel), line(min(abs(T - x), abs(T - x - K)), sv, .007, pixel));
    float open = step(0., min(T + x, K - T - x)) + step(0., min(T - x, K - T + x));
    vec3 r = reflect(v, n * -sign(dot(n, v)));
    float graze = pow(1. - facing, 4.);
    light = studio(r, .03) * (.045 + .5 * graze) + vec3(.004, .010, .022) * (1. + 5. * graze);
    hides = .16 + .5 * graze;
    light += open * vec3(.05, .03, .004) + rule * vec3(.05, .15, .42) + wall * vec3(.35, .5, .9);
    /* The kick: light that leaves the ends at T = 0, red. */
    float e0 = end(0., C, 0.);
    if (abs(K) > 1e-4 && p.z >= -.02 && p.x > 0.) {
      float red = max(line(T + x - e0, su, .011, pixel) , line(T - x - e0, sv, .011, pixel));
      light += red * vec3(1.6, .14, .07) * min(1., .35 + 2. * abs(K));
    }
    /* The message: its whole way faintly, and a pulse where it is. */
    if (p.x > -.3) {
      float way = line(T + x - message.x, su, .009, pixel);
      float gone = smoothstep(message.y - .01, message.y + .01, T) * smoothstep(message.z + .02, message.z - .02, T);
      float off = (T - message.z) / .06;
      float pulse = exp(-off * off) * line(T + x - message.x, su, .05, pixel);
      light += way * vec3(1, .9, .7) * (.10 + 1.1 * gone) + pulse * vec3(9, 7.6, 5.6);
    }
  }
  light *= fade;
  hides *= fade;
  if (edge > 0.) {
    vec3 gold = shade(Surface(vec3(1, .71, .29), 1., .22, 0., vec3(1, .6, .2) * .04), normalize(n * sign(-dot(n, v)) + .7 * plane * clamp(cut / .022, -1., 1.)), -v, vec3(.5), 1.);
    /* A bead on each end marks the time. */
    float bead = length(p - vec3(place(now, end(now, C, K))).xzy), other = length(p - vec3(place(now, -end(now, C, K))).xzy);
    gold += vec3(5, 4.4, 3.4) * (smoothstep(.075, .05, bead) + smoothstep(.075, .05, other));
    light = mix(light, gold * fade, edge);
    hides = mix(hides, fade, edge);
  }
  return vec4(light, hides);
}
void main() {
  vec3 v = eyeRay(), o = eyePlace;
  vec3 light = backdrop(place());
  float a = v.x * v.x + v.z * v.z - v.y * v.y, b = o.x * v.x + o.z * v.z - o.y * v.y, c = o.x * o.x + o.z * o.z - o.y * o.y - 1.;
  float d = b * b - a * c;
  if (d > 0.) {
    float s = sqrt(d), q = -(b + (b < 0. ? -s : s)), t1 = q / a, t2 = c / q;
    float near = min(t1, t2), back = max(t1, t2);
    if (back > 0.) { vec4 p = pane(o + back * v, v, back); light = light * (1. - p.a) + p.rgb; }
    if (near > 0.) { vec4 p = pane(o + near * v, v, near); light = light * (1. - p.a) + p.rgb; }
  }
  colour = vec4(light, 1);
}
