import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { User } from './models/User.js';
import { Conversation } from './models/Conversation.js';

// Live chat: new messages, "typing..." and "seen" arrive instantly over Socket.IO.
// The REST routes stay the source of truth; sockets only push what changed,
// and the client keeps a slow poll as a backup if the socket cannot connect.

let io = null;
const online = new Map(); // userId -> number of open tabs

const room = (userId) => `user:${userId}`;

function readCookie(header = '', name = 'token') {
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

// Everyone this user has a chat with, so they can see when the user comes online or goes offline.
async function contactsOf(userId) {
  const convs = await Conversation.find({ $or: [{ buyer: userId }, { seller: userId }] })
    .select('buyer seller')
    .limit(300)
    .lean();
  const ids = new Set();
  for (const c of convs) ids.add(String(String(c.buyer) === userId ? c.seller : c.buyer));
  return [...ids];
}

async function announcePresence(userId, isOnline) {
  if (!io) return;
  const contacts = await contactsOf(userId).catch(() => []);
  for (const id of contacts) io.to(room(id)).emit('presence', { userId, online: isOnline });
}

export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    path: '/api/socket.io',
    cors: { origin: process.env.PUBLIC_URL, credentials: true },
  });

  // Same login cookie as the REST API.
  io.use(async (socket, next) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie);
      if (!token) return next(new Error('Please log in first'));
      const { id } = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(id).select('_id isBanned');
      if (!user || user.isBanned) return next(new Error('Please log in first'));
      socket.data.userId = String(user._id);
      next();
    } catch {
      next(new Error('Please log in first'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    socket.join(room(userId));
    const tabs = (online.get(userId) || 0) + 1;
    online.set(userId, tabs);
    if (tabs === 1) announcePresence(userId, true);

    // "typing..." is forwarded to the other person in the chat, after checking the sender belongs to it.
    socket.on('typing', async ({ conversationId } = {}) => {
      try {
        const conv = await Conversation.findById(conversationId).select('buyer seller').lean();
        if (!conv) return;
        const buyer = String(conv.buyer);
        const seller = String(conv.seller);
        if (userId !== buyer && userId !== seller) return;
        io.to(room(userId === buyer ? seller : buyer)).emit('typing', { conversationId, userId });
      } catch {
        // bad id: ignore
      }
    });

    socket.on('disconnect', () => {
      const left = (online.get(userId) || 1) - 1;
      if (left <= 0) {
        online.delete(userId);
        announcePresence(userId, false);
      } else {
        online.set(userId, left);
      }
    });
  });
  return io;
}

export function emitToUser(userId, event, data) {
  io?.to(room(String(userId))).emit(event, data);
}

export const isOnline = (userId) => online.has(String(userId));
