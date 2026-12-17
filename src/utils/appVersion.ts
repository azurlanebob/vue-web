declare const __APP_VERSION__: string | undefined
declare const __APP_COMMIT__: string | undefined

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : 'dev'
export const APP_COMMIT = typeof __APP_COMMIT__ !== 'undefined' && __APP_COMMIT__ ? __APP_COMMIT__ : 'local'

export function formatFrontendVersionLabel(version = APP_VERSION, commit = APP_COMMIT): string {
  if (!commit || commit === 'local' || version.includes(commit)) {
    return version
  }
  return `${version} (${commit})`
}
