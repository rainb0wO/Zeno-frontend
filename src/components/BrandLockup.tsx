import './BrandLockup.css';

type BrandSurface = 'light' | 'dark';

const lockupSrc: Record<BrandSurface, string> = {
  light: '/brand/lockup-light/lockup.png',
  dark: '/brand/lockup-dark/lockup.png',
};

const markSrc: Record<BrandSurface, string> = {
  light: '/brand/icon/icon.png',
  dark: '/brand/icon/icon-on-dark.png',
};

/** 平台横版字标。使用定稿 PNG，不重绘文字。 */
export function BrandLockup({ variant }: { variant: BrandSurface }) {
  return (
    <div className="brand-lockup">
      <img src={lockupSrc[variant]} alt="ZHONG CHENG 忠程协同" />
    </div>
  );
}

/** 收起侧栏等窄位置使用的 ZC 图标。 */
export function BrandMark({ variant }: { variant: BrandSurface }) {
  return <img className="brand-mark" src={markSrc[variant]} alt="忠程协同" />;
}
