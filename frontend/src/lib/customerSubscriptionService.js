/**
 * Customer Subscription Service (Pilot / Client-side Abstraction)
 *
 * NOTE: As per system architecture, customer subscriptions do NOT yet have
 * backend PostgreSQL tables. This service provides a clean, production-like
 * abstraction layer with localStorage caching to allow operations teams to
 * configure and simulate customer commute passes safely.
 */

const STORAGE_KEY_PLANS = 'torkk_customer_subscription_plans';
const STORAGE_KEY_SUBSCRIBERS = 'torkk_customer_subscribers';

export const INITIAL_CUSTOMER_PLANS = [
  {
    id: 'cust_commute_weekly',
    title: 'Torkk Daily Commute Pass',
    target: 'Daily Office Commuters (Mon-Fri)',
    billingCycle: 'weekly',
    price: 199,
    discountBadge: '15% Off Peak',
    status: 'active',
    popular: true,
    benefits: [
      'Flat 15% discount during peak office hours (8-11 AM & 5-8 PM)',
      'Guaranteed zero surge pricing on saved Home-Work routes',
      'Priority driver matching in high-density corridors',
      'Free cancellation up to 3 minutes post booking',
    ],
    savingsEst: '—',
    activeSubscribers: 0,
  },
  {
    id: 'cust_zero_surge_monthly',
    title: 'Zero Surge Club',
    target: 'All-Weather Urban Commuters',
    billingCycle: 'monthly',
    price: 349,
    discountBadge: 'Surge Capped at 1.0x',
    status: 'active',
    popular: false,
    benefits: [
      'Absolute surge cap at 1.0x (Never pay 1.5x - 2.5x surge in rain or rush hours)',
      'Automated retry dispatch if first driver cancels',
      'Waived night-time surcharge (11 PM - 5 AM)',
      'Direct priority helpline connect',
    ],
    savingsEst: '—',
    activeSubscribers: 0,
  },
  {
    id: 'cust_green_fleet_monthly',
    title: 'Green Fleet EV Pass',
    target: 'Sustainability-Focused Riders',
    billingCycle: 'monthly',
    price: 99,
    discountBadge: '10% EV Cashback',
    status: 'active',
    popular: false,
    benefits: [
      '10% instant wallet cashback on 100% Electric auto & cab rides',
      'Exclusive matching with 4.9★+ verified green fleet partners',
      'Monthly verified CO₂ footprint reduction statement',
      'Eco-rider profile badge on rider app',
    ],
    savingsEst: '—',
    activeSubscribers: 0,
  },
  {
    id: 'cust_airport_quarterly',
    title: 'Frequent Flyer Airport Pass',
    target: 'Frequent Business Travelers',
    billingCycle: 'quarterly',
    price: 499,
    discountBadge: 'Toll Passes Included',
    status: 'active',
    popular: false,
    benefits: [
      '2 Free airport expressway toll passes reimbursed per month',
      'Zero wait-time pickup fees at dedicated terminal bays',
      'Complimentary 15-minute flight delay buffer window',
      'Dedicated corporate billing statements',
    ],
    savingsEst: '—',
    activeSubscribers: 0,
  },
];

export const INITIAL_CUSTOMER_SUBSCRIBERS = [];

export const customerSubscriptionService = {
  getPlans() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_PLANS);
      if (stored) return JSON.parse(stored);
    } catch {}
    return INITIAL_CUSTOMER_PLANS;
  },

  updatePlan(planId, updates) {
    const plans = this.getPlans();
    const idx = plans.findIndex((p) => p.id === planId);
    if (idx !== -1) {
      plans[idx] = { ...plans[idx], ...updates, updatedAt: new Date().toISOString() };
      try {
        localStorage.setItem(STORAGE_KEY_PLANS, JSON.stringify(plans));
      } catch {}
      return plans[idx];
    }
    return null;
  },

  resetPlans() {
    try {
      localStorage.removeItem(STORAGE_KEY_PLANS);
    } catch {}
    return INITIAL_CUSTOMER_PLANS;
  },

  getSubscribers() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_SUBSCRIBERS);
      if (stored) return JSON.parse(stored);
    } catch {}
    return INITIAL_CUSTOMER_SUBSCRIBERS;
  },

  getStats() {
    const subscribers = this.getSubscribers();
    const active = subscribers.filter((s) => s.status === 'active');
    const totalSavings = subscribers.reduce((acc, s) => acc + (s.totalSavings || 0), 0);
    const totalRevenue = subscribers.reduce((acc, s) => acc + (s.price || 0), 0);
    return {
      activeSubscribers: active.length,
      totalSubscribers: subscribers.length,
      totalSavings,
      totalRevenue,
      // Ride usage is not part of the client-side pilot data, so do not
      // present a fabricated utilization percentage as a measured metric.
      avgUtilization: '—',
    };
  },
};
