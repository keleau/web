<script setup lang="ts">
/**
 * 第三方登录回调页
 *
 * 后端校验 code / state 后带一次性 ticket 跳回这里；
 * 前端用 ticket 换会话，再通过 postMessage 交给打开它的窗口。
 */
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import BrandLogo from '@/components/common/BrandLogo.vue'
import { exchangeOAuthTicket } from '@/api/auth'
import { ApiError } from '@/api/error'
import { useAuthStore } from '@/stores/auth'
import type { OAuthCallbackMessage, OAuthProvider } from '@/types/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const status = ref<'pending' | 'done' | 'error'>('pending')
const errorText = ref('')

function isProvider(value: unknown): value is OAuthProvider {
  return value === 'wechat' || value === 'qq'
}

async function finishLogin() {
  const provider = route.query.provider
  const ticket = route.query.ticket
  const state = route.query.state
  const denied = route.query.error

  if (typeof denied === 'string' && denied) {
    status.value = 'error'
    errorText.value =
      denied === 'access_denied'
        ? '你已取消授权，可回到首页重新选择登录方式。'
        : '第三方授权失败，请稍后重试。'
    return
  }

  if (!isProvider(provider) || typeof ticket !== 'string' || !ticket) {
    status.value = 'error'
    errorText.value = '回调参数不完整，请回到首页重新登录。'
    return
  }

  try {
    const session = await exchangeOAuthTicket({
      provider,
      ticket,
      state: typeof state === 'string' ? state : undefined,
    })

    status.value = 'done'
    const message: OAuthCallbackMessage = { type: 'cw:oauth', provider, session }

    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(message, window.location.origin)
      window.setTimeout(() => window.close(), 700)
      return
    }

    // 弹窗被拦截、同窗口跳转过来时，自己落登录态再回首页
    auth.completeOAuth(session)
    ElMessage.success('登录成功')
    window.setTimeout(() => router.replace('/'), 900)
  } catch (error) {
    status.value = 'error'
    errorText.value =
      error instanceof ApiError ? error.message : '登录失败，请稍后重试。'
  }
}

onMounted(finishLogin)
</script>

<template>
  <section class="oauth-callback">
    <div class="oauth-card">
      <BrandLogo />

      <span class="oauth-eyebrow">Account — oauth</span>

      <template v-if="status === 'pending'">
        <h1>正在完成登录…</h1>
        <p>正在校验第三方授权信息，请稍候。</p>
        <span class="oauth-pulse" aria-hidden="true"></span>
      </template>

      <template v-else-if="status === 'done'">
        <h1>登录成功</h1>
        <p>窗口即将自动关闭，如果没有反应，直接关掉本页即可。</p>
      </template>

      <template v-else>
        <h1>登录未完成</h1>
        <p role="alert">{{ errorText }}</p>
        <button class="btn btn--primary oauth-action" type="button" @click="router.replace('/')">
          返回首页
        </button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.oauth-callback {
  display: grid;
  min-height: 62vh;
  padding: 72px 24px;
  place-items: center;
}

.oauth-card {
  display: flex;
  width: min(420px, 100%);
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 34px 32px;
  border: 1px solid var(--hairline);
  background: var(--surface-1);
}

.oauth-eyebrow {
  margin-top: 18px;
  color: var(--sand);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.oauth-card h1 {
  color: var(--text-primary);
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.oauth-card p {
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.8;
}

.oauth-action {
  height: 40px;
  margin-top: 14px;
  padding: 0 20px;
  font-size: 12.5px;
}

.oauth-pulse {
  width: 100%;
  height: 2px;
  margin-top: 14px;
  overflow: hidden;
  background: var(--hairline);
}

.oauth-pulse::after {
  display: block;
  width: 40%;
  height: 100%;
  background: var(--brand);
  content: '';
  animation: oauth-slide 1.2s ease-in-out infinite;
}

@keyframes oauth-slide {
  from {
    transform: translateX(-100%);
  }

  to {
    transform: translateX(260%);
  }
}
</style>
