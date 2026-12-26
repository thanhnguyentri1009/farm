import { Glyph } from '../Glyph'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CLASSES, CLASS_ORDER, NAME_MAX, validateName } from '../../data/classes'
import { SKILLS } from '../../data/skills'
import { WEAPONS } from '../../data/items'
import { newGame } from '../../systems/state'
import { playerStats } from '../../systems/stats'
import { createInSlot, firstEmptySlot, openSlot, slot, slotSummaries, type SlotSummary } from '../../systems/saveSlots'
import { lobby, useFlow } from './flow'

/*
 * Màn hình chính, chọn ô lưu, chọn class, nhập tên (HTML phủ trên cảnh sảnh guild).
 * Dùng được hoàn toàn bằng bàn phím: mũi tên đổi class, Enter tiếp, Esc quay lại.
 */

const CLASS_IDS = CLASS_ORDER

function SlotCard({ s, onClick, label }: { s: SlotSummary; onClick: () => void; label: string }) {
  return (
    <button className="start-slot" onClick={onClick} style={{ ['--accent' as string]: CLASSES[s.classId].accentColor }}>
      <b>{s.name}</b>
      <span>
        Lv {s.level} {s.className}
        {s.city ? ` · ${s.city}` : ''}
      </span>
      <small>{label}</small>
    </button>
  )
}

export function TitleScreen() {
  const go = useFlow((f) => f.go)
  const slots = useMemo(() => slotSummaries(), [])
  const saved = slots.filter((s): s is SlotSummary => !!s)
  const last = slots[slot.active] ?? saved[0] ?? null
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => first.current?.focus(), [])

  const play = async (i: number) => {
    await openSlot(i)
    go('loading')
  }
  const newCharacter = () => {
    const empty = firstEmptySlot(slots)
    if (empty < 0) return go('slots')
    useFlow.setState({ newSlot: empty })
    go('select')
  }
  return (
    <div className="start-title">
      <h1>Adventurers of Deerbrook</h1>
      <p className="start-sub">A guild, a market town, and the dungeons beneath.</p>
      <div className="start-menu">
        {last ? (
          <>
            <button ref={first} className="start-btn primary" onClick={() => void play(last.slot)}>
              Continue <small>{last.name} · Lv {last.level} {last.className}</small>
            </button>
            <button className="start-btn" onClick={newCharacter}>New character</button>
          </>
        ) : (
          <button ref={first} className="start-btn primary" onClick={newCharacter}>Start</button>
        )}
      </div>
      {saved.length > 1 && (
        <div className="start-saves">
          <h2>Your characters</h2>
          {saved.map((s) => (
            <SlotCard key={s.slot} s={s} label="Play" onClick={() => void play(s.slot)} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Mọi ô đều có nhân vật: chọn ô để ghi đè (phải xác nhận) */
export function SlotPicker() {
  const go = useFlow((f) => f.go)
  const slots = useMemo(() => slotSummaries(), [])
  const [confirm, setConfirm] = useState<SlotSummary | null>(null)
  const yes = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (confirm) yes.current?.focus()
  }, [confirm])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return
      if (confirm) setConfirm(null)
      else go('title')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirm, go])
  return (
    <div className="start-panel start-center">
      <h2>All save slots are in use</h2>
      <p>Choose a slot to replace with your new character.</p>
      {slots.map((s, i) =>
        s ? <SlotCard key={i} s={s} label="Replace this slot" onClick={() => setConfirm(s)} /> : null,
      )}
      <button className="start-btn" onClick={() => go('title')}>Back</button>
      {confirm && (
        <div className="start-confirm" role="alertdialog" aria-labelledby="ovr-title">
          <h3 id="ovr-title">Replace {confirm.name}?</h3>
          <p>
            Lv {confirm.level} {confirm.className} will be deleted for good once you start the new character.
          </p>
          <div className="start-row">
            <button className="start-btn" onClick={() => setConfirm(null)}>Cancel</button>
            <button
              ref={yes}
              className="start-btn danger"
              onClick={() => {
                useFlow.setState({ newSlot: confirm.slot })
                go('select')
              }}
            >
              Replace
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Chỉ số cấp 1 của mỗi class (gồm vũ khí đầu) để vẽ thanh so sánh */
const STATS = Object.fromEntries(CLASS_IDS.map((id) => [id, playerStats(newGame(id))])) as Record<string, ReturnType<typeof playerStats>>
const BARS: { key: 'maxHp' | 'atk' | 'def' | 'matk'; label: string }[] = [
  { key: 'maxHp', label: 'HP' },
  { key: 'atk', label: 'Attack' },
  { key: 'def', label: 'Defense' },
  { key: 'matk', label: 'Magic' },
]
const BAR_MAX = Object.fromEntries(BARS.map((b) => [b.key, Math.max(...CLASS_IDS.map((id) => STATS[id][b.key])) * 1.15]))

export function ClassSelect() {
  const { classId, pick, go } = useFlow()
  const c = CLASSES[classId]
  const st = STATS[classId]
  const [tip, setTip] = useState(-1)

  // mũi tên trái / phải đi vòng qua 7 class
  const step = (d: number) => {
    const i = CLASS_IDS.indexOf(useFlow.getState().classId)
    pick(CLASS_IDS[(i + d + CLASS_IDS.length) % CLASS_IDS.length])
  }
  const skills = SKILLS[c.weaponType]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      const i = CLASS_IDS.indexOf(useFlow.getState().classId)
      if (e.code === 'ArrowLeft') pick(CLASS_IDS[(i + CLASS_IDS.length - 1) % CLASS_IDS.length])
      else if (e.code === 'ArrowRight') pick(CLASS_IDS[(i + 1) % CLASS_IDS.length])
      else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) go('name')
      else if (e.code === 'Escape') go('title')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pick, go])

  return (
    <div className="start-select" style={{ ['--accent' as string]: c.accentColor }}>
      <button className="start-back" onClick={() => go('title')}>‹ Back</button>
      <h2 className="start-heading">Choose your class</h2>
      <aside className="start-info" aria-live="polite">
        <h1>{c.name}</h1>
        <p className="start-diff">
          {c.role} · {c.difficulty}
        </p>
        <p>{c.description}</p>
        <ul className="start-bars">
          {BARS.map((b) => (
            <li key={b.key}>
              <span>{b.label}</span>
              <div className="bar">
                <i style={{ width: `${(st[b.key] / BAR_MAX[b.key]) * 100}%` }} />
              </div>
              <em>{st[b.key]}</em>
            </li>
          ))}
        </ul>
        {c.passive && (
          <>
            <h3>Passive</h3>
            <p className="start-passive">
              <b>{c.passive.name}</b>: {c.passive.desc}
            </p>
          </>
        )}
        <h3>Skills</h3>
        <ul className="start-skills">
          {/* kỹ năng chưa làm (class mới): hiện tên + "Coming soon" */}
          {skills.length === 0 &&
            c.upcoming?.map((s, i) => (
              <li key={s.name}>
                <button
                  className="start-skill soon"
                  aria-describedby={tip === i ? `skill-tip-${i}` : undefined}
                  onMouseEnter={() => setTip(i)}
                  onMouseLeave={() => setTip(-1)}
                  onFocus={() => setTip(i)}
                  onBlur={() => setTip(-1)}
                >
                  <span><Glyph icon={s.icon} /></span> {s.name} <small>Coming soon</small>
                </button>
                {tip === i && (
                  <div className="start-tip" role="tooltip" id={`skill-tip-${i}`}>
                    {s.desc}
                    <br />
                    Unlocks at level {s.level}
                  </div>
                )}
              </li>
            ))}
          {skills.map((s, i) => (
            <li key={s.id}>
              <button
                className="start-skill"
                aria-describedby={tip === i ? `skill-tip-${i}` : undefined}
                onMouseEnter={() => setTip(i)}
                onMouseLeave={() => setTip(-1)}
                onFocus={() => setTip(i)}
                onBlur={() => setTip(-1)}
              >
                <span><Glyph icon={s.icon} /></span> {s.name} <small>Lv {s.level}</small>
              </button>
              {tip === i && (
                <div className="start-tip" role="tooltip" id={`skill-tip-${i}`}>
                  {s.desc}
                  <br />
                  Unlocks at level {s.level} · {s.mp} MP · {s.cd}s cooldown
                </div>
              )}
            </li>
          ))}
        </ul>
      </aside>
      <button className="start-arrow prev" aria-label="Previous class" onClick={() => step(-1)}>‹</button>
      <button className="start-arrow next" aria-label="Next class" onClick={() => step(1)}>›</button>
      <div className="start-picker" role="radiogroup" aria-label="Class">
        {CLASS_IDS.map((id) => (
          <button key={id} role="radio" aria-checked={id === classId} className={id === classId ? 'on' : ''} style={{ ['--accent' as string]: CLASSES[id].accentColor }} onClick={() => pick(id)}>
            <span className="icon" aria-hidden><Glyph icon={WEAPONS[CLASSES[id].weaponType].icon} /></span>
            <b>{CLASSES[id].name}</b>
            <small>{CLASSES[id].role}</small>
          </button>
        ))}
      </div>
      <button className="start-btn primary start-choose" onClick={() => go('name')}>Choose {c.name}</button>
      <p className="start-hint">← → change class · Enter choose · Esc back · drag to turn</p>
    </div>
  )
}

/** Nhập tên: tạo bản lưu chỉ sau khi xác nhận; bấm nhiều lần chỉ tạo một nhân vật */
export function NameEntry({ onStart }: { onStart: () => void }) {
  const { classId, newSlot, go } = useFlow()
  const c = CLASSES[classId]
  const [raw, setRaw] = useState('')
  const [touched, setTouched] = useState(false)
  const composing = useRef(false)
  const started = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])
  const check = validateName(raw)
  const error = touched && !check.ok ? check.error : ''

  const start = () => {
    setTouched(true)
    if (!check.ok || started.current) return
    started.current = true
    createInSlot(newSlot, classId, check.name)
    lobby.cheer++
    onStart()
  }
  return (
    <div className="start-name" style={{ ['--accent' as string]: c.accentColor }}>
      <form
        className="start-panel"
        onSubmit={(e) => {
          e.preventDefault()
          if (!composing.current) start()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') go('select')
        }}
      >
        <h2>Name your {c.name.toLowerCase()}</h2>
        <label htmlFor="hero-name">Name</label>
        <input
          id="hero-name"
          ref={input}
          value={raw}
          maxLength={NAME_MAX * 3}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby="hero-name-error"
          onChange={(e) => {
            setRaw(e.target.value)
            if (!composing.current) setTouched(true)
          }}
          onCompositionStart={() => (composing.current = true)}
          onCompositionEnd={(e) => {
            composing.current = false
            setRaw(e.currentTarget.value)
            setTouched(true)
          }}
        />
        <p className="start-error" id="hero-name-error" role="alert">
          {error}
        </p>
        <div className="start-row">
          <button type="button" className="start-btn" onClick={() => go('select')}>Back</button>
          <button type="submit" className="start-btn primary">Begin your journey</button>
        </div>
      </form>
    </div>
  )
}

export function LoadingBar({ label, done, total, error, retry }: { label: string; done: number; total: number; error?: string; retry?: () => void }) {
  return (
    <div className="start-loading">
      <p>{error ? error : label}</p>
      {error ? (
        <button className="start-btn primary" onClick={retry}>Try again</button>
      ) : (
        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <i style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
      )}
    </div>
  )
}
