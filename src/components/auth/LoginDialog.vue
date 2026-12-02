<script setup lang="ts">
/**
 * 登录弹窗
 *
 * 三条入口并列：手机号验证码、邮箱验证码、微信 / QQ 授权。
 * 全部调用真实后端接口，后端未实现时由 request 拦截器直接报错，
 * 不做本地假登录，也不回退到演示数据。
 */
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { ChatDotRound, ChatRound } from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth'
import type { AuthChannel, OAuthProvider } from '@/types/auth'

const PHONE_RE = /^1[3-9]\d{9}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const CODE_RE = /^\d{4,6}$/
const COUNTDOWN_SECONDS = 60

const auth = useAuthStore()

const visible = computed({
  get: () => auth.dialogOpen,
  set: (value: boolean) => {
    if (value) auth.openDialog()
    else auth.closeDialog()
  },
})

const tab = ref<AuthChannel>('phone')
const form = reactive({ phone: '', code: '', email: '', emailCode: '' })
const formError = ref('')
const submitting = ref(false)
const sending = ref<AuthChannel | null>(null)
const countdowns = reactive<Record<AuthChannel, number>>({ phone: 0, email: 0 })

const timers: Record<AuthChannel, number | undefined> = { phone: undefined, email: undefined }

const canSendCode = computed(
  () => PHONE_RE.test(form.phone.trim()) && sending.value === null && countdowns.phone === 0,
)

const canSendEmailCode = computed(
  () => EMAIL_RE.test(form.email.trim()) && sending.value === null && countdowns.email === 0,
)

function switchTab(next: AuthChannel) {
  if (tab.value === next) return
  tab.value = next
  formError.value = ''
}

function startCountdown(channel: AuthChannel) {
  countdowns[channel] = COUNTDOWN_SECONDS
  window.clearInterval(timers[channel])
  timers[channel] = window.setInterval(() => {
    countdowns[channel] -= 1
    if (countdowns[channel] <= 0) {
      window.clearInterval(timers[channel])
      timers[channel] = undefined
    }
  }, 1000)
}

function resetSensitiveFields() {
  form.code = ''
  form.emailCode = ''
  formError.value = ''
}

watch(visible, (open) => {
  if (!open) resetSensitiveFields()
})

watch(
  () => [form.phone, form.code, form.email, form.emailCode],
  () => {
    if (formError.value) formError.value = ''
  },
)

onBeforeUnmount(() => {
  window.clearInterval(timers.phone)
  window.clearInterval(timers.email)
})

async function handleSendCode() {
  const phone = form.phone.trim()
  if (!PHONE_RE.test(phone)) {
    formError.value = '请输入正确的 11 位手机号'
    return
  }
  if (!canSendCode.value) return

  sending.value = 'phone'
  try {
    await auth.sendCode(phone)
    ElMessage.success('验证码已发送，5 分钟内有效')
    startCountdown('phone')
  } catch {
    // 后端不可用或触发限流时，拦截器已弹出后端 message
  } finally {
    sending.value = null
  }
}

async function handleSendEmailCode() {
  const email = form.email.trim()
  if (!EMAIL_RE.test(email)) {
    formError.value = '请输入正确的邮箱地址'
    return
  }
  if (!canSendEmailCode.value) return

  sending.value = 'email'
  try {
    await auth.sendEmailCode(email)
    ElMessage.success('验证码已发送到邮箱，5 分钟内有效')
    startCountdown('email')
  } catch {
    // 邮箱未开通、发信通道异常等由拦截器提示
  } finally {
    sending.value = null
  }
}

async function handleSubmit() {
  if (submitting.value) return
  formError.value = ''

  if (tab.value === 'phone') {
    const phone = form.phone.trim()
    const code = form.code.trim()
    if (!PHONE_RE.test(phone)) {
      formError.value = '请输入正确的 11 位手机号'
      return
    }
    if (!CODE_RE.test(code)) {
      formError.value = '请输入 4–6 位短信验证码'
      return
    }

    submitting.value = true
    try {
      await auth.loginWithPhone({ phone, code })
      ElMessage.success('登录成功')
    } catch {
      // 验证码错误、账号禁用等由拦截器展示后端 message
    } finally {
      submitting.value = false
    }
    return
  }

  const email = form.email.trim()
  const emailCode = form.emailCode.trim()
  if (!EMAIL_RE.test(email)) {
    formError.value = '请输入正确的邮箱地址'
    return
  }
  if (!CODE_RE.test(emailCode)) {
    formError.value = '请输入 4–6 位邮箱验证码'
    return
  }

  submitting.value = true
  try {
    await auth.loginWithEmail({ email, code: emailCode })
    ElMessage.success('登录成功')
  } catch {
    // 验证码错误等由拦截器展示后端 message
  } finally {
    submitting.value = false
  }
}

async function handleOAuth(provider: OAuthProvider) {
  if (auth.pendingProvider) return
  formError.value = ''
  try {
    await auth.startOAuth(provider)
  } catch {
    // 授权地址申请失败，拦截器已提示
  }
}

function showLegal(name: string) {
  ElMessage.info(`《${name}》为演示占位，正式上线前替换为法务文案`)
}
</script>

<template>
  <el-dialog
    v-model="visible"
    width="min(430px, 94vw)"
    align-center
    append-to-body
    class="login-dialog"
    :close-on-click-modal="false"
  >
    <template #header>
      <div class="login-head">
        <span class="login-eyebrow">Account — sign in</span>
        <h2>登录造物工坊</h2>
        <p>登录后可保存定制进度、查看订单与收藏。</p>
      </div>
    </template>

    <div class="login-body">
      <div class="login-tabs" role="tablist" aria-label="登录方式">
        <button
          class="login-tab"
          :class="{ 'is-active': tab === 'phone' }"
          role="tab"
          type="button"
          :aria-selected="tab === 'phone'"
          @click="switchTab('phone')"
        >
          手机号登录
        </button>
        <button
          class="login-tab"
          :class="{ 'is-active': tab === 'email' }"
          role="tab"
          type="button"
          :aria-selected="tab === 'email'"
          @click="switchTab('email')"
        >
          邮箱登录
        </button>
      </div>

      <form class="login-form" novalidate @submit.prevent="handleSubmit">
        <div v-if="tab === 'phone'" class="login-fields">
          <label class="field">
            <span class="field__label">手机号</span>
            <el-input
              v-model="form.phone"
              maxlength="11"
              inputmode="numeric"
              autocomplete="tel"
              placeholder="请输入 11 位手机号"
            />
          </label>

          <label class="field">
            <span class="field__label">短信验证码</span>
            <div class="field__row">
              <el-input
                v-model="form.code"
                maxlength="6"
                inputmode="numeric"
                autocomplete="one-time-code"
                placeholder="6 位验证码"
              />
              <button
                class="code-button"
                type="button"
                :disabled="!canSendCode"
                @click="handleSendCode"
              >
                {{ countdowns.phone > 0 ? `${countdowns.phone}s 后重发` : sending === 'phone' ? '发送中…' : '获取验证码' }}
              </button>
            </div>
          </label>

          <p class="login-hint">未注册的手机号验证通过后将自动创建账号。</p>
        </div>

        <div v-else class="login-fields">
          <label class="field">
            <span class="field__label">邮箱</span>
            <el-input
              v-model="form.email"
              type="email"
              autocomplete="email"
              placeholder="name@example.com"
            />
          </label>

          <label class="field">
            <span class="field__label">邮箱验证码</span>
            <div class="field__row">
              <el-input
                v-model="form.emailCode"
                maxlength="6"
                inputmode="numeric"
                autocomplete="one-time-code"
                placeholder="6 位验证码"
              />
              <button
                class="code-button"
                type="button"
                :disabled="!canSendEmailCode"
                @click="handleSendEmailCode"
              >
                {{
                  countdowns.email > 0
                    ? `${countdowns.email}s 后重发`
                    : sending === 'email'
                      ? '发送中…'
                      : '获取验证码'
                }}
              </button>
            </div>
          </label>

          <p class="login-hint">验证码 5 分钟内有效，未注册邮箱验证通过后将自动创建账号。</p>
        </div>

        <p v-if="formError" class="login-error" role="alert">{{ formError }}</p>

        <button class="btn btn--primary login-submit" type="submit" :disabled="submitting">
          {{ submitting ? '登录中…' : '登录 / 注册' }}
        </button>
      </form>

      <div class="login-divider"><span>其他登录方式</span></div>

      <div class="oauth-row">
        <button
          class="oauth-button oauth-button--wechat"
          type="button"
          :disabled="Boolean(auth.pendingProvider)"
          @click="handleOAuth('wechat')"
        >
          <el-icon :size="16"><ChatDotRound /></el-icon>
          {{ auth.pendingProvider === 'wechat' ? '打开微信授权…' : '微信登录' }}
        </button>
        <button
          class="oauth-button oauth-button--qq"
          type="button"
          :disabled="Boolean(auth.pendingProvider)"
          @click="handleOAuth('qq')"
        >
          <el-icon :size="16"><ChatRound /></el-icon>
          {{ auth.pendingProvider === 'qq' ? '打开 QQ 授权…' : 'QQ 登录' }}
        </button>
      </div>

      <p class="login-terms">
        登录即代表同意
        <a href="#" @click.prevent="showLegal('服务条款')">《服务条款》</a>
        与
        <a href="#" @click.prevent="showLegal('隐私政策')">《隐私政策》</a>
      </p>
    </div>
  </el-dialog>
</template>

<style scoped>
.login-head h2 {
  margin-top: 4px;
  color: var(--text-primary);
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.login-head p {
  margin-top: 6px;
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.7;
}

.login-eyebrow {
  color: var(--sand);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.login-body {
  display: flex;
  flex-direction: column;
}

.login-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.02);
}

.login-tab {
  height: 36px;
  border-radius: 9px;
  color: var(--text-muted);
  font-size: 12.5px;
  font-weight: 500;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.login-tab:hover {
  color: var(--text-secondary);
}

.login-tab.is-active {
  background: var(--surface-3);
  box-shadow: inset 0 0 0 1px var(--hairline-strong);
  color: var(--text-primary);
}

.login-form {
  margin-top: 18px;
}

.login-fields {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field__label {
  color: var(--text-dim);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.field__row {
  display: flex;
  gap: 8px;
}

.field__row :deep(.el-input) {
  flex: 1;
}

.code-button {
  width: 114px;
  height: 44px;
  flex-shrink: 0;
  border: 1px solid var(--hairline-strong);
  border-radius: 10px;
  color: var(--text-secondary);
  font-size: 11.5px;
  white-space: nowrap;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    color 0.2s ease;
}

.code-button:hover:not(:disabled) {
  border-color: var(--brand-border);
  background: rgba(2, 155, 254, 0.08);
  color: var(--text-primary);
}

.code-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.login-hint {
  color: var(--text-dim);
  font-size: 10.5px;
  line-height: 1.6;
}

.login-error {
  margin-top: 12px;
  padding: 8px 10px;
  border: 1px solid rgba(255, 120, 120, 0.32);
  border-radius: 8px;
  background: rgba(255, 99, 99, 0.08);
  color: #ffb8b8;
  font-size: 11.5px;
}

.login-submit {
  width: 100%;
  height: 44px;
  margin-top: 16px;
}

.login-submit:disabled {
  box-shadow: none;
  cursor: not-allowed;
  opacity: 0.5;
  transform: none;
}

.login-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 20px 0 14px;
  color: var(--text-dim);
  font-size: 10px;
  letter-spacing: 0.08em;
}

.login-divider::before,
.login-divider::after {
  height: 1px;
  flex: 1;
  background: var(--hairline);
  content: '';
}

.oauth-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.oauth-button {
  display: inline-flex;
  height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  color: var(--text-secondary);
  font-size: 12.5px;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    color 0.2s ease;
}

.oauth-button--wechat :deep(.el-icon) {
  color: #6fdb8f;
}

.oauth-button--qq :deep(.el-icon) {
  color: #5aa8ff;
}

.oauth-button:hover:not(:disabled) {
  border-color: var(--hairline-strong);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
}

.oauth-button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.login-terms {
  margin-top: 18px;
  color: var(--text-dim);
  font-size: 10px;
  line-height: 1.8;
  text-align: center;
}

.login-terms a {
  color: var(--text-muted);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.login-terms a:hover {
  color: var(--text-secondary);
}

.login-body :deep(.el-input__wrapper) {
  height: 44px;
  padding: 0 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  box-shadow: inset 0 0 0 1px var(--hairline);
  transition:
    background-color 0.2s ease,
    box-shadow 0.2s ease;
}

.login-body :deep(.el-input__wrapper:hover) {
  box-shadow: inset 0 0 0 1px var(--hairline-strong);
}

.login-body :deep(.el-input__wrapper.is-focus) {
  background: rgba(2, 155, 254, 0.06);
  box-shadow: inset 0 0 0 1px var(--brand-border);
}

.login-body :deep(.el-input__inner) {
  height: 44px;
  color: var(--text-primary);
  font-size: 13px;
}

.login-body :deep(.el-input__inner::placeholder) {
  color: var(--text-dim);
}

.login-body :deep(.el-input__suffix-inner) {
  color: var(--text-muted);
}

:global(.login-dialog.el-dialog) {
  border: 1px solid var(--hairline);
  border-radius: 18px;
  background: var(--surface-1);
  box-shadow: 0 40px 90px rgba(0, 0, 0, 0.65);
}

:global(.login-dialog .el-dialog__header) {
  margin-right: 0;
  padding: 26px 28px 0;
}

:global(.login-dialog .el-dialog__body) {
  padding: 16px 28px 26px;
}

:global(.login-dialog .el-dialog__headerbtn) {
  top: 20px;
  right: 20px;
}

:global(.login-dialog .el-dialog__headerbtn .el-dialog__close) {
  color: var(--text-muted);
}

:global(.login-dialog .el-dialog__headerbtn:hover .el-dialog__close) {
  color: var(--text-primary);
}

@media (max-width: 480px) {
  :global(.login-dialog .el-dialog__header) {
    padding: 22px 20px 0;
  }

  :global(.login-dialog .el-dialog__body) {
    padding: 14px 20px 22px;
  }
}
</style>
