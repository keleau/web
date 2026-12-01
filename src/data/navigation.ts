/* 顶部导航配置：页面跳转与锚点跳转写在一处，避免散落在模板里 */
import type { NavItem } from '@/types/content'

export const primaryNav: NavItem[] = [
  { label: '首页', to: '/' },
  { label: '生产工具', to: '/', anchor: '#features' },
  { label: '社区', to: '/store' },
  { label: '我的订单', demo: true },
]
