import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { Listing } from './models/Listing.js';
import { AD_LIFETIME_DAYS, DISTRICT_CENTERS, PROVINCE_DISTRICTS } from './constants.js';

const provinceOf = (d) => Object.keys(PROVINCE_DISTRICTS).find((p) => PROVINCE_DISTRICTS[p].includes(d));

// Sample people and ads for local testing. Runs only on an empty local database.
// Every demo account uses the password demo1234.
const USERS = [
  { name: 'Ram Shrestha', email: 'ram@demo.np', phone: '9801234567' },
  { name: 'Sita Gurung', email: 'sita@demo.np', phone: '9812345678' },
  { name: 'Hari Thapa', email: 'hari@demo.np', phone: '9823456789' },
  { name: 'Anita Rai', email: 'anita@demo.np', phone: '9845678901' },
];

// [title, category, subcategory, price, district, area, photo keyword (unused now), attributes, condition]
const ADS = [
  ['iPhone 13 128GB, battery 89%', 'electronics', 'mobile', 72000, 'Kathmandu', 'New Road', 'iphone', { brand: 'Apple', model: '13' }, 'used'],
  ['Samsung Galaxy A54 with box', 'electronics', 'mobile', 38000, 'Lalitpur', 'Jawalakhel', 'smartphone', { brand: 'Samsung', model: 'A54', boxAccessories: 'yes' }, 'like-new'],
  ['Redmi Note 12, 8/128', 'electronics', 'mobile', 21500, 'Bhaktapur', 'Suryabinayak', 'smartphone', { brand: 'Xiaomi' }, 'used'],
  ['Dell Latitude laptop i5 8th gen', 'electronics', 'laptop-computer', 45000, 'Kathmandu', 'Putalisadak', 'laptop', { brand: 'Dell', model: 'Latitude 7490' }, 'used'],
  ['MacBook Air M1 2020', 'electronics', 'laptop-computer', 98000, 'Kaski', 'Lakeside, Pokhara', 'macbook', { brand: 'Apple', warranty: 'no' }, 'like-new'],
  ['Sony 43 inch smart TV', 'electronics', 'tv-audio', 42000, 'Chitwan', 'Bharatpur', 'television', { brand: 'Sony' }, 'used'],
  ['Canon 200D DSLR with 18-55 lens', 'electronics', 'camera', 55000, 'Kathmandu', 'Thamel', 'camera', { brand: 'Canon' }, 'used'],
  ['LG double door fridge 260L', 'electronics', 'appliance', 32000, 'Morang', 'Biratnagar', 'refrigerator', { brand: 'LG' }, 'used'],
  ['PS5 with two controllers', 'electronics', 'gaming', 68000, 'Lalitpur', 'Pulchowk', 'playstation', { brand: 'Sony' }, 'like-new'],
  ['Honda Shine 125, 2021 model', 'vehicles', 'motorcycle', 165000, 'Kathmandu', 'Kalanki', 'motorcycle', { brand: 'Honda', year: 2021, kilometres: 14000, fuel: 'petrol' }, 'used'],
  ['Yamaha FZ V3 bike', 'vehicles', 'motorcycle', 245000, 'Rupandehi', 'Butwal', 'motorbike', { brand: 'Yamaha', year: 2020, kilometres: 22000, fuel: 'petrol' }, 'used'],
  ['Honda Dio scooter, single owner', 'vehicles', 'scooter', 135000, 'Bhaktapur', 'Kamalbinayak', 'scooter', { brand: 'Honda', year: 2019, kilometres: 18000, owners: 1 }, 'used'],
  ['Hyundai i10 Grand 2016', 'vehicles', 'car', 2350000, 'Kathmandu', 'Baneshwor', 'hatchback', { brand: 'Hyundai', year: 2016, kilometres: 61000, fuel: 'petrol', transmission: 'manual' }, 'used'],
  ['Suzuki Swift 2018 automatic', 'vehicles', 'car', 3100000, 'Kaski', 'Pokhara', 'car', { brand: 'Suzuki', year: 2018, fuel: 'petrol', transmission: 'automatic' }, 'used'],
  ['Mountain bicycle 21 gear', 'vehicles', 'bicycle', 18000, 'Lalitpur', 'Ekantakuna', 'bicycle', { brand: 'Trek' }, 'used'],
  ['Room for rent near Ratnapark', 'property', 'room', 9000, 'Kathmandu', 'Bagbazar', 'bedroom', { listingType: 'rent', bedrooms: 1, parking: 'no' }, 'used'],
  ['2BHK flat for rent, Kupondole', 'property', 'apartment', 28000, 'Lalitpur', 'Kupondole', 'apartment', { listingType: 'rent', bedrooms: 2, furnishing: 'semi-furnished' }, 'used'],
  ['House for sale, 4 aana, Imadol', 'property', 'house', 21000000, 'Lalitpur', 'Imadol', 'house', { listingType: 'sale', bedrooms: 5, bathrooms: 3, parking: 'yes' }, 'used'],
  ['Land 5 aana, road access', 'property', 'land', 9500000, 'Chitwan', 'Narayangarh', 'field', { listingType: 'sale', areaSqFt: 1711 }, 'used'],
  ['Shop space for rent, Dharan', 'property', 'shop-office', 15000, 'Sunsari', 'Dharan', 'shop', { listingType: 'rent' }, 'used'],
  ['Wooden sofa set 5 seater', 'furniture', 'sofa-chairs', 35000, 'Kathmandu', 'Chabahil', 'sofa', { material: 'Sal wood', ageYears: 3 }, 'used'],
  ['Double bed with mattress', 'furniture', 'beds', 22000, 'Bhaktapur', 'Thimi', 'bed', { material: 'Wood' }, 'used'],
  ['Study table and chair', 'furniture', 'tables', 6500, 'Kaski', 'Prithvi Chowk', 'desk', {}, 'used'],
  ['Steel cupboard (dafar)', 'furniture', 'storage', 8000, 'Parsa', 'Birgunj', 'wardrobe', {}, 'used'],
  ['Goldstar shoes size 42, new', 'fashion', 'shoes-bags', 2200, 'Kathmandu', 'Asan', 'shoes', { brand: 'Goldstar', size: '42' }, 'new'],
  ['Women winter jacket, size M', 'fashion', 'women', 3500, 'Lalitpur', 'Mangal Bazar', 'jacket', { size: 'M' }, 'like-new'],
  ['Casio watch, original', 'fashion', 'watches-jewellery', 4500, 'Dhanusha', 'Janakpur', 'watch', { brand: 'Casio' }, 'used'],
  ['Loksewa preparation books set', 'books', 'exam-prep', 1500, 'Kathmandu', 'Bagbazar', 'books', {}, 'used'],
  ['Class 11 science textbooks', 'books', 'textbooks', 2000, 'Chitwan', 'Bharatpur', 'textbook', {}, 'used'],
  ['Madal, handmade', 'books', 'instruments-hobbies', 4000, 'Kaski', 'Pokhara', 'drum', {}, 'new'],
  ['Acoustic guitar with bag', 'books', 'instruments-hobbies', 9000, 'Kathmandu', 'Jhamsikhel', 'guitar', {}, 'used'],
  ['Labrador puppies, 2 months', 'pets', 'dogs', 25000, 'Lalitpur', 'Satdobato', 'puppy', { ageMonths: 2 }, 'new'],
  ['Persian cat, vaccinated', 'pets', 'cats', 15000, 'Kathmandu', 'Budhanilkantha', 'cat', { ageMonths: 8 }, 'used'],
  ['Mobile repair at your home', 'services', 'repair', 500, 'Kathmandu', 'Koteshwor', 'repair', {}, 'new'],
  ['Home tuition, math and science', 'services', 'education-tuition', 8000, 'Lalitpur', 'Lagankhel', 'teacher', {}, 'new'],
  ['Shifting service with pickup van', 'services', 'transport', 3000, 'Bhaktapur', 'Sallaghari', 'truck', {}, 'new'],
  ['Part-time cashier needed', 'jobs', 'part-time', 15000, 'Kathmandu', 'Durbarmarg', 'shop', { company: 'Himal Mart' }, 'new'],
  ['Rice cooker 1.8L, Baltra', 'electronics', 'appliance', 2800, 'Banke', 'Nepalgunj', 'kitchen', { brand: 'Baltra' }, 'used'],
  ['Hero Splendor 2017', 'vehicles', 'motorcycle', 95000, 'Kailali', 'Dhangadhi', 'motorcycle', { brand: 'Hero', year: 2017, fuel: 'petrol' }, 'used'],
  ['Laptop HP Pavilion i7', 'electronics', 'laptop-computer', 62000, 'Surkhet', 'Birendranagar', 'laptop', { brand: 'HP' }, 'used'],
];

const jitter = (n, spread) => n + (Math.random() - 0.5) * spread;

export async function seedIfEmpty() {
  if (await Listing.estimatedDocumentCount()) return;
  console.log('Empty database: adding demo users and ads (password for every demo user: demo1234)');
  const passwordHash = await bcrypt.hash('demo1234', 10);
  const users = [];
  for (const u of USERS) users.push(await User.create({ ...u, passwordHash }));

  const now = Date.now();
  for (const [i, [title, category, subcategory, price, district, area, photo, attributes, condition]] of ADS.entries()) {
    const [lat, lng] = DISTRICT_CENTERS[district];
    const refreshedAt = new Date(now - i * 3.5 * 3600 * 1000);
    await Listing.create({
      seller: users[i % users.length]._id,
      title,
      description: `${title}. Good condition, serious buyers only. Can meet in ${area}.`,
      category,
      subcategory,
      price,
      priceType: i % 3 === 0 ? 'negotiable' : 'fixed',
      condition,
      // Placeholder pictures that ship with the site (client/public/demo), so they always load.
      images: [{ url: `${process.env.PUBLIC_URL || 'http://localhost:5173'}/demo/${subcategory === 'car' ? 'car' : category}.svg` }],
      location: { province: provinceOf(district), district, area },
      // About half the ads have a map pin a few km from the district centre; the rest use the centre.
      coordinates: i % 2 === 0 ? { type: 'Point', coordinates: [jitter(lng, 0.06), jitter(lat, 0.06)] } : undefined,
      attributes,
      phoneVisible: i % 4 === 0,
      status: 'active',
      refreshedAt,
      expiresAt: new Date(refreshedAt.getTime() + AD_LIFETIME_DAYS * 86400000),
      createdAt: refreshedAt,
    });
  }
  console.log(`Added ${USERS.length} demo users and ${ADS.length} demo ads`);
}
