# tmdb-relay

给家里 Emby 用的极简 TMDB 图片反向代理（零依赖 Node 18+）。

- `GET /t/p/<size>/<file>` → 转发到 `https://image.tmdb.org/t/p/<size>/<file>`（带 60MB 内存 LRU 缓存）
- `GET /healthz` → 200 ok
- 监听 `process.env.PORT`（默认 3000）

## 一键部署

- Zeabur：登录 → 新建项目 → 部署 GitHub 仓库 `tmdb-relay` → 生成 `https://<name>.zeabur.app`
- Koyeb：Create Service → GitHub → 选 `tmdb-relay` → Free instance → 生成 `https://<name>-<org>.koyeb.app`
- Render：New → Web Service → 选仓库 → Free → 生成 `https://<name>.onrender.com`
- Railway / Fly.io：同理，选 Node 构建，Start Command 默认 `npm start`

部署完自检（把 `<host>` 换成平台给的域名）：

```
https://<host>/t/p/w500/wjVZAMWgfPfn2ALtLkUJY88ZySm.jpg
```

应返回一张 JPEG 海报。
