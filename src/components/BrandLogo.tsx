import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * 原創品牌視覺標識：「紫荊盾 · 維港合璧」
 * 融合香港紫荊花瓣柔潤輪廓、守護盾形與維港雙流絲帶（象徵規則與 AI 共生、港深合規互聯）。
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', className = '' }) => {
  const dim = size === 'sm' ? 32 : size === 'lg' ? 48 : 40;
  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="港盾智審 FinGuard GBA Logo"
    >
      <defs>
        <linearGradient id="fgBgGrad" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#143A32" />
          <stop offset="58%" stopColor="#1C5246" />
          <stop offset="100%" stopColor="#102C26" />
        </linearGradient>
        <linearGradient id="fgGoldGrad" x1="18" y1="14" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E6C57A" />
          <stop offset="55%" stopColor="#C89B3C" />
          <stop offset="100%" stopColor="#A67B24" />
        </linearGradient>
        <linearGradient id="fgJadeRibbon" x1="18" y1="36" x2="48" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8EE3C8" />
          <stop offset="100%" stopColor="#3BB391" />
        </linearGradient>
      </defs>

      {/* 溫潤圓角松翠底板 */}
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#fgBgGrad)" />
      <rect x="3" y="3" width="58" height="58" rx="15" stroke="#E6C57A" strokeOpacity="0.28" strokeWidth="1.2" />

      {/* 守護盾牌柔潤外廓 */}
      <path
        d="M32 10.5C38.2 13.6 44.3 15.1 48.5 15.8V30.8C48.5 42.2 41.2 49.8 32 53.6C22.8 49.8 15.5 42.2 15.5 30.8V15.8C19.7 15.1 25.8 13.6 32 10.5Z"
        fill="#FFFFFF"
        fillOpacity="0.06"
        stroke="url(#fgGoldGrad)"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />

      {/* 抽象紫荊三瓣葉影（香港自然意象） */}
      <path
        d="M32 17.5C35.2 20.6 36.2 24.4 33.8 27.6C32.9 28.8 31.1 28.8 30.2 27.6C27.8 24.4 28.8 20.6 32 17.5Z"
        fill="url(#fgGoldGrad)"
        fillOpacity="0.92"
      />
      <path
        d="M21.2 26.8C24.9 25.5 28.8 26.6 30.5 29.8C27.3 31.5 23.4 30.5 21.2 26.8Z"
        fill="#E6C57A"
        fillOpacity="0.72"
      />
      <path
        d="M42.8 26.8C39.1 25.5 35.2 26.6 33.5 29.8C36.7 31.5 40.6 30.5 42.8 26.8Z"
        fill="#E6C57A"
        fillOpacity="0.72"
      />

      {/* 維港雙波絲帶 + 核驗對勾意象（港深互聯 × 雙核合規） */}
      <path
        d="M22.5 35.5C25.8 38.8 28.4 40.6 30.6 41.2C34.2 36.8 38.4 32.8 43.2 29.8"
        stroke="url(#fgJadeRibbon)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24.5 42.2C28.8 44.8 35.2 44.6 40.2 40.2"
        stroke="#E6C57A"
        strokeOpacity="0.65"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
};
