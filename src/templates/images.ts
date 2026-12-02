import logoBurst from './assets/logo-burst.svg'
import phone from './assets/phone.png'
import priceTag from './assets/price-tag.png'
import sneaker from './assets/sneaker.png'
import v2Arch from './assets/v2/arch.webp'
import v2BagBlack from './assets/v2/bag-black.webp'
import v2BagOlive from './assets/v2/bag-olive.webp'
import v2BagTan from './assets/v2/bag-tan.webp'
import v2BgDrop from './assets/v2/bg-drop.webp'
import v2BgOrbit from './assets/v2/bg-orbit.webp'
import v2Burger from './assets/v2/burger.webp'
import v2BurstEach from './assets/v2/burst-each.png'
import v2BurstHandmade from './assets/v2/burst-handmade.png'
import v2BurstNewdrop from './assets/v2/burst-newdrop.png'
import v2BurstOff from './assets/v2/burst-off.png'
import v2Checker from './assets/v2/checker.png'
import v2CreamJar from './assets/v2/cream-jar.webp'
import v2Glow from './assets/v2/glow.webp'
import v2LipOil from './assets/v2/lip-oil.webp'
import v2PatternPost from './assets/v2/pattern-post.webp'
import v2PatternReel from './assets/v2/pattern-reel.webp'
import v2PatternWide from './assets/v2/pattern-wide.webp'
import v2Pill from './assets/v2/pill.png'
import v2RingInner from './assets/v2/ring-inner.png'
import v2RingOuter from './assets/v2/ring-outer.png'
import v2Serum from './assets/v2/serum.webp'
import v2Shadow from './assets/v2/shadow.png'
import v2Sneaker from './assets/v2/sneaker.webp'
import v2Sparkle from './assets/v2/sparkle.png'
import v2Zigzag from './assets/v2/zigzag.png'

/**
 * The template pictures, exported from Figma 00 (R2.2): the sneaker (81:707), the price tag (81:712), the phone (81:718) and
 * the logo sun (78:707). They ship with the app; nothing is fetched from anywhere else. Sizes are the files' own pixels.
 */
const TEMPLATE_IMAGES_V1 = {
  sneaker: { id: 'template-sneaker', url: sneaker, width: 900, height: 415 },
  priceTag: { id: 'template-price-tag', url: priceTag, width: 433, height: 825 },
  phone: { id: 'template-phone', url: phone, width: 422, height: 900 },
  logoBurst: { id: 'template-logo-burst', url: logoBurst, width: 141.384, height: 141.384 },
} as const

/** The pictures of the four templates of 2 Dec (Figma 506:9269): products made in Figma, and the stickers, patterns and shapes. */
export const TEMPLATE_IMAGES_V2 = {
  arch: { id: 'tpl2-arch', url: v2Arch, width: 756, height: 928 },
  bagBlack: { id: 'tpl2-bag-black', url: v2BagBlack, width: 720, height: 717 },
  bagOlive: { id: 'tpl2-bag-olive', url: v2BagOlive, width: 718, height: 720 },
  bagTan: { id: 'tpl2-bag-tan', url: v2BagTan, width: 650, height: 720 },
  bgDrop: { id: 'tpl2-bg-drop', url: v2BgDrop, width: 270, height: 480 },
  bgOrbit: { id: 'tpl2-bg-orbit', url: v2BgOrbit, width: 270, height: 480 },
  burger: { id: 'tpl2-burger', url: v2Burger, width: 705, height: 720 },
  burstEach: { id: 'tpl2-burst-each', url: v2BurstEach, width: 271, height: 267 },
  burstHandmade: { id: 'tpl2-burst-handmade', url: v2BurstHandmade, width: 209, height: 207 },
  burstNewdrop: { id: 'tpl2-burst-newdrop', url: v2BurstNewdrop, width: 280, height: 278 },
  burstOff: { id: 'tpl2-burst-off', url: v2BurstOff, width: 261, height: 257 },
  checker: { id: 'tpl2-checker', url: v2Checker, width: 2160, height: 80 },
  creamJar: { id: 'tpl2-cream-jar', url: v2CreamJar, width: 720, height: 713 },
  glow: { id: 'tpl2-glow', url: v2Glow, width: 915, height: 915 },
  lipOil: { id: 'tpl2-lip-oil', url: v2LipOil, width: 720, height: 713 },
  // the faded "fresh kicks" words, exported from Figma per format (506:9330, 506:9373, 506:9421), already cut to the scene
  patternReel: { id: 'tpl2-pattern-reel', url: v2PatternReel, width: 1080, height: 1920 },
  patternPost: { id: 'tpl2-pattern-post', url: v2PatternPost, width: 1080, height: 1350 },
  patternWide: { id: 'tpl2-pattern-wide', url: v2PatternWide, width: 1920, height: 1080 },
  pill: { id: 'tpl2-pill', url: v2Pill, width: 286, height: 93 },
  ringInner: { id: 'tpl2-ring-inner', url: v2RingInner, width: 744, height: 744 },
  ringOuter: { id: 'tpl2-ring-outer', url: v2RingOuter, width: 864, height: 864 },
  serum: { id: 'tpl2-serum', url: v2Serum, width: 720, height: 704 },
  shadow: { id: 'tpl2-shadow', url: v2Shadow, width: 736, height: 200 },
  sneaker: { id: 'tpl2-sneaker', url: v2Sneaker, width: 720, height: 710 },
  sparkle: { id: 'tpl2-sparkle', url: v2Sparkle, width: 60, height: 60 },
  zigzag: { id: 'tpl2-zigzag', url: v2Zigzag, width: 1080, height: 874 },
} as const

/** Every template picture (the first set is kept for scenes saved with it). */
export const TEMPLATE_IMAGES = { ...TEMPLATE_IMAGES_V1, ...TEMPLATE_IMAGES_V2 } as const

/** The address of a template picture by its id, or undefined when it is not one. */
export function templateImageUrl(imageId: string): string | undefined {
  return Object.values(TEMPLATE_IMAGES).find((i) => i.id === imageId)?.url
}
