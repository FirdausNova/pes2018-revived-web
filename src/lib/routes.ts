export const routes = ['home','launcher','modes','guide','download','changelog','account'] as const
export type Page = typeof routes[number]
export type Lang = 'en' | 'id'
export const labels = {
  en: ['Home','Launcher','Modes','Guide','Download','Changelog','My Account'],
  id: ['Beranda','Launcher','Mode','Panduan','Unduh','Changelog','Akun Saya']
}
export function path(lang:Lang,page:Page) {
  return (lang === 'id' ? '/id/' : '/') + (page === 'home' ? '' : page+'/')
}
