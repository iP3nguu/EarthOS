import { useContext } from 'react'
import { LanguageContext } from './languageContext.js'

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage deve essere usato dentro LanguageProvider')
  return ctx
}
