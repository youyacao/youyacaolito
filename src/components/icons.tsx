/*
 * Copyright (c) 2026 成都市一颗优雅草科技有限公司
 * 官方网站: www.youyacao.com
 *
 * 作者: 成都市一颗优雅草科技有限公司
 * 本项目参与组员: 卓伊凡
 * 卓伊凡抖音号：zhuoivan
 * 联系邮箱: 422108995@qq.com
 * 所属企业: 成都市一颗优雅草科技有限公司
 * 优雅草开源QQ交流群：929353806
 */

export function Leaf({ size = 32 }: { size?: number }) {
  return (
    <svg className="leaf" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#f7f1e4" stroke="#1f6b45" strokeWidth="1.5" />
      <path
        fill="#1f6b45"
        d="M16.2 6.2c1.8 3.6 1.7 6.4.2 9.4 3.2-1.5 6.2-1.6 9.2-.2-4.6 1.6-7.2 4.2-8.2 8.8-1.4-4.8-4.6-7.6-9.4-8.4 2.8-1.6 5.4-2 8-1.4-.8-2.8-.6-5.6.2-8.2Z"
      />
    </svg>
  )
}

export function IconDoc() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M8 4.5h11l5 5V27.5H8v-23Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M19 4.5V10h5.5M11.5 16h9M11.5 20h9M11.5 24h6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function IconSheet() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect x="5.5" y="5.5" width="21" height="21" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5.5 12.5h21M5.5 19.5h21M12.5 5.5v21M19.5 5.5v21" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

export function IconSlide() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect x="4.5" y="7" width="23" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 26.5h8M16 22v4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
