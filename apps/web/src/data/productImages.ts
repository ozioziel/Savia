import { create } from 'zustand'

/*
  Imágenes de producto generadas con los modelos 3D propios de Savia (no son fotos de tiendas).
  Se renderizan una vez por sesión en un estudio fuera de pantalla y se guardan como data URL.
  En la interfaz se rotulan "Ilustración" para no confundirlas con la foto real del vendedor.
*/

export type ProductKey = 'molino' | 'cafetera' | 'estantes' | 'mesas' | 'utensilios' | 'bolsa' | 'horno' | 'torno'
export const PRODUCT_KEYS: ProductKey[] = ['molino', 'cafetera', 'bolsa', 'estantes', 'mesas', 'utensilios', 'horno', 'torno']

const CACHE = 'savia-product-images-v1'

interface State {
  images: Partial<Record<ProductKey, string>>
  set: (k: ProductKey, url: string) => void
}

const initial = (() => {
  try { return JSON.parse(sessionStorage.getItem(CACHE) ?? '{}') as Partial<Record<ProductKey, string>> } catch { return {} }
})()

export const useProductImages = create<State>((set) => ({
  images: initial,
  set: (k, url) => set((s) => {
    const images = { ...s.images, [k]: url }
    try { sessionStorage.setItem(CACHE, JSON.stringify(images)) } catch { /* sin espacio: queda en memoria */ }
    return { images }
  }),
}))

/** Qué ilustración corresponde a cada ítem del plan o a cada oferta. */
export function productKeyFor(text: string): ProductKey {
  const t = text.toLowerCase()
  if (/molino|grinder/.test(t)) return 'molino'
  if (/cafetera|espresso/.test(t)) return 'cafetera'
  if (/grano|bean|caf[eé] de altura/.test(t)) return 'bolsa'
  if (/estante|shel/.test(t)) return 'estantes'
  // Con límites de palabra: «compostables» no es una mesa.
  if (/\b(mesas?|bancos?|tables?|bench(es)?|mobiliario|furniture)\b/.test(t)) return 'mesas'
  if (/horno|oven|kiln/.test(t)) return 'horno'
  if (/torno|wheel/.test(t)) return 'torno'
  return 'utensilios'
}
