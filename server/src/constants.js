export const CONDITIONS = ['new', 'like-new', 'used', 'for-parts'];
export const PRICE_TYPES = ['fixed', 'negotiable'];
export const REPORT_REASONS = ['scam', 'prohibited', 'wrong-category', 'duplicate', 'other'];

// Nepal's 7 provinces and their 77 districts.
export const PROVINCE_DISTRICTS = {
  Koshi: ['Bhojpur', 'Dhankuta', 'Ilam', 'Jhapa', 'Khotang', 'Morang', 'Okhaldhunga', 'Panchthar', 'Sankhuwasabha', 'Solukhumbu', 'Sunsari', 'Taplejung', 'Terhathum', 'Udayapur'],
  Madhesh: ['Bara', 'Dhanusha', 'Mahottari', 'Parsa', 'Rautahat', 'Saptari', 'Sarlahi', 'Siraha'],
  Bagmati: ['Bhaktapur', 'Chitwan', 'Dhading', 'Dolakha', 'Kathmandu', 'Kavrepalanchok', 'Lalitpur', 'Makwanpur', 'Nuwakot', 'Ramechhap', 'Rasuwa', 'Sindhuli', 'Sindhupalchok'],
  Gandaki: ['Baglung', 'Gorkha', 'Kaski', 'Lamjung', 'Manang', 'Mustang', 'Myagdi', 'Nawalpur', 'Parbat', 'Syangja', 'Tanahun'],
  Lumbini: ['Arghakhanchi', 'Banke', 'Bardiya', 'Dang', 'Eastern Rukum', 'Gulmi', 'Kapilvastu', 'Palpa', 'Parasi', 'Pyuthan', 'Rolpa', 'Rupandehi'],
  Karnali: ['Dailekh', 'Dolpa', 'Humla', 'Jajarkot', 'Jumla', 'Kalikot', 'Mugu', 'Salyan', 'Surkhet', 'Western Rukum'],
  Sudurpashchim: ['Achham', 'Baitadi', 'Bajhang', 'Bajura', 'Dadeldhura', 'Darchula', 'Doti', 'Kailali', 'Kanchanpur'],
};
export const PROVINCES = Object.keys(PROVINCE_DISTRICTS);
export const DISTRICTS = Object.values(PROVINCE_DISTRICTS).flat();

// Category tree. Each category has subcategories and its own extra fields.
// field.type: 'text' | 'number' | 'select'. filterable fields also appear as search filters.
const yesNo = ['yes', 'no'];
export const CATEGORY_TREE = {
  property: {
    subcategories: ['house', 'apartment', 'land', 'room', 'shop-office', 'other'],
    fields: [
      { key: 'listingType', label: 'For', type: 'select', options: ['sale', 'rent'], filterable: true },
      { key: 'bedrooms', label: 'Bedrooms', type: 'number', filterable: true },
      { key: 'bathrooms', label: 'Bathrooms', type: 'number' },
      { key: 'areaSqFt', label: 'Area (sq ft)', type: 'number', filterable: true },
      { key: 'furnishing', label: 'Furnishing', type: 'select', options: ['unfurnished', 'semi-furnished', 'furnished'], filterable: true },
      { key: 'parking', label: 'Parking', type: 'select', options: yesNo },
    ],
  },
  vehicles: {
    subcategories: ['car', 'motorcycle', 'scooter', 'bicycle', 'truck-bus', 'parts-accessories', 'other'],
    fields: [
      { key: 'brand', label: 'Brand', type: 'text', filterable: true },
      { key: 'model', label: 'Model', type: 'text' },
      { key: 'year', label: 'Year', type: 'number', filterable: true },
      { key: 'kilometres', label: 'Kilometres driven', type: 'number', filterable: true },
      { key: 'fuel', label: 'Fuel', type: 'select', options: ['petrol', 'diesel', 'electric', 'hybrid', 'other'], filterable: true },
      { key: 'transmission', label: 'Transmission', type: 'select', options: ['manual', 'automatic'], filterable: true },
      { key: 'owners', label: 'Number of owners', type: 'number' },
    ],
  },
  electronics: {
    subcategories: ['mobile', 'laptop-computer', 'tv-audio', 'camera', 'appliance', 'gaming', 'accessories', 'other'],
    fields: [
      { key: 'brand', label: 'Brand', type: 'text', filterable: true },
      { key: 'model', label: 'Model', type: 'text' },
      { key: 'warranty', label: 'Warranty left', type: 'select', options: yesNo, filterable: true },
      { key: 'boxAccessories', label: 'Box and accessories included', type: 'select', options: yesNo },
    ],
  },
  furniture: {
    subcategories: ['sofa-chairs', 'beds', 'tables', 'storage', 'decor', 'other'],
    fields: [
      { key: 'material', label: 'Material', type: 'text' },
      { key: 'ageYears', label: 'Age (years)', type: 'number' },
    ],
  },
  fashion: {
    subcategories: ['men', 'women', 'kids', 'shoes-bags', 'watches-jewellery', 'other'],
    fields: [
      { key: 'brand', label: 'Brand', type: 'text', filterable: true },
      { key: 'size', label: 'Size', type: 'text' },
    ],
  },
  books: {
    subcategories: ['textbooks', 'novels', 'exam-prep', 'instruments-hobbies', 'other'],
    fields: [{ key: 'author', label: 'Author', type: 'text' }],
  },
  pets: {
    subcategories: ['dogs', 'cats', 'birds', 'fish', 'pet-supplies', 'other'],
    fields: [{ key: 'ageMonths', label: 'Age (months)', type: 'number' }],
  },
  jobs: {
    subcategories: ['full-time', 'part-time', 'internship', 'freelance', 'other'],
    fields: [{ key: 'company', label: 'Company', type: 'text' }],
  },
  services: {
    subcategories: ['repair', 'education-tuition', 'events', 'transport', 'home-services', 'other'],
    fields: [],
  },
  other: { subcategories: ['other'], fields: [] },
};
export const CATEGORIES = Object.keys(CATEGORY_TREE);

// Check subcategory and extra fields against the category's definition.
// Returns clean attributes: unknown keys dropped, numbers converted, select values checked.
export function cleanAttributes(category, raw = {}) {
  const fields = CATEGORY_TREE[category]?.fields ?? [];
  const out = {};
  for (const f of fields) {
    const v = raw?.[f.key];
    if (v === undefined || v === null || v === '') continue;
    if (f.type === 'number') {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) out[f.key] = n;
    } else if (f.type === 'select') {
      if (f.options.includes(String(v))) out[f.key] = String(v);
    } else {
      out[f.key] = String(v).trim().slice(0, 100);
    }
  }
  return out;
}

export function isValidSubcategory(category, sub) {
  return CATEGORY_TREE[category]?.subcategories.includes(sub);
}

// Ad lifetime and renewal rules. Every ad expires this many days after it is posted or renewed.
export const AD_LIFETIME_DAYS = 9;
export const RENEW_EVERY_DAYS = 7;

// Words that send a new ad to an admin for review before it goes live.
export const MODERATION_KEYWORDS = [
  'gun', 'pistol', 'rifle', 'ammunition', 'explosive', 'weed', 'cannabis', 'marijuana', 'hashish',
  'cocaine', 'kidney', 'passport', 'citizenship card', 'fake id', 'escort', 'adult', 'visa sale',
];

// Phrases in chat that usually come with scams. The message is still sent, with a warning.
export const SCAM_PHRASES = [
  'advance', 'western union', 'paypal', 'qr code', 'otp', 'send money', 'transfer first',
  'gift card', 'courier will', 'pay first', 'esewa', 'khalti', 'ime pay', 'bank transfer',
];

export const QUICK_REPLIES = [
  'Is this still available?',
  'What is your lowest price?',
  'Can we meet in a public place?',
  'Can I see more photos?',
  'Is the price negotiable?',
];

// Approximate centre (district headquarters) of each district as [lat, lng].
// Ads without a map pin use this point, so "near me" can sort every ad by distance.
export const DISTRICT_CENTERS = {
  Bhojpur: [27.17, 87.05], Dhankuta: [26.98, 87.33], Ilam: [26.91, 87.93], Jhapa: [26.6, 87.9],
  Khotang: [27.21, 86.79], Morang: [26.45, 87.27], Okhaldhunga: [27.32, 86.5], Panchthar: [27.15, 87.76],
  Sankhuwasabha: [27.37, 87.21], Solukhumbu: [27.5, 86.58], Sunsari: [26.66, 87.27], Taplejung: [27.35, 87.67],
  Terhathum: [27.13, 87.53], Udayapur: [26.8, 86.7],
  Bara: [27.03, 85.0], Dhanusha: [26.73, 85.93], Mahottari: [26.65, 85.8], Parsa: [27.01, 84.88],
  Rautahat: [26.77, 85.28], Saptari: [26.54, 86.75], Sarlahi: [26.86, 85.56], Siraha: [26.65, 86.21],
  Bhaktapur: [27.67, 85.43], Chitwan: [27.68, 84.43], Dhading: [27.87, 84.92], Dolakha: [27.67, 86.05],
  Kathmandu: [27.7172, 85.324], Kavrepalanchok: [27.62, 85.55], Lalitpur: [27.67, 85.32], Makwanpur: [27.43, 85.03],
  Nuwakot: [27.92, 85.15], Ramechhap: [27.39, 86.06], Rasuwa: [28.11, 85.3], Sindhuli: [27.25, 85.97],
  Sindhupalchok: [27.78, 85.71],
  Baglung: [28.27, 83.59], Gorkha: [28.0, 84.63], Kaski: [28.21, 83.99], Lamjung: [28.23, 84.38],
  Manang: [28.55, 84.24], Mustang: [28.78, 83.73], Myagdi: [28.35, 83.57], Nawalpur: [27.64, 84.12],
  Parbat: [28.22, 83.68], Syangja: [28.09, 83.87], Tanahun: [27.98, 84.27],
  Arghakhanchi: [27.98, 83.13], Banke: [28.05, 81.62], Bardiya: [28.21, 81.35], Dang: [28.04, 82.49],
  'Eastern Rukum': [28.62, 82.63], Gulmi: [28.08, 83.26], Kapilvastu: [27.55, 83.06], Palpa: [27.87, 83.55],
  Parasi: [27.53, 83.67], Pyuthan: [28.1, 82.86], Rolpa: [28.3, 82.64], Rupandehi: [27.6, 83.45],
  Dailekh: [28.84, 81.71], Dolpa: [28.95, 82.9], Humla: [29.97, 81.83], Jajarkot: [28.7, 82.2],
  Jumla: [29.27, 82.18], Kalikot: [29.14, 81.6], Mugu: [29.55, 82.15], Salyan: [28.38, 82.17],
  Surkhet: [28.6, 81.62], 'Western Rukum': [28.63, 82.48],
  Achham: [29.15, 81.28], Baitadi: [29.53, 80.43], Bajhang: [29.55, 81.2], Bajura: [29.45, 81.47],
  Dadeldhura: [29.3, 80.58], Darchula: [29.85, 80.55], Doti: [29.26, 80.94], Kailali: [28.7, 80.59],
  Kanchanpur: [28.96, 80.18],
};

// Words people in Nepal type for the same thing. A search for one also finds the others.
export const SEARCH_SYNONYMS = [
  ['mobile', 'phone', 'smartphone'],
  ['bike', 'motorcycle', 'motorbike'],
  ['scooty', 'scooter'],
  ['gadi', 'gaadi', 'car'],
  ['ghar', 'house'],
  ['kotha', 'room'],
  ['jagga', 'land', 'plot'],
  ['laptop', 'notebook'],
  ['tv', 'television'],
  ['fridge', 'refrigerator'],
  ['flat', 'apartment'],
  ['cycle', 'bicycle'],
];
