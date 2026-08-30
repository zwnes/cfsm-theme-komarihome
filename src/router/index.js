import { createRouter, createWebHashHistory } from 'vue-router'
import NotFound from '@/pages/Home/NotFound.vue'
import Komari from '@/pages/Home/Komari.vue'
import Instance from '@/pages/Home/Instance.vue'

// CFSM 主题路由约定：首页 /#/ ，详情页 /#/server/:id
const routes = [
  {
    path: '/',
    name: 'monitor',
    component: Komari
  },
  {
    path: '/server/:id',
    name: 'instance',
    component: Instance
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: NotFound
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export default router
