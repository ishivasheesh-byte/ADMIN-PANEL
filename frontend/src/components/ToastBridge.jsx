import { useEffect } from 'react'
import { useSocket } from '../contexts/SocketContext'
import { useToast } from '../contexts/ToastContext'

const TYPE_ACTION_LABELS = {
  new_ride:            'View Ride',
  ride_accepted:       'View Ride',
  ride_started:        'Track Ride',
  ride_completed:      'View Details',
  ride_cancelled:      'View Details',
  driver_registered:   'Review Driver',
  driver_approved:     'View Driver',
  driver_rejected:     'Review Driver',
  driver_document_uploaded: 'Review Documents',
  customer_complaint:  'View Complaint',
  complaint_resolved:  'View Details',
  payment_received:    'View Payment',
  payment_failed:      'View Payment',
  payment_refunded:    'View Refund',
  subscription_purchased: 'View Subscription',
  subscription_expired:   'View Details',
  wallet_recharge:     'View Wallet',
  coupon_created:      'View Coupon',
  coupon_expired:      'View Details',
  system_alert:        'View Details',
  server_error:        'View Logs',
  admin_login:         'View Activity',
  maintenance:         'View Details',
}

export default function ToastBridge() {
  const { liveNotifications, dismissNotification } = useSocket()
  const { addToast } = useToast()

  useEffect(() => {
    const last = liveNotifications[0]
    if (!last) return
    const actionLabel = TYPE_ACTION_LABELS[last.type] || 'View Details'
    addToast({
      type: last.type || 'system_alert',
      title: last.title,
      message: last.message,
      targetUrl: last.targetUrl,
      priority: last.priority,
      actionLabel,
    })
  }, [liveNotifications, addToast])

  return null
}
