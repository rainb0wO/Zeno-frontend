import type { ThemeConfig } from 'antd';

/** 忠程协同平台色。与 index.css 的 --brand-* 保持一致。 */
export const brand = {
  text: '#111111',
  teal: '#0F766E',
  tealHover: '#0D6861',
  bg: '#FFFFFF',
  textSecondary: '#737373',
  dark: '#101012',
  darkText: '#F5F5F5',
  darkTextSecondary: '#A3A3A3',
  canvas: '#F5F5F5',
} as const;

/** 深色导航的选中与悬停。只稀释品牌青绿，不另起一套色。 */
export const navTone = {
  selectedBg: 'rgba(15, 118, 110, 0.18)',
  selectedHoverBg: 'rgba(15, 118, 110, 0.26)',
  hoverBg: 'rgba(245, 245, 245, 0.06)',
} as const;

export const appTheme: ThemeConfig = {
  token: {
    colorPrimary: brand.teal,
    colorInfo: brand.teal,
    colorLink: brand.teal,
    colorText: brand.text,
    colorTextSecondary: brand.textSecondary,
    colorBgBase: brand.bg,
    colorBgLayout: brand.canvas,
    fontFamily:
      'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
  },
  components: {
    Layout: {
      siderBg: brand.dark,
      headerBg: brand.bg,
      headerColor: brand.text,
      bodyBg: brand.canvas,
      triggerBg: brand.dark,
      triggerColor: brand.darkText,
    },
    Menu: {
      darkItemBg: brand.dark,
      darkSubMenuItemBg: brand.dark,
      darkPopupBg: brand.dark,
      darkItemColor: brand.darkTextSecondary,
      darkItemHoverColor: brand.darkText,
      darkItemSelectedColor: brand.darkText,
      darkItemSelectedBg: navTone.selectedBg,
      darkItemHoverBg: navTone.hoverBg,
      itemColor: brand.text,
      itemHoverColor: brand.teal,
      itemSelectedColor: brand.teal,
      itemSelectedBg: 'rgba(15, 118, 110, 0.12)',
      itemHoverBg: 'rgba(15, 118, 110, 0.08)',
    },
  },
};
