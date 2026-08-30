<template>
  <nav class="navbar" :class="{ hidden: navHidden }">
    <div class="nav-inner">
      <router-link to="/" class="nav-brand">
        <span class="brand-title">{{ siteName }}</span>
        <span class="brand-sep"></span>
        <span class="brand-sub">CF-Server-Monitor</span>
      </router-link>
      <div class="nav-links">
        <router-link
          to="/"
          class="nav-item"
          :class="{ active: route.path === '/' }"
        >
          <i class="bi bi-cpu-fill"></i>
          <span>监控</span>
        </router-link>
        <a href="/admin#admin" class="nav-item">
          <i class="bi bi-gear-fill"></i>
          <span>管理</span>
        </a>
      </div>
    </div>
  </nav>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useThemeSettings } from '@/composables/useThemeSettings'

const route = useRoute()
const { settings } = useThemeSettings()
const navHidden = ref(false)
const siteName = computed(() => settings.value.sitename || 'CF-Server-Monitor')
let lastScrollY = 0

function onScroll() {
  const y = window.scrollY
  if (y > lastScrollY && y > 60) {
    navHidden.value = true
  } else {
    navHidden.value = false
  }
  lastScrollY = y
}

onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
onUnmounted(() => window.removeEventListener('scroll', onScroll))
</script>

<style scoped>
.navbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 9999;
  background: rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  transition: transform 0.3s ease, background 0.3s ease;
}

.navbar.hidden {
  transform: translateY(-100%);
}

.nav-inner {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.6rem 1.5rem;
}

.nav-brand {
  display: flex;
  align-items: center;
  gap: 0;
  color: #fff;
  text-decoration: none;
  min-width: 0;
}

.nav-brand:hover {
  opacity: 0.85;
}

.brand-title {
  font-size: 1.2rem;
  font-weight: bold;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.brand-sep {
  width: 2px;
  height: 14px;
  background: rgba(255, 255, 255, 0.4);
  margin: 0 10px;
  flex-shrink: 0;
}

.brand-sub {
  font-size: 0.85rem;
  font-weight: bold;
  color: rgba(255, 255, 255, 0.55);
  white-space: nowrap;
}

.nav-links {
  display: flex;
  align-items: center;
  gap: 4px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0.45rem 0.9rem;
  border-radius: 8px;
  color: rgba(255, 255, 255, 0.7);
  text-decoration: none;
  font-size: 0.9rem;
  transition: all 0.25s ease;
  cursor: pointer;
}

.nav-item:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.08);
}

.nav-item.active {
  color: #fff;
  background: rgba(255, 255, 255, 0.12);
}

@media (max-width: 600px) {
  .nav-inner {
    padding: 0.5rem 1rem;
  }

  .brand-sep,
  .brand-sub {
    display: none;
  }

  .nav-item span {
    display: none;
  }

  .nav-item {
    padding: 0.5rem 0.7rem;
    font-size: 1.1rem;
  }
}
</style>
