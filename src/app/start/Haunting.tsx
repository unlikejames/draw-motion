import witch from './assets/graveyard/witch.svg'

/** Where each ghost flies: its height on the page, size, how faint, how long one crossing takes, when it starts, which way. */
const GHOSTS: readonly { top: string; size: number; opacity: number; seconds: number; delay: number; left?: boolean }[] = [
  { top: '9%', size: 54, opacity: 0.5, seconds: 34, delay: -4 },
  { top: '22%', size: 38, opacity: 0.38, seconds: 46, delay: -27, left: true },
  { top: '58%', size: 30, opacity: 0.3, seconds: 52, delay: -12 },
  { top: '74%', size: 44, opacity: 0.42, seconds: 40, delay: -33, left: true },
]

/**
 * The start page's haunting (James, 2 Dec): faint ghost silhouettes drifting across the sky, and a witch in a pointed hat
 * floating along the bottom from the left tomb to the right one; she turns, floats back, turns again and goes again.
 * Decoration only: never in the way of a click, and still with reduced motion. `witch`: the witch too (the start page);
 * the editor has the ghosts alone (James, 3 Dec).
 */
export function Haunting({ witch: withWitch = true }: { witch?: boolean } = {}) {
  return (
    <div className="dm-haunt" aria-hidden="true">
      {GHOSTS.map((g, i) => (
        <span
          key={i}
          className={g.left ? 'dm-haunt__ghost dm-haunt__ghost--left' : 'dm-haunt__ghost'}
          style={{ top: g.top, width: g.size, height: g.size, opacity: g.opacity, animationDuration: `${g.seconds}s, ${3 + i * 0.6}s`, animationDelay: `${g.delay}s, ${-i}s` }}
        >
          <Ghost blinkDelay={-i * 1.3} />
        </span>
      ))}
      {withWitch ? (
        <span className="dm-haunt__witch">
          <span className="dm-haunt__turn">
            <span className="dm-haunt__lean">
              <span className="dm-haunt__float">
                <span className="dm-haunt__rock">
                  <img src={witch} alt="" width={96} height={74} draggable={false} />
                </span>
              </span>
            </span>
          </span>
        </span>
      ) : null}
    </div>
  )
}

/** James's ghost (2 Dec): a dark sheet with two white eyes. The body sways from the head as it bobs, the tail lagging
 *  behind like Rive's follow-through, and the eyes blink now and then. */
function Ghost({ blinkDelay }: { blinkDelay: number }) {
  return (
    <svg className="dm-haunt__sheet" viewBox="28 8 138 172" width="100%" height="100%">
      <g className="dm-haunt__body">
        <path d="M126 13 L109 14 L103 17 L94 26 L83 46 L83 48 L71 73 L65 82 L55 92 L39 102 L34 107 L32 111 L32 122 L34 128 L41 134 L57 138 L61 142 L63 149 L68 156 L73 158 L84 158 L93 155 L97 156 L100 159 L105 170 L109 174 L113 175 L119 174 L128 169 L134 163 L141 153 L147 141 L154 122 L158 106 L160 87 L161 86 L161 52 L157 38 L152 29 L144 21 L136 16Z" fill="#141312" />
        <g className="dm-haunt__eyes" style={{ animationDelay: `${blinkDelay}s` }}>
          <ellipse cx="137.7" cy="55.5" rx="8.3" ry="11.6" transform="rotate(-18.8 137.7 55.5)" fill="#F4F1EC" />
          <ellipse cx="108.6" cy="48.1" rx="8.8" ry="11.4" transform="rotate(49.5 108.6 48.1)" fill="#F4F1EC" />
        </g>
      </g>
    </svg>
  )
}
