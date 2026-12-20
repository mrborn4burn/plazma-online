import drawing from './supply.svg?raw'

const svgUrl = (markup: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup)
export const illustration = svgUrl(drawing)
export const duration = 3000
export const assembledAt = duration - 200

// Each row in the texture holds one reusable part, in the SVG's local coordinates.
// The SVG's top-level <use> elements define the stacking order and landing points.
const parts = {
  guides: { bounds: [0, -32, 360, 274], start: -1, length: 1, delay: 0, offset: [0, 0] },
  pallet: { bounds: [0, 70, 360, 172], start: 0, length: 400, delay: 0, offset: [36, -15] },
  // The exposed end reaches x=121 in the SVG. Leave room for its stroke on both sides.
  slat: { bounds: [-4, -10, 129, 68], start: 160, length: 320, delay: 56, offset: [-28, -18] },
  pipe: { bounds: [-20, -88, 200, 112], start: 710, length: 600, delay: 210, offset: [0, 0] },
  strap: {
    bounds: [50, 64, 104, 128],
    start: assembledAt - 600,
    length: 440,
    delay: 160,
    offset: [0, 0],
  },
}

// Slide in from opposite ends of the stack so each pipe mouth stays visible.
// Each row follows the same -22° axis as the pipe in the original SVG.
const approach = [-40, 16, 40, -40, 26, -40]
const slope = Math.tan((-22 * Math.PI) / 180)

async function prepareScene() {
  const svg = new DOMParser().parseFromString(drawing, 'image/svg+xml').documentElement
  const vertices: number[] = []
  const rows: string[] = []
  let height = 0
  for (const [name, part] of Object.entries(parts)) {
    const [left, top, width, h] = part.bounds
    rows.push(`<use xlink:href="#${name}" x="${-left}" y="${height - top}"/>`)
    const copies = svg.querySelectorAll(`svg > use[*|href="#${name}"]`)
    if (!copies.length) throw new Error(`Missing illustration part: ${name}`)
    copies.forEach((copy, index) => {
      const x = Number(copy.getAttribute('x'))
      const y = Number(copy.getAttribute('y'))
      const start = part.start + index * part.delay
      const lift = name === 'pipe' ? (y - 75) * 0.45 + 27 : 0
      const dx = approach[index] ?? 0
      const offset = name === 'pipe' ? [dx, dx * slope] : part.offset
      // Two triangles per part. All positions and timing are uploaded only once.
      for (const [u, v] of [
        [0, 0],
        [width, 0],
        [0, h],
        [0, h],
        [width, 0],
        [width, h],
      ]) {
        vertices.push(
          x + left + u,
          y + top + v,
          u,
          height + v,
          start,
          part.length,
          ...offset,
          lift,
          name === 'strap' ? 1 : 0,
          left + u,
          top + v,
        )
      }
    })
    height += h
  }
  const texture = new Image()
  texture.src =
    svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
    width="720" height="${height * 2}" viewBox="0 0 360 ${height}" fill="none">
    ${svg.querySelector('defs')!.outerHTML}${rows.join('')}</svg>`)
  await texture.decode()
  return { texture, vertices: new Float32Array(vertices) }
}

const vertex = `
  attribute vec4 positionUV;
  attribute vec4 timingOffset;
  attribute vec4 part;
  uniform float elapsed;
  uniform vec2 sheet;
  varying vec2 uv;
  varying vec2 belt;
  varying float progress;
  varying float wrap;
  void main() {
    float t = clamp((elapsed - timingOffset.x) / timingOffset.y, 0., 1.);
    vec2 position = positionUV.xy + timingOffset.zw * (1. - t) * (1. - t);

    // Pipes travel along their axis, fall into the stack and settle after contact.
    float fall = min(t / .8, 1.);
    float bounce = max((t - .8) / .2, 0.);
    position.y -= part.x * (1. - fall * fall + .12 * bounce * (1. - bounce));

    gl_Position = vec4(position.x / 180. - 1., 1. - (position.y + 32.) / 137., 0., 1.);
    uv = positionUV.zw / sheet;
    belt = part.zw - vec2(95., 135.);
    progress = t;
    wrap = part.y;
  }
`

const fragment = `
  precision mediump float;
  varying vec2 uv;
  varying vec2 belt;
  varying float progress;
  varying float wrap;
  uniform sampler2D atlas;
  void main() {
    float opacity = smoothstep(0., .35, progress);
    if (wrap > .5) {
      // Follow the strap from behind the top pipe down to the front of the pallet.
      float angle = atan(belt.y, belt.x);
      float edge = mix(-3.1, .94, progress);
      opacity = 1. - smoothstep(edge - .04, edge, angle);
    }
    gl_FragColor = texture2D(atlas, uv) * opacity;
  }
`

export async function createAssembly(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const { texture, vertices } = await prepareScene()
  signal.throwIfAborted()
  const gl = canvas.getContext('webgl', {
    depth: false,
    antialias: false,
    powerPreference: 'low-power',
  })
  if (!gl) return
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  const atlas = gl.createTexture()
  signal.addEventListener('abort', () => {
    gl.deleteBuffer(buffer)
    gl.deleteTexture(atlas)
    gl.useProgram(null)
    gl.deleteProgram(program)
  })
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
  const stride = 12
  for (const [i, name] of ['positionUV', 'timingOffset', 'part'].entries()) {
    const location = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, 4, gl.FLOAT, false, stride * 4, i * 16)
  }
  gl.bindTexture(gl.TEXTURE_2D, atlas)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texture)
  gl.uniform2f(gl.getUniformLocation(program, 'sheet'), texture.width / 2, texture.height / 2)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const elapsed = gl.getUniformLocation(program, 'elapsed')
  if (gl.getError() !== gl.NO_ERROR) return
  return (time: number) => {
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform1f(elapsed, time)
    gl.drawArrays(gl.TRIANGLES, 0, vertices.length / stride)
  }
}
