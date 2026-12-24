import { audioSettings } from './audio'
import { input } from '../../shared/engine/input'

/*
 * Cài đặt người chơi (đặc tả mục 16): lưu riêng trong trình duyệt, không nằm trong bản lưu game.
 */

const KEY = 'rpg-settings-v1'
export const settings = { volume: 0.5, mouse: 1, quality: 1, shake: true, uiScale: 1 }

try {
  Object.assign(settings, JSON.parse(localStorage.getItem(KEY) ?? '{}'))
} catch {
  // cài đặt hỏng: dùng mặc định
}
audioSettings.volume = settings.volume
input.sensitivity = settings.mouse
document.documentElement.style.setProperty('--rpg-ui-scale', String(settings.uiScale))

export function saveSettings() {
  audioSettings.volume = settings.volume
  input.sensitivity = settings.mouse
  document.documentElement.style.setProperty('--rpg-ui-scale', String(settings.uiScale))
  localStorage.setItem(KEY, JSON.stringify(settings))
}
