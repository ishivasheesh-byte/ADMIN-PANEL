const router = require('express').Router();
const { query, param, body } = require('express-validator');
const parcelController = require('../controllers/parcelController');
const { authenticate, authorizePermission } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { upload } = require('../services/uploadService');

// All parcel admin routes require authentication
router.use(authenticate);

// ─── Operational Queries ──────────────────────────────────────
router.get('/', authorizePermission('parcels.read'), [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().trim(),
  query('categoryId').optional().isInt({ min: 1 }),
  query('driverId').optional().isInt({ min: 1 }),
  query('senderPhone').optional().trim(),
  query('receiverPhone').optional().trim(),
  query('settlementStatus').optional().isIn(['unsettled', 'settled', 'failed']),
  query('search').optional().trim(),
  query('dateFrom').optional().isISO8601(),
  query('dateTo').optional().isISO8601(),
  query('sortBy').optional().isIn(['created_at', 'total_fare', 'distance_km', 'status', 'weight_kg']),
  query('sortOrder').optional().isIn(['asc', 'desc', 'ASC', 'DESC']),
  validate,
], parcelController.listParcels);

router.get('/stats', authorizePermission('parcels.read'), parcelController.getStats);
router.get('/dashboard', authorizePermission('parcels.read'), parcelController.getStats);
router.get('/pricing', authorizePermission('parcels.pricing', 'parcels.read'), parcelController.getPricingRules);
router.get('/reports', authorizePermission('parcels.reports', 'parcels.read'), [
  query('dateRange').optional().isIn(['today', '7d', '30d', 'all']),
  query('categoryId').optional().isInt({ min: 1 }),
  query('dateFrom').optional().isISO8601(),
  query('dateTo').optional().isISO8601(),
  validate,
], parcelController.getReports);

// ─── Reference Directories ────────────────────────────────────
router.get('/categories', authorizePermission('parcels.read'), parcelController.getCategories);
router.put('/categories/:id', authorizePermission('parcels.categories'), [
  param('id').isInt({ min: 1 }),
  body('maxWeightKg').optional().isFloat({ min: 0.1 }),
  body('allowedVehicleTypes').optional().isArray(),
  body('requiresProofOfDelivery').optional().isBoolean(),
  body('requiresPickupOtp').optional().isBoolean(),
  body('requiresDeliveryOtp').optional().isBoolean(),
  body('isActive').optional().isBoolean(),
  validate,
], parcelController.updateCategory);

router.get('/pricing-rules', authorizePermission('parcels.pricing'), parcelController.getPricingRules);
router.put('/pricing-rules/:id', authorizePermission('parcels.pricing'), [
  param('id').isInt({ min: 1 }),
  body('baseFare').optional().isFloat({ min: 0 }),
  body('baseDistanceKm').optional().isFloat({ min: 0 }),
  body('perKmRate').optional().isFloat({ min: 0 }),
  body('baseWeightKg').optional().isFloat({ min: 0 }),
  body('perKgRate').optional().isFloat({ min: 0 }),
  body('platformFee').optional().isFloat({ min: 0 }),
  body('waitingChargePerMin').optional().isFloat({ min: 0 }),
  body('peakMultiplier').optional().isFloat({ min: 1.0 }),
  body('cancellationFee').optional().isFloat({ min: 0 }),
  body('returnFeePercent').optional().isFloat({ min: 0, max: 100 }),
  body('isActive').optional().isBoolean(),
  validate,
], parcelController.updatePricingRule);

router.get('/restrictions', authorizePermission('parcels.read'), parcelController.getRestrictions);

// ─── Disputes ─────────────────────────────────────────────────
router.get('/disputes', authorizePermission('parcels.disputes'), [
  query('status').optional().isIn(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED', 'ESCALATED']),
  query('category').optional().trim(),
  query('priority').optional().isIn(['low', 'medium', 'high', 'critical']),
  query('parcelId').optional().isInt({ min: 1 }),
  query('search').optional().trim(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  validate,
], parcelController.listDisputes);

router.put('/disputes/:disputeId', authorizePermission('parcels.disputes'), [
  param('disputeId').isInt({ min: 1 }),
  body('status').optional().isIn(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED', 'ESCALATED']),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical']),
  body('resolutionNotes').optional().trim(),
  body('refundAmount').optional().isFloat({ min: 0 }),
  body('compensationType').optional().isIn(['LOYALTY_COINS_PERK', 'DIRECT_REFUND', 'WALLET_CREDIT']),
  body('coinsGranted').optional().isInt({ min: 0 }),
  validate,
], parcelController.updateDispute);

// ─── Parcel Booking & Detail ──────────────────────────────────
router.post('/', authorizePermission('parcels.create'), [
  body('senderName').trim().notEmpty().withMessage('senderName is required'),
  body('senderPhone').trim().isLength({ min: 7, max: 20 }).withMessage('Valid senderPhone required'),
  body('receiverName').trim().notEmpty().withMessage('receiverName is required'),
  body('receiverPhone').trim().isLength({ min: 7, max: 20 }).withMessage('Valid receiverPhone required'),
  body('categoryId').isInt({ min: 1 }).withMessage('Valid categoryId required'),
  body('vehicleType').optional().isIn(['Bike', 'Auto', 'Cab']),
  body('pickupAddress').trim().notEmpty().withMessage('pickupAddress is required'),
  body('pickupLat').isFloat({ min: -90, max: 90 }).withMessage('Valid pickupLat required'),
  body('pickupLng').isFloat({ min: -180, max: 180 }).withMessage('Valid pickupLng required'),
  body('dropAddress').trim().notEmpty().withMessage('dropAddress is required'),
  body('dropLat').isFloat({ min: -90, max: 90 }).withMessage('Valid dropLat required'),
  body('dropLng').isFloat({ min: -180, max: 180 }).withMessage('Valid dropLng required'),
  body('distanceKm').isFloat({ min: 0 }).withMessage('distanceKm must be >= 0'),
  body('weightKg').isFloat({ min: 0.01 }).withMessage('weightKg must be > 0'),
  body('numberOfPackages').optional().isInt({ min: 1 }),
  body('paymentMethod').optional().isIn(['cash', 'online', 'wallet']),
  validate,
], parcelController.createParcel);

router.get('/:id', authorizePermission('parcels.read'), [
  param('id').isInt({ min: 1 }),
  validate,
], parcelController.getParcel);

router.get('/:id/tracking', authorizePermission('parcels.read'), [
  param('id').isInt({ min: 1 }),
  validate,
], parcelController.getTracking);

router.get('/:id/eligible-drivers', authorizePermission('parcels.assign'), [
  param('id').isInt({ min: 1 }),
  validate,
], parcelController.getEligibleDrivers);

// ─── Dispatch & Driver Assignment ─────────────────────────────
router.post('/:id/assign', authorizePermission('parcels.assign'), [
  param('id').isInt({ min: 1 }),
  body('driverId').isInt({ min: 1 }).withMessage('Valid driverId required'),
  body('remarks').optional().trim(),
  validate,
], parcelController.assignDriver);

router.post('/:id/reassign', authorizePermission('parcels.assign'), [
  param('id').isInt({ min: 1 }),
  body('driverId').isInt({ min: 1 }).withMessage('Valid new driverId required'),
  body('reason').optional().trim(),
  validate,
], parcelController.reassignDriver);

router.post('/:id/assignment-response', authorizePermission('parcels.assign'), [
  param('id').isInt({ min: 1 }),
  body('driverId').isInt({ min: 1 }),
  body('decision').isIn(['accepted', 'rejected']),
  body('reason').optional().trim(),
  validate,
], parcelController.respondToAssignment);

// ─── State Changes & Verifications ────────────────────────────
router.post('/:id/status', authorizePermission('parcels.update'), [
  param('id').isInt({ min: 1 }),
  body('toStatus').notEmpty().withMessage('toStatus is required'),
  body('remarks').optional().trim(),
  validate,
], parcelController.changeStatus);

router.post('/:id/verify-pickup', authorizePermission('parcels.update'), [
  param('id').isInt({ min: 1 }),
  body('otp').isString().isLength({ min: 6, max: 6 }).withMessage('OTP must be exactly 6 digits'),
  body('latitude').optional().isFloat({ min: -90, max: 90 }),
  body('longitude').optional().isFloat({ min: -180, max: 180 }),
  validate,
], parcelController.verifyPickup);

router.post('/:id/verify-delivery', authorizePermission('parcels.update'), [
  param('id').isInt({ min: 1 }),
  body('otp').isString().isLength({ min: 6, max: 6 }).withMessage('OTP must be exactly 6 digits'),
  body('latitude').optional().isFloat({ min: -90, max: 90 }),
  body('longitude').optional().isFloat({ min: -180, max: 180 }),
  validate,
], parcelController.verifyDelivery);

router.post('/:id/proofs', authorizePermission('parcels.update'), [
  upload.single('file'),
  param('id').isInt({ min: 1 }),
  body('proofType').isIn(['otp', 'signature', 'photo', 'receiver_confirmation']),
  validate,
], parcelController.addProof);

router.post('/:id/cancel', authorizePermission('parcels.cancel'), [
  param('id').isInt({ min: 1 }),
  body('reason').optional().trim(),
  validate,
], parcelController.cancelParcel);

router.post('/:id/fail', authorizePermission('parcels.update'), [
  param('id').isInt({ min: 1 }),
  body('reason').optional().trim(),
  validate,
], parcelController.markFailed);

router.post('/:id/return', authorizePermission('parcels.update'), [
  param('id').isInt({ min: 1 }),
  body('reason').optional().trim(),
  validate,
], parcelController.initiateReturn);

// ─── Financial Settlement ─────────────────────────────────────
router.post('/:id/settle', authorizePermission('parcels.update'), [
  param('id').isInt({ min: 1 }),
  validate,
], parcelController.settleParcel);

router.post('/:id/retry-settlement', authorizePermission('parcels.update'), [
  param('id').isInt({ min: 1 }),
  validate,
], parcelController.retrySettlement);

router.post('/:id/disputes', authorizePermission('parcels.disputes'), [
  param('id').isInt({ min: 1 }),
  body('description').trim().isLength({ min: 5 }).withMessage('Description min 5 characters required'),
  body('category').optional().trim(),
  body('claimedAmount').optional().isFloat({ min: 0 }),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical']),
  validate,
], parcelController.createDispute);

module.exports = router;
