/**
 * Trạng thái điều khiển dùng chung (bàn phím + chuột trên máy tính, joystick + vuốt trên điện thoại).
 * Đây là biến thường (không phải React state) để đọc mỗi khung hình mà không gây render lại.
 */
export const input = {
  moveX: 0, // -1..1 sang trái / phải
  moveZ: 0, // -1..1 lùi / tiến
  run: false,
  yaw: 0, // góc xoay camera quanh nhân vật (radian)
  pitch: -0.35, // góc nhìn từ trên xuống (âm = camera cao hơn nhân vật)
  distance: 6, // khoảng cách camera tới nhân vật (cuộn chuột / chụm 2 ngón để đổi)
  actionQueued: false, // người chơi vừa bấm "cuốc đất"
  actionHeld: false, // đang giữ nút hành động (chuột trái khi đã khoá chuột / nút cảm ứng): kéo cung giữ dây
  sensitivity: 1, // hệ số độ nhạy chuột (cài đặt RPG)
}

const keys = new Set<string>()

function updateFromKeys() {
  input.moveZ = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
  input.moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
  input.run = keys.has('ShiftLeft') || keys.has('ShiftRight')
}

// Giới hạn góc camera: không chui xuống đất, không nhìn thẳng từ trên đỉnh đầu
const MIN_PITCH = -1.25
const MAX_PITCH = 0.3

export function look(dx: number, dy: number) {
  input.yaw -= dx
  input.pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, input.pitch - dy))
}

export function zoom(delta: number) {
  input.distance = Math.max(2.5, Math.min(14, input.distance * (1 + delta)))
}

/** Gắn sự kiện bàn phím / chuột cho máy tính. Trả về hàm gỡ bỏ. */
export function attachDesktopInput(canvas: HTMLElement) {
  const onKeyDown = (e: KeyboardEvent) => {
    keys.add(e.code)
    updateFromKeys()
  }
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code)
    updateFromKeys()
  }
  const onBlur = () => {
    keys.clear()
    input.actionHeld = false
    updateFromKeys()
  }
  const onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement !== canvas) return
    look(e.movementX * 0.0022 * input.sensitivity, e.movementY * 0.0022 * input.sensitivity)
  }
  const onWheel = (e: WheelEvent) => zoom(Math.sign(e.deltaY) * 0.1)
  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return
    // Lần bấm đầu: khoá chuột vào game; khi đã khoá: bấm = cuốc đất
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock()
    else {
      input.actionQueued = true
      input.actionHeld = true
    }
  }
  const onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) input.actionHeld = false
  }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  document.addEventListener('mousemove', onMouseMove)
  canvas.addEventListener('mousedown', onMouseDown)
  window.addEventListener('mouseup', onMouseUp)
  canvas.addEventListener('wheel', onWheel, { passive: true })
  return () => {
    canvas.removeEventListener('wheel', onWheel)
    window.removeEventListener('mouseup', onMouseUp)
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
    document.removeEventListener('mousemove', onMouseMove)
    canvas.removeEventListener('mousedown', onMouseDown)
  }
}
