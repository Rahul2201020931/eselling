import { useState } from 'react';
import { initials } from '../format.js';

const PX = { small: 30, big: 72, huge: 112 };

// Square, face-centred crop for Cloudinary photos; other URLs (e.g. Google) unchanged.
function squareUrl(url, px) {
  if (!url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;
  const s = px * 2; // sharp on high-density screens
  return url.replace('/upload/', `/upload/f_auto,q_auto,c_fill,g_face,w_${s},h_${s}/`);
}

// A round profile picture. Falls back to initials when there is no photo or it fails to load.
export default function Avatar({ name, src, size, online, className = '' }) {
  const [broken, setBroken] = useState(false);
  const px = PX[size] ?? 40;
  const showImg = src && !broken;
  return (
    <span className={`avatar ${size ?? ''} ${className}`.trim()}>
      {showImg ? (
        <img
          src={squareUrl(src, px)}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      ) : (
        initials(name)
      )}
      {online && <span className="online-dot" title="Online" />}
    </span>
  );
}
