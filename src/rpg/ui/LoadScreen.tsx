import { Glyph } from './Glyph'
import { dropCard, useWorld } from '../world/travel'

/** Màn chuyển cảnh: chỉ tối dần với tên nơi đến, hoặc màn chờ đầy đủ khi vào tầng hầm (tên, mẹo, tiến độ) */
export function SceneFade() {
  const fading = useWorld((s) => s.fading)
  const label = useWorld((s) => s.label)
  const card = useWorld((s) => s.card)
  const progress = useWorld((s) => s.progress)
  const failed = progress < 0
  const go = (fn: () => void) => () => {
    dropCard()
    fn()
  }
  return (
    <div className={`rpg-scene-fade${fading ? ' on' : ''}`}>
      {fading && !card && label && <p>{label}</p>}
      {fading && card && (
        <div className="rpg-load" style={{ ['--glow' as string]: card.color }}>
          <small>{card.sub}</small>
          <h2>{card.title}</h2>
          {failed ? (
            <>
              <p className="bad" role="alert">This floor could not be loaded.</p>
              <div className="rpg-row">
                <button className="rpg-btn" onClick={go(card.back)}>Back to the entrance</button>
                <button className="rpg-btn primary" onClick={go(card.retry)}>Try again</button>
              </div>
            </>
          ) : (
            <>
              <div className="bar" role="progressbar" aria-valuenow={Math.round(progress * 100)}><i style={{ width: `${progress * 100}%` }} /></div>
              <p><Glyph icon="💡" /> {card.tip}</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
