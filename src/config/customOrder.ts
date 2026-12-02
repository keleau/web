/**
 * 定制订单业务规则（尺寸、附件数量等）。
 *
 * 这些是“运营可调”的规则，集中在此配置，页面与组件只读常量，
 * 避免散落写死在组件里。
 */

/** 常用成品尺寸；自定义尺寸由用户填写 */
export const SIZE_OPTIONS = ['7cm', '8cm', '10cm', '12cm', '15cm'] as const

/** 选择「自定义」时的标识值 */
export const SIZE_CUSTOM = 'custom'

/** 默认尺寸：取常用尺寸第一项 */
export const DEFAULT_SIZE = SIZE_OPTIONS[0]

/** 自定义尺寸建议范围（单位 cm） */
export const CUSTOM_SIZE_MIN = 3
export const CUSTOM_SIZE_MAX = 40

/** 备注附件（图片）数量上限 */
export const NOTE_ATTACHMENT_MAX = 3

/** 备注附件单张大小上限（MB） */
export const NOTE_ATTACHMENT_MAX_SIZE_MB = 10
