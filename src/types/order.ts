/** 定制下单相关类型：下单弹窗与定制页共用 */

/** 下单弹窗提交给页面的草稿（页面负责补齐 referenceIds / modelFileIds / mode / productId） */
export interface OrderDraft {
  /** 成品尺寸文案，例如 "7cm" / "18cm" */
  size: string
  note?: string
  /** 备注附件的后端文件 ID */
  attachmentIds: string[]
  customer: {
    name: string
    phone: string
    address: string
  }
}

/** 下单弹窗里「模型模式」的摘要信息 */
export interface OrderModelFileSummary {
  name?: string
  count: number
  totalSize: string
}
