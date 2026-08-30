# CFSM-Theme-KomariHome

[CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) 的第三方主题，移植自 [123nhh/Komari-Home-Plus](https://github.com/123nhh/Komari-Home-Plus)（MIT）。

仅保留监控部分：多视图服务器卡片（大/小/迷你/列表）、总览统计（在线数 / 实时带宽 / 累计流量 / 资产概览）、三网延迟丢包展示、实例详情页（系统信息 + 六类负载图表 + 三网 Ping 图表）。个人主页模块（头像 / 一言 / RSS / 导航）已移除。

## 安装

在 CF-Server-Monitor 后台「外观设置」中将主题地址（theme_url）设置为：

```
https://github.com/zwnes/cfsm-theme-komarihome/tree/main/dist
```

数据全部来自面板自身的公开 API（/api/servers、/api/server、/api/history/all、/api/ws），无需额外配置。

## 开发

```bash
npm install
npm run dev     # 本地开发（需自行处理跨域或代理）
npm run build   # 构建到 dist/（提交后主题自动更新）
```

## 配置（后台 theme_options）

| 键 | 说明 |
| --- | --- |
| backgroundImageUrl | 全屏背景图 URL |
| komariBillingEnabled | 资产概览 / 月度成本统计开关 |
| costIgnoredNodes | 不参与资产统计的服务器（名称或 UUID，逗号分隔） |
| enableIpBadges | 卡片显示 IPv4/IPv6 徽章 |
