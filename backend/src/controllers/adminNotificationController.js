const prisma = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

exports.getNotifications = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;
    const { type, priority, search, read, dateFilter } = req.query;

    const where = {
      OR: [
        { adminId: req.admin.id },
        { adminId: null },
      ],
    };

    if (type) where.type = type;
    if (priority) where.priority = priority;
    if (read === 'true') where.isRead = true;
    if (read === 'false') where.isRead = false;

    if (search) {
      where.AND = [
        {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { message: { contains: search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    if (dateFilter) {
      const now = new Date();
      let startDate;
      switch (dateFilter) {
        case 'today':
          startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          break;
        case 'yesterday':
          startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
          const yesterdayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          where.createdAt = { gte: startDate, lt: yesterdayEnd };
          break;
        case '7days':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          where.createdAt = { gte: startDate };
          break;
        case '30days':
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          where.createdAt = { gte: startDate };
          break;
      }
      if (dateFilter === 'today') {
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        where.createdAt = { gte: startDate, lt: tomorrow };
      }
    }

    const [notifications, total] = await Promise.all([
      prisma.adminNotification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.adminNotification.count({ where }),
    ]);

    res.json({
      success: true,
      data: notifications,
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

exports.getUnreadCount = async (req, res, next) => {
  try {
    const count = await prisma.adminNotification.count({
      where: {
        OR: [{ adminId: req.admin.id }, { adminId: null }],
        isRead: false,
      },
    });
    res.json({ success: true, data: { count } });
  } catch (error) {
    next(error);
  }
};

exports.markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;

    const notification = await prisma.adminNotification.findUnique({ where: { id } });
    if (!notification) throw new AppError('Notification not found', 404);

    if (notification.adminId && notification.adminId !== req.admin.id) {
      throw new AppError('Not authorized', 403);
    }

    await prisma.adminNotification.update({
      where: { id },
      data: { isRead: true },
    });

    res.json({ success: true, message: 'Marked as read' });
  } catch (error) {
    next(error);
  }
};

exports.markAllAsRead = async (req, res, next) => {
  try {
    await prisma.adminNotification.updateMany({
      where: {
        OR: [{ adminId: req.admin.id }, { adminId: null }],
        isRead: false,
      },
      data: { isRead: true },
    });
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    next(error);
  }
};

exports.deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;

    const notification = await prisma.adminNotification.findUnique({ where: { id } });
    if (!notification) throw new AppError('Notification not found', 404);

    if (notification.adminId && notification.adminId !== req.admin.id) {
      throw new AppError('Not authorized', 403);
    }

    await prisma.adminNotification.delete({ where: { id } });
    res.json({ success: true, message: 'Notification deleted' });
  } catch (error) {
    next(error);
  }
};
