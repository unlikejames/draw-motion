import ghost from './assets/graveyard/ghost.svg'
import witch from './assets/graveyard/witch.svg'

/** Where each ghost flies: its height on the page, size, how faint, how long one crossing takes, when it starts, which way. */
const GHOSTS: readonly { top: string; size: number; opacity: number; seconds: number; delay: number; left?: boolean }[] = [
  { top: '9%', size: 54, opacity: 0.22, seconds: 34, delay: -4 },
  { top: '22%', size: 38, opacity: 0.16, seconds: 46, delay: -27, left: true },
  { top: '58%', size: 30, opacity: 0.13, seconds: 52, delay: -12 },
  { top: '74%', size: 44, opacity: 0.17, seconds: 40, delay: -33, left: true },
]

/**
 * The start page's haunting (James, 2 Dec): faint ghost silhouettes drifting across the sky, and a witch in a pointed hat
 * floating along the bottom from the left tomb to the right one; she turns, floats back, turns again and goes again.
 * Decoration only: never in the way of a click, and still with reduced motion.
 */
export function Haunting() {
  return (
    <div className="dm-haunt" aria-hidden="true">
      {GHOSTS.map((g, i) => (
        <span
          key={i}
          className={g.left ? 'dm-haunt__ghost dm-haunt__ghost--left' : 'dm-haunt__ghost'}
          style={{ top: g.top, width: g.size, height: g.size, opacity: g.opacity, animationDuration: `${g.seconds}s, ${3 + i * 0.6}s`, animationDelay: `${g.delay}s, ${-i}s` }}
        >
          <img src={ghost} alt="" width={g.size} height={g.size} draggable={false} />
        </span>
      ))}
      <span className="dm-haunt__witch">
        <span className="dm-haunt__turn">
          <span className="dm-haunt__float">
            <img src={witch} alt="" width={64} height={80} draggable={false} />
          </span>
        </span>
      </span>
    </div>
  )
}
