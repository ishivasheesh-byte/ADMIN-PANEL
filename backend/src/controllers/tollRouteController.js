const prisma = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { calculatePagination, formatPaginationResponse } = require('../utils/helpers');
const { logActivity } = require('../middleware/auth');

const DEFAULT_REGION = 'Delhi NCR';

exports.getAll = async (req, res, next) => {
  try {
    const { search, tollEnabled, region } = req.query;

    const where = { region: region || DEFAULT_REGION };
    if (search) {
      where.OR = [
        { fromCity: { contains: search, mode: 'insensitive' } },
        { toCity: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (tollEnabled !== undefined && tollEnabled !== '') {
      where.isTollApplicable = tollEnabled === 'true';
    }

    const routes = await prisma.tollRoute.findMany({
      where,
      orderBy: [{ fromCity: 'asc' }, { toCity: 'asc' }],
    });

    res.json({ success: true, data: routes });
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { fromCity, toCity, tollAmount, isTollApplicable } = req.body;

    if (!fromCity || !toCity) {
      throw new AppError('fromCity and toCity are required.', 400);
    }

    if (fromCity.toLowerCase() === toCity.toLowerCase() && isTollApplicable) {
      throw new AppError('From City and To City cannot be the same when toll is enabled.', 400);
    }

    const existing = await prisma.tollRoute.findUnique({
      where: { region_fromCity_toCity: { region: DEFAULT_REGION, fromCity, toCity } },
    });
    if (existing) {
      throw new AppError('This route already exists.', 409);
    }

    const route = await prisma.tollRoute.create({
      data: {
        region: DEFAULT_REGION,
        fromCity,
        toCity,
        tollAmount: tollAmount !== undefined ? Number(tollAmount) : 100,
        isTollApplicable: isTollApplicable ?? false,
        updatedBy: req.admin.id,
      },
    });

    await logActivity(req.admin.id, 'create', 'toll_route', route.id, req);

    res.status(201).json({ success: true, message: 'Toll route created', data: route });
  } catch (error) {
    next(error);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { fromCity, toCity, tollAmount, isTollApplicable, isActive } = req.body;

    const existing = await prisma.tollRoute.findUnique({ where: { id } });
    if (!existing) throw new AppError('Toll route not found.', 404);

    if (fromCity && toCity && fromCity.toLowerCase() === toCity.toLowerCase() && (isTollApplicable ?? existing.isTollApplicable)) {
      throw new AppError('From City and To City cannot be the same when toll is enabled.', 400);
    }

    const updateData = {};
    if (fromCity !== undefined) updateData.fromCity = fromCity;
    if (toCity !== undefined) updateData.toCity = toCity;
    if (tollAmount !== undefined) updateData.tollAmount = Number(tollAmount);
    if (isTollApplicable !== undefined) updateData.isTollApplicable = isTollApplicable;
    if (isActive !== undefined) updateData.isActive = isActive;
    updateData.updatedBy = req.admin.id;

    const route = await prisma.tollRoute.update({
      where: { id },
      data: updateData,
    });

    await logActivity(req.admin.id, 'update', 'toll_route', id, req);

    res.json({ success: true, message: 'Toll route updated', data: route });
  } catch (error) {
    next(error);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.tollRoute.findUnique({ where: { id } });
    if (!existing) throw new AppError('Toll route not found.', 404);

    await prisma.tollRoute.delete({ where: { id } });

    await logActivity(req.admin.id, 'delete', 'toll_route', id, req);

    res.json({ success: true, message: 'Toll route deleted' });
  } catch (error) {
    next(error);
  }
};
