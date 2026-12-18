import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

/** Crisp 16-bit Pixel-Art Crown */
export const PixelCrown: React.FC<IconProps> = ({ size = 24, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    <rect x="2" y="11" width="12" height="3" fill="#9e6d1c" />
    <rect x="2" y="10" width="12" height="2" fill="#e6b64c" />
    <rect x="2" y="5" width="2" height="5" fill="#f7d77a" />
    <rect x="7" y="3" width="2" height="7" fill="#f7d77a" />
    <rect x="12" y="5" width="2" height="5" fill="#f7d77a" />
    <rect x="4" y="7" width="3" height="3" fill="#d9a13b" />
    <rect x="9" y="7" width="3" height="3" fill="#d9a13b" />
    <rect x="7" y="2" width="2" height="1" fill="#fff2b8" />
    <rect x="2" y="4" width="2" height="1" fill="#fff2b8" />
    <rect x="12" y="4" width="2" height="1" fill="#fff2b8" />
    <rect x="7" y="9" width="2" height="2" fill="#b8233c" />
    <rect x="3" y="10" width="1" height="1" fill="#4696cf" />
    <rect x="12" y="10" width="1" height="1" fill="#4696cf" />
  </svg>
);

/** Crisp 16-bit Pixel-Art Gold Coin */
export const PixelCoin: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    <rect x="5" y="2" width="6" height="12" fill="#b87f20" />
    <rect x="3" y="4" width="10" height="8" fill="#b87f20" />
    <rect x="5" y="3" width="6" height="10" fill="#ebbc52" />
    <rect x="4" y="4" width="8" height="8" fill="#ebbc52" />
    <rect x="5" y="4" width="2" height="3" fill="#fff2b3" />
    <rect x="7" y="5" width="2" height="6" fill="#9c6514" />
  </svg>
);

/** Crisp 16-bit Pixel-Art Sword */
export const PixelSword: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    <rect x="12" y="2" width="2" height="2" fill="#edf4fa" />
    <rect x="10" y="4" width="3" height="2" fill="#cbd8e6" />
    <rect x="8" y="6" width="3" height="2" fill="#e2edf7" />
    <rect x="6" y="8" width="3" height="2" fill="#b6c7d9" />
    <rect x="4" y="8" width="2" height="2" fill="#e0ab43" />
    <rect x="6" y="10" width="2" height="2" fill="#e0ab43" />
    <rect x="5" y="9" width="2" height="2" fill="#f7d77a" />
    <rect x="3" y="11" width="2" height="2" fill="#6b3e22" />
    <rect x="2" y="12" width="2" height="2" fill="#b8233c" />
  </svg>
);

/** Crisp 16-bit Pixel-Art Treasure Chest */
export const PixelChest: React.FC<IconProps & { open?: boolean }> = ({ size = 24, open = false, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    {open ? (
      <>
        <rect x="2" y="2" width="12" height="4" fill="#6b3d20" />
        <rect x="2" y="2" width="12" height="1" fill="#d9a443" />
        <rect x="3" y="5" width="10" height="3" fill="#f7d35c" />
        <rect x="5" y="4" width="6" height="2" fill="#fff2a8" />
        <rect x="2" y="7" width="12" height="7" fill="#522c15" />
        <rect x="2" y="7" width="12" height="2" fill="#d9a443" />
        <rect x="7" y="7" width="2" height="3" fill="#ffe184" />
      </>
    ) : (
      <>
        <rect x="2" y="4" width="12" height="10" fill="#5e3419" />
        <rect x="3" y="3" width="10" height="2" fill="#7d4724" />
        <rect x="2" y="4" width="2" height="10" fill="#c79234" />
        <rect x="12" y="4" width="2" height="10" fill="#c79234" />
        <rect x="2" y="7" width="12" height="2" fill="#e3b14d" />
        <rect x="6" y="6" width="4" height="4" fill="#f7d77a" />
        <rect x="7" y="7" width="2" height="2" fill="#29170b" />
      </>
    )}
  </svg>
);

/** Crisp 16-bit Pixel-Art Star */
export const PixelStar: React.FC<IconProps & { filled?: boolean }> = ({ size = 18, filled = true, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    <path
      d="M7 1h2v4h4v2h-2v2h1v4h-2v-1H6v1H4V9h1V7H3V5h4V1z"
      fill={filled ? '#f4cb58' : '#3d3228'}
    />
    {filled && <rect x="7" y="4" width="2" height="4" fill="#fff2b5" />}
  </svg>
);

/** Crisp 16-bit Pixel-Art Potion */
export const PixelPotion: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    <rect x="6" y="2" width="4" height="2" fill="#a67c52" />
    <rect x="6" y="4" width="4" height="2" fill="#c8dce8" />
    <rect x="4" y="6" width="8" height="7" fill="#a8c3d4" />
    <rect x="5" y="7" width="6" height="5" fill="#a8203c" />
    <rect x="5" y="8" width="2" height="2" fill="#f0607a" />
    <rect x="5" y="13" width="6" height="1" fill="#7c96a8" />
  </svg>
);

/** Crisp 16-bit Pixel-Art Key */
export const PixelKey: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    <rect x="2" y="5" width="5" height="6" fill="#e6b64c" />
    <rect x="3" y="6" width="3" height="4" fill="#21140c" />
    <rect x="7" y="7" width="7" height="2" fill="#f5d378" />
    <rect x="10" y="9" width="2" height="2" fill="#d9a13b" />
    <rect x="13" y="9" width="1" height="3" fill="#d9a13b" />
  </svg>
);

/** Crisp 16-bit Pixel-Art Shield */
export const PixelShield: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    <rect x="3" y="2" width="10" height="8" fill="#d9a443" />
    <rect x="4" y="10" width="8" height="2" fill="#d9a443" />
    <rect x="6" y="12" width="4" height="2" fill="#d9a443" />
    <rect x="4" y="3" width="8" height="7" fill="#731d32" />
    <rect x="5" y="10" width="6" height="2" fill="#731d32" />
    <rect x="7" y="4" width="2" height="7" fill="#f5d37e" />
    <rect x="5" y="6" width="6" height="2" fill="#f5d37e" />
  </svg>
);

/** Crisp 16-bit Pixel-Art Scroll */
export const PixelScroll: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    <rect x="3" y="2" width="10" height="2" fill="#b07c3c" />
    <rect x="4" y="4" width="8" height="8" fill="#efe2c4" />
    <rect x="3" y="12" width="10" height="2" fill="#b07c3c" />
    <rect x="5" y="6" width="6" height="1" fill="#5e3c22" />
    <rect x="5" y="8" width="5" height="1" fill="#5e3c22" />
    <rect x="5" y="10" width="4" height="1" fill="#8f2438" />
  </svg>
);

/** Crisp 16-bit Pixel-Art Dragon Emblem */
export const PixelDragon: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className={className}>
    <rect x="3" y="4" width="4" height="3" fill="#3a7d52" />
    <rect x="6" y="3" width="6" height="5" fill="#2d6642" />
    <rect x="10" y="2" width="2" height="2" fill="#f0c85c" />
    <rect x="7" y="5" width="2" height="1" fill="#ffcf4d" />
    <rect x="4" y="7" width="8" height="5" fill="#2d6642" />
    <rect x="2" y="6" width="2" height="4" fill="#d95338" />
    <rect x="6" y="9" width="4" height="3" fill="#8ec278" />
    <rect x="5" y="12" width="2" height="2" fill="#1e472d" />
    <rect x="9" y="12" width="2" height="2" fill="#1e472d" />
  </svg>
);

export const AchievementPixelIcon: React.FC<{ icon: string; size?: number }> = ({ icon, size = 24 }) => {
  switch (icon) {
    case 'crown':
      return <PixelCrown size={size} />;
    case 'sword':
      return <PixelSword size={size} />;
    case 'chest':
      return <PixelChest size={size} />;
    case 'potion':
      return <PixelPotion size={size} />;
    case 'dragon':
      return <PixelDragon size={size} />;
    case 'star':
      return <PixelStar size={size} />;
    case 'scroll':
      return <PixelScroll size={size} />;
    case 'shield':
      return <PixelShield size={size} />;
    default:
      return <PixelKey size={size} />;
  }
};

/**
 * 16x16 Retro SNES RPG Pixel-Art Character Avatars
 */
export const PixelAvatar: React.FC<{ avatarId: string; size?: number; className?: string }> = ({
  avatarId,
  size = 44,
  className,
}) => {
  const palettes: Record<
    string,
    { bg: string; hat: string; trim: string; skin: string; cloak: string; accent: string }
  > = {
    squire: { bg: '#203052', hat: '#8f9bad', trim: '#e0b04b', skin: '#f0c49b', cloak: '#6b2030', accent: '#d9a443' },
    mage: { bg: '#181f3d', hat: '#2c4180', trim: '#f5d378', skin: '#f0c8a4', cloak: '#253669', accent: '#6ec4e8' },
    ranger: { bg: '#1b3626', hat: '#2e6340', trim: '#c79b44', skin: '#e8b98e', cloak: '#3b6b3e', accent: '#a8d166' },
    bard: { bg: '#3d1725', hat: '#8c223c', trim: '#f5d378', skin: '#f2caa6', cloak: '#5e1a2c', accent: '#f0a856' },
    alchemist: { bg: '#26182b', hat: '#592347', trim: '#e6b64c', skin: '#ebd0b4', cloak: '#451c33', accent: '#e84863' },
    royal_knight: { bg: '#2b2016', hat: '#c9a03c', trim: '#fff1a8', skin: '#332824', cloak: '#7d1c30', accent: '#f7d77a' },
    dragon_tamer: { bg: '#182b24', hat: '#2c6648', trim: '#e67c3c', skin: '#e6b58a', cloak: '#244d38', accent: '#ff9642' },
    grand_monarch: { bg: '#421220', hat: '#f5cb5c', trim: '#fff4b8', skin: '#f2c8a2', cloak: '#7a1932', accent: '#4eb4e6' },
  };
  const p = palettes[avatarId] ?? palettes.squire;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={className}
      style={{
        border: '2px solid #d6a447',
        background: p.bg,
        boxShadow: 'inset 0 0 0 1px #140c08',
        display: 'block',
        flexShrink: 0,
      }}
    >
      {/* Background frame detail */}
      <rect x="0" y="0" width="16" height="16" fill={p.bg} />
      <rect x="1" y="1" width="1" height="1" fill={p.trim} opacity="0.5" />
      <rect x="14" y="1" width="1" height="1" fill={p.trim} opacity="0.5" />
      {/* Cloak / Shoulders */}
      <rect x="3" y="11" width="10" height="5" fill={p.cloak} />
      <rect x="6" y="11" width="4" height="5" fill={p.trim} />
      <rect x="7" y="12" width="2" height="2" fill={p.accent} />
      {/* Head / Face */}
      <rect x="5" y="6" width="6" height="5" fill={p.skin} />
      {/* Eyes */}
      {avatarId === 'royal_knight' ? (
        <>
          <rect x="5" y="7" width="6" height="2" fill="#1a1414" />
          <rect x="6" y="7" width="1" height="1" fill={p.accent} />
          <rect x="9" y="7" width="1" height="1" fill={p.accent} />
        </>
      ) : (
        <>
          <rect x="6" y="8" width="1" height="1" fill="#1c1412" />
          <rect x="9" y="8" width="1" height="1" fill="#1c1412" />
        </>
      )}
      {/* Hat / Crown / Helm */}
      {avatarId === 'grand_monarch' ? (
        <>
          <rect x="4" y="4" width="8" height="2" fill={p.hat} />
          <rect x="4" y="2" width="2" height="2" fill={p.trim} />
          <rect x="7" y="1" width="2" height="3" fill={p.trim} />
          <rect x="10" y="2" width="2" height="2" fill={p.trim} />
          <rect x="7" y="4" width="2" height="1" fill="#b8233c" />
        </>
      ) : avatarId === 'mage' ? (
        <>
          <rect x="3" y="5" width="10" height="1" fill={p.hat} />
          <rect x="5" y="3" width="6" height="2" fill={p.hat} />
          <rect x="6" y="1" width="4" height="2" fill={p.hat} />
          <rect x="5" y="4" width="6" height="1" fill={p.trim} />
        </>
      ) : (
        <>
          <rect x="4" y="3" width="8" height="3" fill={p.hat} />
          <rect x="5" y="2" width="6" height="1" fill={p.hat} />
          <rect x="4" y="5" width="8" height="1" fill={p.trim} />
          <rect x="11" y="2" width="2" height="2" fill={p.accent} />
        </>
      )}
    </svg>
  );
};
