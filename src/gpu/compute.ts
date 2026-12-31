/**
 * Runs a kernel on the graphics card for many inputs at once, and reads back what it answers: how
 * tests, and visitors who ask "why believe this?", compare the card with the 64-bit source.
 *
 * `answer` is GLSL for the value of a vec4; the input of each item is `x(0)`, `x(1)`, … (vec4).
 */
export function onCard(
  gl: WebGL2RenderingContext,
  kernels: string,
  answer: string,
  input: ArrayLike<number>,
  perItem = 1,
  uniforms: Record<string, Float32List> = {},
): Float32Array {
  const items = input.length / 4 / perItem;
  const width = Math.min(items, Math.floor(1024 / perItem));
  const height = Math.ceil(items / width);
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');

  const program = gl.createProgram();
  const compile = (type: GLenum, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(`${gl.getShaderInfoLog(shader)}\n${source}`);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  };
  compile(
    gl.VERTEX_SHADER,
    `#version 300 es
    void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`,
  );
  compile(
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision highp float; precision highp int;
    uniform highp sampler2D inputs;
    out vec4 answer_;
    vec4 x(int k) { return texelFetch(inputs, ivec2(int(gl_FragCoord.x) * ${perItem} + k, gl_FragCoord.y), 0); }
    ${kernels}
    void main() { answer_ = ${answer}; }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'link');

  const texture = (w: number, data: Float32Array | null) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, height, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  };
  const target = texture(width, null);
  const padded = new Float32Array(width * perItem * height * 4);
  padded.set(input);
  const source = texture(width * perItem, padded);
  const frame = gl.createFramebuffer();
  const array = gl.createVertexArray();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
  gl.bindVertexArray(array);
  gl.viewport(0, 0, width, height);
  for (const state of [gl.BLEND, gl.DEPTH_TEST, gl.SCISSOR_TEST, gl.CULL_FACE]) gl.disable(state);
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, 'inputs'), 0);
  for (const [name, value] of Object.entries(uniforms))
    gl.uniform4fv(gl.getUniformLocation(program, name), value);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const out = new Float32Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, out);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindVertexArray(null);
  gl.deleteFramebuffer(frame);
  gl.deleteVertexArray(array);
  gl.deleteTexture(source);
  gl.deleteTexture(target);
  gl.deleteProgram(program);
  return out.subarray(0, items * 4);
}
