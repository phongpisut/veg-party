import { Fragment, createElement, useSyncExternalStore, type ReactNode } from 'react'
import { th } from './th'

// English text is the key and Thai lives in th.ts, so a missing translation is a type error.
export type Lang = 'en' | 'th'
export type Key = keyof typeof th
type Vars = Record<string, string | number>

const LANG_KEY = 'drp_lang'
const saved = localStorage.getItem(LANG_KEY)
let lang: Lang = saved === 'en' || saved === 'th' ? saved : navigator.language.startsWith('th') ? 'th' : 'en'
document.documentElement.lang = lang

const listeners = new Set<() => void>()
export const getLang = () => lang
export function setLang(next: Lang) {
  lang = next
  localStorage.setItem(LANG_KEY, next)
  document.documentElement.lang = next // index.css gives Thai taller lines
  listeners.forEach((fn) => fn())
}
/** App subscribes, and everything below it re-renders in the new language. */
export const useLang = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => lang,
  )

const lookup = (en: string) => (lang === 'th' && (th as Record<string, string>)[en]) || en

export const t = (en: Key, vars: Vars = {}) => lookup(en).replace(/\{(\w+)\}/g, (_, k) => String(vars[k]))
/** For text that may be someone's own words, like a prize name: translated only if we know it. */
export const tMaybe = lookup
/** Like t, but the gaps can hold elements: tx('Waiting for {name}', { name: <b>Ann</b> }). */
export const tx = (en: Key, vars: Record<string, ReactNode>): ReactNode =>
  lookup(en)
    .split(/(\{\w+\})/)
    .map((part, i) => createElement(Fragment, { key: i }, /^\{\w+\}$/.test(part) ? vars[part.slice(1, -1)] : part))
