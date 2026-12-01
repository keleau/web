import { defineStore } from 'pinia'
import {
  fetchCurrentUser,
  fetchOAuthAuthorizeUrl,
  loginByEmail,
  loginByPhone,
  logout,
  sendEmailCode as requestEmailCode,
  sendSmsCode,
} from '@/api/auth'
import type {
  AuthSession,
  AuthUser,
  EmailLoginPayload,
  OAuthProvider,
  PhoneLoginPayload,
} from '@/types/auth'
import { removeStorage, STORAGE_KEYS } from '@/utils/storage'

interface AuthState {
  token: string
  user: AuthUser | null
  /** 登录弹窗开关：顶栏、订单入口共用 */
  dialogOpen: boolean
  /** 正在用本地 token 拉取用户信息 */
  restoring: boolean
  /** 正在申请授权地址的第三方渠道 */
  pendingProvider: OAuthProvider | null
  /** restore 是否已执行，避免重复请求 */
  hydrated: boolean
}

/* token 以裸字符串存取：request.ts 直接拿它拼 Bearer 头，不能套 JSON 引号 */
function readToken(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.token) ?? ''
  } catch {
    return ''
  }
}

function writeToken(token: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.token, token)
  } catch {
    // 隐私模式下存储不可用：本次会话仍以内存态生效
  }
}

/**
 * 登录态 Store
 * - token 只存 localStorage，user 每次启动通过 /auth/me 校验
 * - 所有登录动作都调用真实接口，失败由拦截器提示，不做本地假登录
 */
export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    token: readToken(),
    user: null,
    dialogOpen: false,
    restoring: false,
    pendingProvider: null,
    hydrated: false,
  }),

  getters: {
    isLoggedIn: (state) => Boolean(state.token),
    displayName: (state) =>
      state.user?.nickname || state.user?.phone || state.user?.email || '已登录用户',
    /** 顶栏头像占位：取昵称首字 */
    avatarText: (state) => (state.user?.nickname || 'U').trim().charAt(0).toUpperCase(),
  },

  actions: {
    openDialog() {
      this.dialogOpen = true
    },

    closeDialog() {
      this.dialogOpen = false
    },

    /** 登录成功后的统一落库：写 token + 用户信息 */
    applySession(session: AuthSession) {
      this.token = session.token
      this.user = session.user
      writeToken(session.token)
    },

    clearSession() {
      this.token = ''
      this.user = null
      removeStorage(STORAGE_KEYS.token)
    },

    /** 启动时用本地 token 换用户信息；token 失效则清空登录态 */
    async restore() {
      if (this.hydrated) return
      this.hydrated = true
      if (!this.token) return

      this.restoring = true
      try {
        this.user = await fetchCurrentUser({ silent: true })
      } catch {
        this.clearSession()
      } finally {
        this.restoring = false
      }
    },

    async sendCode(phone: string) {
      await sendSmsCode(phone)
    },

    async sendEmailCode(email: string) {
      await requestEmailCode(email)
    },

    async loginWithPhone(payload: PhoneLoginPayload) {
      const session = await loginByPhone(payload)
      this.applySession(session)
      this.closeDialog()
      return session
    },

    async loginWithEmail(payload: EmailLoginPayload) {
      const session = await loginByEmail(payload)
      this.applySession(session)
      this.closeDialog()
      return session
    },

    /**
     * 第三方登录：先向后端要授权地址，再在弹窗里打开授权页。
     * 后端回调到 /oauth/callback，回调页用 ticket 换到 session 后
     * postMessage { type: 'cw:oauth', provider, session } 给本站窗口。
     */
    async startOAuth(provider: OAuthProvider) {
      const popup = window.open('', 'cw-oauth', 'width=520,height=660,noopener=no')
      this.pendingProvider = provider

      try {
        const redirectUri = `${window.location.origin}/oauth/callback`
        const { authorizeUrl } = await fetchOAuthAuthorizeUrl(provider, redirectUri)
        if (!authorizeUrl) throw new Error('后端未返回授权地址')
        if (popup) {
          popup.location.href = authorizeUrl
        } else {
          // 弹窗被拦截时退回当前窗口跳转，由回调页负责回到本站
          window.location.href = authorizeUrl
        }
      } catch (error) {
        popup?.close()
        throw error
      } finally {
        this.pendingProvider = null
      }
    },

    /** 回调页 postMessage 拿到会话后调用 */
    completeOAuth(session: AuthSession) {
      this.applySession(session)
      this.closeDialog()
    },

    async signOut() {
      try {
        await logout()
      } catch {
        // 后端不可用也要能退出本地登录态
      }
      this.clearSession()
    },
  },
})
