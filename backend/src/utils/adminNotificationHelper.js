const prisma = require('../config/database');
const { getIO } = require('../config/socket');

const NOTIFICATION_TYPES = {
  // ─── Ride Events ──────────────────────────────────────
  new_ride:            { icon: 'local_taxi',     color: '#3B82F6', priority: 'normal'   },
  ride_accepted:       { icon: 'check_circle',   color: '#22C55E', priority: 'normal'   },
  ride_started:        { icon: 'play_arrow',     color: '#F97316', priority: 'normal'   },
  ride_completed:      { icon: 'flag',           color: '#22C55E', priority: 'normal'   },
  ride_cancelled:      { icon: 'cancel',         color: '#EF4444', priority: 'high'     },
  // ─── Driver Events ────────────────────────────────────
  driver_registered:   { icon: 'person_add',     color: '#3B82F6', priority: 'normal'   },
  driver_approved:     { icon: 'verified',       color: '#22C55E', priority: 'normal'   },
  driver_rejected:     { icon: 'person_off',     color: '#EF4444', priority: 'high'     },
  driver_document_uploaded: { icon: 'badge',     color: '#A855F7', priority: 'normal'   },
  // ─── Customer Events ──────────────────────────────────
  customer_complaint:  { icon: 'support_agent',  color: '#F97316', priority: 'high'     },
  complaint_resolved:  { icon: 'checklist',      color: '#22C55E', priority: 'normal'   },
  // ─── Payment Events ───────────────────────────────────
  payment_received:    { icon: 'payments',        color: '#22C55E', priority: 'normal'   },
  payment_failed:      { icon: 'payment',         color: '#EF4444', priority: 'high'     },
  payment_refunded:    { icon: 'currency_rupee',  color: '#F97316', priority: 'normal'   },
  // ─── Subscription Events ──────────────────────────────
  subscription_purchased: { icon: 'card_membership', color: '#A855F7', priority: 'normal' },
  subscription_expired:   { icon: 'card_membership', color: '#F97316', priority: 'normal' },
  // ─── Wallet Events ────────────────────────────────────
  wallet_recharge:     { icon: 'account_balance_wallet', color: '#3B82F6', priority: 'normal' },
  // ─── Coupon Events ────────────────────────────────────
  coupon_created:      { icon: 'local_offer',     color: '#14B8A6', priority: 'low'      },
  coupon_expired:      { icon: 'sell',            color: '#F97316', priority: 'low'      },
  // ─── System Events ────────────────────────────────────
  system_alert:        { icon: 'warning',         color: '#F59E0B', priority: 'critical' },
  server_error:        { icon: 'bug_report',      color: '#DC2626', priority: 'critical' },
  admin_login:         { icon: 'login',           color: '#6366F1', priority: 'low'      },
  // ─── Maintenance ──────────────────────────────────────
  maintenance:         { icon: 'construction',    color: '#F59E0B', priority: 'high'     },
};

function getTargetDefaults(type) {
  const map = {
    new_ride:               { targetSegment: 'ride',       pathPrefix: '/ride-requests' },
    ride_accepted:          { targetSegment: 'ride',       pathPrefix: '/live-rides' },
    ride_started:           { targetSegment: 'ride',       pathPrefix: '/live-rides' },
    ride_completed:         { targetSegment: 'ride',       pathPrefix: '/ride-history' },
    ride_cancelled:         { targetSegment: 'ride',       pathPrefix: '/ride-history' },
    driver_registered:      { targetSegment: 'driver',     pathPrefix: '/driver-verification' },
    driver_approved:        { targetSegment: 'driver',     pathPrefix: '/drivers' },
    driver_rejected:        { targetSegment: 'driver',     pathPrefix: '/driver-verification' },
    driver_document_uploaded: { targetSegment: 'driver',  pathPrefix: '/driver-verification' },
    customer_complaint:     { targetSegment: 'complaint', pathPrefix: '/support' },
    complaint_resolved:     { targetSegment: 'complaint', pathPrefix: '/support' },
    payment_received:       { targetSegment: 'payment',   pathPrefix: '/payments' },
    payment_failed:         { targetSegment: 'payment',   pathPrefix: '/payments' },
    payment_refunded:       { targetSegment: 'payment',   pathPrefix: '/payments' },
    subscription_purchased: { targetSegment: 'subscription', pathPrefix: '/subscriptions' },
    subscription_expired:   { targetSegment: 'subscription', pathPrefix: '/subscriptions' },
    wallet_recharge:        { targetSegment: 'wallet',    pathPrefix: '/wallet' },
    coupon_created:         { targetSegment: 'coupon',    pathPrefix: '/coupons' },
    coupon_expired:         { targetSegment: 'coupon',    pathPrefix: '/coupons' },
    system_alert:           { targetSegment: 'system',    pathPrefix: null },
    server_error:           { targetSegment: 'system',    pathPrefix: null },
    admin_login:            { targetSegment: 'system',    pathPrefix: null },
    maintenance:            { targetSegment: 'system',    pathPrefix: null },
  };
  return map[type] || { targetSegment: 'system', pathPrefix: null };
}

async function createAdminNotification({ type, title, message, targetUrl, adminId, rideId, metadata }) {
  try {
    const typeConfig = NOTIFICATION_TYPES[type] || { icon: 'notifications', color: '#6B7280', priority: 'normal' };
    const target = getTargetDefaults(type);
    // Admin pages currently expose list views rather than nested entity routes.
    // Keep notifications on a real route; appending targetId falls through to the dashboard.
    const url = targetUrl || target.pathPrefix;

    const notification = await prisma.adminNotification.create({
      data: {
        title,
        message,
        type,
        icon: typeConfig.icon,
        priority: typeConfig.priority,
        targetUrl: url,
        adminId: adminId || null,
        rideId: rideId || null,
        metadata: metadata || undefined,
      },
    });

    const io = getIO();
    if (io) {
      const payload = {
        ...notification,
        color: typeConfig.color,
        timestamp: notification.createdAt.getTime(),
      };

      if (adminId) {
        io.to(`admin:${adminId}`).emit('admin:notification:new', payload);
      } else {
        io.to('admin:permission:notifications.read').emit('admin:notification:new', payload);
      }
    }

    return notification;
  } catch (error) {
    console.error('Failed to create admin notification:', error.message);
    return null;
  }
}

async function createNotificationForAllAdmins({ type, title, message, targetUrl, rideId, metadata }) {
  try {
    const admins = await prisma.admin.findMany({
      where: { isActive: true },
      select: { id: true },
    });

    const results = await Promise.allSettled(
      admins.map((a) =>
        createAdminNotification({ type, title, message, targetUrl, adminId: a.id, rideId, metadata })
      )
    );

    return results.filter((r) => r.status === 'fulfilled' && r.value).map((r) => r.value);
  } catch (error) {
    console.error('Failed to create notification for all admins:', error.message);
    return [];
  }
}

module.exports = { createAdminNotification, createNotificationForAllAdmins, NOTIFICATION_TYPES };
