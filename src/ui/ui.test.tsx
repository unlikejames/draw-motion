import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import css from './ui.css?raw'
import { Button, Select, Slider, Toggle, Tooltip } from './index'

const noop = () => undefined

describe('Button', () => {
  it('renders a real button with its text and variant', () => {
    const html = renderToStaticMarkup(<Button variant="primary">Export MP4</Button>)
    expect(html).toContain('<button type="button"')
    expect(html).toContain('dm-button--primary')
    expect(html).toContain('Export MP4')
  })

  it('can be disabled', () => {
    expect(renderToStaticMarkup(<Button disabled>Wait</Button>)).toContain('disabled=""')
  })
})

describe('Slider', () => {
  it('has a label tied to the range input, and shows the value', () => {
    const html = renderToStaticMarkup(<Slider label="Speed" value={40} min={0} max={100} onChange={noop} format={(v) => `${v}%`} />)
    expect(html).toMatch(/<label for="([^"]+)">Speed<\/label>/)
    const id = /<label for="([^"]+)"/.exec(html)?.[1]
    expect(html).toContain(`id="${id}"`)
    expect(html).toContain('type="range"')
    expect(html).toContain('>40%<')
  })
})

describe('Toggle', () => {
  it('is a switch that says whether it is on', () => {
    const on = renderToStaticMarkup(<Toggle label="Loop" checked onChange={noop} />)
    const off = renderToStaticMarkup(<Toggle label="Loop" checked={false} onChange={noop} />)
    expect(on).toContain('role="switch"')
    expect(on).toContain('aria-checked="true"')
    expect(off).toContain('aria-checked="false"')
    expect(on).toContain('Loop')
  })
})

describe('Select', () => {
  it('has a label and lists the options with the current one chosen', () => {
    const html = renderToStaticMarkup(
      <Select
        label="Feel"
        value="bounce"
        options={[
          { value: 'glide', label: 'Glide' },
          { value: 'bounce', label: 'Bounce' },
        ]}
        onChange={noop}
      />,
    )
    expect(html).toMatch(/<label for="[^"]+">Feel<\/label>/)
    expect(html).toContain('>Glide<')
    expect(html).toMatch(/<option value="bounce" selected="">Bounce<\/option>/)
  })

  it('works with numbers as values', () => {
    const html = renderToStaticMarkup(<Select label="Frame rate" value={60} options={[{ value: 30, label: '30' }, { value: 60, label: '60' }]} onChange={noop} />)
    expect(html).toMatch(/<option value="60" selected="">60<\/option>/)
  })
})

describe('shared styles', () => {
  it('give every control a 44px minimum size', () => {
    for (const name of ['.dm-button', '.dm-select', '.dm-toggle', '.dm-slider__input']) expect(css).toContain(name)
    expect(css).toMatch(/min-height:\s*calc\(44px \/ var\(--dm-ui-scale, 1\)\)/)
    expect(css).toMatch(/min-width:\s*calc\(44px \/ var\(--dm-ui-scale, 1\)\)/)
  })

  it('give every control a visible focus ring', () => {
    for (const name of ['.dm-button', '.dm-select', '.dm-toggle', '.dm-slider__input']) {
      expect(css).toContain(`${name}:focus-visible`)
    }
    expect(css).toMatch(/outline:\s*3px solid/)
  })

  it('use the design colours and corners', () => {
    expect(css).toContain('#6366f1') // accent
    expect(css).toContain('#404040') // controls
    expect(css).toContain('border-radius: 12px')
    expect(css).toContain('Inter')
  })
})

describe('Tooltip (Figma 338:8100)', () => {
  it('a tooltip with the text and the shortcut as its own dimmer part, and no ghost', () => {
    const html = renderToStaticMarkup(<Tooltip id="t" text="Undo" keys="⌘Z" className="here" />)
    expect(html).toMatch(/^<span class="dm-tip here" role="tooltip" id="t">/)
    expect(html).not.toContain('ghost')
    expect(html).not.toContain('<img')
    expect(html).toContain('<span class="dm-tip__text">Undo</span> <kbd class="dm-tip__keys">⌘Z</kbd>')
    expect(renderToStaticMarkup(<Tooltip id="h" text="Back to start screen" />)).not.toContain('dm-tip__keys')
  })

  it('black at 90%, 8 px corners, Medium 12, padding 6 10; shortcut white at 50%', () => {
    const rule = (sel: string) => new RegExp(`\\${sel}\\s*{([^}]*)}`).exec(css)?.[1] ?? ''
    expect(rule('.dm-tip')).toMatch(/gap:\s*6px[\s\S]*padding:\s*6px 10px;[\s\S]*border-radius:\s*8px[\s\S]*background:\s*rgb\(0 0 0 \/ 90%\)[\s\S]*font:\s*500 12px/)
    expect(rule('.dm-tip__keys')).toMatch(/rgb\(255 255 255 \/ 50%\)/)
    expect(css).not.toMatch(/dm-tip__ghost/)
  })
})
