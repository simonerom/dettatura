import { useEffect, useRef } from 'react'

const BARS = 14

export default function Waveform({ active }) {
  const barsRef = useRef([])

  useEffect(() => {
    if (!active) {
      barsRef.current.forEach(b => b && (b.style.height = '3px'))
      return
    }
    let raf
    const animate = () => {
      barsRef.current.forEach((b, i) => {
        if (!b) return
        const h = active
          ? 3 + Math.abs(Math.sin(Date.now() / 180 + i * 0.6)) * 18
          : 3
        b.style.height = `${h}px`
      })
      raf = requestAnimationFrame(animate)
    }
    raf = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(raf)
  }, [active])

  return (
    <div className={`waveform ${active ? 'waveform--active' : ''}`}>
      {Array.from({ length: BARS }).map((_, i) => (
        <span key={i} className="waveform-bar" ref={el => barsRef.current[i] = el} />
      ))}
    </div>
  )
}
