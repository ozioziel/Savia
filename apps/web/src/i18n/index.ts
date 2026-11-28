import i18n from 'i18next'
import { initReactI18next, useTranslation } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import es from './es'
import en from './en'
import type { L } from '../data/types'

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { es: { translation: es }, en: { translation: en } },
    fallbackLng: 'es',
    supportedLngs: ['es', 'en'],
    interpolation: { escapeValue: false },
    returnObjects: true,
    detection: { order: ['localStorage', 'navigator'], caches: ['localStorage'], lookupLocalStorage: 'savia-lang' },
  })

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng.startsWith('en') ? 'en' : 'es'
})
document.documentElement.lang = i18n.language?.startsWith('en') ? 'en' : 'es'

export default i18n

/** Elige el texto de contenido (generado en ambos idiomas) según el idioma activo. */
export function useL() {
  const { i18n: inst } = useTranslation()
  const en = inst.language?.startsWith('en')
  return (x: L) => (en ? x.en : x.es)
}
