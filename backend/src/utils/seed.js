require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const CITIES = ['Delhi', 'Ghaziabad', 'Faridabad', 'Gurgaon', 'Noida', 'Greater Noida'];

const CUSTOMERS = [
  { name: 'Ananya Iyer', gender: 'female' },
  { name: 'Priyanka Sharma', gender: 'female' },
  { name: 'Aditi Rao', gender: 'female' },
  { name: 'Meera Deshmukh', gender: 'female' },
  { name: 'Kavita Nair', gender: 'female' },
  { name: 'Sonia Jaiswal', gender: 'female' },
  { name: 'Anita Kumari', gender: 'female' },
  { name: 'Ritu Tiwari', gender: 'female' },
  { name: 'Neha Gupta', gender: 'female' },
  { name: 'Megha Singh', gender: 'female' },
  { name: 'Deepika Reddy', gender: 'female' },
  { name: 'Rahul Sharma', gender: 'male' },
  { name: 'Amit Patel', gender: 'male' },
  { name: 'Vikram Singh', gender: 'male' },
  { name: 'Suresh Kumar', gender: 'male' },
  { name: 'Rajesh Gupta', gender: 'male' },
  { name: 'Arjun Mehta', gender: 'male' },
  { name: 'Karthik Nair', gender: 'male' },
  { name: 'Sanjay Desai', gender: 'male' },
  { name: 'Manish Tiwari', gender: 'male' },
];

const DRIVERS = [
  { name: 'Fatima Sheikh', gender: 'female' },
  { name: 'Lakshmi Devi', gender: 'female' },
  { name: 'Meera Patel', gender: 'female' },
  { name: 'Sunita Devi', gender: 'female' },
  { name: 'Geeta Kumari', gender: 'female' },
  { name: 'Parvathi Nair', gender: 'female' },
  { name: 'Jyoti Singh', gender: 'female' },
  { name: 'Rajesh Kumar', gender: 'male' },
  { name: 'Suresh Reddy', gender: 'male' },
  { name: 'Mohammed Irfan', gender: 'male' },
  { name: 'Vikram Thapa', gender: 'male' },
  { name: 'Anil Sharma', gender: 'male' },
  { name: 'Deepak Joshi', gender: 'male' },
  { name: 'Prakash Nair', gender: 'male' },
  { name: 'Tauseef Khan', gender: 'male' },
];

const VEHICLES = [
  { make: 'Suzuki', model: 'Swift', type: 'hatchback' },
  { make: 'Hyundai', model: 'i20', type: 'hatchback' },
  { make: 'Tata', model: 'Nexon EV', type: 'suv' },
  { make: 'Honda', model: 'Amaze', type: 'sedan' },
  { make: 'Mahindra', model: 'XUV400', type: 'suv' },
  { make: 'Tata', model: 'Tiago EV', type: 'hatchback' },
  { make: 'MG', model: 'Comet EV', type: 'hatchback' },
  { make: 'Hyundai', model: 'Venue', type: 'suv' },
];

const ORIGINS = [
  'Connaught Place', 'Koramangala', 'Indiranagar', 'Andheri West', 'HSR Layout',
  'Banjara Hills', 'Salt Lake', 'Viman Nagar', 'JP Nagar', 'Powai',
  'Whitefield', 'Electronic City', 'Marine Drive', 'Bandra West', 'Gachibowli',
];
const DESTINATIONS = [
  'Saket Metro', 'Cyber Hub', 'Noida Sec 18', 'MG Road', 'Koramangala',
  'Airport Terminal 2', ' railway Station', 'Brigade Road', 'Hinjewadi', 'Mindspace',
  'HITEC City', 'Manyata Tech Park', 'Lower Parel', 'Worli', 'Majestic',
];

const SUPPORT_SUBJECTS = [
  'App Crash Issue', 'Payment Not Reflecting', 'Driver Rude Behavior', 'Safety Concern',
  'Refund Not Received', 'Coupon Not Working', 'Ride Cancelled Unfairly', 'Lost Item in Cab',
  'App Loading Slow', 'Account Suspended Error',
];

function random(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randomInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randomFloat(min, max, dec = 2) { return parseFloat((Math.random() * (max - min) + min).toFixed(dec)); }
function randomDate(start, end) { return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime())); }
function addDays(date, days) { const d = new Date(date); d.setDate(d.getDate() + days); return d; }

async function main() {
  console.log('Seeding database...\n');

  // Clean existing data
  await prisma.$executeRaw`TRUNCATE TABLE ticket_responses, support_tickets, notification_recipients, notifications, coupon_redemptions, coupons, driver_wallet_transactions, driver_wallets, driver_subscriptions, wallet_transactions, wallets, payments, ride_locations, rides, driver_documents, vehicles, drivers, customers, admin_activity_logs, refresh_tokens, role_permissions, permissions, roles, admins RESTART IDENTITY CASCADE`;

  // ─── Roles ────────────────────────────────────────────────────
  console.log('Creating roles...');
  const superAdminRole = await prisma.role.create({ data: { name: 'super_admin', description: 'Full access', isSystem: true } });
  const opsManagerRole = await prisma.role.create({ data: { name: 'operations_manager', description: 'Day-to-day operations', isSystem: true } });
  const viewerRole = await prisma.role.create({ data: { name: 'analytics_viewer', description: 'Read-only analytics', isSystem: true } });

  // Create all permissions
  const { PERMISSIONS } = require('../config/constants');
  const permRecords = {};
  for (const permName of Object.values(PERMISSIONS)) {
    const [module] = permName.split('.');
    const p = await prisma.permission.create({ data: { name: permName, module, description: permName } });
    permRecords[permName] = p.id;
  }

  // Give super_admin all permissions
  const allPermIds = Object.values(permRecords);
  await prisma.rolePermission.createMany({
    data: allPermIds.map((pid) => ({ roleId: superAdminRole.id, permissionId: pid })),
  });

  // Give operations_manager relevant permissions
  const opsPerms = ['customers.read', 'customers.update', 'customers.suspend', 'drivers.read', 'drivers.update', 'drivers.suspend', 'rides.read', 'rides.create', 'rides.update', 'rides.cancel', 'kyc.read', 'tracking.read', 'support.read', 'support.create', 'support.update', 'support.reply', 'payments.read', 'analytics.read', 'notifications.read', 'notifications.create', 'notifications.send', 'coupons.read'];
  await prisma.rolePermission.createMany({
    data: opsPerms.filter((p) => permRecords[p]).map((p) => ({ roleId: opsManagerRole.id, permissionId: permRecords[p] })),
  });

  // Give analytics_viewer only analytics
  await prisma.rolePermission.createMany({
    data: [{ roleId: viewerRole.id, permissionId: permRecords['analytics.read'] }],
  });
  console.log(`  Roles and permissions created`);

  // ─── Admins ──────────────────────────────────────────────────
  console.log('Creating admins...');
  const adminPasswordHash = await bcrypt.hash('admin123', 12);
  const admins = await Promise.all([
    prisma.admin.create({ data: { email: 'admin@torkk.com', passwordHash: adminPasswordHash, name: 'Torkk Admin', roleId: superAdminRole.id } }),
    prisma.admin.create({ data: { email: 'manager@torkk.com', passwordHash: adminPasswordHash, name: 'Priya Manager', roleId: opsManagerRole.id } }),
    prisma.admin.create({ data: { email: 'viewer@torkk.com', passwordHash: adminPasswordHash, name: 'Rohit Viewer', roleId: viewerRole.id } }),
  ]);
  console.log(`  ${admins.length} admins created`);

  // ─── Customers ───────────────────────────────────────────────
  console.log('Creating customers...');
  const customerPasswordHash = await bcrypt.hash('customer123', 12);
  const customerRecords = [];
  for (const { name, gender } of CUSTOMERS) {
    const firstName = name.split(' ')[0].toLowerCase();
    const c = await prisma.customer.create({
      data: {
        name,
        email: `${firstName}@example.com`,
        phone: `+91 ${randomInt(70000, 99999)} ${randomInt(10000, 99999)}`,
        passwordHash: customerPasswordHash,
        city: random(CITIES),
        gender,
        status: Math.random() > 0.15 ? 'active' : (Math.random() > 0.5 ? 'suspended' : 'inactive'),
        isVerified: Math.random() > 0.1,
        aadhaarVerified: Math.random() > 0.2,
        avgRating: randomFloat(3.5, 5.0),
        totalRides: randomInt(5, 200),
        createdAt: randomDate(new Date('2024-01-01'), new Date('2025-12-01')),
      },
    });
    customerRecords.push(c);
  }
  console.log(`  ${customerRecords.length} customers created`);

  // ─── Drivers ─────────────────────────────────────────────────
  console.log('Creating drivers...');
  const driverPasswordHash = await bcrypt.hash('driver123', 12);
  const driverRecords = [];
  for (let i = 0; i < DRIVERS.length; i++) {
    const { name, gender } = DRIVERS[i];
    const firstName = name.split(' ')[0].toLowerCase();
    const vehicle = random(VEHICLES);
    const plateState = random(['KA', 'MH', 'DL', 'TS', 'TN', 'KL']);
    const d = await prisma.driver.create({
      data: {
        name,
        driverCode: `DRV-${String(i + 1).padStart(4, '0')}`,
        email: `${firstName}.driver@example.com`,
        phone: `+91 ${randomInt(70000, 99999)} ${randomInt(10000, 99999)}`,
        passwordHash: driverPasswordHash,
        region: 'Delhi NCR',
        city: random(CITIES),
        gender,
        status: random(['online', 'online', 'online', 'offline', 'suspended']),
        isVerified: Math.random() > 0.25,
        avgRating: 0,
        totalRides: 0,
        totalEarnings: 0,
        createdAt: randomDate(new Date('2024-01-01'), new Date('2025-12-01')),
        vehicle: {
          create: {
            make: vehicle.make,
            model: vehicle.model,
            year: randomInt(2020, 2025),
            color: random(['White', 'Black', 'Silver', 'Red', 'Blue', 'Grey']),
            plateNumber: `${plateState} ${randomInt(1, 99)} ${String.fromCharCode(65 + randomInt(0, 25))}${String.fromCharCode(65 + randomInt(0, 25))} ${randomInt(1000, 9999)}`,
            vehicleType: vehicle.type,
          },
        },
      },
    });
    driverRecords.push(d);
  }
  console.log(`  ${driverRecords.length} drivers created`);

  // ─── Driver Documents ────────────────────────────────────────
  console.log('Creating driver documents...');
  const docTypes = ['license', 'aadhaar', 'rc_book', 'police_clearance'];
  let docCount = 0;
  for (const driver of driverRecords) {
    for (const docType of docTypes) {
      const isVerified = driver.isVerified;
      await prisma.driverDocument.create({
        data: {
          driverId: driver.id,
          documentType: docType,
          documentUrl: `https://storage.torkk.com/docs/${driver.id}/${docType}.pdf`,
          status: isVerified ? 'approved' : (Math.random() > 0.5 ? 'pending' : (Math.random() > 0.5 ? 'approved' : 're_upload')),
          reviewedAt: isVerified ? randomDate(new Date('2024-06-01'), new Date()) : null,
        },
      });
      docCount++;
    }
  }
  console.log(`  ${docCount} driver documents created`);

  // ─── Rides ───────────────────────────────────────────────────
  console.log('Creating rides...');
  const rideRecords = [];

  // Pre-create 8 in_progress rides with known drivers and locations
  const onlineDrivers = driverRecords.filter((d) => d.status === 'online');
  const inProgressRides = [];
  const BANGALORE_ROUTES = [
    { origin: { lat: 12.9716, lng: 77.5946, addr: 'MG Road, Bangalore' }, dest: { lat: 12.9226, lng: 77.6474, addr: 'HSR Layout, Bangalore' } },
    { origin: { lat: 12.9352, lng: 77.6245, addr: 'Koramangala, Bangalore' }, dest: { lat: 13.0358, lng: 77.5970, addr: 'Hebbal, Bangalore' } },
    { origin: { lat: 12.9698, lng: 77.7500, addr: 'Whitefield, Bangalore' }, dest: { lat: 12.9170, lng: 77.6228, addr: 'Jayanagar, Bangalore' } },
    { origin: { lat: 13.0012, lng: 77.5686, addr: 'Rajajinagar, Bangalore' }, dest: { lat: 12.9144, lng: 77.6446, addr: 'BTM Layout, Bangalore' } },
    { origin: { lat: 12.9857, lng: 77.6974, addr: 'Indiranagar, Bangalore' }, dest: { lat: 13.0107, lng: 77.5548, addr: 'Peenya Industrial Area, Bangalore' } },
    { origin: { lat: 12.9592, lng: 77.6974, addr: 'CV Raman Nagar, Bangalore' }, dest: { lat: 12.8438, lng: 77.6613, addr: 'Electronic City, Bangalore' } },
    { origin: { lat: 13.0278, lng: 77.6476, addr: 'Manyata Tech Park, Bangalore' }, dest: { lat: 12.9116, lng: 77.6103, addr: 'Banashankari, Bangalore' } },
    { origin: { lat: 12.9884, lng: 77.5560, addr: 'Nagarbhavi, Bangalore' }, dest: { lat: 12.9784, lng: 77.5720, addr: 'Vijayanagar, Bangalore' } },
    { origin: { lat: 13.0070, lng: 77.5656, addr: 'Yeshwanthpur, Bangalore' }, dest: { lat: 12.9245, lng: 77.6518, addr: 'Koramangala 5th Block, Bangalore' } },
    { origin: { lat: 12.9141, lng: 77.5067, addr: 'Kengeri Satellite Town, Bangalore' }, dest: { lat: 12.9780, lng: 77.5726, addr: 'Town Hall, Bangalore' } },
  ];

  for (let i = 0; i < Math.min(10, onlineDrivers.length); i++) {
    const route = BANGALORE_ROUTES[i];
    const driver = onlineDrivers[i];
    const customer = random(customerRecords);
    const createdAt = randomDate(new Date(Date.now() - 3600000), new Date());
    const fare = randomFloat(150, 600);
    const rideType = driver.gender === 'female' && customer.gender === 'female' ? 'female_safe' : 'standard';
    const ride = await prisma.ride.create({
      data: {
        rideNumber: `RK-${1200 + i}`,
        customerId: customer.id,
        driverId: driver.id,
        status: 'in_progress',
        rideType,
        originAddress: route.origin.addr,
        originLat: route.origin.lat,
        originLng: route.origin.lng,
        destAddress: route.dest.addr,
        destLat: route.dest.lat,
        destLng: route.dest.lng,
        fareEstimate: fare,
        distance: randomFloat(3, 20),
        duration: randomInt(10, 45),
        paymentMethod: random(['wallet', 'upi', 'card', 'cash']),
        requestedAt: createdAt,
        createdAt,
      },
    });
    rideRecords.push(ride);
    inProgressRides.push({ ride, driver, route });
  }

  // Create RideLocation records for in_progress rides (breadcrumb trail)
  console.log('  Creating ride locations for in_progress rides...');
  for (const { ride, route } of inProgressRides) {
    const points = 8;
    for (let j = 0; j < points; j++) {
      const progress = j / (points - 1);
      const lat = route.origin.lat + (route.dest.lat - route.origin.lat) * progress + (Math.random() - 0.5) * 0.002;
      const lng = route.origin.lng + (route.dest.lng - route.origin.lng) * progress + (Math.random() - 0.5) * 0.002;
      await prisma.rideLocation.create({
        data: {
          rideId: ride.id,
          lat,
          lng,
          speed: randomFloat(15, 45),
          heading: Math.atan2(route.dest.lng - route.origin.lng, route.dest.lat - route.origin.lat) * (180 / Math.PI),
          recordedAt: new Date(Date.now() - (points - j) * 30000),
        },
      });
    }
  }
  console.log(`  ${inProgressRides.length * 8} ride locations created`);

  // Create remaining rides (completed/cancelled/driver_assigned)
  for (let i = 0; i < 200; i++) {
    const customer = random(customerRecords);
    const driver = random(driverRecords);
    const status = random(['completed', 'completed', 'completed', 'completed', 'completed', 'cancelled', 'driver_assigned', 'completed']);
    const fare = randomFloat(100, 800);
    const origin = random(ORIGINS);
    const dest = random(DESTINATIONS);
    const createdAt = randomDate(new Date('2024-06-01'), new Date());

    const cancelledFields = status === 'cancelled'
      ? { cancelledBy: random(['customer', 'driver']), cancelReason: random(['Change of plans', 'Driver too far', 'App issue', 'Emergency']) }
      : {};

    const ride = await prisma.ride.create({
      data: {
        rideNumber: `RK-${1000 + i}`,
        customerId: customer.id,
        driverId: driver.id,
        status,
        rideType: random(['standard', 'standard', 'standard', 'female_safe', 'female_safe', 'standard']),
        originAddress: origin,
        originLat: randomFloat(12.9, 13.1),
        originLng: randomFloat(77.4, 77.8),
        destAddress: dest,
        destLat: randomFloat(12.9, 13.1),
        destLng: randomFloat(77.4, 77.8),
        fareEstimate: fare,
        fareFinal: status === 'completed' ? fare : null,
        distance: randomFloat(2, 35),
        duration: randomInt(10, 90),
        paymentMethod: random(['wallet', 'upi', 'card', 'cash']),
        ...cancelledFields,
        rating: status === 'completed' ? randomInt(3, 5) : null,
        requestedAt: createdAt,
        completedAt: status === 'completed' ? new Date(createdAt.getTime() + randomInt(10, 60) * 60000) : null,
        createdAt,
      },
    });
    rideRecords.push(ride);
  }
  console.log(`  ${rideRecords.length} rides created`);

  // ─── Driver Ratings ────────────────────────────────────────
  console.log('Creating driver ratings...');
  let ratingCount = 0;
  const completedRides = rideRecords.filter((r) => r.status === 'completed' && r.driverId && r.rating);
  for (const ride of completedRides) {
    await prisma.driverRating.create({
      data: {
        driverId: ride.driverId,
        customerId: ride.customerId,
        rideId: ride.id,
        rating: ride.rating,
        feedback: random([null, null, 'Great ride', 'Good driving', 'Smooth trip', 'Friendly driver', 'Safe driving', null]),
      },
    });
    ratingCount++;
  }
  console.log(`  ${ratingCount} driver ratings created`);

  // Recalculate avgRating for each driver from actual ratings
  console.log('Recalculating driver average ratings...');
  for (const driver of driverRecords) {
    const avg = await prisma.driverRating.aggregate({ where: { driverId: driver.id }, _avg: { rating: true } });
    await prisma.driver.update({ where: { id: driver.id }, data: { avgRating: avg._avg.rating || 0 } });
  }
  console.log('  Driver average ratings updated');

  // Recalculate totalEarnings and totalRides for each driver from actual rides
  console.log('Recalculating driver earnings from completed rides...');
  for (const driver of driverRecords) {
    const completedForDriver = rideRecords.filter((r) => r.driverId === driver.id && r.status === 'completed');
    const totalEarnings = completedForDriver.reduce((sum, r) => {
      const platformFee = r.fareFinal * 0.2;
      return sum + (r.fareFinal - platformFee);
    }, 0);
    await prisma.driver.update({
      where: { id: driver.id },
      data: { totalEarnings, totalRides: completedForDriver.length },
    });
  }
  console.log('  Driver earnings updated');

  // ─── Payments ────────────────────────────────────────────────
  console.log('Creating payments...');
  let paymentCount = 0;
  for (const ride of rideRecords.filter((r) => r.status === 'completed')) {
    const fee = ride.fareFinal * 0.2;
    await prisma.payment.create({
      data: {
        transactionId: `TXN-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
        rideId: ride.id,
        customerId: ride.customerId,
        driverId: ride.driverId,
        type: 'ride_payment',
        amount: ride.fareFinal,
        fee,
        netAmount: ride.fareFinal - fee,
        method: random(['wallet', 'upi', 'card', 'cash']),
        status: 'completed',
      },
    });
    paymentCount++;
  }
  // Add some extra payments
  for (let i = 0; i < 20; i++) {
    const types = ['wallet_topup', 'withdrawal', 'refund', 'driver_payout'];
    const type = random(types);
    const customer = random(customerRecords);
    const driver = random(driverRecords);
    const amount = randomFloat(100, 2000);

    await prisma.payment.create({
      data: {
        transactionId: `TXN-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
        customerId: type !== 'driver_payout' ? customer.id : null,
        driverId: type === 'driver_payout' ? driver.id : null,
        type,
        amount,
        fee: 0,
        netAmount: amount,
        method: random(['upi', 'card', 'bank_transfer']),
        status: random(['completed', 'completed', 'pending']),
        description: type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      },
    });
    paymentCount++;
  }
  console.log(`  ${paymentCount} payments created`);

  // ─── Wallets ─────────────────────────────────────────────────
  console.log('Creating wallets...');
  let walletCount = 0;
  for (const customer of customerRecords) {
    if (Math.random() > 0.3) {
      const balance = randomFloat(0, 5000);
      const wallet = await prisma.wallet.create({
        data: { customerId: customer.id, balance },
      });

      // Add some wallet transactions
      const txCount = randomInt(1, 5);
      let currentBalance = balance;
      for (let i = 0; i < txCount; i++) {
        const type = random(['topup', 'payment', 'bonus']);
        const amount = randomFloat(50, 500);
        currentBalance += amount;
        await prisma.walletTransaction.create({
          data: {
            walletId: wallet.id,
            customerId: customer.id,
            type,
            amount,
            balanceAfter: currentBalance,
            method: random(['upi', 'card', null]),
            status: 'completed',
            description: type === 'topup' ? 'Wallet top-up' : type === 'payment' ? 'Ride payment' : 'Bonus credit',
          },
        });
      }
      walletCount++;
    }
  }
  console.log(`  ${walletCount} wallets created`);

  // ─── Coupons ─────────────────────────────────────────────────
  console.log('Creating coupons...');
  const couponData = [
    { code: 'WELCOME50', description: 'Welcome discount for new users', discountType: 'percentage', discountValue: 50, maxDiscount: 100, minFare: 150, maxUsage: 1000 },
    { code: 'FIRSTFREE', description: 'First ride free up to ₹150', discountType: 'fixed', discountValue: 150, maxUsage: 500 },
    { code: 'WOMEN20', description: '20% off on all rides this week', discountType: 'percentage', discountValue: 20, maxDiscount: 80, minFare: 100, maxUsage: 2000 },
    { code: 'SAFE100', description: 'Flat ₹100 off for safety pledge riders', discountType: 'fixed', discountValue: 100, minFare: 200, maxUsage: 300 },
    { code: 'FESTIVE30', description: 'Festival season special - 30% off', discountType: 'percentage', discountValue: 30, maxDiscount: 150, minFare: 250, maxUsage: 1500 },
    { code: 'referFriend', description: 'Refer a friend and get ₹75 off', discountType: 'fixed', discountValue: 75, minFare: 100, maxUsage: 800 },
  ];

  const coupons = [];
  for (const c of couponData) {
    const coupon = await prisma.coupon.create({
      data: {
        ...c,
        status: Math.random() > 0.2 ? 'active' : 'expired',
        validFrom: new Date('2024-01-01'),
        validUntil: randomDate(new Date('2025-06-01'), new Date('2026-12-31')),
        currentUsage: randomInt(10, 300),
        applicableCity: Math.random() > 0.5 ? random(CITIES) : null,
      },
    });
    coupons.push(coupon);
  }
  console.log(`  ${coupons.length} coupons created`);

  // ─── Notifications ───────────────────────────────────────────
  console.log('Creating notifications...');
  const notifData = [
    { title: 'Welcome to Torkk!', message: 'Thank you for joining our safe ride platform.', type: 'info', channel: 'push', status: 'sent' },
    { title: 'Monsoon Safety Alert', message: 'Heavy rains expected. Stay safe and drive carefully.', type: 'alert', channel: 'sms', status: 'sent' },
    { title: '50% Off Weekend Rides', message: 'Use code WEEKEND50 for flat 50% off on weekend rides.', type: 'promo', channel: 'push', status: 'sent' },
    { title: 'System Maintenance', message: 'Scheduled maintenance on Sunday 2 AM-4 AM IST.', type: 'system', channel: 'email', status: 'sent' },
    { title: 'New Feature: SOS Button', message: 'Update your app to use our enhanced SOS safety feature.', type: 'info', channel: 'push', status: 'draft' },
    { title: 'Driver Payout Delayed', message: 'Payouts will be processed within 24 hours due to bank holiday.', type: 'alert', channel: 'sms', status: 'scheduled' },
    { title: 'Refer & Earn ₹100', message: 'Invite friends and earn ₹100 for each successful referral.', type: 'promo', channel: 'push', status: 'sent' },
  ];

  for (const n of notifData) {
    const sentAt = n.status === 'sent' ? randomDate(new Date('2025-01-01'), new Date()) : null;
    const totalSent = sentAt ? randomInt(500, 14000) : 0;
    await prisma.notification.create({
      data: {
        ...n,
        targetAudience: 'all_customers',
        totalSent,
        totalDelivered: Math.round(totalSent * 0.95),
        totalOpened: Math.round(totalSent * 0.4),
        totalFailed: Math.round(totalSent * 0.02),
        sentAt,
        createdById: admins[0].id,
      },
    });
  }
  console.log(`  ${notifData.length} notifications created`);

  // ─── Support Tickets ─────────────────────────────────────────
  console.log('Creating support tickets...');
  for (let i = 0; i < 25; i++) {
    const customer = random(customerRecords);
    const status = random(['open', 'open', 'in_progress', 'resolved', 'closed']);
    const priority = random(['high', 'medium', 'medium', 'low']);
    const createdAt = randomDate(new Date('2025-01-01'), new Date());

    const ticket = await prisma.supportTicket.create({
      data: {
        ticketNumber: `TK-${4000 + i}`,
        subject: random(SUPPORT_SUBJECTS),
        description: 'Customer reported an issue that needs immediate attention. Please review and resolve.',
        category: random(['app_crash', 'payment_issue', 'ride_issue', 'safety', 'account', 'other']),
        priority,
        status,
        customerType: 'customer',
        customerId: customer.id,
        assignedToId: status !== 'open' ? random(admins).id : null,
        resolvedAt: (status === 'resolved' || status === 'closed') ? randomDate(createdAt, new Date()) : null,
        closedAt: status === 'closed' ? randomDate(createdAt, new Date()) : null,
        createdAt,
      },
    });

    // Add some responses
    const responseCount = randomInt(0, 3);
    for (let j = 0; j < responseCount; j++) {
      await prisma.ticketResponse.create({
        data: {
          ticketId: ticket.id,
          senderType: j % 2 === 0 ? 'admin' : 'customer',
          senderId: j % 2 === 0 ? random(admins).id : customer.id,
          message: j % 2 === 0 ? 'We are looking into this issue. Will update you shortly.' : 'Please resolve this as soon as possible.',
          createdAt: new Date(createdAt.getTime() + (j + 1) * 3600000),
        },
      });
    }
  }
  console.log('  25 support tickets created');

  // ─── Driver Wallets ──────────────────────────────────────────
  console.log('Creating driver wallets...');
  const walletDrivers = driverRecords.filter(() => Math.random() < 0.5);
  let driverWalletCount = 0;
  let driverTxCount = 0;

  const SUBSCRIPTION_PLANS = [
    { vehicleType: 'bike', planType: 'daily', price: 35 },
    { vehicleType: 'bike', planType: 'weekly', price: 99 },
    { vehicleType: 'bike', planType: 'monthly', price: 249 },
    { vehicleType: 'auto', planType: 'daily', price: 49 },
    { vehicleType: 'auto', planType: 'weekly', price: 149 },
    { vehicleType: 'auto', planType: 'monthly', price: 329 },
    { vehicleType: 'cab_ev', planType: 'daily', price: 89 },
    { vehicleType: 'cab_ev', planType: 'weekly', price: 249 },
    { vehicleType: 'cab_ev', planType: 'monthly', price: 579 },
    { vehicleType: 'cab', planType: 'daily', price: 129 },
    { vehicleType: 'cab', planType: 'weekly', price: 329 },
    { vehicleType: 'cab', planType: 'monthly', price: 749 },
    { vehicleType: 'cab_xl', planType: 'daily', price: 149 },
    { vehicleType: 'cab_xl', planType: 'weekly', price: 499 },
    { vehicleType: 'cab_xl', planType: 'monthly', price: 999 },
  ];

  for (const driver of walletDrivers) {
    const balance = randomFloat(500, 5000);
    const wallet = await prisma.driverWallet.create({
      data: { driverId: driver.id, balance },
    });

    let currentBalance = balance;
    const txCount = randomInt(2, 5);
    for (let i = 0; i < txCount; i++) {
      const type = random(['earning', 'earning', 'earning', 'withdrawal']);
      const amount = randomFloat(50, 500);
      if (type === 'earning') {
        currentBalance += amount;
      } else {
        currentBalance = Math.max(0, currentBalance - amount);
      }
      await prisma.driverWalletTransaction.create({
        data: {
          walletId: wallet.id,
          driverId: driver.id,
          type,
          amount,
          balanceAfter: currentBalance,
          method: type === 'earning' ? 'ride_payment' : 'bank_transfer',
          status: 'completed',
          description: type === 'earning' ? 'Ride earning' : 'Wallet withdrawal',
        },
      });
      driverTxCount++;
    }
    driverWalletCount++;
  }
  console.log(`  ${driverWalletCount} driver wallets created with ${driverTxCount} transactions`);

  // ─── Driver Subscriptions ────────────────────────────────────
  console.log('Creating driver subscriptions...');
  let subCount = 0;
  for (const driver of driverRecords) {
    const roll = Math.random();
    if (roll < 0.2) continue;

    const vehicleType = random(['bike', 'auto', 'cab_ev', 'cab', 'cab_xl']);
    const plan = random(SUBSCRIPTION_PLANS.filter((p) => p.vehicleType === vehicleType));

    const now = new Date();
    const isActive = roll < 0.8;
    const startDate = randomDate(new Date('2025-06-01'), isActive ? now : new Date('2025-12-01'));

    let expiryDate;
    if (isActive) {
      const days = plan.planType === 'daily' ? 1 : plan.planType === 'weekly' ? 7 : 30;
      expiryDate = addDays(startDate, days);
      if (expiryDate < now) expiryDate = new Date(now.getTime() + days * 86400000);
    } else {
      expiryDate = addDays(startDate, plan.planType === 'daily' ? 1 : plan.planType === 'weekly' ? 7 : 30);
    }

    await prisma.driverSubscription.create({
      data: {
        driverId: driver.id,
        vehicleType: plan.vehicleType,
        planType: plan.planType,
        price: plan.price,
        startDate,
        expiryDate,
        status: isActive ? 'active' : 'expired',
        paymentMethod: random(['wallet', 'upi', 'card', 'cash']),
        autoRenew: Math.random() > 0.7,
      },
    });
    subCount++;
  }
  console.log(`  ${subCount} driver subscriptions created`);

  console.log('\nSeed complete!');
  console.log('\nLogin credentials:');
  console.log('  Admin:  admin@torkk.com / admin123');
  console.log('  Manager: manager@torkk.com / admin123');
  console.log('  Viewer:  viewer@torkk.com / admin123');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
