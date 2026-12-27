const storageKey = 'narrial.publish-success-popup'

export function readPublishPopup() {
  try {
    return window.localStorage.getItem(storageKey) !== 'off'
  } catch {
    return true
  }
}

export function savePublishPopup(enabled: boolean) {
  try {
    window.localStorage.setItem(storageKey, enabled ? 'on' : 'off')
    return true
  } catch {
    return false
  }
}
