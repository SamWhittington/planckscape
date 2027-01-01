/* Dark lacquer, in which the wave glows: gold with positive frequency, blue with negative. */
#include "../../look/surface.glsl"
uniform vec3 cameraPosition;
uniform highp sampler2D film, paths;
uniform vec3 size;
uniform float now, horizon, shown;
in vec2 at;
in vec3 place_;
out vec4 colour;

/* A line at the distance d from here, so many pixels wide. */
float line(float d, float wide) {
  float w = length(vec2(dFdx(d), dFdy(d)));
  return smoothstep(wide + 1., wide, abs(d) / max(w, 1e-7));
}
float height(vec2 p) { float h = texture(film, p).r; return size.z * h / sqrt(1. + .09 * h * h); }

void main() {
  vec3 f = texture(film, at).rgb;
  vec2 e = vec2(.7 / float(textureSize(film, 0).x), .7 / float(textureSize(film, 0).y));
  float dx = (height(at + vec2(e.x, 0)) - height(at - vec2(e.x, 0))) / (4. * e.x * size.x);
  float dt = (height(at + vec2(0, e.y)) - height(at - vec2(0, e.y))) / (4. * e.y * size.y);
  vec3 n = normalize(vec3(-dx, dt, 1)), v = normalize(cameraPosition - place_);
  n = normalize(n + v * max(0., .03 - dot(n, v)));
  float inside = smoothstep(horizon + .002, horizon - .002, at.x);
  /* What is still to come is there already, but dark. */
  float come = smoothstep(now + .0015, now - .0015, at.y);
  float lit = mix(.16, 1., come);
  /* The light of the wave, a little brighter on its crests. */
  float crest = .8 + .2 * clamp(f.r / (1.4 * sqrt(f.g + f.b) + .25), -1., 1.);
  vec2 both = pow(max(f.gb, 0.) * vec2(1., 2.), vec2(.8)) * crest;
  vec3 glow = .30 * (vec3(1., .50, .09) * both.x + vec3(.035, .20, 1.) * both.y);
  vec3 base = mix(vec3(.010, .016, .034), vec3(.020, .007, .010), inside);
  /* A flat sheet would mirror a whole lamp: of the room only a little is let in. */
  Surface lacquer = Surface(base, 0., .36, 0., glow * lit);
  vec3 c = shade(lacquer, n, v, vec3(1.3), .2);
  c += vec3(.9, .16, .11) * .75 * line(at.x - horizon, 1.);
  if (shown > 0.) {
    vec2 p = texture(paths, vec2(at.y, .5)).xy;
    c = mix(c, vec3(.92, .90, .84), .85 * line(at.x - p.x, 1.1));
    float dash = smoothstep(.35, .5, abs(fract(44. * at.y) - .5) * 2.);
    c = mix(c, vec3(.55, .74, 1.), .8 * dash * line(at.x - p.y, .9));
  }
  c = mix(c, vec3(1., .93, .78), .9 * line(at.y - now, 1.2));
  /* It fades towards its edges. */
  vec2 rim = smoothstep(vec2(0), vec2(.025, .03), min(at, 1. - at));
  colour = vec4(mix(backdrop(vec2(0, .4)), c, rim.x * rim.y), 1);
}
