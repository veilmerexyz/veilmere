import { useEffect, useRef } from 'react'

// Still water at night with one cold light on it. One full-screen triangle, all the work in the fragment shader.
const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'

const FRAG = `
precision highp float;
uniform vec2 res;
uniform float t;
uniform float mid;

const vec3 BG = vec3(0.067, 0.075, 0.090);
const vec3 LIGHT = vec3(0.70, 0.76, 0.80);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// Waves are wider across than deep, and drift towards the viewer.
float height(vec2 p) {
  float h = noise(p * vec2(0.55, 1.1) + vec2(t * 0.07, -t * 0.34));
  h += 0.5 * noise(p * vec2(1.3, 2.6) + vec2(-t * 0.16, -t * 0.52));
  h += 0.22 * noise(p * vec2(3.1, 5.6) + vec2(t * 0.24, -t * 0.83));
  return h;
}

void main() {
  vec2 uv = gl_FragCoord.xy / res;
  float horizon = 0.9;
  float lx = mid < 0.5 && res.x > res.y * 2.0 ? 0.24 : 0.5;
  float x = (uv.x - lx) * res.x / res.y * 0.42;
  float y = uv.y - horizon;
  vec3 col = BG + LIGHT * 0.11 * exp(-abs(y) * 16.0) * exp(-x * x * 5.0);

  if (y < 0.0) {
    vec3 d = normalize(vec3(x, y * 0.55, 1.0));
    float dist = 0.55 / max(-d.y, 0.004);
    vec2 p = d.xz * dist;
    float e = 0.06;
    float amp = 0.11 / (1.0 + dist * 0.09);
    float h = height(p);
    vec3 n = normalize(vec3((h - height(p + vec2(e, 0.0))) * amp / e, 1.0, (h - height(p + vec2(0.0, e))) * amp / e));
    vec3 r = reflect(d, n);
    r.y = abs(r.y);
    vec3 s = normalize(vec3(0.0, 0.1, 1.0));
    float side = r.x - s.x;
    float up = r.y - s.y;
    float glint = exp(-side * side * 190.0 - up * up * 55.0);
    float halo = exp(-side * side * 14.0 - up * up * 9.0);
    float fres = pow(1.0 - max(dot(-d, n), 0.0), 4.0);
    col = BG + LIGHT * (glint * 0.8 + halo * 0.1 + fres * 0.055);
    col = mix(col, BG + LIGHT * 0.07 * exp(-x * x * 5.0), smoothstep(12.0, 60.0, dist));
  }
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`

export default function HeroWater({ className = '', centered = false }: { className?: string; centered?: boolean }) {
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
    gl.uniform1f(gl.getUniformLocation(prog, 'mid'), centered ? 1 : 0)

    const still = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let last = 0
    let seen = true
    const draw = (now: number) => {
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
      const scale = Math.min(devicePixelRatio, 1.5)
      canvas.width = Math.round(canvas.clientWidth * scale)
      canvas.height = Math.round(canvas.clientHeight * scale)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
      draw(still.matches ? 8000 : performance.now())
    }
    const resized = new ResizeObserver(size)
    resized.observe(canvas)
    const visible = new IntersectionObserver(([e]) => { seen = e!.isIntersecting; run() })
    visible.observe(canvas)
    still.addEventListener('change', run)
    return () => {
      cancelAnimationFrame(frame)
      resized.disconnect()
      visible.disconnect()
      still.removeEventListener('change', run)
    }
  }, [centered])
  return <canvas ref={ref} className={`hm-water ${className}`} aria-hidden="true" />
}
