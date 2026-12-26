import { GLYPHS } from './glyphs'

/** Biểu tượng vẽ thay cho emoji (cỡ theo font-size). Emoji chưa có nét vẽ thì hiện như cũ */
export function Glyph({ icon, tint }: { icon: string; tint?: string }) {
  const g = GLYPHS[icon]
  if (!g) return <>{icon}</>
  return (
    <svg className="rpg-glyph" viewBox="0 0 512 512" width="1em" height="1em" aria-hidden>
      <path d={g[0]} fill={tint ?? g[1]} />
    </svg>
  )
}
