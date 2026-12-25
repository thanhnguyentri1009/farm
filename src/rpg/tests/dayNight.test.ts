import { describe, expect, it } from 'vitest'
import { REAL_SECONDS_PER_DAY, SUNRISE, SUNSET, TICK_MS, dayLight, lightDirection, type DayLight } from '../systems/dayNight'
import { MINUTES_PER_DAY } from '../systems/state'

const L = (): DayLight => ({ light: 0, bg: 0, env: 0, hemi: 0, night: 0, warm: 0 })

describe('day / night cycle', () => {
  it('one game day lasts 30 real minutes', () => {
    expect(REAL_SECONDS_PER_DAY).toBe(1800)
    expect((TICK_MS * MINUTES_PER_DAY) / 1000 / 60).toBeCloseTo(30)
  })

  it('noon is bright, midnight is dark but playable', () => {
    const noon = dayLight(12, L())
    const night = dayLight(0, L())
    expect(noon.night).toBe(0)
    expect(night.night).toBe(1)
    expect(noon.light).toBeGreaterThan(2)
    expect(night.light).toBeGreaterThan(0.2) // trăng đủ sáng để đánh quái
    expect(night.env).toBeLessThan(noon.env)
  })

  it('light fades to zero exactly when the sun and moon swap', () => {
    expect(dayLight(SUNRISE, L()).light).toBe(0)
    expect(dayLight(SUNSET, L()).light).toBe(0)
  })

  it('the light source is always above the horizon and moves east to west', () => {
    const d: [number, number, number] = [0, 0, 0]
    for (let h = 0; h < 24; h += 0.25) {
      lightDirection(h, d)
      expect(d[1]).toBeGreaterThan(0)
      expect(Math.hypot(...d)).toBeCloseTo(1)
    }
    expect(lightDirection(7, d)).toBe(true)
    expect(d[0]).toBeLessThan(0) // sáng: phía đông
    lightDirection(17, d)
    expect(d[0]).toBeGreaterThan(0) // chiều: phía tây
    expect(lightDirection(23, d)).toBe(false) // đêm: trăng
  })

  it('wraps past midnight smoothly', () => {
    expect(dayLight(24, L())).toEqual(dayLight(0, L()))
    expect(dayLight(-1, L())).toEqual(dayLight(23, L()))
  })
})
