import { useState, useEffect, useCallback, useMemo } from 'react';
import PageHeader from '../components/PageHeader';
import SearchToolbar from '../components/SearchToolbar';
import Icon from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/LoadingSkeleton';
import parcelService from '../lib/parcelService';

const FALLBACK_RESTRICTIONS = [
  {
    id: 101,
    item_name: 'Flammable Liquids & Fuels',
    category: 'hazardous',
    categoryName: 'Hazardous Materials',
    severity: 'PROHIBITED',
    description: 'Gasoline, diesel, kerosene, lighter fluid, petroleum ether, acetone, and flammable chemical paints.',
    customer_notice: 'Hazardous chemicals are strictly prohibited on all Torkk logistics fleets under transport safety regulations.',
    applicable_regions: ['Delhi NCR', 'All Regions'],
  },
  {
    id: 102,
    item_name: 'Weapons, Firearms & Ammunition',
    category: 'illegal',
    categoryName: 'Contraband & Arms',
    severity: 'PROHIBITED',
    description: 'Firearms, air guns, ammunition, explosive devices, military-grade ordnance, and concealed knives/blades.',
    customer_notice: 'Zero tolerance transport policy. Automatic police referral upon discovery.',
    applicable_regions: ['Delhi NCR', 'All Regions'],
  },
  {
    id: 103,
    item_name: 'Perishable Raw Food Items',
    category: 'perishable',
    categoryName: 'Perishables',
    severity: 'RESTRICTED',
    description: 'Unprocessed meat, raw poultry, unsealed dairy products, and food requiring continuous sub-zero refrigeration.',
    customer_notice: 'Requires specialized insulated cold box container and same-day express delivery booking.',
    applicable_regions: ['Delhi NCR'],
  },
  {
    id: 104,
    item_name: 'Lithium-Ion Batteries (Loose / Damaged)',
    category: 'hazardous',
    categoryName: 'Electronics & Energy',
    severity: 'RESTRICTED',
    description: 'Standalone lithium cells, swollen powerbanks, damaged or uncertified e-bike batteries prone to thermal runaway.',
    customer_notice: 'Permitted only when safely pre-installed inside commercial retail-packaged consumer electronic devices.',
    applicable_regions: ['Delhi NCR'],
  },
  {
    id: 105,
    item_name: 'Corrosive Acids & Biohazards',
    category: 'hazardous',
    categoryName: 'Hazardous Materials',
    severity: 'PROHIBITED',
    description: 'Sulfuric acid, hydrochloric acid, medical waste, infectious laboratory bio-samples, and toxic chemical compounds.',
    customer_notice: 'Strictly prohibited across the courier network without certified hazardous materials clearance.',
    applicable_regions: ['Delhi NCR', 'All Regions'],
  },
];

const formatSeverityLabel = (severity) => {
  const normalized = String(severity || 'RESTRICTED').trim().replace(/_/g, ' ').toLowerCase();
  return normalized.replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const getSeverityBucket = (severity) => {
  const normalized = String(severity || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (normalized.includes('PROHIBITED')) return 'prohibited';
  if (normalized.includes('SPECIAL') || normalized.includes('HANDLING')) return 'special';
  if (normalized.includes('CONDITIONAL') || normalized.includes('RESTRICTED') || normalized.includes('APPROVAL')) return 'conditional';
  return 'other';
};

const getSeverityStyles = (bucket) => {
  if (bucket === 'prohibited') return {
    badge: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300',
    icon: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  };
  if (bucket === 'special') return {
    badge: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300',
    icon: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  };
  if (bucket === 'conditional') return {
    badge: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300',
    icon: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  };
  return {
    badge: 'border-outline-variant bg-surface-container-low text-secondary',
    icon: 'bg-primary/10 text-primary',
  };
};

export default function ParcelRestrictions() {
  const [restrictions, setRestrictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isUsingFallback, setIsUsingFallback] = useState(false);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('all');

  const fetchRestrictions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await parcelService.getRestrictions();
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        setRestrictions(res.data);
        setIsUsingFallback(false);
      } else {
        // Safe fallback
        setRestrictions(FALLBACK_RESTRICTIONS);
        setIsUsingFallback(true);
      }
    } catch (err) {
      console.warn('Restrictions API offline or disconnected, loading safe policy fallback:', err);
      setRestrictions(FALLBACK_RESTRICTIONS);
      setIsUsingFallback(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRestrictions();
  }, [fetchRestrictions]);

  const filtered = useMemo(() => {
    return restrictions.filter((r) => {
      if (severityFilter !== 'all' && getSeverityBucket(r.severity) !== severityFilter) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const name = (r.item_name || r.itemName || '').toLowerCase();
      const desc = (r.description || '').toLowerCase();
      const cat = (r.categoryName || r.category || '').toLowerCase();
      const notice = (r.customer_notice || r.customerNotice || '').toLowerCase();
      const regions = Array.isArray(r.applicable_regions || r.applicableRegions)
        ? (r.applicable_regions || r.applicableRegions).join(' ').toLowerCase()
        : String(r.applicable_regions || r.applicableRegions || '').toLowerCase();
      const policyId = `res-${r.id}`.toLowerCase();
      return name.includes(q) || desc.includes(q) || cat.includes(q) || notice.includes(q) || regions.includes(q) || policyId.includes(q);
    });
  }, [restrictions, search, severityFilter]);

  const policyCounts = useMemo(() => restrictions.reduce((counts, item) => {
    const active = item.is_active ?? item.isActive ?? true;
    if (!active) return counts;
    counts.total += 1;
    counts[getSeverityBucket(item.severity)] += 1;
    return counts;
  }, { total: 0, prohibited: 0, conditional: 0, special: 0, other: 0 }), [restrictions]);

  const severityTabs = [
    { key: 'all', label: 'All Policies', count: policyCounts.total },
    { key: 'prohibited', label: 'Prohibited', count: policyCounts.prohibited },
    { key: 'conditional', label: 'Conditional Approval', count: policyCounts.conditional },
    { key: 'special', label: 'Special Handling', count: policyCounts.special },
    ...(policyCounts.other > 0 ? [{ key: 'other', label: 'Other', count: policyCounts.other }] : []),
  ];

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      <PageHeader
        title="Prohibited Goods & Restrictions"
        description="Manage parcel compliance policies and understand which items are prohibited or require special handling."
        icon="block"
        badge={
          <span className="app-badge bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
            {policyCounts.total} Active {policyCounts.total === 1 ? 'Policy' : 'Policies'}
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            {isUsingFallback && (
              <span className="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 flex items-center gap-1">
                <Icon name="cloud_off" size={14} />
                <span>Offline Policy Fallback</span>
              </span>
            )}
            <button
              type="button"
              onClick={fetchRestrictions}
              className="app-button app-button-secondary px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5"
            >
              <Icon name="refresh" size={16} />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {/* Live policy overview */}
      <section aria-label="Policy overview" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Active Policies', value: policyCounts.total, caption: 'Currently in enforcement', icon: 'policy', tone: 'indigo' },
          { label: 'Prohibited', value: policyCounts.prohibited, caption: 'Not permitted for shipment', icon: 'dangerous', tone: 'rose' },
          { label: 'Conditional Approval', value: policyCounts.conditional, caption: 'Approval or restrictions apply', icon: 'rule', tone: 'amber' },
          { label: 'Special Handling', value: policyCounts.special, caption: 'Additional handling required', icon: 'inventory_2', tone: 'blue' },
        ].map((card) => (
          <div key={card.label} className="app-card flex items-center gap-3.5 p-4">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              card.tone === 'rose' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400' :
              card.tone === 'amber' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' :
              card.tone === 'blue' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' : 'bg-primary/10 text-primary'
            }`}>
              <Icon name={card.icon} size={21} />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold leading-none text-on-surface tabular-nums">{card.value}</p>
              <p className="mt-1 text-sm font-semibold text-on-surface">{card.label}</p>
              <p className="mt-0.5 truncate text-[11px] text-secondary">{card.caption}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Safety Policy Notice */}
      <div className="app-card p-4 flex items-start gap-3.5">
        <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5 border border-rose-500/20">
          <Icon name="security" size={20} />
        </div>
        <div className="text-xs space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-on-surface">Compliance notice</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
              Policy guidance
            </span>
          </div>
          <p className="text-sm text-secondary leading-relaxed">
            Prohibited items must not be accepted for shipment. Conditional items require the approval and handling procedures defined by their policy.
          </p>
        </div>
      </div>

      {/* Search & Severity Filter Toolbar */}
      <SearchToolbar
        searchQuery={search}
        onSearchChange={setSearch}
        placeholder="Search restricted item, category, or policy…"
        className="mb-0"
        actions={
          <div role="tablist" aria-label="Filter policies by severity" className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-outline-variant/60 bg-surface-container-low p-1 text-xs font-semibold">
            {severityTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={severityFilter === tab.key}
                onClick={() => setSeverityFilter(tab.key)}
                className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg transition-all ${
                  severityFilter === tab.key
                    ? 'bg-surface text-on-surface shadow-soft font-bold'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${severityFilter === tab.key ? 'bg-primary/10 text-primary' : 'bg-surface text-secondary'}`}>{tab.count}</span>
              </button>
            ))}
          </div>
        }
      />

      {/* Content */}
      {loading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : filtered.length === 0 ? (
        <div className="app-card p-8">
          <EmptyState
            icon="block"
            title="No restriction records found"
            description="Adjust your search query or severity filter to view active safety policies."
            actionText={search || severityFilter !== 'all' ? 'Clear Filters' : null}
            onAction={() => {
              setSearch('');
              setSeverityFilter('all');
            }}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const bucket = getSeverityBucket(item.severity);
            const severityStyles = getSeverityStyles(bucket);
            const itemName = item.item_name || item.itemName || 'Restricted Item';
            const catName = item.categoryName || (item.category ? item.category.replace(/_/g, ' ') : 'Universal Logistics Network');
            const isEnforced = item.is_active ?? item.isActive ?? true;
            const regions = item.applicable_regions || item.applicableRegions || [];
            const regionList = Array.isArray(regions) ? regions : [regions];

            return (
              <div
                key={item.id}
                className="app-card overflow-hidden transition-shadow hover:shadow-card-hover"
              >
                <div className="flex min-h-[176px] flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${severityStyles.icon}`}>
                        <Icon name={bucket === 'prohibited' ? 'dangerous' : bucket === 'special' ? 'inventory_2' : 'warning'} size={20} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold leading-snug text-on-surface">{itemName}</h4>
                        <p className="mt-1 text-[11px] text-secondary">Applies to <span className="font-semibold text-on-surface">{catName}</span></p>
                      </div>
                    </div>
                    <span className={`max-w-[190px] shrink-0 rounded-full border px-2.5 py-1 text-center text-[10px] font-bold leading-tight ${severityStyles.badge}`}>
                      {formatSeverityLabel(item.severity)}
                    </span>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-secondary">
                    {item.description || 'Strictly prohibited from transportation across all Torkk logistics routes.'}
                  </p>
                  {item.customer_notice || item.customerNotice ? (
                    <p className="mt-3 rounded-lg bg-surface-container-low px-3 py-2 text-[11px] leading-relaxed text-secondary">
                      <span className="font-semibold text-on-surface">Handling guidance: </span>{item.customer_notice || item.customerNotice}
                    </p>
                  ) : null}
                  {regionList.filter(Boolean).length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {regionList.filter(Boolean).map((region) => (
                        <span key={region} className="rounded-md border border-outline-variant/60 bg-surface px-2 py-1 text-[10px] text-secondary">{region}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-outline-variant/60 bg-surface-container-low/40 px-5 py-3 text-[11px]">
                  <span className="text-secondary">Policy ID <strong className="ml-1 font-mono text-on-surface">RES-{item.id}</strong></span>
                  <span className={`flex items-center gap-1 font-semibold ${isEnforced ? 'text-emerald-600 dark:text-emerald-400' : 'text-secondary'}`}>
                    <Icon name={isEnforced ? 'check_circle' : 'pause_circle'} size={14} /> {isEnforced ? 'Enforcement enabled' : 'Enforcement disabled'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
