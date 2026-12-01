<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import SiteHeader from '@/components/layout/SiteHeader.vue'
import SiteFooter from '@/components/layout/SiteFooter.vue'
import FloatingCart from '@/components/common/FloatingCart.vue'
import CartDrawer from '@/components/cart/CartDrawer.vue'
import LoginDialog from '@/components/auth/LoginDialog.vue'
import { useReveal } from '@/composables/useReveal'
import { useAuthStore } from '@/stores/auth'
import type { OAuthCallbackMessage } from '@/types/auth'

const route = useRoute()
const auth = useAuthStore()

// 定制页是完整工作流页面，隐藏页脚让上传与预览占满视口
const showFooter = computed(() => route.name !== 'custom')

// 初始化滚动入场动画（IntersectionObserver）
useReveal()

/** 第三方授权回调页通过 postMessage 把会话送回本站 */
function handleOAuthMessage(event: MessageEvent) {
  if (event.origin !== window.location.origin) return

  const data = event.data as Partial<OAuthCallbackMessage> | null
  if (!data || data.type !== 'cw:oauth' || !data.session) return

  auth.completeOAuth(data.session)
  ElMessage.success('登录成功')
}

onMounted(() => {
  window.addEventListener('message', handleOAuthMessage)
  // 本地有 token 时用 /auth/me 校验一次，失效则清空登录态
  void auth.restore()
})

onBeforeUnmount(() => {
  window.removeEventListener('message', handleOAuthMessage)
})
</script>

<template>
  <el-config-provider :locale="zhCn">
    <div class="app-shell">
      <SiteHeader />
      <main class="site-main">
        <router-view />
      </main>
      <SiteFooter v-if="showFooter" />
      <FloatingCart />
      <CartDrawer />
      <LoginDialog />
    </div>
  </el-config-provider>
</template>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
  flex-direction: column;
  background-color: var(--bg);
}

.site-main {
  flex: 1;
}
</style>
