const prisma = require('../config/database');

const DEFAULT_REGION = 'Delhi NCR';

const DEFAULT_VEHICLE_FARES = [
  {
    vehicleType: 'Bike',
    baseFare: 15,
    perKm: 11,
    specialRuleEnabled: true,
    specialDistance: 3,
    specialBaseFare: 9,
    specialPerKm: 7,
  },
  {
    vehicleType: 'Auto',
    baseFare: 25,
    perKm: 13,
    specialRuleEnabled: false,
  },
  {
    vehicleType: 'Cab',
    baseFare: 35,
    perKm: 20,
    specialRuleEnabled: false,
  },
  {
    vehicleType: 'Cab XL',
    baseFare: 40,
    perKm: 15,
    specialRuleEnabled: false,
  },
  {
    vehicleType: 'Cab XXL',
    baseFare: 75,
    perKm: 24,
    specialRuleEnabled: false,
  },
];

const DEFAULT_REGION_SETTINGS = {
  waitingCharge: 1,
  freeWaitingMinutes: 4,
  nightChargeEnabled: true,
  nightPercentage: 10,
  nightStartTime: '23:00',
  nightEndTime: '05:00',
  platformFeeMin: 21,
  platformFeeMax: 23,
  mcdActual: true,
  tollMode: 'fixed',
  fixedTollAmount: 100,
  parkingActual: true,
};

const DEFAULT_TOLL_ROUTES = [
  { fromCity: 'Delhi',        toCity: 'Gurgaon',      tollAmount: 100, isTollApplicable: true },
  { fromCity: 'Gurgaon',      toCity: 'Delhi',        tollAmount: 100, isTollApplicable: true },
  { fromCity: 'Delhi',        toCity: 'Faridabad',    tollAmount: 100, isTollApplicable: true },
  { fromCity: 'Faridabad',    toCity: 'Delhi',        tollAmount: 100, isTollApplicable: true },
  { fromCity: 'Noida',        toCity: 'Gurgaon',      tollAmount: 100, isTollApplicable: true },
  { fromCity: 'Gurgaon',      toCity: 'Noida',        tollAmount: 100, isTollApplicable: true },
  { fromCity: 'Faridabad',    toCity: 'Gurgaon',      tollAmount: 100, isTollApplicable: true },
  { fromCity: 'Gurgaon',      toCity: 'Faridabad',    tollAmount: 100, isTollApplicable: true },
];

async function seedFare() {
  console.log('Seeding fare configuration...');

  for (const vf of DEFAULT_VEHICLE_FARES) {
    await prisma.vehicleFare.upsert({
      where: { region_vehicleType: { region: DEFAULT_REGION, vehicleType: vf.vehicleType } },
      update: {
        baseFare: vf.baseFare,
        perKm: vf.perKm,
        specialRuleEnabled: vf.specialRuleEnabled,
        specialDistance: vf.specialDistance ?? null,
        specialBaseFare: vf.specialBaseFare ?? null,
        specialPerKm: vf.specialPerKm ?? null,
      },
      create: {
        region: DEFAULT_REGION,
        vehicleType: vf.vehicleType,
        baseFare: vf.baseFare,
        perKm: vf.perKm,
        specialRuleEnabled: vf.specialRuleEnabled,
        specialDistance: vf.specialDistance ?? null,
        specialBaseFare: vf.specialBaseFare ?? null,
        specialPerKm: vf.specialPerKm ?? null,
      },
    });
  }

  await prisma.regionFareSettings.upsert({
    where: { region: DEFAULT_REGION },
    update: DEFAULT_REGION_SETTINGS,
    create: { region: DEFAULT_REGION, ...DEFAULT_REGION_SETTINGS },
  });

  for (const tr of DEFAULT_TOLL_ROUTES) {
    await prisma.tollRoute.upsert({
      where: { region_fromCity_toCity: { region: DEFAULT_REGION, fromCity: tr.fromCity, toCity: tr.toCity } },
      update: { tollAmount: tr.tollAmount, isTollApplicable: tr.isTollApplicable, isActive: true },
      create: { region: DEFAULT_REGION, ...tr, isActive: true },
    });
  }

  console.log(`  Fare seeded for ${DEFAULT_REGION}: ${DEFAULT_VEHICLE_FARES.length} vehicle types, ${DEFAULT_TOLL_ROUTES.length} toll routes`);
}

module.exports = { seedFare };
