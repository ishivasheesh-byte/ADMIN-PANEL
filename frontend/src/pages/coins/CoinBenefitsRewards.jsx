import { useState } from 'react'
import { ComplianceBadge } from '../../components/ComplianceBadge'
import Icon from '../../components/Icon'
import StatusBadge from '../../components/StatusBadge'
import { Page, Section, extractRows, number, useResource } from './shared'

export function BenefitsRewardsPage() {
  const [refresh, setRefresh] = useState(0)
  const resource = useResource('/coins/rewards', refresh)
  const rewards = extractRows(resource.data)

  return (
    <Page
      title="Benefits & Rewards Catalog"
      description="Maintain eligible non-cash redemption perks, coin redemption pricing, and stock limitations."
      icon="local_offer"
      actions={
        <div className="flex items-center gap-2">
          <ComplianceBadge variant="subtle" />
        </div>
      }
    >

      <Section title={`Active Reward Catalog (${rewards.length})`}>
        {resource.loading ? (
          <div className="py-12 text-center text-sm text-secondary">Loading rewards…</div>
        ) : rewards.length === 0 ? (
          <div className="py-12 text-center text-sm text-secondary">No rewards configured.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rewards.map((reward) => (
              <div
                key={reward.id}
                className="p-5 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest flex flex-col justify-between hover:border-purple-400/60 transition-all shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <span className="p-2.5 rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                      <Icon name="redeem" size={22} />
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                        Voucher / Waiver
                      </span>
                      <span className="capitalize px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {reward.audience}
                      </span>
                    </div>
                  </div>

                  <h3 className="font-bold text-base text-on-surface">{reward.name}</h3>
                  <p className="text-xs text-secondary mt-1 line-clamp-2">
                    {reward.description || 'Eligible non-cash platform redemption privilege.'}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-outline-variant/40 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-secondary">Redemption Cost</p>
                    <p className="text-lg font-extrabold text-purple-700 dark:text-purple-300 tabular-nums">
                      🪙 {number(reward.coinCost)}
                    </p>
                  </div>
                  <StatusBadge status={reward.status || 'active'} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </Page>
  )
}
