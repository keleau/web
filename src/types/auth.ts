/** 登录相关类型：与 docs/backend/01-后端接口与功能文档.md 第 5 节接口约定保持一致 */

/** 验证码登录渠道（手机号 / 邮箱） */
export type AuthChannel = 'phone' | 'email'

/** 第三方授权渠道 */
export type OAuthProvider = 'wechat' | 'qq'

export interface AuthUser {
  id: string
  nickname: string
  avatarUrl?: string
  phone?: string
  email?: string
}

/** 登录成功返回：token 由前端写入 localStorage，user 用于顶栏展示 */
export interface AuthSession {
  token: string
  /** 有效期（秒），后端不返回时前端不做倒计时处理 */
  expiresIn?: number
  user: AuthUser
}

export interface SmsCodePayload {
  phone: string
  /** 同一套验证码可用于登录与注册，后端按 scene 区分模板 */
  scene: 'login'
}

export interface PhoneLoginPayload {
  phone: string
  code: string
}

/** 邮箱验证码：与短信验证码同一套规则，按邮箱发送 */
export interface EmailCodePayload {
  email: string
  scene: 'login'
}

export interface EmailLoginPayload {
  email: string
  code: string
}

/** 后端生成第三方授权地址；前端只负责跳转，不接触 AppSecret */
export interface OAuthAuthorizeResult {
  authorizeUrl: string
  state: string
}

/**
 * 回调页用一次性 ticket 换会话
 * 后端回调时签发 60 秒有效的 ticket，前端不接触 code / access_token
 */
export interface OAuthExchangePayload {
  provider: OAuthProvider
  ticket: string
  state?: string
}

/** 第三方回调页通过 postMessage 回传的登录结果 */
export interface OAuthCallbackMessage {
  type: 'cw:oauth'
  provider: OAuthProvider
  session: AuthSession
}
