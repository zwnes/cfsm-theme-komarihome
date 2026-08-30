// CF-Server-Monitor (CFSM) 数据适配层
// 对上层保持原 Komari JSON-RPC 调用接口（rpcCall / createRpcSocket），
// 内部映射到 CFSM 的 REST（/api/config /api/servers /api/server /api/history/all）
// 与 WebSocket（/api/ws）公开 API。数据形状转换规则见各 map 函数。

const MB = 1024 * 1024

// ---------- 基础请求 ----------
async function apiGet(path) {
  const res = await fetch(path)
  if (!res.ok) {
    let msg = 'http ' + res.status
    try {
      const j = await res.json()
      if (j && j.error) msg = j.error
    } catch {}
    throw new Error(msg)
  }
  return res.json()
}

// ---------- 配置 / 列表缓存 ----------
let configCache = null
let serversCache = null
let serversCacheAt = 0
const SERVERS_TTL = 20000

async function getConfig() {
  if (!configCache) configCache = await apiGet('/api/config')
  return configCache
}

async function getServers(force = false) {
  const now = Date.now()
  if (!serversCache || force || now - serversCacheAt > SERVERS_TTL) {
    serversCache = await apiGet('/api/servers')
    serversCacheAt = now
    seedLiveFromServers(serversCache)
  }
  return serversCache
}

// ---------- 单位与形状转换 ----------
function toBytesMB(v) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n * MB : 0
}

const CYCLE_DAYS = {
  day: 1,
  week: 7,
  month: 30,
  quarter: 92,
  half_year: 182,
  year: 365,
  two_years: 730,
  three_years: 1095,
  four_years: 1460,
  five_years: 1825
}

function parseTrafficLimit(str) {
  const m = /^([\d.]+)\s*(B|KB|MB|GB|TB|PB)$/i.exec(String(str || '').trim())
  if (!m) return 0
  const mult = { b: 1, kb: 1024, mb: MB, gb: 1073741824, tb: 1099511627776, pb: 1125899906842624 }
  return Math.round(parseFloat(m[1]) * (mult[m[2].toLowerCase()] || 0))
}

function parseLoadAvg(loadAvg) {
  const parts = String(loadAvg || '').trim().split(/\s+/)
  const num = i => {
    const n = parseFloat(parts[i])
    return Number.isFinite(n) ? n : 0
  }
  return { load: num(0), load5: num(1), load15: num(2) }
}

function uptimeSec(server) {
  const boot = Number(server && server.boot_time)
  if (!Number.isFinite(boot) || boot <= 0) return 0
  return Math.max(0, Math.floor((Date.now() - boot) / 1000))
}

function isServerOnline(server) {
  const ts = Number(server && server.last_updated)
  if (!Number.isFinite(ts) || ts <= 0) return false
  return Date.now() - ts < 5 * 60 * 1000
}

// CFSM Server 对象 → Komari 节点静态信息（useNodeCardModel 消费）
function mapNode(server) {
  if (!server) return server
  const gpu = Array.isArray(server.gpu_info) ? server.gpu_info : null
  const priceNum = parseFloat(server.price)
  return {
    uuid: server.id,
    name: server.name,
    group: server.server_group || '',
    region: server.region || '',
    os: server.os || '',
    arch: server.arch || '',
    cpu_name: server.cpu_info || '',
    cpu_cores: Number(server.cpu_cores) || 0,
    virtualization: '',
    gpu_name: gpu && gpu[0] ? gpu[0].name : '',
    kernel_version: server.kernel_version || '',
    ipv4: server.ip_v4 === '1' || server.ip_v4 === 1 ? '1' : '',
    ipv6: server.ip_v6 === '1' || server.ip_v6 === 1 ? '1' : '',
    tags: String(server.tags || '')
      .split(',')
      .map(t => t.trim())
      .filter(Boolean)
      .join(';'),
    weight: Number(server.sort_order) || 0,
    price: Number.isFinite(priceNum) ? (priceNum < 0 ? 0 : priceNum) : undefined,
    currency: server.currency || '￥',
    billing_cycle: CYCLE_DAYS[server.billing_cycle] || 30,
    expired_at: server.expire_date || null,
    trafficLimit: parseTrafficLimit(server.traffic_limit),
    trafficLimitType: server.traffic_calc_type === 'total' ? 'sum' : server.traffic_calc_type || 'sum',
    trafficUp: Number(server.net_tx_monthly) || 0,
    trafficDown: Number(server.net_rx_monthly) || 0,
    mem_total: toBytesMB(server.ram_total),
    disk_total: toBytesMB(server.disk_total)
  }
}

// CFSM Server/样本对象 → Komari 扁平实时状态（稀疏映射，只输出源里存在的字段）
// normalizeStatus（utils/status.js）会对该形状原样放行。
function mapStatusFields(s, online) {
  const out = { online: !!online }
  if (!s || typeof s !== 'object') return out
  if (s.cpu !== undefined && s.cpu !== null) out.cpu = Number(s.cpu) || 0
  if (s.ram_used !== undefined && s.ram_used !== null) out.ram = toBytesMB(s.ram_used)
  if (s.ram_total !== undefined && s.ram_total !== null) out.ram_total = toBytesMB(s.ram_total)
  if (s.swap_used !== undefined && s.swap_used !== null) out.swap = toBytesMB(s.swap_used)
  if (s.swap_total !== undefined && s.swap_total !== null) out.swap_total = toBytesMB(s.swap_total)
  if (s.disk_used !== undefined && s.disk_used !== null) out.disk = toBytesMB(s.disk_used)
  if (s.disk_total !== undefined && s.disk_total !== null) out.disk_total = toBytesMB(s.disk_total)
  if (s.net_in_speed !== undefined && s.net_in_speed !== null) out.net_in = Number(s.net_in_speed) || 0
  if (s.net_out_speed !== undefined && s.net_out_speed !== null) out.net_out = Number(s.net_out_speed) || 0
  if (s.net_rx !== undefined && s.net_rx !== null) {
    out.traffic_in = Number(s.net_rx) || 0
    // normalizeStatus 从 net_total_down/net_total_up 读取流量，双名兼容
    out.net_total_down = out.traffic_in
  }
  if (s.net_tx !== undefined && s.net_tx !== null) {
    out.traffic_out = Number(s.net_tx) || 0
    out.net_total_up = out.traffic_out
  }
  if (s.tcp_conn !== undefined && s.tcp_conn !== null) out.connections = Number(s.tcp_conn) || 0
  if (s.udp_conn !== undefined && s.udp_conn !== null) out.connections_udp = Number(s.udp_conn) || 0
  if (s.load_avg !== undefined && s.load_avg !== null) {
    const l = parseLoadAvg(s.load_avg)
    out.load = l.load
    out.load5 = l.load5
    out.load15 = l.load15
  }
  if (s.boot_time !== undefined && s.boot_time !== null) out.uptime = uptimeSec(s)
  if (s.processes !== undefined && s.processes !== null) out.process = Number(s.processes) || 0
  return out
}

// ---------- 实时状态存储（共享单例 WebSocket，推送驱动） ----------
let liveStore = {}
let liveWaiters = []
let sharedSocket = null
let wsDesired = false
let wsBackoff = 1500

function seedLiveFromServers(data) {
  for (const sv of data.servers || []) {
    const online = isServerOnline(sv)
    liveStore[sv.id] = {
      ...(liveStore[sv.id] || {}),
      ...mapStatusFields(sv, online),
      // 离线节点的流量统计回退到节点月度字段
      traffic_in: online ? (Number(sv.net_rx) || 0) : (Number(sv.net_rx_monthly) || 0),
      traffic_out: online ? (Number(sv.net_tx) || 0) : (Number(sv.net_tx_monthly) || 0),
      updated_at: Number(sv.last_updated) || null
    }
  }
}

function ensureLive() {
  if (sharedSocket && (sharedSocket.readyState === WebSocket.OPEN || sharedSocket.readyState === WebSocket.CONNECTING)) {
    return sharedSocket
  }
  wsDesired = true
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(`${protocol}//${location.host}/api/ws?subscribe=all`)
  sharedSocket = socket

  socket.onopen = async () => {
    wsBackoff = 1500
    try {
      const data = await getServers()
      const ids = (data.servers || []).map(s => s.id)
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'subscribe', scope: 'all', ids }))
      }
    } catch {}
  }

  socket.onmessage = event => {
    try {
      const msg = JSON.parse(event.data)
      if (msg.type !== 'batchUpdate') return
      for (const u of msg.updates || []) {
        for (const sample of u.samples || []) {
          const d = sample.data || sample.payload || sample.metrics || {}
          const prev = liveStore[u.serverId] || {}
          liveStore[u.serverId] = {
            ...prev,
            ...mapStatusFields(d, true),
            updated_at: Number(sample.ts) || Date.now()
          }
        }
      }
      const waiters = liveWaiters
      liveWaiters = []
      waiters.forEach(w => w())
    } catch {}
  }

  socket.onclose = () => {
    if (sharedSocket === socket) sharedSocket = null
    if (wsDesired) {
      setTimeout(() => {
        try { ensureLive() } catch {}
      }, wsBackoff)
      wsBackoff = Math.min(wsBackoff * 2, 15000)
    }
  }
  socket.onerror = () => {}

  return socket
}

function waitForLive(timeout = 3000) {
  if (Object.keys(liveStore).length) return Promise.resolve()
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      liveWaiters = liveWaiters.filter(w => w !== done)
      resolve()
    }, timeout)
    const done = () => {
      clearTimeout(timer)
      resolve()
    }
    liveWaiters.push(done)
  })
}

// ---------- 主题设置默认值 ----------
const DEFAULT_THEME_SETTINGS = {
  komariOnlineFirst: true,
  komariBillingEnabled: false,
  enableIpBadges: false,
  themeFaviconEnabled: false,
  enableClock: false,
  enableHitokoto: false
}

// ---------- 主入口：保持原方法名，内部映射到 CFSM ----------
export async function rpcCall(method, params = {}) {
  switch (method) {
    case 'public:getPublicSettings': {
      const cfg = await getConfig()
      return {
        theme_settings: { ...DEFAULT_THEME_SETTINGS, ...(cfg.theme_options || {}) },
        sitename: cfg.site_title || 'CF-Server-Monitor',
        disable_password_login: false,
        oauth_enable: false,
        oauth_provider: ''
      }
    }

    case 'public:getMe':
      // CFSM 主题不实现登录，管理入口固定跳转 /admin#admin
      return { logged_in: false }

    case 'public:getVersion': {
      const cfg = await getConfig()
      return { version: cfg.version || '' }
    }

    case 'common:getNodes': {
      if (params && params.uuid) {
        const s = await apiGet('/api/server?id=' + encodeURIComponent(params.uuid))
        return mapNode(s)
      }
      const data = await getServers(true)
      return (data.servers || [])
        .filter(sv => !(sv.is_hidden === '1' || sv.is_hidden === 1))
        .map(mapNode)
    }

    case 'common:getRecords': {
      const hours = Math.min(168, Math.max(0.167, Number(params.hours) || 24))
      const rows = await apiGet(`/api/history/all?id=${encodeURIComponent(params.uuid)}&hours=${hours}`)
      return {
        records: (Array.isArray(rows) ? rows : []).map(r => ({
          time: Number(r.timestamp) || 0,
          ...mapStatusFields(r, true)
        }))
      }
    }

    case 'common:getNodeRecentStatus': {
      const s = await apiGet('/api/server?id=' + encodeURIComponent(params.uuid))
      const recs = []
      for (const u of s.latestReportUpdates || []) {
        for (const sample of u.samples || []) {
          const d = sample.data || sample.payload || sample.metrics || {}
          recs.push({ time: Number(sample.ts) || 0, ...mapStatusFields(d, true) })
        }
      }
      return { records: recs }
    }

    case 'public:getPublicPingTasks': {
      const data = await getServers()
      const defs = [
        ['ct', '电信'],
        ['cu', '联通'],
        ['cm', '移动'],
        ['bd', 'BGP']
      ]
      const tasks = []
      for (const [key, name] of defs) {
        const clients = (data.servers || [])
          .filter(sv => Array.isArray(sv.ping) && sv.ping.some(p => typeof p[key] === 'number'))
          .map(sv => sv.id)
        if (clients.length) tasks.push({ id: key, name, clients })
      }
      return tasks
    }

    case 'public:getPingRecords': {
      const data = await getServers()
      const sv = (data.servers || []).find(x => x.id === params.uuid)
      const key = String(params.task_id || '')
      const recs = []
      if (sv && Array.isArray(sv.ping)) {
        const lossArr = Array.isArray(sv.loss) ? sv.loss : []
        const lossByTs = new Map(lossArr.map(p => [Number(p.ts), Number(p[key])]))
        for (const p of sv.ping) {
          const v = p[key]
          const t = Number(p.ts)
          if (!Number.isFinite(t)) continue
          if (typeof v === 'number' && v >= 0) {
            const loss = lossByTs.get(t)
            recs.push({ time: t, value: v, loss: Number.isFinite(loss) ? loss : 0 })
          }
        }
      }
      const hours = Math.max(1, Number(params.hours) || 1)
      const start = Date.now() - hours * 3600000
      return { records: recs.filter(r => r.time >= start) }
    }

    default:
      throw new Error('Unknown RPC method: ' + method)
  }
}

// ---------- WebSocket 包装：保持原 createRpcSocket 接口 ----------
// CFSM 为服务端推送模型（batchUpdate），这里用共享单例连接维护实时状态，
// call('common:getNodesLatestStatus') 直接返回存储快照，兼容上层 3 秒轮询。
export function createRpcSocket() {
  ensureLive()

  return {
    /**
     * 兼容原接口：拉取实时状态快照
     * @param {'common:getNodesLatestStatus'} method
     * @param {{uuid?: string}} params
     */
    call(method, params = {}, timeout = 8000) {
      if (method !== 'common:getNodesLatestStatus') {
        return Promise.reject(new Error('WS only supports common:getNodesLatestStatus'))
      }
      return waitForLive(Math.min(timeout, 3000)).then(() => {
        if (params && params.uuid) {
          const one = liveStore[params.uuid]
          if (one) return one
          // 详情页：节点尚未有数据时返回离线空状态，避免上层 undefined 分支
          return { online: false }
        }
        return { ...liveStore }
      })
    },

    // 页面卸载时调用；共享连接保持存活（后台可见性页面继续预热数据）
    close() {},

    get readyState() {
      return sharedSocket ? sharedSocket.readyState : WebSocket.CONNECTING
    }
  }
}
