import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';

// `npm run dev:local` (or MONGODB_URI=local) starts a MongoDB on this computer instead of Atlas.
// Data is kept in server/.localdb, so it survives restarts. Only for development.
export const useLocalDb = () => process.argv.includes('--local') || process.env.MONGODB_URI === 'local';

async function startLocalMongo() {
  let MongoMemoryServer;
  try {
    ({ MongoMemoryServer } = await import('mongodb-memory-server'));
  } catch {
    throw new Error('Local database mode needs the dev packages. Run "npm install" in the server folder first.');
  }
  const dbPath = path.resolve('.localdb');
  fs.mkdirSync(dbPath, { recursive: true });
  console.log('Starting local MongoDB (the first start downloads it, about 600 MB, once)...');
  const server = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger', port: 27099 } });
  return server.getUri('eselling');
}

export async function connectDB() {
  mongoose.set('strictQuery', true);
  if (useLocalDb()) {
    await mongoose.connect(await startLocalMongo());
    console.log('Local MongoDB connected (data in server/.localdb)');
    return;
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set. Copy .env.example to .env first, or run "npm run dev:local".');
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  } catch (err) {
    const blocked = /whitelist|IP|ServerSelection|Could not connect/i.test(err.message);
    throw new Error(
      blocked
        ? 'Could not reach MongoDB Atlas. Most often your current internet address is not allowed:\n' +
            '  Atlas > Network Access > Add IP Address > "Allow access from anywhere" (0.0.0.0/0) or "Add current IP".\n' +
            '  Also check the user name and password in MONGODB_URI.\n' +
            '  To try the site without Atlas, run: npm run dev:local'
        : err.message
    );
  }
  console.log('MongoDB connected');
}
