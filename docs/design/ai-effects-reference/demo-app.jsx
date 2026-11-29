import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { VoiceBeam } from 'voice-glow'
import { DistortionWave } from 'distortion-waves'

// Draw Motion colours: primary violet #6B3FD8, lavender stroke #B9A4F5,
// and the object colours from the editor (magenta Shape, pumpkin Text).
const BEAM_COLORS = ['#B9A4F5', '#C93BD6', '#F07A28', '#6B3FD8', '#E85BB4', '#8B6CF0', '#F5A04A']
const WAVE_PALETTE = {
  colors: [[185, 164, 245], [107, 63, 216], [201, 59, 214], [240, 122, 40], [232, 91, 180], [139, 108, 240], [245, 160, 74]],
  ahead: [232, 91, 180],
  behind: [139, 108, 240],
}

const t0 = performance.now()
const _sweep = () => {
  const t = (performance.now() - t0) / 1000
  const phase = (t / 4.8) * Math.PI * 2
  return { gather: 1, offset: Math.sin(phase) * 0.85, stretch: Math.abs(Math.cos(phase)), heldLevel: 0.8, cornerFollow: 0.6 }
}

/* ---------- Diamond dot loader: a 7×7 grid turned 45°, a hot head riding an S ---------- */
function DiamondLoader({ size = 32 }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current, dpr = 2, pad = size * 0.5, N = 7, cell = size / N
    c.width = (size + pad * 2) * dpr; c.height = (size + pad * 2) * dpr
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr); ctx.translate(pad, pad)
    const cells = []
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (Math.abs(x - 3) + Math.abs(y - 3) <= 3) cells.push([x, y])
    const path = [[3,0],[2,1],[1,2],[2,3],[3,3],[4,3],[5,4],[4,5],[3,6],[2,5],[1,4],[2,3],[3,3],[4,3],[5,2],[4,1]]
    let raf
    const draw = (now) => {
      const t = now / 1000
      ctx.clearRect(-pad, -pad, size + pad * 2, size + pad * 2)
      const head = (t * 10) % path.length
      const lit = new Map()
      for (let k = 0; k < 7; k++) {
        const i = (Math.floor(head) - k + path.length * 4) % path.length
        const key = path[i].join(',')
        const b = 1 - k * 0.14
        if (!lit.has(key) || lit.get(key) < b) lit.set(key, b)
      }
      // soft violet haze behind the lit part
      const [hx, hy] = path[Math.floor(head) % path.length]
      const g = ctx.createRadialGradient(hx * cell + cell / 2, hy * cell + cell / 2, 0, hx * cell + cell / 2, hy * cell + cell / 2, size * 0.7)
      g.addColorStop(0, 'rgba(160,120,255,0.35)'); g.addColorStop(1, 'rgba(139,108,240,0)')
      ctx.fillStyle = g; ctx.fillRect(-pad, -pad, size + pad * 2, size + pad * 2)
      for (const [x, y] of cells) {
        const b = lit.get(`${x},${y}`) || 0
        const s = cell * 0.78, px = x * cell + (cell - s) / 2, py = y * cell + (cell - s) / 2
        if (b > 0.95) { ctx.shadowColor = '#E6DAFF'; ctx.shadowBlur = 16; ctx.fillStyle = '#FFFFFF' }
        else if (b > 0.7) { ctx.shadowColor = '#F07CFF'; ctx.shadowBlur = 14; ctx.fillStyle = '#FF9CF8' }
        else if (b > 0) { ctx.shadowColor = '#9B6BFF'; ctx.shadowBlur = 12; ctx.fillStyle = `rgba(176,140,255,${0.65 + 0.35 * b})` }
        else { ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(130,95,240,0.40)' }
        ctx.beginPath(); ctx.roundRect(px, py, s, s, s * 0.32); ctx.fill()
        if (b > 0) { ctx.shadowBlur = b > 0.95 ? 30 : 20; ctx.fill() } // second pass = bloom
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [size])
  const full = size * 2
  return <canvas ref={ref} style={{ width: full, height: full, margin: -size / 2, display: 'block' }} />
}

// The library's own dither look and its own "colorful" palette, untouched.
// No processing "gather" (that is what leans the beam forward); instead the
// level breathes like the demo voice on libraries.dev, so the beam stays
// centred and symmetric, and widens evenly on both sides as it rises.
const tv = performance.now()
const CREEP = 6.5 // seconds for one crossing
// Creeps left → right, eases to a stop at the edge, then creeps back right → left.
// gather stays 0, so the library never leans it forward.
const motion = () => {
  const t = (performance.now() - tv) / 1000
  return { gather: 0, offset: -Math.cos((Math.PI * t) / CREEP), stretch: 0, heldLevel: 0, cornerFollow: 0 }
}
const level = () => {
  const t = (performance.now() - tv) / 1000
  const v = 0.5 + 0.16 * Math.sin(t * 2.1) + 0.1 * Math.sin(t * 3.7 + 1.3) + 0.06 * Math.sin(t * 7.3 + 0.4)
  return Math.max(0.15, Math.min(1, v))
}
function PromptBox() {
  return (
    <VoiceBeam look="dither" theme="dark" level={level} motion={motion} className="beamhost" style={{ borderRadius: 24 }}>
      <div className="box">
        <div className="prompt">Make a bouncy reel for my new sneakers, 20% off this week</div>
        <div className="row">
          <div className="chip"><span className="tick" />Reel 9:16</div>
          <div className="chip status"><DiamondLoader size={20} /><span className="shimmer small">Drawing the path…</span></div>
          <div className="stop"><span /></div>
        </div>
      </div>
    </VoiceBeam>
  )
}

function Post({ v }) {
  return (
    <div className={`post v${v}`}>
      <div className="post-h">{v === 1 ? 'NEW DROP' : 'FRESH KICKS'}</div>
      <div className="post-s">20% off this week only</div>
      <div className="shoe" />
      <div className="tag">₦36,000</div>
      <div className="badge">Version {v}</div>
    </div>
  )
}

function ResultReveal() {
  const [rev, setRev] = useState(false)
  useEffect(() => { const id = setInterval(() => setRev((r) => !r), 4200); return () => clearInterval(id) }, [])
  return (
    <DistortionWave className="wavecard" revealed={rev} type="vertical" palette={WAVE_PALETTE} cornerRadius={22}
      revealedContent={<Post v={2} />}>
      <Post v={1} />
    </DistortionWave>
  )
}

function NewScene() {
  const [rev, setRev] = useState(false)
  useEffect(() => { const id = setInterval(() => setRev((r) => !r), 4600); return () => clearInterval(id) }, [])
  return (
    <DistortionWave className="scenecard" revealed={rev} type="center" palette={WAVE_PALETTE} cornerRadius={14}
      revealedContent={<div className="scene empty"><span>Scene 2</span><em>Draw a path to start</em></div>}>
      <div className="scene"><span>Scene 1</span><svg viewBox="0 0 400 200"><path d="M20 170 C 120 40, 200 200, 380 50" fill="none" stroke="#6B3FD8" strokeWidth="4" strokeLinecap="round"/></svg></div>
    </DistortionWave>
  )
}

function App() {
  return (
    <div className="stage">
      <section>
        <div className="label">1 · Prompt box while the AI works (voice-glow, dither look, its own colours)</div>
        <PromptBox />
      </section>
      <section>
        <div className="label">2 · Thinking pill (diamond dot loader)</div>
        <div className="pill"><DiamondLoader size={40} /><span className="shimmer">Drawing version 2</span></div>
      </section>
      <div className="two">
        <section>
          <div className="label">3 · A new version arrives (distortion wave)</div>
          <ResultReveal />
        </section>
        <section>
          <div className="label">4 · A new scene is created (distortion wave)</div>
          <NewScene />
        </section>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')).render(<App />)
