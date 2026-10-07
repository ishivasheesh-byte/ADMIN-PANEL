const prisma = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { logActivity } = require('../middleware/auth');
const goBackendClient = require('../services/goBackend/client');

const DEFAULT_REGION = 'Delhi NCR';

exports.getFare = async (req, res, next) => {
  try {
    const [vehicleFares, regionSettings] = await Promise.all([
      prisma.vehicleFare.findMany({
        where: { region: DEFAULT_REGION, isActive: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.regionFareSettings.findUnique({ where: { region: DEFAULT_REGION } }),
    ]);

    let updatedByAdmin = null;
    if (regionSettings?.updatedBy) {
      updatedByAdmin = await prisma.admin.findUnique({
        where: { id: regionSettings.updatedBy },
        select: { id: true, name: true, email: true },
      });
    }

    res.json({
      success: true,
      data: {
        region: DEFAULT_REGION,
        isActive: regionSettings?.isActive ?? true,
        lastUpdated: regionSettings?.updatedAt || vehicleFares[0]?.updatedAt || null,
        updatedBy: updatedByAdmin,
        vehicleFares,
        regionSettings,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.updateFare = async (req, res, next) => {
  try {
    const { vehicleFares, regionSettings } = req.body;

    if (!vehicleFares || !Array.isArray(vehicleFares) || vehicleFares.length === 0) {
      throw new AppError('vehicleFares array is required.', 400);
    }

    for (let i = 0; i < vehicleFares.length; i++) {
      const vf = vehicleFares[i];
      if (!vf.vehicleType || vf.baseFare === undefined || vf.perKm === undefined) {
        throw new AppError(`vehicleFares[${i}]: vehicleType, baseFare, and perKm are required.`, 400);
      }
      if (vf.baseFare < 0) throw new AppError(`vehicleFares[${i}]: baseFare cannot be negative.`, 400);
      if (vf.perKm <= 0) throw new AppError(`vehicleFares[${i}]: perKm must be greater than zero.`, 400);
      if (vf.specialRuleEnabled) {
        if (vf.specialDistance === undefined || vf.specialDistance <= 0) {
          throw new AppError(`vehicleFares[${i}]: specialDistance must be positive when special rule is enabled.`, 400);
        }
        if (vf.specialBaseFare === undefined || vf.specialBaseFare < 0) {
          throw new AppError(`vehicleFares[${i}]: specialBaseFare cannot be negative.`, 400);
        }
        if (vf.specialPerKm === undefined || vf.specialPerKm <= 0) {
          throw new AppError(`vehicleFares[${i}]: specialPerKm must be greater than zero.`, 400);
        }
      }
    }

    if (regionSettings) {
      if (regionSettings.waitingCharge !== undefined && regionSettings.waitingCharge < 0) {
        throw new AppError('waitingCharge cannot be negative.', 400);
      }
      if (regionSettings.freeWaitingMinutes !== undefined && regionSettings.freeWaitingMinutes < 0) {
        throw new AppError('freeWaitingMinutes cannot be negative.', 400);
      }
      if (regionSettings.nightPercentage !== undefined) {
        const np = Number(regionSettings.nightPercentage);
        if (np < 0 || np > 11) throw new AppError('nightPercentage must be between 0 and 11.', 400);
      }
      if (regionSettings.platformFeeMin !== undefined && regionSettings.platformFeeMax !== undefined) {
        if (Number(regionSettings.platformFeeMin) > Number(regionSettings.platformFeeMax)) {
          throw new AppError('platformFeeMin cannot be greater than platformFeeMax.', 400);
        }
      }
      if (regionSettings.tollMode !== undefined && !['fixed', 'actual'].includes(regionSettings.tollMode)) {
        throw new AppError('tollMode must be "fixed" or "actual".', 400);
      }
      if (regionSettings.fixedTollAmount !== undefined) {
        if (regionSettings.fixedTollAmount === '' || regionSettings.fixedTollAmount === null) {
          throw new AppError('fixedTollAmount cannot be empty.', 400);
        }
        if (Number(regionSettings.fixedTollAmount) < 0) {
          throw new AppError('fixedTollAmount cannot be negative.', 400);
        }
      }
    }

    const oldData = await prisma.vehicleFare.findMany({
      where: { region: DEFAULT_REGION },
      orderBy: { vehicleType: 'asc' },
    });
    const oldRegionSettings = await prisma.regionFareSettings.findUnique({ where: { region: DEFAULT_REGION } });

    const updatedFares = await Promise.all(
      vehicleFares.map((vf) =>
        prisma.vehicleFare.upsert({
          where: { region_vehicleType: { region: DEFAULT_REGION, vehicleType: vf.vehicleType } },
          update: {
            baseFare: vf.baseFare,
            perKm: vf.perKm,
            specialRuleEnabled: vf.specialRuleEnabled ?? false,
            specialDistance: vf.specialDistance ?? null,
            specialBaseFare: vf.specialBaseFare ?? null,
            specialPerKm: vf.specialPerKm ?? null,
            isActive: vf.isActive ?? true,
          },
          create: {
            region: DEFAULT_REGION,
            vehicleType: vf.vehicleType,
            baseFare: vf.baseFare,
            perKm: vf.perKm,
            specialRuleEnabled: vf.specialRuleEnabled ?? false,
            specialDistance: vf.specialDistance ?? null,
            specialBaseFare: vf.specialBaseFare ?? null,
            specialPerKm: vf.specialPerKm ?? null,
          },
        })
      )
    );

    let updatedSettings = oldRegionSettings;
    if (regionSettings) {
      updatedSettings = await prisma.regionFareSettings.upsert({
        where: { region: DEFAULT_REGION },
        update: {
          waitingCharge: regionSettings.waitingCharge,
          freeWaitingMinutes: regionSettings.freeWaitingMinutes,
          nightChargeEnabled: regionSettings.nightChargeEnabled,
          nightPercentage: regionSettings.nightPercentage,
          nightStartTime: regionSettings.nightStartTime,
          nightEndTime: regionSettings.nightEndTime,
          platformFeeMin: regionSettings.platformFeeMin,
          platformFeeMax: regionSettings.platformFeeMax,
          mcdActual: regionSettings.mcdActual,
          tollMode: regionSettings.tollMode,
          fixedTollAmount: regionSettings.fixedTollAmount,
          parkingActual: regionSettings.parkingActual,
          updatedBy: req.admin.id,
        },
        create: {
          region: DEFAULT_REGION,
          waitingCharge: regionSettings.waitingCharge ?? 1,
          freeWaitingMinutes: regionSettings.freeWaitingMinutes ?? 4,
          nightChargeEnabled: regionSettings.nightChargeEnabled ?? true,
          nightPercentage: regionSettings.nightPercentage ?? 10,
          nightStartTime: regionSettings.nightStartTime ?? '23:00',
          nightEndTime: regionSettings.nightEndTime ?? '05:00',
          platformFeeMin: regionSettings.platformFeeMin ?? 21,
          platformFeeMax: regionSettings.platformFeeMax ?? 23,
          mcdActual: regionSettings.mcdActual ?? true,
          tollMode: regionSettings.tollMode ?? 'fixed',
          fixedTollAmount: regionSettings.fixedTollAmount ?? 100,
          parkingActual: regionSettings.parkingActual ?? true,
          updatedBy: req.admin.id,
        },
      });
    }

    await logActivity(req.admin.id, 'update', 'fare', null, req);

    try {
      await goBackendClient.updatePricing({ vehicleFares, regionSettings });
    } catch (err) {
      // Log synchronization warning
    }

    await prisma.auditLog.create({
      data: {
        adminId: req.admin.id,
        action: 'update',
        resource: 'fare',
        oldValues: { vehicleFares: oldData, regionSettings: oldRegionSettings },
        newValues: { vehicleFares: updatedFares, regionSettings: updatedSettings },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    res.json({
      success: true,
      message: 'Fare configuration updated successfully',
      data: { vehicleFares: updatedFares, regionSettings: updatedSettings },
    });
  } catch (error) {
    next(error);
  }
};

exports.getFareHistory = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where: { resource: 'fare' },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          admin: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.auditLog.count({ where: { resource: 'fare' } }),
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};
