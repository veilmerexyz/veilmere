import { useEffect, useRef } from 'react'

// The lake photo set in motion: ripples travel across it, light glints on the crests, mist drifts over the far shore.
const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'

const FRAG = `
precision highp float;
uniform sampler2D lake;
uniform vec2 res;
uniform vec2 img;
uniform float t;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x / res.x, 1.0 - gl_FragCoord.y / res.y);
  // cover, centred across and 30% down, as the still picture was
  float k = max(res.x / img.x, res.y / img.y);
  vec2 size = img * k / res;
  vec2 st = (uv - vec2(0.5, 0.3) * (1.0 - size)) / size;

  float near = smoothstep(0.14, 0.75, uv.y);
  float water = smoothstep(0.1, 0.3, uv.y);
  float depth = 1.0 / (uv.y + 0.08);
  float x = (uv.x - 0.5) * res.x / res.y;
  vec2 p = vec2(x * depth * 2.2, depth * 7.0);
  float a = noise(p * vec2(1.0, 1.6) + vec2(t * 0.12, t * 0.9));
  float b = noise(p * vec2(2.3, 3.1) + vec2(-t * 0.3, t * 1.5));
  float wave = sin(depth * 26.0 + t * 2.2 + a * 6.0);

  vec2 push = vec2((a - 0.5) * 0.016 + wave * 0.002, wave * 0.006 + (b - 0.5) * 0.014) * water * (0.35 + near);
  vec3 col = texture2D(lake, st + push).rgb;

  float crest = smoothstep(0.62, 0.95, a * 0.55 + b * 0.55);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col += vec3(0.55, 0.68, 0.75) * crest * water * (0.05 + lum * 0.45);
  col *= 1.0 + wave * 0.055 * water;

  float mist = noise(vec2(x * 1.6 - t * 0.09, uv.y * 7.0)) * noise(vec2(x * 3.4 + t * 0.05, uv.y * 11.0));
  col += vec3(0.5, 0.57, 0.62) * mist * 0.32 * smoothstep(0.0, 0.2, uv.y) * (1.0 - smoothstep(0.22, 0.48, uv.y));
  gl_FragColor = vec4(col, 1.0);
}`

export default function LakeWater() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const gl = canvas?.getContext('webgl', { antialias: false, powerPreference: 'low-power' })
    if (!canvas || !gl) return
    const prog = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      gl.attachShader(prog, sh)
    }
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const uRes = gl.getUniformLocation(prog, 'res')
    const uT = gl.getUniformLocation(prog, 't')

    const still = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let last = 0
    let seen = true
    let ready = false
    const draw = (now: number) => {
      if (!ready) return
      gl.uniform1f(uT, now / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      // Thirty frames a second is plenty for slow water.
      if (now - last < 32) return
      last = now
      draw(now)
    }
    const run = () => {
      cancelAnimationFrame(frame)
      if (still.matches) draw(8000)
      else if (seen) frame = requestAnimationFrame(loop)
    }
    const size = () => {
      canvas.width = Math.max(1, canvas.clientWidth)
      canvas.height = Math.max(1, canvas.clientHeight)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
      draw(still.matches ? 8000 : performance.now())
    }
    const photo = new Image()
    photo.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo)
      gl.uniform2f(gl.getUniformLocation(prog, 'img'), photo.width, photo.height)
      ready = true
      size()
    }
    photo.src = '/art/diagram.webp'
    const resized = new ResizeObserver(size)
    resized.observe(canvas)
    const visible = new IntersectionObserver(([e]) => { seen = e!.isIntersecting; run() })
    visible.observe(canvas)
    still.addEventListener('change', run)
    return () => {
      photo.onload = null
      cancelAnimationFrame(frame)
      resized.disconnect()
      visible.disconnect()
      still.removeEventListener('change', run)
    }
  }, [])
  return <canvas ref={ref} className="lake" aria-hidden="true" />
}
