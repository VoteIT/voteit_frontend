import { localeChangedEvent } from '@/utils/events'
import { setDefaultHeader } from '@/utils/restApi'
import { useStorage } from '@vueuse/core'
import { computed, nextTick, watch } from 'vue'
import { createI18n, I18n } from 'vue-i18n'

import en from '../locales/en.json'

const defaultLanguage = 'en'

const locales = import.meta.glob('@/locales/*.json', {
  query: '?raw',
  import: 'default'
})
export const languages = Object.keys(locales).map(
  (path) => path.split('/').at(-1)!.split('.').at(0)!
)
type Locale = (typeof languages)[number]

function isLocale(value: string): value is Locale {
  return languages.includes(value)
}

function resolveLocale(): Locale {
  for (let language of navigator.languages) {
    // We only work with short locale names now, i.e. ['en', 'sv', ...]
    language = language.split('-')[0]
    if (isLocale(language)) return language
  }
  return defaultLanguage
}

const browserLocale = resolveLocale()

const selectedLocale = useStorage<Locale | ''>('selectedLocale', '')
export const currentLocale = computed<Locale>({
  get() {
    return selectedLocale.value || browserLocale
  },
  set(locale: string) {
    if (!isLocale(locale)) throw new Error(`"${locale}" is not a valid locale`)
    selectedLocale.value = locale
  }
})

watch(
  currentLocale,
  (locale) => {
    document.querySelector('html')!.lang = locale
  },
  { immediate: true }
)

export const i18n = createI18n<[typeof en], 'en'>({
  legacy: false,
  locale: currentLocale.value,
  fallbackLocale: 'en',
  messages: {
    en
  }
}) as I18n

/**
 * Translate outside a component, where `useI18n()` is out of reach - route
 * requirements and other module-level code. `i18n.global` is a Composer here
 * (legacy mode is off), which the shared `I18n` type doesn't narrow to.
 *
 * Named `t` because that is what the vue-i18n ESLint rules look for: they find
 * keys by matching the call, not the import, and anything else leaves every key
 * used out here unchecked and reported as unused. Import it as it is.
 */
export function t(key: string): string {
  // eslint-disable-next-line @intlify/vue-i18n/no-dynamic-keys
  return (i18n.global as unknown as { t: (key: string) => string }).t(key)
}

async function loadLocaleMessages(i18n: I18n, locale: string) {
  const loader = locales[`/src/locales/${locale}.json`] as () => Promise<string>
  if (!loader) throw new Error(`Locale ${locale} not found!`)
  const raw = await loader()
  i18n.global.setLocaleMessage(locale, JSON.parse(raw))
  await nextTick()
}

/**
 * Set request header if locale is selected (not empty string)
 */
function setRequestLocale() {
  const locale = selectedLocale.value
  if (!locale) return
  setDefaultHeader('Accept-Language', locale)
}

async function applyLocale(locale: string) {
  // Load messages if not available
  if (!i18n.global.availableLocales.includes(locale))
    await loadLocaleMessages(i18n, locale)
  // This should be a ref, not a string, but check anyway
  if (typeof i18n.global.locale === 'string') i18n.global.locale = locale
  else i18n.global.locale.value = locale
  // Update DOM
  document.querySelector('html')?.setAttribute('lang', locale)
  // For mentions of removed users, see App.vue. JSON quotes it as a CSS string.
  document.documentElement.style.setProperty(
    '--removed-user-label',
    JSON.stringify(t('removedUser'))
  )
}

setRequestLocale()
applyLocale(currentLocale.value)
localeChangedEvent.on(applyLocale)

// The header goes first, so listeners refetching backend translations get the new language
watch(currentLocale, (locale) => {
  setRequestLocale()
  localeChangedEvent.emit(locale)
})
