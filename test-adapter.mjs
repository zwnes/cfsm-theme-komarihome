// 无头验证主题适配层：对线上 CFSM API 跑一遍所有映射逻辑
globalThis.location = { protocol: 'https:', host: 'servers.944446.xyz' }

// Node fetch 不支持相对路径，测试环境补 origin 前缀（浏览器同源无需此步）
const ORIGIN = 'https://servers.944446.xyz'
const realFetch = globalThis.fetch
globalThis.fetch = (input, init) =>
  realFetch(typeof input === 'string' && input.startsWith('/') ? ORIGIN + input : input, init)

const rpc = await import('./src/utils/rpc.js')
const { rpcCall, createRpcSocket } = rpc

console.log('== 1. public:getPublicSettings ==')
const settings = await rpcCall('public:getPublicSettings')
console.log('sitename:', settings.sitename, '| theme_settings keys:', Object.keys(settings.theme_settings).slice(0, 6).join(','))

console.log('== 2. common:getNodes ==')
const nodes = await rpcCall('common:getNodes')
console.log('nodes:', nodes.length)
const n0 = nodes[0]
console.log('sample node:', JSON.stringify({ uuid: n0.uuid.slice(0, 8), name: n0.name, group: n0.group, region: n0.region, os: n0.os.slice(0, 20), cpu_cores: n0.cpu_cores, price: n0.price, currency: n0.currency, billing_cycle: n0.billing_cycle, trafficLimit: n0.trafficLimit, trafficLimitType: n0.trafficLimitType, trafficUp: n0.trafficUp, ipv4: n0.ipv4, tags: n0.tags }))
const badNodes = nodes.filter(n => !n.uuid || !n.name)
console.log('nodes with missing uuid/name:', badNodes.length)

console.log('== 3. common:getRecords ==')
const recs = await rpcCall('common:getRecords', { uuid: n0.uuid, hours: 1 })
console.log('records:', recs.records.length)
const r0 = recs.records[recs.records.length - 1]
console.log('sample record:', JSON.stringify({ time: r0.time > 0, cpu: r0.cpu, ram: r0.ram, ram_total: r0.ram_total, disk: r0.disk, net_in: r0.net_in, net_out: r0.net_out, process: r0.process, connections: r0.connections, load: r0.load }))
const zeroRam = recs.records.filter(r => !r.ram).length
console.log('records with zero ram:', zeroRam, '/', recs.records.length)

console.log('== 4. ping tasks + records ==')
const tasks = await rpcCall('public:getPublicPingTasks')
console.log('tasks:', tasks.map(t => t.name + '(' + t.clients.length + ')').join(' '))
const target = tasks[0]?.clients[0] || n0.uuid
const pingRecs = await rpcCall('public:getPingRecords', { uuid: target, task_id: tasks[0]?.id || 'ct', hours: 1 })
console.log('ping records:', pingRecs.records.length, '| sample:', JSON.stringify(pingRecs.records[pingRecs.records.length - 1] || {}))

console.log('== 5. WebSocket 实时快照 ==')
const socket = createRpcSocket()
const live = await socket.call('common:getNodesLatestStatus', {}, 8000)
const liveKeys = Object.keys(live)
console.log('live uuids:', liveKeys.length)
const l0 = live[n0.uuid]
console.log('sample live:', JSON.stringify({ online: l0?.online, cpu: l0?.cpu, ram: l0?.ram, ram_total: l0?.ram_total, disk: l0?.disk, disk_total: l0?.disk_total, net_in: l0?.net_in, uptime: l0?.uptime, process: l0?.process, load: l0?.load }))
socket.close()

console.log('== 6. common:getNodes {uuid} 单节点 ==')
const single = await rpcCall('common:getNodes', { uuid: n0.uuid })
console.log('single:', single && single.name ? 'OK ' + single.name : 'FAIL')
