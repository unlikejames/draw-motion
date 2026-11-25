import logoBurst from './assets/logo-burst.svg'
import phone from './assets/phone.png'
import priceTag from './assets/price-tag.png'
import sneaker from './assets/sneaker.png'

/**
 * The template pictures, exported from Figma 00 (R2.2): the sneaker (81:707), the price tag (81:712), the phone (81:718) and
 * the logo sun (78:707). They ship with the app; nothing is fetched from anywhere else. Sizes are the files' own pixels.
 */
export const TEMPLATE_IMAGES = {
  sneaker: { id: 'template-sneaker', url: sneaker, width: 900, height: 415 },
  priceTag: { id: 'template-price-tag', url: priceTag, width: 433, height: 825 },
  phone: { id: 'template-phone', url: phone, width: 422, height: 900 },
  logoBurst: { id: 'template-logo-burst', url: logoBurst, width: 141.384, height: 141.384 },
} as const

/** The address of a template picture by its id, or undefined when it is not one. */
export function templateImageUrl(imageId: string): string | undefined {
  return Object.values(TEMPLATE_IMAGES).find((i) => i.id === imageId)?.url
}
