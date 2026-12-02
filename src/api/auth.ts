/**
 * 登录相关接口（对应 docs/backend/01-后端接口与功能文档.md 第 5 节）
 *
 * 全部走真实后端：后端未实现时请求会失败，由拦截器弹出后端 message，
 * 前端不会伪造登录成功或回退到假数据。
 */
import { http } from './request'
import type {
  AuthSession,
  AuthUser,
  EmailCodePayload,
  EmailLoginPayload,
  OAuthAuthorizeResult,
  OAuthExchangePayload,
  OAuthProvider,
  PhoneLoginPayload,
  SmsCodePayload,
} from '@/types/auth'

/** 发送短信验证码 */
export function sendSmsCode(phone: string) {
  const payload: SmsCodePayload = { phone, scene: 'login' }
  return http.post<null>('/auth/sms/code', payload, { skipAuth: true })
}

/** 发送邮箱验证码：规则与短信一致，60 秒间隔、5 分钟有效 */
export function sendEmailCode(email: string) {
  const payload: EmailCodePayload = { email, scene: 'login' }
  return http.post<null>('/auth/email/code', payload, { skipAuth: true })
}

/** 手机号 + 短信验证码登录（未注册时后端可自动建号） */
export function loginByPhone(payload: PhoneLoginPayload) {
  return http.post<AuthSession>('/auth/login/phone', payload, { skipAuth: true })
}

/** 邮箱 + 邮箱验证码登录（未注册时后端可自动建号） */
export function loginByEmail(payload: EmailLoginPayload) {
  return http.post<AuthSession>('/auth/login/email', payload, { skipAuth: true })
}

/** 获取第三方授权地址：redirectUri 必须与后端控制台登记的一致 */
export function fetchOAuthAuthorizeUrl(provider: OAuthProvider, redirectUri: string) {
  return http.get<OAuthAuthorizeResult>(`/auth/oauth/${provider}/authorize`, {
    params: { redirectUri },
    skipAuth: true,
  })
}

/**
 * 第三方回调：用一次性 ticket 换登录会话
 * 错误由回调页展示，这里关闭全局提示避免重复弹两条
 */
export function exchangeOAuthTicket(payload: OAuthExchangePayload) {
  return http.post<AuthSession>('/auth/oauth/exchange', payload, {
    skipAuth: true,
    skipErrorMessage: true,
  })
}

/** 当前登录用户；token 无效时返回 401 */
export function fetchCurrentUser(options: { silent?: boolean } = {}) {
  return http.get<AuthUser>('/auth/me', { skipErrorMessage: options.silent })
}

/** 退出登录：后端负责把 token 加入黑名单，前端无论成败都会清本地态 */
export function logout() {
  return http.post<null>('/auth/logout', undefined, { skipErrorMessage: true })
}
