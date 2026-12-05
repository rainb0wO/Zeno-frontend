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

/** 浅色导航。底与页面白一致，选中只稀释品牌青绿并配左侧强调条，悬停用画布灰。 */
export const navTone = {
  bg: brand.bg,
  selectedBg: 'rgba(15, 118, 110, 0.12)',
  selectedHoverBg: 'rgba(15, 118, 110, 0.18)',
  hoverBg: brand.canvas,
  activeBg: 'rgba(17, 17, 17, 0.06)',
  line: 'rgba(17, 17, 17, 0.08)',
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
      siderBg: navTone.bg,
      lightSiderBg: navTone.bg,
      headerBg: brand.bg,
      headerColor: brand.text,
      bodyBg: brand.canvas,
      triggerBg: navTone.bg,
      lightTriggerBg: navTone.bg,
      triggerColor: brand.text,
      lightTriggerColor: brand.text,
    },
    Menu: {
      itemBg: navTone.bg,
      subMenuItemBg: navTone.bg,
      popupBg: navTone.bg,
      itemColor: brand.textSecondary,
      itemHoverColor: brand.text,
      itemSelectedColor: brand.teal,
      itemSelectedBg: navTone.selectedBg,
      itemHoverBg: navTone.hoverBg,
      itemActiveBg: navTone.activeBg,
      activeBarWidth: 0,
      activeBarBorderWidth: 0,
    },
  },
};
