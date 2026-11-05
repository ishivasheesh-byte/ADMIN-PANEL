import { useState, useMemo } from 'react'
import Icon from '../../components/Icon'
import StatusBadge from '../../components/StatusBadge'
import { LevelBadge, Page, extractRows, number, useResource } from './shared'

export function LevelsPage() {
  const [activeAudience, setActiveAudience] = useState('customer')
  const [refresh, setRefresh] = useState(0)
  const resource = useResource('/coins/levels', refresh)
  const allLevels = extractRows(resource.data)

  const filteredLevels = useMemo(() => {
    return allLevels.filter((lvl) => {
      if (activeAudience === 'customer') {
        return (lvl.audience === 'customer' || lvl.audience === 'both') && !['ACTIVE', 'TRUSTED'].includes(lvl.code)
      } else {
        return (lvl.audience === 'driver' || lvl.audience === 'both') && !['SILVER', 'GOLD'].includes(lvl.code)
      }
    })
  }, [allLevels, activeAudience])

  return (
    <Page
      title="Qualification Levels & Tiers"
      description="Tier thresholds, reward multipliers, and exclusive platform privileges for Customers and Drivers."
      icon="military_tech"
    >
      <div className="flex items-center gap-1.5 bg-surface-container-low p-1 rounded-xl border border-outline-variant/60 w-fit text-xs font-semibold">
        <button
          onClick={() => setActiveAudience('customer')}
          className={`px-4 py-2 rounded-lg transition-all ${
            activeAudience === 'customer' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
          }`}
        >
          Customer Tiers
        </button>
        <button
          onClick={() => setActiveAudience('driver')}
          className={`px-4 py-2 rounded-lg transition-all ${
            activeAudience === 'driver' ? 'brand-gradient text-white shadow-xs' : 'text-slate-600 hover:text-on-surface'
          }`}
        >
          Driver Tiers
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {filteredLevels.map((lvl, index) => {
          const isPro = lvl.code?.includes('PRO')
          return (
            <div
              key={lvl.id || index}
              className={`p-6 rounded-2xl border flex flex-col justify-between transition-all ${
                isPro
                  ? 'border-purple-500/50 bg-gradient-to-b from-purple-500/10 to-transparent dark:from-purple-950/30'
                  : 'border-outline-variant/70 bg-surface-container-lowest'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <LevelBadge level={lvl.name} audience={activeAudience} />
                  <span className="text-xs font-mono font-bold text-secondary">Tier {index + 1}</span>
                </div>

                <p className="text-sm font-semibold text-secondary">Qualification Threshold</p>
                <p className="text-xl font-bold text-on-surface mt-1 tabular-nums">
                  {number(lvl.minLifetimeEarned)}
                  {lvl.maxLifetimeEarned ? ` - ${number(lvl.maxLifetimeEarned)}` : '+'}
                  <span className="text-xs font-normal text-secondary ml-1">Coins</span>
                </p>

                <div className="mt-6 space-y-2.5 border-t border-outline-variant/40 pt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-secondary">Tier Perks</p>
                  {(lvl.benefits?.perks || [
                    index === 0 ? 'Standard reward earn rate' : null,
                    index === 1 ? '1.25x coin multiplier on peak rides' : null,
                    index === 2 ? '1.5x coin multiplier + priority dispatch' : null,
                    index === 3 ? '2.0x coin multiplier + zero cancellation fees' : null,
                  ].filter(Boolean)).map((perk, pIdx) => (
                    <div key={pIdx} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <Icon name="check_circle" size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                      <span>{perk}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-outline-variant/40 flex items-center justify-between text-xs text-secondary">
                <span>Status:</span>
                <StatusBadge status={lvl.status || 'active'} />
              </div>
            </div>
          )
        })}
      </div>
    </Page>
  )
}
