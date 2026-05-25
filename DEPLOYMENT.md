# 黏菌生长图案模拟器 - 工程化部署文档

## 目录
1. [项目架构](#项目架构)
2. [本地开发部署](#本地开发部署)
3. [Docker容器化部署](#docker容器化部署)
4. [生产环境部署](#生产环境部署)
5. [API接口文档](#api接口文档)
6. [监控和维护](#监控和维护)
7. [常见问题](#常见问题)

---

## 项目架构

### 系统架构图
```
┌─────────────────────────────────────────────────────────┐
│                     客户端浏览器                          │
│                 (支持PC/移动端/平板)                      │
└──────────────────────────┬──────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│                 Nginx 反向代理 (:80)                      │
│  ┌────────────────────────────────────────────────────┐  │
│  │  静态资源服务  │  API请求转发  │  Gzip压缩      │  │
│  └────────────────────────────────────────────────────┘  │
└──────────────────────────┬──────────────────────────────┘
                           │
            ┌──────────────┴──────────────┐
            │                             │
            ▼                             ▼
┌───────────────────────┐   ┌───────────────────────┐
│   前端应用            │   │   后端API服务          │
│   (Nginx + Canvas)   │   │   (Node.js + SQLite)  │
│   端口: 80            │   │   端口: 3000          │
└───────────────────────┘   └───────────────────────┘
                                          │
                                          ▼
                              ┌───────────────────────┐
                              │   Docker数据卷        │
                              │   (持久化存储)        │
                              └───────────────────────┘
```

### 技术栈
| 层级 | 技术 | 版本 |
|-----|------|-----|
| 前端 | HTML5 Canvas + 原生JS | ES6+ |
| 后端 | Node.js + Express | 18.x |
| 数据库 | SQLite3 | 最新 |
| Web服务器 | Nginx | Alpine |
| 容器化 | Docker + Docker Compose | 20.10+ |

---

## 本地开发部署

### 前置要求
- Node.js 18.x 或更高版本
- npm 8.x 或更高版本
- 现代浏览器 (Chrome 90+, Firefox 88+, Safari 14+)

### 快速开始

1. **克隆项目并安装依赖**
```bash
cd AI_solo_coder_task_Y_003
npm install
```

2. **配置环境变量**
```bash
cp .env.example .env
# 编辑 .env 文件，根据需要调整配置
```

3. **启动开发服务器**
```bash
npm start
```

4. **访问应用**
```
http://localhost:3000
```

### 目录结构
```
AI_solo_coder_task_Y_003/
├── public/                     # 前端静态资源
│   ├── index.html            # 主页面
│   ├── app.js               # 核心逻辑
│   └── performance-test.html # 性能测试页面
├── middleware/               # Express中间件
│   └── validation.js       # 参数校验中间件
├── server.js                # 后端服务入口
├── package.json             # 项目配置
├── Dockerfile.backend       # 后端Dockerfile
├── Dockerfile.frontend       # 前端Dockerfile
├── docker-compose.yml       # 容器编排配置
├── nginx.conf               # Nginx配置
├── .env.example            # 环境变量示例
├── .dockerignore           # Docker忽略文件
└── DEPLOYMENT.md           # 本文档
```

---

## Docker容器化部署

### 前置要求
- Docker 20.10+
- Docker Compose 2.0+
- 至少 2GB 可用内存
- 至少 10GB 可用磁盘空间

### 方式一：Docker Compose 一键部署 (推荐)

1. **构建并启动所有服务**
```bash
docker-compose up -d --build
```

2. **查看服务状态**
```bash
docker-compose ps
```

预期输出:
```
NAME                  IMAGE                    COMMAND                  SERVICE    CREATED          STATUS                    PORTS
slime-mold-backend    ai_solo_coder_task_y_003-backend   "docker-entrypoint.s…"   backend    10 seconds ago   Up 8 seconds (healthy)   0.0.0.0:3000->3000/tcp
slime-mold-frontend   ai_solo_coder_task_y_003-frontend   "/docker-entrypoint.…"   frontend   10 seconds ago   Up 8 seconds (healthy)   0.0.0.0:80->80/tcp
```

3. **查看服务日志**
```bash
# 查看所有服务日志
docker-compose logs -f

# 查看后端日志
docker-compose logs -f backend

# 查看前端日志
docker-compose logs -f frontend
```

4. **访问应用**
```
http://localhost:80
```

5. **停止服务**
```bash
docker-compose down
```

6. **停止服务并保留数据**
```bash
docker-compose down -v  # 注意: 这会删除数据库数据卷
```

### 方式二：单独构建运行

#### 后端服务

1. **构建后端镜像**
```bash
docker build -f Dockerfile.backend -t slime-mold-backend .
```

2. **运行后端容器**
```bash
docker run -d \
  --name slime-mold-backend \
  -p 3000:3000 \
  -v slime-mold-data:/app/data \
  -e NODE_ENV=production \
  slime-mold-backend
```

#### 前端服务

1. **构建前端镜像**
```bash
docker build -f Dockerfile.frontend -t slime-mold-frontend .
```

2. **运行前端容器**
```bash
docker run -d \
  --name slime-mold-frontend \
  -p 80:80 \
  --link slime-mold-backend:backend \
  slime-mold-frontend
```

### Docker配置说明

#### 后端Dockerfile (`Dockerfile.backend`)
```dockerfile
FROM node:18-alpine              # 基础镜像
WORKDIR /app                       # 工作目录
RUN apk add --no-cache python3 make g++  # 编译依赖
COPY package*.json ./
RUN npm ci --only=production      # 仅安装生产依赖
COPY server.js ./
COPY middleware ./middleware
ENV NODE_ENV=production
ENV PORT=3000
RUN mkdir -p /app/data /app/screenshots
VOLUME ["/app/data", "/app/screenshots"]  # 数据持久化
EXPOSE 3000
HEALTHCHECK ...                    # 健康检查
CMD ["node", "server.js"]
```

#### 前端Dockerfile (`Dockerfile.frontend`)
```dockerfile
FROM nginx:alpine                  # 轻量级Nginx镜像
RUN rm -rf /usr/share/nginx/html/*
COPY public /usr/share/nginx/html  # 静态资源
COPY nginx.conf /etc/nginx/nginx.conf
EXPOSE 80
HEALTHCHECK ...
CMD ["nginx", "-g", "daemon off;"]
```

#### Docker Compose 编排说明

**服务健康检查**
- 后端: 每30秒检查 `/api/health` 接口
- 前端: 每30秒检查 `/health` 端点
- 前端依赖后端健康状态后启动

**网络配置**
- 独立 bridge 网络: `slime-mold-network`
- 服务间通过服务名通信: `backend:3000`

**数据持久化**
- 命名数据卷: `slime-mold-backend-data`
- 存储 SQLite 数据库文件
- 容器删除数据不丢失

### 常用Docker命令

```bash
# 查看运行中的容器
docker ps

# 查看所有容器(包括停止的)
docker ps -a

# 进入后端容器
docker exec -it slime-mold-backend sh

# 查看实时日志
docker logs -f slime-mold-backend

# 重启服务
docker-compose restart

# 查看资源使用情况
docker stats

# 清理未使用的镜像和容器
docker system prune -a

# 备份数据库
docker run --rm -v slime-mold-backend-data:/data alpine tar czf - -C /data . > backup.tar.gz

# 恢复数据库
docker run --rm -i -v slime-mold-backend-data:/data alpine tar xzf - -C /data < backup.tar.gz
```

---

## 生产环境部署

### 服务器要求

| 配置 | 最低要求 | 推荐配置 |
|-----|---------|---------|
| CPU | 2核 | 4核+ |
| 内存 | 2GB | 4GB+ |
| 磁盘 | 20GB SSD | 50GB+ SSD |
| 操作系统 | Linux (Ubuntu 20.04+/CentOS 8+) | Ubuntu 22.04 LTS |
| 网络 | 10Mbps | 100Mbps+ |

### 生产环境配置

#### 1. 安全加固

**使用HTTPS (Let's Encrypt)**
```bash
# 安装 certbot
apt-get update && apt-get install -y certbot python3-certbot-nginx

# 申请证书
certbot --nginx -d your-domain.com

# 自动续期
certbot renew --dry-run
```

**更新nginx配置启用HTTPS**
```nginx
server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # 其他配置...
}

server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}
```

#### 2. 环境变量配置

创建生产环境 `.env` 文件:
```bash
# .env.production
NODE_ENV=production
PORT=3000
ALLOWED_ORIGINS=https://your-domain.com
DATA_DIR=/app/data
DB_PATH=/app/data/slime_mold.db
LOG_LEVEL=info
```

#### 3. 使用生产级Docker Compose配置

创建 `docker-compose.prod.yml`:
```yaml
version: '3.8'

services:
  backend:
    restart: always
    deploy:
      replicas: 1
      resources:
        limits:
          cpus: '1.0'
          memory: 512M
        reservations:
          cpus: '0.5'
          memory: 256M
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"

  frontend:
    restart: always
    deploy:
      replicas: 2
      resources:
        limits:
          cpus: '0.5'
          memory: 256M
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

#### 4. 启动生产环境
```bash
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

### 负载均衡配置 (可选)

对于高流量场景，使用Nginx或Traefik做负载均衡:

```nginx
http {
    upstream backend {
        server backend1:3000;
        server backend2:3000;
        server backend3:3000;
    }

    server {
        location /api/ {
            proxy_pass http://backend;
            proxy_set_header Host $host;
        }
    }
}
```

### 备份策略

#### 自动备份脚本 (`backup.sh`)
```bash
#!/bin/bash
BACKUP_DIR="/backup/slime-mold"
DATE=$(date +%Y%m%d_%H%M%S)
mkdir -p $BACKUP_DIR

# 备份数据库
docker run --rm -v slime-mold-backend-data:/data alpine tar czf $BACKUP_DIR/db_$DATE.tar.gz -C /data .

# 保留最近7天的备份
find $BACKUP_DIR -name "db_*.tar.gz" -mtime +7 -delete

echo "备份完成: $BACKUP_DIR/db_$DATE.tar.gz"
```

**设置定时任务**
```bash
crontab -e
# 添加: 每天凌晨2点备份
0 2 * * * /path/to/backup.sh
```

---

## API接口文档

### 基础信息
- 基础URL: `http://your-domain.com/api`
- 响应格式: JSON
- 字符编码: UTF-8

### 接口列表

#### 1. 健康检查
```http
GET /api/health
```

**响应示例:**
```json
{
    "status": "ok",
    "timestamp": "2024-01-01T12:00:00.000Z",
    "uptime": 86400.5
}
```

**状态码:**
- `200 OK`: 服务正常

---

#### 2. 获取图案列表
```http
GET /api/patterns?page=1&limit=12
```

**参数:**
| 名称 | 类型 | 必填 | 默认 | 说明 |
|-----|------|------|-----|-----|
| page | int | 否 | 1 | 页码 |
| limit | int | 否 | 12 | 每页数量(1-100) |

**响应示例:**
```json
{
    "patterns": [
        {
            "id": 1,
            "title": "测试图案",
            "particle_count": 3000,
            "diffusion_rate": 0.8,
            "decay_rate": 0.97,
            "created_at": "2024-01-01T12:00:00.000Z"
        }
    ],
    "total": 100,
    "page": 1,
    "totalPages": 9
}
```

**状态码:**
- `200 OK`: 查询成功
- `400 Bad Request`: 参数错误

---

#### 3. 获取图案图片
```http
GET /api/patterns/:id/image
```

**参数:**
| 名称 | 类型 | 必填 | 说明 |
|-----|------|------|-----|
| id | int | 是 | 图案ID |

**响应:**
- `Content-Type: image/png`
- 二进制PNG图片数据

**状态码:**
- `200 OK`: 成功返回图片
- `404 Not Found`: 图案不存在

---

#### 4. 保存图案
```http
POST /api/patterns
Content-Type: application/json
```

**请求体:**
```json
{
    "title": "我的图案",
    "image_data": "data:image/png;base64,iVBORw0KGgoAAAA...",
    "particle_count": 3000,
    "diffusion_rate": 0.8,
    "decay_rate": 0.97,
    "food_points": [
        {"x": 100, "y": 200, "radius": 40, "strength": 1}
    ]
}
```

**字段说明:**
| 字段 | 类型 | 必填 | 验证规则 |
|-----|------|------|---------|
| title | string | 否 | 最大200字符 |
| image_data | string | 是 | 必须是data URI格式的PNG |
| particle_count | int | 否 | 100-50000 |
| diffusion_rate | float | 否 | 0.01-2.0 |
| decay_rate | float | 否 | 0.001-1.0 |
| food_points | array | 否 | 食物点数组 |

**响应示例:**
```json
{
    "id": 123,
    "message": "图案保存成功",
    "validatedParams": {
        "particle_count": 3000,
        "diffusion_rate": 0.8,
        "decay_rate": 0.97,
        "food_points_count": 1
    }
}
```

**状态码:**
- `200 OK`: 保存成功
- `400 Bad Request`: 参数校验失败

---

#### 5. 删除图案
```http
DELETE /api/patterns/:id
```

**参数:**
| 名称 | 类型 | 必填 | 说明 |
|-----|------|------|-----|
| id | int | 是 | 图案ID |

**响应示例:**
```json
{
    "message": "图案删除成功"
}
```

**状态码:**
- `200 OK`: 删除成功
- `404 Not Found`: 图案不存在

---

### 错误响应格式

所有错误响应统一格式:
```json
{
    "error": "错误描述",
    "details": [
        {
            "field": "参数名",
            "message": "具体错误信息"
        }
    ]
}
```

### 限流说明
- 每个IP每分钟最多100次请求
- 超出限制返回 `429 Too Many Requests`
- 响应包含 `Retry-After` 头

---

## 监控和维护

### 健康检查

**后端健康检查**
```bash
curl http://localhost:3000/api/health
```

**前端健康检查**
```bash
curl http://localhost/health
```

**Docker健康检查状态**
```bash
docker inspect --format='{{.State.Health.Status}}' slime-mold-backend
docker inspect --format='{{.State.Health.Status}}' slime-mold-frontend
```

### 日志查看

**后端应用日志**
```bash
docker-compose logs backend --tail 100 -f
```

**前端Nginx日志**
```bash
# 访问日志
docker exec slime-mold-frontend cat /var/log/nginx/access.log

# 错误日志
docker exec slime-mold-frontend cat /var/log/nginx/error.log
```

### 性能监控

**查看容器资源使用**
```bash
docker stats
```

**数据库大小**
```bash
docker exec slime-mold-backend ls -lh /app/data/
```

**清理过期数据**
```sql
-- 清理30天前的图案
DELETE FROM patterns WHERE created_at < datetime('now', '-30 days');
```

### 日常维护清单

| 频率 | 任务 | 操作 |
|-----|------|-----|
| 每天 | 检查服务健康状态 | `docker-compose ps` |
| 每天 | 查看错误日志 | `docker-compose logs | grep ERROR` |
| 每周 | 数据备份 | 执行备份脚本 |
| 每周 | 磁盘空间检查 | `df -h` |
| 每月 | 安全更新 | 重建镜像应用安全补丁 |
| 每月 | 性能优化 | 分析慢查询，清理历史数据 |

---

## 常见问题

### Q1: 如何修改服务端口?
**A:** 编辑 `docker-compose.yml`，修改 ports 映射:
```yaml
ports:
  - "8080:80"    # 前端改为8080
  - "3001:3000"  # 后端改为3001
```

### Q2: 数据库数据丢失了怎么办?
**A:** 如果配置了数据卷，数据不会随容器删除丢失。恢复:
```bash
# 查看数据卷
docker volume ls | grep slime-mold

# 从备份恢复
docker run --rm -i -v slime-mold-backend-data:/data alpine tar xzf - -C /data < backup.tar.gz
```

### Q3: 如何扩展粒子数量限制?
**A:** 修改 `middleware/validation.js` 中的限制:
```javascript
body('particle_count')
    .optional()
    .isInt({ min: 100, max: 100000 })  // 调整最大值
    .withMessage('粒子数量必须在100-100000之间')
```

### Q4: 上传图片大小限制是多少?
**A:** 当前配置为50MB。如需修改，编辑两处:
1. `server.js`: `bodyParser.json({ limit: '100mb' })`
2. `nginx.conf`: `client_max_body_size 100M;`

### Q5: 如何启用HTTPS?
**A:** 参考生产环境部署章节的HTTPS配置，使用Let's Encrypt证书。也可以使用Cloudflare等CDN提供的SSL终止。

### Q6: 服务启动失败怎么办?
**A:** 按以下步骤排查:
```bash
# 1. 查看容器日志
docker-compose logs

# 2. 检查端口占用
netstat -tlnp | grep -E '80|3000'

# 3. 检查磁盘空间
df -h

# 4. 重建并启动
docker-compose down
docker-compose up -d --build
```

### Q7: 如何自定义前端主题?
**A:** 编辑 `public/index.html` 中的CSS样式:
```css
:root {
    --primary-color: #00d4ff;
    --secondary-color: #7c3aed;
    --background-color: #1a1a2e;
}
```

---

## 技术支持

如遇到问题，请检查:
1. Docker和Docker Compose版本是否符合要求
2. 端口是否被其他服务占用
3. 磁盘空间是否充足
4. 日志中的错误信息

详细的变更历史请查看 CHANGELOG.md (如存在)。

---

**文档版本**: 1.0.0  
**最后更新**: 2024-01-01  
**维护者**: 开发团队
