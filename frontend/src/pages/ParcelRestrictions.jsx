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
      const sev = (r.severity || '').toUpperCase();
      if (severityFilter !== 'all' && sev !== severityFilter) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const name = (r.item_name || r.itemName || '').toLowerCase();
      const desc = (r.description || '').toLowerCase();
      const cat = (r.categoryName || r.category || '').toLowerCase();
      return name.includes(q) || desc.includes(q) || cat.includes(q);
    });
  }, [restrictions, search, severityFilter]);

  return (
    <main className="app-page px-6 sm:px-8 lg:px-10 xl:px-12 2xl:px-14 py-5 lg:py-6 max-w-[1800px] mx-auto space-y-6">
      <PageHeader
        title="Prohibited Goods & Restrictions"
        description="Hazardous materials, restricted commodities, and strict compliance policies enforced on the Torkk logistics network."
        icon="block"
        badge={
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
            {restrictions.length} Restrictions Active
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

      {/* Safety Policy Notice */}
      <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/60 flex items-start gap-3.5">
        <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5 border border-rose-500/20">
          <Icon name="security" size={20} />
        </div>
        <div className="text-xs space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-on-surface">Compliance & Regulatory Governance</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
              Zero Tolerance
            </span>
          </div>
          <p className="text-sm text-secondary leading-relaxed">
            Items classified as PROHIBITED must never be accepted by driver partners or booked via customer apps. Courier partners must visually inspect unsealed packages and report contraband immediately via the SOS / Support escalation workflow.
          </p>
        </div>
      </div>

      {/* Search & Severity Filter Toolbar */}
      <SearchToolbar
        searchQuery={search}
        onSearchChange={setSearch}
        placeholder="Search restricted item, category, or policy…"
        actions={
          <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-container-low border border-outline-variant/60 text-xs font-semibold">
            {['all', 'PROHIBITED', 'RESTRICTED'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeverityFilter(s)}
                className={`px-3 py-1.5 rounded-lg transition-all capitalize ${
                  severityFilter === s
                    ? 'bg-surface text-on-surface shadow-soft font-bold'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                {s === 'all' ? 'All Severities' : formatSeverityLabel(s)}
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isProhibited = (item.severity || '').toUpperCase() === 'PROHIBITED';
            const itemName = item.item_name || item.itemName || 'Restricted Item';
            const catName = item.categoryName || (item.category ? item.category.replace(/_/g, ' ') : 'Universal Logistics Network');

            return (
              <div
                key={item.id}
                className="app-card p-5 sm:p-6 space-y-4 hover:shadow-card-hover transition-all flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isProhibited ? 'bg-rose-500/10 text-rose-600' : 'bg-amber-500/10 text-amber-600'
                      }`}>
                        <Icon name={isProhibited ? 'dangerous' : 'warning'} size={20} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-on-surface leading-snug">{itemName}</h4>
                        <span className="text-[11px] text-secondary font-medium block mt-0.5 capitalize">
                          Applies to: <strong className="text-on-surface">{catName}</strong>
                        </span>
                      </div>
                    </div>
                    <span className={`max-w-[190px] shrink-0 px-2.5 py-1 rounded-full text-[11px] text-center font-bold leading-tight ${
                      isProhibited
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-900'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-900'
                    }`}>
                      {formatSeverityLabel(item.severity)}
                    </span>
                  </div>

                  <p className="text-xs text-secondary leading-relaxed pt-1">
                    {item.description || 'Strictly prohibited from transportation across all Torkk logistics routes.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-outline-variant/60 flex items-center justify-between text-[11px] text-secondary">
                  <span>Policy ID: <strong className="font-mono text-on-surface">#RES-{item.id}</strong></span>
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <Icon name="check_circle" size={14} /> Active Enforcement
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
