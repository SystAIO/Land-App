import { Router } from 'express';

import { query } from '../db/pool';
import asyncHandler from '../utils/asyncHandler';

const router = Router();

export type CityRow = {
  name: string;
  name_key: string;
  state: string;
  latitude: string | number;
  longitude: string | number;
};

// GET /cities — shared city registry (built-in cities + approved-listing cities).
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const { rows } = await query<CityRow>(
      'SELECT name, name_key, state, latitude, longitude FROM cities ORDER BY name'
    );
    return res.json(
      rows.map((row) => ({
        city: row.name,
        nameKey: row.name_key,
        state: row.state,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
      }))
    );
  })
);

export default router;
