/* Noise of one step of the screen's scale: it hides the steps in dark gradients. */
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float grain() { return (hash(gl_FragCoord.xy) - hash(gl_FragCoord.xy + 71.7)) / 255.0; }
