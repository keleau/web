<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { Bell, Close, Menu, Service } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import BrandLogo from '@/components/common/BrandLogo.vue'
import { getPrimaryNav } from '@/services/content'
import { useAuthStore } from '@/stores/auth'
import type { NavItem } from '@/types/content'

const primaryNav = getPrimaryNav()
const auth = useAuthStore()

const route = useRoute()
const router = useRouter()
const drawerOpen = ref(false)

function isActive(item: NavItem) {
  if (!item.to) return false
  if (item.anchor) return route.path === '/' && route.hash === item.anchor
  if (item.to === '/') return route.path === '/' && !route.hash
  return route.path === item.to
}

function handleNav(item: NavItem) {
  drawerOpen.value = false

  if (item.demo || !item.to) {
    ElMessage.info(`「${item.label}」需要登录后使用（演示）`)
    return
  }

  if (route.path === item.to && (route.hash || '') === (item.anchor || '')) {
    if (item.anchor) {
      document.querySelector(item.anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    return
  }

  router.push({ path: item.to, hash: item.anchor })
}

function contact() {
  ElMessage.info('客服热线：13380042016（演示）')
}

function login() {
  drawerOpen.value = false
  auth.openDialog()
}

async function signOut() {
  drawerOpen.value = false
  await auth.signOut()
  ElMessage.success('已退出登录')
}
</script>

<template>
  <header class="site-header">
    <div class="site-header__inner">
      <div class="site-header__left">
        <button
          class="icon-button menu-button"
          type="button"
          aria-label="打开导航菜单"
          @click="drawerOpen = true"
        >
          <el-icon :size="18"><Menu /></el-icon>
        </button>

        <RouterLink class="brand-link" to="/" aria-label="造物工坊 首页">
          <BrandLogo />
        </RouterLink>

        <nav class="site-nav" aria-label="主导航">
          <button
            v-for="item in primaryNav"
            :key="item.label"
            class="site-nav__item"
            :class="{ 'is-active': isActive(item) }"
            :aria-current="isActive(item) ? 'page' : undefined"
            type="button"
            @click="handleNav(item)"
          >
            {{ item.label }}
          </button>
        </nav>
      </div>

      <div class="site-header__right">
        <button class="contact-button" type="button" @click="contact">
          <el-icon :size="14"><Service /></el-icon>
          <span>联系我们</span>
        </button>

        <el-popover placement="bottom-end" :width="200" trigger="click" popper-class="msg-popover">
          <template #reference>
            <button class="icon-button message-button" type="button" aria-label="消息中心">
              <el-icon :size="16"><Bell /></el-icon>
            </button>
          </template>
          <div class="message-popover">
            <strong>消息中心</strong>
            <span>暂无消息</span>
          </div>
        </el-popover>

        <template v-if="auth.isLoggedIn">
          <el-popover
            placement="bottom-end"
            :width="210"
            trigger="click"
            popper-class="account-popover"
          >
            <template #reference>
              <button class="account-button" type="button" :aria-label="`账号：${auth.displayName}`">
                <span class="account-avatar">{{ auth.avatarText }}</span>
                <span class="account-name">{{ auth.displayName }}</span>
              </button>
            </template>
            <div class="account-menu">
              <strong>{{ auth.displayName }}</strong>
              <span>{{ auth.user?.phone || auth.user?.email || '已登录' }}</span>
              <button class="account-menu__logout" type="button" @click="signOut">
                退出登录
              </button>
            </div>
          </el-popover>
        </template>
        <button v-else class="login-button" type="button" @click="login">登录</button>
      </div>
    </div>

    <el-drawer
      v-model="drawerOpen"
      direction="ltr"
      size="280px"
      :with-header="false"
      append-to-body
      class="nav-drawer"
    >
      <div class="drawer-head">
        <BrandLogo />
        <button class="icon-button" type="button" aria-label="关闭导航菜单" @click="drawerOpen = false">
          <el-icon :size="16"><Close /></el-icon>
        </button>
      </div>

      <nav class="drawer-nav" aria-label="移动端导航">
        <button
          v-for="item in primaryNav"
          :key="item.label"
          class="drawer-nav__item"
          :class="{ 'is-active': isActive(item) }"
          :aria-current="isActive(item) ? 'page' : undefined"
          type="button"
          @click="handleNav(item)"
        >
          {{ item.label }}
        </button>
      </nav>

      <div class="drawer-foot">
        <button class="contact-button" type="button" @click="contact">
          <el-icon :size="14"><Service /></el-icon>
          <span>联系我们</span>
        </button>

        <template v-if="auth.isLoggedIn">
          <div class="drawer-account">
            <span class="account-avatar">{{ auth.avatarText }}</span>
            <div>
              <strong>{{ auth.displayName }}</strong>
              <span>{{ auth.user?.phone || auth.user?.email || '已登录' }}</span>
            </div>
          </div>
          <button class="login-button" type="button" @click="signOut">退出登录</button>
        </template>
        <button v-else class="login-button" type="button" @click="login">登录</button>
      </div>
    </el-drawer>
  </header>
</template>

<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 130;
  border-bottom: 1px solid var(--hairline);
  background-color: rgba(9, 9, 11, 0.78);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
}

.site-header__inner {
  display: flex;
  width: 100%;
  max-width: var(--page-max);
  height: var(--header-height);
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 0 auto;
  padding: 0 clamp(18px, 3vw, 40px);
}

.site-header__left {
  display: flex;
  min-width: 0;
  align-self: stretch;
  align-items: center;
  gap: 20px;
}

.site-header__right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-link {
  display: inline-flex;
  flex-shrink: 0;
}

.icon-button {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--hairline);
  border-radius: 999px;
  color: var(--text-muted);
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;
}

.icon-button:hover {
  border-color: var(--hairline-strong);
  background-color: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
}

.contact-button {
  display: inline-flex;
  height: 34px;
  align-items: center;
  gap: 7px;
  padding: 0 4px;
  color: var(--text-muted);
  font-size: 12px;
  transition: color 0.2s ease;
}

.contact-button:hover {
  color: var(--text-primary);
}

.login-button {
  display: inline-flex;
  height: 34px;
  align-items: center;
  padding: 0 18px;
  border: 1px solid var(--hairline-strong);
  border-radius: 999px;
  color: var(--text-secondary);
  font-size: 12px;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    color 0.2s ease;
}

.login-button:hover {
  border-color: var(--brand-border);
  background-color: rgba(2, 155, 254, 0.1);
  color: var(--text-primary);
}

.account-button {
  display: inline-flex;
  height: 34px;
  align-items: center;
  gap: 8px;
  padding: 0 10px 0 4px;
  border: 1px solid var(--hairline);
  border-radius: 999px;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.account-button:hover {
  border-color: var(--hairline-strong);
  background-color: rgba(255, 255, 255, 0.05);
}

.account-avatar {
  display: inline-flex;
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--brand-soft);
  color: var(--brand-strong);
  font-size: 11px;
  font-weight: 700;
}

.account-name {
  max-width: 96px;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-menu {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.account-menu strong {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
}

.account-menu span {
  color: var(--text-muted);
  font-size: 11px;
}

.account-menu__logout {
  height: 32px;
  margin-top: 6px;
  border: 1px solid var(--hairline-strong);
  border-radius: 8px;
  color: var(--text-secondary);
  font-size: 12px;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    color 0.2s ease;
}

.account-menu__logout:hover {
  border-color: var(--brand-border);
  background-color: rgba(2, 155, 254, 0.1);
  color: var(--text-primary);
}

.drawer-account {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 2px 2px 6px;
}

.drawer-account strong {
  display: block;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
}

.drawer-account span {
  color: var(--text-muted);
  font-size: 11px;
}

.site-nav {
  display: none;
  height: 100%;
  align-items: center;
  gap: 24px;
}

.site-nav__item {
  position: relative;
  display: inline-flex;
  height: 100%;
  align-items: center;
  color: var(--text-muted);
  font-size: 12.5px;
  transition: color 0.2s ease;
}

.site-nav__item:hover {
  color: var(--text-primary);
}

.site-nav__item.is-active {
  color: var(--text-primary);
}

.site-nav__item.is-active::after {
  position: absolute;
  bottom: 12px;
  left: 50%;
  width: 20px;
  height: 2px;
  border-radius: 2px;
  background: var(--brand);
  content: '';
  transform: translateX(-50%);
}

.message-popover {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.message-popover strong {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
}

.message-popover span {
  color: var(--text-muted);
  font-size: 12px;
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 4px 20px;
}

.drawer-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.drawer-nav__item {
  padding: 12px 14px;
  border-radius: 10px;
  color: var(--text-muted);
  font-size: 14px;
  text-align: left;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.drawer-nav__item:hover {
  background-color: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
}

.drawer-nav__item.is-active {
  background-color: var(--brand-soft);
  color: var(--text-primary);
}

.drawer-foot {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 28px;
}

.drawer-foot .contact-button,
.drawer-foot .login-button {
  justify-content: center;
}

@media (max-width: 767px) {
  .contact-button {
    display: none;
  }

  .drawer-foot .contact-button {
    display: inline-flex;
  }

  .account-button {
    padding: 0 4px;
  }

  .account-name {
    display: none;
  }
}

@media (max-width: 639px) {
  .message-button {
    display: none;
  }
}

@media (min-width: 1280px) {
  .site-nav {
    display: flex;
    margin-left: 16px;
  }

  .menu-button {
    display: none;
  }
}
</style>
