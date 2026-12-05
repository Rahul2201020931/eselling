import mongoose from 'mongoose';
import { CATEGORIES, CONDITIONS, DISTRICT_CENTERS, PRICE_TYPES, PROVINCES } from '../constants.js';

const listingSchema = new mongoose.Schema(
  {
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 4000, default: '' },
    category: { type: String, enum: CATEGORIES, required: true },
    subcategory: { type: String, trim: true, default: 'other' },
    price: { type: Number, required: true, min: 0 }, // NPR
    priceType: { type: String, enum: PRICE_TYPES, default: 'fixed' },
    condition: { type: String, enum: CONDITIONS, default: 'used' },
    images: {
      type: [{ url: String, publicId: String, _id: false }],
      validate: [(v) => v.length <= 8, 'At most 8 images'],
      default: [],
    },
    location: {
      province: { type: String, enum: PROVINCES },
      district: { type: String, required: true, trim: true },
      area: { type: String, trim: true },
    },
    // Optional map pin: GeoJSON point, [longitude, latitude].
    coordinates: {
      type: { type: String, enum: ['Point'] },
      // default: undefined stops Mongoose from storing an empty array, which breaks the geo index
      coordinates: { type: [Number], default: undefined },
    },
    // Always set: the map pin if there is one, otherwise the district centre.
    // "Near me" sorts by this, so ads without a pin still show up by distance.
    geo: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number], default: undefined },
    },
    // Category-specific fields, checked against CATEGORY_TREE before saving.
    attributes: { type: mongoose.Schema.Types.Mixed, default: {} },
    // The seller's choice per ad. Hidden by default: buyers chat and can ask for the number there.
    // When true, logged-in buyers can see the number on the ad.
    phoneVisible: { type: Boolean, default: false },
    // pending = waiting for an admin; inactive = hidden by the seller.
    status: { type: String, enum: ['pending', 'active', 'inactive', 'sold', 'removed'], default: 'active' },
    moderationNote: { type: String, trim: true, maxlength: 300 },
    views: { type: Number, default: 0 },
    expiresAt: { type: Date },
    refreshedAt: { type: Date }, // newest-first sorting uses this, so renewing bumps the ad to the top
    lastRenewedAt: { type: Date },
  },
  { timestamps: true }
);

listingSchema.index({ title: 'text', description: 'text' });
listingSchema.index({ status: 1, category: 1, 'location.district': 1, price: 1, refreshedAt: -1 });
listingSchema.index({ coordinates: '2dsphere' }, { sparse: true });
listingSchema.index({ geo: '2dsphere' }, { sparse: true });

// Pin first, then the district centre. Returns a GeoJSON point or undefined.
export function geoFor({ coordinates, location }) {
  if (coordinates?.coordinates?.length === 2) return { type: 'Point', coordinates: [...coordinates.coordinates] };
  const c = DISTRICT_CENTERS[location?.district];
  return c ? { type: 'Point', coordinates: [c[1], c[0]] } : undefined;
}

// Set geo whenever the pin or district may have changed.
listingSchema.pre('save', function setGeo(next) {
  this.geo = geoFor(this);
  next();
});

export const Listing = mongoose.model('Listing', listingSchema);

// Public statuses a buyer can see: active and not past its expiry date.
export function liveFilter(now = new Date()) {
  return {
    status: 'active',
    $or: [{ expiresAt: { $gt: now } }, { expiresAt: { $exists: false } }],
  };
}

export function isExpired(listing, now = new Date()) {
  return listing.status === 'active' && listing.expiresAt && listing.expiresAt <= now;
}
