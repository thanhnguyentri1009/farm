import { Glyph } from '../Glyph'
import { ItemIcon } from '../ItemIcon'
import { useEffect, useMemo, useState } from 'react'
import { ORES, RARITY, SMELT_ORE, itemDef, needsCoal, type OreId } from '../../data/items'
import { RECIPES, recipeName, type Recipe } from '../../data/recipes'
import { LUCKY_STONE, upgradeChance, cannotUpgrade, craft, itemAt, missingFor, smelt, smeltPreview, upgrade, upgradeCost, type ItemRef } from '../../systems/crafting'
import { countOf } from '../../systems/inventory'
import { mainStats } from '../../systems/stats'
import { useRpg } from '../../systems/rpgStore'
import { sfx } from '../../core/audio'
import type { EquipSlot } from '../../data/items'
import { ItemSlot, MainButton, QtyPicker } from '../components'
import { STAT_NAME, itemLabel } from '../labels'

/*
 * Tab luyện kim, chế tạo, cường hoá, pha chế.
 */

export function SmeltTab() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const ores = (Object.keys(ORES) as OreId[]).filter((o) => o !== 'coal')
  const [ore, setOre] = useState<OreId>(ores.find((o) => countOf(game.bag, `ore-${o}`) >= SMELT_ORE) ?? 'copper')
  const [n, setN] = useState(1)
  const p = smeltPreview(game, ore, n)
  const count = Math.min(n, Math.max(1, p.max))
  const after = smeltPreview(game, ore, count)
  const reason = p.max === 0 ? `Need ${SMELT_ORE} ${ORES[ore].name} Ore${needsCoal(ore) ? ' and 1 Coal' : ''} per ingot` : ''
  const hasOre = ores.some((o) => countOf(game.bag, `ore-${o}`) > 0)
  return (
    <div className="rpg-craft">
      <div className="rpg-list">
        {!hasOre && <p className="rpg-empty">You have no ore yet. Mine copper in the fields beyond the south gate.</p>}
        {ores.map((o) => (
          <button key={o} className={`rpg-row-btn${o === ore ? ' on' : ''}`} onClick={() => setOre(o)}>
            <ItemIcon id={`ore-${o}`} /> {ORES[o].name} Ore <span>{countOf(game.bag, `ore-${o}`)} owned</span>
          </button>
        ))}
      </div>
      <div className="rpg-detail">
        <h3>{ORES[ore].name} Ingot</h3>
        <p>
          {SMELT_ORE} ore{needsCoal(ore) ? ' + 1 coal' : ''} → 1 ingot
        </p>
        <QtyPicker value={count} max={Math.max(1, p.max)} onChange={setN} />
        <ul className="rpg-stats">
          <li>You get: {p.max ? count : 0} ingot(s)</li>
          <li>Ore left: {p.max ? after.oreLeft : countOf(game.bag, `ore-${ore}`)}</li>
          {needsCoal(ore) && <li>Coal left: {p.max ? after.coalLeft : countOf(game.bag, 'ore-coal')}</li>}
        </ul>
        <MainButton label="Smelt" reason={reason} onClick={() => sfx(act((g) => smelt(g, ore, count), { save: true }).ok ? 'hammer' : 'error')} />
      </div>
    </div>
  )
}

function Inputs({ r }: { r: Recipe }) {
  const game = useRpg((s) => s.game)
  return (
    <ul className="rpg-inputs">
      {r.inputs.map((i) => {
        const have = countOf(game.bag, i.id)
        return (
          <li key={i.id} className={have >= i.qty ? 'ok' : 'miss'}>
            <ItemIcon id={i.id} /> {itemDef(i.id).name} <b>{have} / {i.qty}</b> {have >= i.qty ? '✔' : '✘'}
          </li>
        )
      })}
      <li className={game.gold >= r.fee ? 'ok' : 'miss'}><Glyph icon="🪙" /> Fee <b>{r.fee}</b></li>
    </ul>
  )
}

export function CraftTab({ station }: { station: Recipe['station'] }) {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [ready, setReady] = useState(false)
  const list = useMemo(() => RECIPES.filter((r) => r.station === station && (!ready || !missingFor(game, r.id))), [station, ready, game])
  const [sel, setSel] = useState<string | null>(null)
  const r = list.find((x) => x.id === sel) ?? list[0] ?? null
  const out = r ? itemDef(r.output) : null
  return (
    <div className="rpg-craft">
      <div className="rpg-list">
        <label className="rpg-check">
          <input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} /> Have all materials
        </label>
        {list.map((x) => (
          <button key={x.id} className={`rpg-row-btn${x.id === r?.id ? ' on' : ''}${missingFor(game, x.id) ? ' dim' : ''}`} onClick={() => setSel(x.id)}>
            <ItemIcon id={x.output} /> {recipeName(x)} {x.qty > 1 ? `×${x.qty}` : ''}
            <span>{missingFor(game, x.id) ? '' : '✔ ready'}</span>
          </button>
        ))}
        {!list.length && <p className="rpg-empty">No recipe is ready. Gather ingots, herbs or monster materials first.</p>}
      </div>
      {r && out && (
        <div className="rpg-detail">
          <h3>
            <ItemIcon id={out.id} /> {out.name}
          </h3>
          <p className="rpg-desc">{out.desc}</p>
          {out.kind === 'equipment' && (
            <p className="rpg-muted">
              Rarity: {(['common', 'good', 'rare'] as const).map((x) => `${RARITY[x].mark} ${RARITY[x].name} ${RARITY[x].craft}%`).join(' · ')}
            </p>
          )}
          <Inputs r={r} />
          <MainButton
            label={station === 'potion' ? 'Brew' : 'Craft'}
            reason={missingFor(game, r.id)}
            onClick={() => sfx(act((g) => craft(g, r.id), { save: true }).ok ? (station === 'potion' ? 'magic' : 'hammer') : 'error')}
          />
        </div>
      )}
    </div>
  )
}

/** Tham chiếu tới món có thể cường hoá: đồ đang mặc + trang bị trong túi */
function upgradables(game: ReturnType<typeof useRpg.getState>['game'], armorOnly: boolean): { ref: ItemRef; key: string }[] {
  const out: { ref: ItemRef; key: string }[] = []
  for (const slot of Object.keys(game.equip) as EquipSlot[]) {
    const it = game.equip[slot]
    if (it && (!armorOnly || slot !== 'weapon') && slot !== 'ring' && slot !== 'relic') out.push({ ref: { equip: slot }, key: `e-${slot}` })
  }
  game.bag.forEach((it, i) => {
    if (!it) return
    const d = itemDef(it.id)
    if (d.kind === 'equipment' && d.slot !== 'ring' && d.slot !== 'relic' && (!armorOnly || d.slot !== 'weapon')) out.push({ ref: { bag: i }, key: `b-${i}` })
  })
  return out
}

export function UpgradeTab({ armorOnly = false }: { armorOnly?: boolean }) {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const list = upgradables(game, armorOnly)
  const [key, setKey] = useState<string | null>(null)
  const [anim, setAnim] = useState<{ text: string; good: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [lucky, setLucky] = useState(false)
  const pickd = list.find((x) => x.key === key) ?? null
  const it = pickd ? itemAt(game, pickd.ref) : null
  const why = busy ? 'Working…' : cannotUpgrade(game, it)
  useEffect(() => {
    if (!busy) return
    const t = setTimeout(() => setBusy(false), 1200)
    return () => clearTimeout(t)
  }, [busy])

  const useLucky = lucky && countOf(game.bag, LUCKY_STONE.id) > 0
  const hammer = () => {
    if (!pickd) return
    sfx('hammer')
    const r = act((g) => upgrade(g, pickd.ref, useLucky), { save: true, quiet: true })
    if (!r.ok) return
    setBusy(true)
    setAnim({ text: r.msg ?? '', good: !!r.data?.success })
  }
  useEffect(() => {
    if (busy || !anim) return
    sfx(anim.good ? 'success' : 'fail')
  }, [busy, anim])

  const cost = it ? upgradeCost(it) : null
  const stones = countOf(game.bag, LUCKY_STONE.id)
  const before = it ? mainStats(it) : null
  const after = it ? mainStats({ ...it, plus: (it.plus ?? 0) + 1 }) : null
  return (
    <div className="rpg-craft">
      <div className="rpg-list rpg-grid">
        {list.map((x) => (
          <ItemSlot key={x.key} item={itemAt(game, x.ref)} selected={x.key === key} onClick={() => setKey(x.key)} badge={'equip' in x.ref ? 'E' : undefined} title={'equip' in x.ref ? 'Equipped' : undefined} />
        ))}
        {!list.length && <p className="rpg-empty">You have no gear that can be upgraded.</p>}
      </div>
      <div className="rpg-detail rpg-upgrade">
        <div className="rpg-anvil">{it ? <ItemSlot item={it} /> : <div className="rpg-slot empty" />}</div>
        {it && <b>{itemLabel(it)}</b>}
        {cost && before && after && (
          <>
            <div className="rpg-chance">{upgradeChance(game, it!, useLucky)}%</div>
            {stones > 0 && <label className="rpg-check"><input type="checkbox" checked={lucky} onChange={(e) => setLucky(e.target.checked)} /> <ItemIcon id={LUCKY_STONE.id} /> Use a Lucky Stone ({stones} owned)</label>}
            <ul className="rpg-stats">
              {(Object.keys(before) as (keyof typeof before)[]).filter((k) => before[k]).map((k) => (
                <li key={k}>
                  {STAT_NAME[k]}: {before[k]} → {after[k]} ▲
                </li>
              ))}
            </ul>
            <p>
              Cost: {cost.gold} gold + 1 {itemDef(cost.ingot).name} ({countOf(game.bag, cost.ingot)} owned)
            </p>
          </>
        )}
        <MainButton label="Hammer" reason={why} onClick={hammer} />
        {anim && (
          <div className={`rpg-result${busy ? ' spin' : anim.good ? ' good' : ' bad'}`} onClick={() => setBusy(false)}>
            {busy ? 'Clang… clang… (click to skip)' : anim.text}
          </div>
        )}
      </div>
    </div>
  )
}
