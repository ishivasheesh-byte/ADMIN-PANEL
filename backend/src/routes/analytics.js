const router = require('express').Router();
const analyticsController = require('../controllers/analyticsController');
const { authenticate, authorizePermission } = require('../middleware/auth');

router.use(authenticate);
router.use(authorizePermission('analytics.read'));

// New endpoints with region/period filter support
router.get('/regions', analyticsController.getRegions);
router.get('/summary', analyticsController.getSummary);
router.get('/revenue', analyticsController.getRevenue);
router.get('/completed-rides', analyticsController.getCompletedRides);
router.get('/active-users', analyticsController.getActiveUsers);
router.get('/online-drivers', analyticsController.getOnlineDrivers);
router.get('/pending-verifications', analyticsController.getPendingVerifications);
router.get('/open-tickets', analyticsController.getOpenTickets);
router.get('/live-drivers', analyticsController.getLiveDrivers);
router.get('/booking-pattern', analyticsController.getBookingPattern);
router.get('/top-routes', analyticsController.getTopRoutes);
router.get('/city-breakdown', analyticsController.getCityBreakdown);
router.get('/today-status', analyticsController.getTodayStatus);
router.get('/carbon-emissions', analyticsController.getCarbonEmissions);
router.get('/export', analyticsController.exportReport);

// Existing endpoints preserved for Dashboard.jsx compatibility
router.get('/dashboard', analyticsController.getDashboard);
router.get('/live', analyticsController.getLiveData);
router.get('/peak-hours', analyticsController.getPeakHours);
router.get('/users', analyticsController.getUserGrowth);
router.get('/search', analyticsController.globalSearch);
router.get('/notifications', analyticsController.getNotifications);
router.get('/women-safety', analyticsController.getWomenSafetyAnalytics);

module.exports = router;
