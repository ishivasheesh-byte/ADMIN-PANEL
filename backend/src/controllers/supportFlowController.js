const prisma = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { randomUUID } = require('crypto');

const categories = ['PARCEL', 'RIDE', 'PASS', 'COINS', 'SAFETY', 'GENERAL'];
const actions = ['NONE', 'RAISE_TICKET', 'CALL_HELPLINE', 'RESOLVED'];

function validateNode(body) {
  body = normalizeNodeBody(body);
  if (!body || !categories.includes(body.category) || !body.title?.trim() || !body.messageText?.trim()) {
    throw new AppError('Category, title, and bot message are required.', 400);
  }
  if (body.actionType && !actions.includes(body.actionType)) throw new AppError('Unsupported flow action.', 400);
  if (body.defaultPriority && !['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(body.defaultPriority)) {
    throw new AppError('Unsupported ticket priority.', 400);
  }
  if (body.options && (!Array.isArray(body.options) || body.options.some((option) => !option || typeof option.label !== 'string' || !option.label.trim()))) {
    throw new AppError('Each option needs a label.', 400);
  }
  if (body.triggerKeywords && (!Array.isArray(body.triggerKeywords) || body.triggerKeywords.some((keyword) => typeof keyword !== 'string'))) {
    throw new AppError('Trigger keywords must be an array of strings.', 400);
  }
}

function normalizeNodeBody(body = {}) {
  return {
    ...body,
    messageText: body.messageText ?? body.message_text,
    isRoot: body.isRoot ?? body.is_root,
    triggerKeywords: body.triggerKeywords ?? body.trigger_keywords,
    actionType: body.actionType ?? body.action_type,
    actionCategory: body.actionCategory ?? body.action_category,
    defaultPriority: body.defaultPriority ?? body.default_priority,
    isActive: body.isActive ?? body.is_active,
  };
}

function nodeData(body) {
  body = normalizeNodeBody(body);
  const options = (Array.isArray(body.options) ? body.options : []).map((option, index) => ({
    ...option,
    id: option.id || randomUUID(),
    label: option.label.trim(),
    nextNodeId: option.nextNodeId ?? option.next_node_id ?? null,
    actionCode: option.actionCode ?? option.action_code ?? '',
    isDestructive: option.isDestructive ?? option.is_destructive ?? false,
    displayOrder: option.displayOrder ?? option.display_order ?? index + 1,
  }));
  return {
    id: body.id || undefined,
    category: body.category,
    title: body.title.trim(),
    messageText: body.messageText.trim(),
    isRoot: Boolean(body.isRoot),
    triggerKeywords: Array.isArray(body.triggerKeywords) ? body.triggerKeywords : [],
    actionType: body.actionType || 'NONE',
    actionCategory: body.actionCategory || null,
    defaultPriority: body.defaultPriority || null,
    isActive: body.isActive !== false,
    isPublished: false,
    options,
  };
}

exports.list = async (req, res, next) => {
  try {
    const nodes = await prisma.supportFlowNode.findMany({
      where: { ...(req.query.category && { category: req.query.category.toUpperCase() }) },
      orderBy: [{ category: 'asc' }, { title: 'asc' }],
    });
    res.json({ success: true, data: nodes });
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    validateNode(req.body);
    const node = await prisma.supportFlowNode.create({ data: nodeData(req.body) });
    res.status(201).json({ success: true, data: node });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    validateNode(req.body);
    const node = await prisma.supportFlowNode.update({ where: { id: req.params.id }, data: nodeData(req.body) });
    res.json({ success: true, data: node });
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const linkedNodes = await prisma.supportFlowNode.findMany({ select: { id: true, title: true, options: true } });
    const linkedFrom = linkedNodes.filter((node) =>
      Array.isArray(node.options) && node.options.some((option) =>
        (option.nextNodeId ?? option.next_node_id) === req.params.id,
      ),
    );
    if (linkedFrom.length) {
      throw new AppError(`This question is linked from ${linkedFrom.map((node) => node.title).join(', ')}. Redirect or remove those options before deactivating it.`, 409);
    }
    const node = await prisma.supportFlowNode.update({ where: { id: req.params.id }, data: { isActive: false, isPublished: false } });
    res.json({ success: true, data: node });
  } catch (error) { next(error); }
};

exports.addOption = async (req, res, next) => {
  try {
    const node = await prisma.supportFlowNode.findUnique({ where: { id: req.params.id } });
    if (!node) throw new AppError('Support flow node not found.', 404);
    const options = Array.isArray(node.options) ? node.options : [];
    const option = {
      id: randomUUID(),
      label: req.body.label.trim(),
      nextNodeId: req.body.nextNodeId ?? req.body.next_node_id ?? null,
      actionCode: req.body.actionCode ?? req.body.action_code ?? '',
      isDestructive: req.body.isDestructive ?? req.body.is_destructive ?? false,
      displayOrder: req.body.displayOrder ?? req.body.display_order ?? options.length + 1,
    };
    const updated = await prisma.supportFlowNode.update({
      where: { id: node.id },
      data: { options: [...options, option], isPublished: false },
    });
    res.status(201).json({ success: true, data: { nodeId: node.id, option, options: updated.options } });
  } catch (error) { next(error); }
};

exports.deleteOption = async (req, res, next) => {
  try {
    const nodes = await prisma.supportFlowNode.findMany();
    const node = nodes.find((item) => Array.isArray(item.options) && item.options.some((option) => option.id === req.params.id));
    if (!node) throw new AppError('Support flow option not found.', 404);
    const options = node.options.filter((option) => option.id !== req.params.id);
    const updated = await prisma.supportFlowNode.update({
      where: { id: node.id },
      data: { options, isPublished: false },
    });
    res.json({ success: true, data: { nodeId: node.id, options: updated.options } });
  } catch (error) { next(error); }
};

exports.publish = async (req, res, next) => {
  try {
    const nodes = await prisma.supportFlowNode.findMany({ where: { isActive: true } });
    const ids = nodes.map((node) => node.id);
    const activeIds = new Set(ids);
    const missingTargets = nodes.flatMap((node) =>
      (Array.isArray(node.options) ? node.options : [])
        .map((option) => option.nextNodeId ?? option.next_node_id)
        .filter((targetId) => targetId && !activeIds.has(targetId))
        .map((targetId) => `${node.title} → ${targetId}`),
    );
    if (missingTargets.length) {
      throw new AppError(`Cannot publish flows with inactive or missing next questions: ${missingTargets.join('; ')}.`, 400);
    }
    await prisma.$transaction([
      prisma.supportFlowNode.updateMany({ data: { isPublished: false } }),
      ...(ids.length ? [prisma.supportFlowNode.updateMany({ where: { id: { in: ids } }, data: { isPublished: true } })] : []),
    ]);
    res.json({ success: true, message: `${ids.length} active flow node(s) published.`, data: { publishedCount: ids.length } });
  } catch (error) { next(error); }
};
