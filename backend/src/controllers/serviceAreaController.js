const pg = require('../config/pg');
const notificationOutbox = require('../services/locationAreaNotificationService');

const AREA_COLUMNS = `id, name, city, latitude::float8 AS latitude,
  longitude::float8 AS longitude, radius_km::float8 AS "radiusKm",
  is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"`;

function createServiceAreaController({ query, tx, processNotificationOutbox }) {
  return {
    list: async (_req, res, next) => {
      try {
        const { rows } = await query(`SELECT ${AREA_COLUMNS} FROM service_areas ORDER BY created_at DESC, id DESC`);
        res.json({ success: true, data: rows });
      } catch (error) { next(error); }
    },

    create: async (req, res, next) => {
      try {
        const { rows } = await query(`
          INSERT INTO service_areas (name, city, latitude, longitude, radius_km, is_active, created_by_id)
          VALUES ($1, $2, $3, $4, $5, FALSE, $6)
          RETURNING ${AREA_COLUMNS}
        `, [req.body.name.trim(), req.body.city.trim(), req.body.latitude, req.body.longitude, req.body.radiusKm, req.admin.id]);
        res.status(201).json({ success: true, data: rows[0] });
      } catch (error) { next(error); }
    },

    activate: async (req, res, next) => {
      try {
        const result = await tx(async ({ query: txQuery }) => {
          const { rows } = await txQuery(`
            UPDATE service_areas SET is_active = TRUE, updated_at = NOW()
            WHERE id = $1 AND is_active = FALSE
            RETURNING ${AREA_COLUMNS}
          `, [req.params.id]);
          if (!rows[0]) {
            const existing = await txQuery(`SELECT ${AREA_COLUMNS} FROM service_areas WHERE id = $1`, [req.params.id]);
            return { area: existing.rows[0] || null, activated: false, outboxId: null };
          }
          const { rows: outboxRows } = await txQuery(`
            INSERT INTO location_area_notification_outbox (area_id)
            VALUES ($1) RETURNING id
          `, [rows[0].id]);
          return { area: rows[0], activated: true, outboxId: outboxRows[0].id };
        });

        if (!result.area) return res.status(404).json({ success: false, message: 'Service area not found.' });
        if (result.activated) {
          // Both writes commit before the Go API call. Failed calls stay queued for retry.
          await processNotificationOutbox({ outboxId: result.outboxId });
        }
        res.json({ success: true, data: result.area, notificationQueued: result.activated });
      } catch (error) { next(error); }
    },

    deactivate: async (req, res, next) => {
      try {
        const { rows } = await query(`
          UPDATE service_areas SET is_active = FALSE, updated_at = NOW()
          WHERE id = $1 RETURNING ${AREA_COLUMNS}
        `, [req.params.id]);
        if (!rows[0]) return res.status(404).json({ success: false, message: 'Service area not found.' });
        res.json({ success: true, data: rows[0] });
      } catch (error) { next(error); }
    },

    remove: async (req, res, next) => {
      try {
        const { rowCount } = await query(`DELETE FROM service_areas WHERE id = $1`, [req.params.id]);
        if (!rowCount) return res.status(404).json({ success: false, message: 'Service area not found.' });
        res.json({ success: true, message: 'Service area deleted successfully.' });
      } catch (error) { next(error); }
    },
  };
}

module.exports = {
  ...createServiceAreaController({
    query: pg.query,
    tx: pg.tx,
    processNotificationOutbox: notificationOutbox.processNotificationOutbox,
  }),
  createServiceAreaController,
};
