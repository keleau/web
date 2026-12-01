import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 76, behavior: 'smooth' }
    if (to.path !== from.path) return { top: 0 }
    return undefined
  },
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: {
        title: '造物工坊｜一张照片，一件拿在手里的作品',
      },
    },
    {
      path: '/store',
      name: 'store',
      component: () => import('@/views/StoreView.vue'),
      meta: {
        title: '社区｜造物工坊',
      },
    },
    {
      path: '/store/:id',
      name: 'product-detail',
      component: () => import('@/views/ProductDetailView.vue'),
      meta: {
        title: '作品详情｜造物工坊',
      },
    },
    {
      path: '/custom',
      name: 'custom',
      component: () => import('@/views/CustomOrderView.vue'),
      meta: {
        title: '定制服务｜造物工坊',
      },
    },
    {
      path: '/oauth/callback',
      name: 'oauth-callback',
      component: () => import('@/views/OAuthCallbackView.vue'),
      meta: {
        title: '登录回调｜造物工坊',
      },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

router.afterEach((to) => {
  if (typeof to.meta.title === 'string') {
    document.title = to.meta.title
  }
})

export default router
