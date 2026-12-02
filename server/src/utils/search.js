import { z } from 'zod';
import mongoose from 'mongoose';
import { CATEGORIES, CATEGORY_TREE, CONDITIONS, PROVINCES, SEARCH_SYNONYMS } from '../constants.js';
import { Listing, liveFilter } from '../models/Listing.js';

const num = z.coerce.number();

// Everything the search page can send. Unknown keys are ignored (extra attribute filters
// are read separately, because their names depend on the category).
export const searchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(CATEGORIES).optional(),
  subcategory: z.string().trim().max(40).optional(),
  province: z.enum(PROVINCES).optional(),
  district: z.string().trim().max(60).optional(),
  condition: z.enum(CONDITIONS).optional(),
  minPrice: num.min(0).optional(),
  maxPrice: num.min(0).optional(),
  withPhotos: z.enum(['true', 'false']).optional(),
  postedWithin: num.int().min(1).max(365).optional(), // days
  seller: z.string().optional(),
  lat: num.min(-90).max(90).optional(),
  lng: num.min(-180).max(180).optional(),
  radiusKm: num.min(1).max(1000).optional(), // empty = any distance
  sort: z.enum(['newest', 'nearest', 'price_asc', 'price_desc', 'relevance']).optional(),
  page: num.int().min(1).default(1),
  limit: num.int().min(1).max(50).default(20),
});

const escapeRegex = (s) => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');

// Split a search into words and give each word its synonyms, so "bike" also finds "motorcycle".
export function searchWords(q = '') {
  return String(q)
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .slice(0, 8)
    .map((w) => {
      const group = SEARCH_SYNONYMS.find((g) => g.includes(w));
      return group ? [...new Set([w, ...group])] : [w];
    });
}

// One regex per word: any of its spellings, anywhere in the text. Partial words work ("iph" finds iPhone).
export const wordRegex = (alternatives) => new RegExp(alternatives.map(escapeRegex).join('|'), 'i');

const TEXT_FIELDS = ['title', 'description', 'subcategory', 'attributes.brand', 'attributes.model'];

// Turn search params into a MongoDB filter. `raw` is req.query, used for the
// category-specific filters named attr.<key> (select: exact) and attr.<key>.min / .max (number).
export function buildFilter(f, raw = {}) {
  const filter = liveFilter();
  if (f.q) {
    const words = searchWords(f.q);
    if (words.length) {
      filter.$and = words.map((alts) => {
        const rx = wordRegex(alts);
        return { $or: TEXT_FIELDS.map((field) => ({ [field]: rx })) };
      });
    }
  }
  if (f.category) filter.category = f.category;
  if (f.subcategory) filter.subcategory = f.subcategory;
  if (f.province) filter['location.province'] = f.province;
  if (f.district) filter['location.district'] = new RegExp(`^${escapeRegex(f.district)}$`, 'i');
  if (f.condition) filter.condition = f.condition;
  // aggregate() does not cast strings to ObjectId like find() does, so convert it here.
  if (f.seller) filter.seller = mongoose.isValidObjectId(f.seller) ? new mongoose.Types.ObjectId(f.seller) : f.seller;
  if (f.withPhotos === 'true') filter['images.0'] = { $exists: true };
  if (f.postedWithin) filter.refreshedAt = { $gte: new Date(Date.now() - f.postedWithin * 86400000) };

  if (f.minPrice !== undefined || f.maxPrice !== undefined) {
    filter.price = {};
    if (f.minPrice !== undefined) filter.price.$gte = f.minPrice;
    if (f.maxPrice !== undefined) filter.price.$lte = f.maxPrice;
  }

  // Nearby: ads within the radius (pin or district centre). Sorting by distance is done in runSearch.
  if (hasPoint(f) && f.radiusKm && effectiveSort(f) !== 'nearest') {
    filter.geo = { $geoWithin: { $centerSphere: [[f.lng, f.lat], f.radiusKm / 6378.1] } };
  }

  // Category-specific filters, only for fields the category defines as filterable.
  const fields = f.category ? CATEGORY_TREE[f.category].fields.filter((x) => x.filterable) : [];
  for (const field of fields) {
    const key = `attributes.${field.key}`;
    if (field.type === 'number') {
      const min = Number(raw[`attr.${field.key}.min`]);
      const max = Number(raw[`attr.${field.key}.max`]);
      const range = {};
      if (raw[`attr.${field.key}.min`] !== undefined && raw[`attr.${field.key}.min`] !== '' && Number.isFinite(min)) range.$gte = min;
      if (raw[`attr.${field.key}.max`] !== undefined && raw[`attr.${field.key}.max`] !== '' && Number.isFinite(max)) range.$lte = max;
      if (Object.keys(range).length) filter[key] = range;
    } else {
      const v = raw[`attr.${field.key}`];
      if (typeof v === 'string' && v) {
        if (field.type === 'select') {
          if (field.options.includes(v)) filter[key] = v;
        } else {
          filter[key] = new RegExp(`^${escapeRegex(v.slice(0, 60))}$`, 'i');
        }
      }
    }
  }
  return filter;
}

const hasPoint = (f) => f.lat !== undefined && f.lng !== undefined;

// With a location and no sort chosen, nearest comes first. Nearest without a location falls back to newest.
export function effectiveSort(f) {
  if (f.sort === 'nearest') return hasPoint(f) ? 'nearest' : 'newest';
  if (f.sort === 'relevance') return f.q ? 'relevance' : 'newest';
  return f.sort || (hasPoint(f) ? 'nearest' : 'newest');
}

// Straight-line distance in km between two [lng, lat] points.
export function distanceKm([lng1, lat1], [lng2, lat2]) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

const SORTS = {
  newest: { refreshedAt: -1, createdAt: -1, _id: -1 },
  price_asc: { price: 1, _id: -1 },
  price_desc: { price: -1, _id: -1 },
  relevance: { titleHits: -1, refreshedAt: -1, _id: -1 },
};

// Run a search and return one page. Each item gets distanceKm when a location was given.
export async function runSearch(f, raw = {}) {
  const filter = buildFilter(f, raw);
  const sort = effectiveSort(f);
  const point = hasPoint(f) ? [f.lng, f.lat] : null;

  const stages = [];
  if (sort === 'nearest') {
    // $geoNear must be first; it sorts by distance and can limit the radius itself.
    stages.push({
      $geoNear: {
        near: { type: 'Point', coordinates: point },
        distanceField: 'distanceM',
        key: 'geo',
        query: filter,
        spherical: true,
        ...(f.radiusKm ? { maxDistance: f.radiusKm * 1000 } : {}),
      },
    });
  } else {
    stages.push({ $match: filter });
    if (sort === 'relevance') {
      // Ads whose title contains the words come before ads that only mention them in the description.
      const words = searchWords(f.q);
      stages.push({
        $addFields: {
          titleHits: { $add: words.map((alts) => ({ $cond: [{ $regexMatch: { input: '$title', regex: wordRegex(alts) } }, 1, 0] })) },
        },
      });
    }
    stages.push({ $sort: SORTS[sort] });
  }

  stages.push({
    $facet: {
      items: [
        { $skip: (f.page - 1) * f.limit },
        { $limit: f.limit },
        { $project: { description: 0, attributes: 0, moderationNote: 0, titleHits: 0 } },
        { $lookup: { from: 'users', localField: 'seller', foreignField: '_id', as: 'seller', pipeline: [{ $project: { name: 1, avatar: 1 } }] } },
        { $set: { seller: { $first: '$seller' } } },
      ],
      total: [{ $count: 'n' }],
    },
  });

  const [result] = await Listing.aggregate(stages);
  const total = result.total[0]?.n ?? 0;
  const items = result.items.map((item) => {
    const { distanceM, ...rest } = item;
    const geo = item.geo?.coordinates;
    const d = distanceM !== undefined ? distanceM / 1000 : point && geo ? distanceKm(point, geo) : undefined;
    return { ...rest, distanceKm: d === undefined ? undefined : Math.round(d * 10) / 10 };
  });
  return { items, total, page: f.page, pages: Math.ceil(total / f.limit), sort };
}

// Same rules as buildFilter, but applied in JavaScript to one new listing.
// Used to decide which saved searches should get an alert.
export function listingMatchesSearch(listing, params = {}) {
  const p = params;
  if (p.category && listing.category !== p.category) return false;
  if (p.subcategory && listing.subcategory !== p.subcategory) return false;
  if (p.province && listing.location?.province !== p.province) return false;
  if (p.district && listing.location?.district?.toLowerCase() !== String(p.district).toLowerCase()) return false;
  if (p.condition && listing.condition !== p.condition) return false;
  if (p.minPrice !== undefined && p.minPrice !== '' && listing.price < Number(p.minPrice)) return false;
  if (p.maxPrice !== undefined && p.maxPrice !== '' && listing.price > Number(p.maxPrice)) return false;
  if (p.withPhotos === 'true' && !listing.images?.length) return false;
  if (p.q) {
    const hay = `${listing.title} ${listing.description} ${listing.subcategory} ${listing.attributes?.brand ?? ''} ${listing.attributes?.model ?? ''}`.toLowerCase();
    // every word of the search (or one of its synonyms) must appear somewhere in the ad
    if (!searchWords(p.q).every((alts) => alts.some((w) => hay.includes(w)))) return false;
  }
  return true;
}
