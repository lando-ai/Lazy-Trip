# CodeArts 开发、服务接入与云部署

## 1. 当前项目的实际情况

本目录已包含完整可运行源码、依赖锁定、测试、Dockerfile 与部署配置。现有 .arts / .codeartsdoer 未修改。现阶段没有华为云账号凭据，未创建 RDS、DCS、ECS 或 SWR，也没有伪造 CodeArts 生成记录。

## 2. 在码道中继续开发

打开本目录 → 终端 npm ci → npm test → npm start。可让码道智能体先阅读 README、docs/REQUIREMENTS.md、engine.mjs，针对需求补齐而非覆盖现有可运行功能。

建议任务提示词：

> 根据 docs/REQUIREMENTS.md，保持旅游 / 办事、双入口、历史与预算的现有行为；接入我账号已授权的高德和华为云服务。先验证接口响应与坐标系，运行测试后给出改动清单。不要把测试数据称为实时数据，不要把密钥写入前端或提交到仓库。

## 3. RDS / DCS

先在当前码道版本的 Skills / 插件列表检查实际可用的云服务能力，以实际界面和赛事提供的技能为准，不依赖猜测的 Skill 名称。通过授权的智能体 / Skills 创建与应用服务器同地域、同 VPC 的 RDS MySQL 与 DCS Redis。规格、费用与账号权限由用户确认。

- RDS 的 3306、DCS 的 6379 仅向应用安全组开放，不暴露公网。
- 设置独立应用用户，仅授予所需库建表与读写权限。
- 将连接配置写在服务端 `.env` 或部署平台受控变量中。
- 服务初始化会建 lazytrip_state 表；Redis 存 session（1 小时 TTL）、检索 / 路网缓存。
- 重启服务后查看“服务状态”，并通过跨进程历史恢复、Redis TTL 与控制台监控验证。

连接 URI 示例（均为占位符）：

```
MYSQL_URL=mysql://APP_USER:URL_ENCODED_PASSWORD@RDS_PRIVATE_HOST:3306/lazytrip_db
REDIS_URL=redis://:URL_ENCODED_PASSWORD@DCS_PRIVATE_HOST:6379/0
```

## 4. 华为云模型

根据账号中 MaaS / ModelArts 实际可用模型文档填写完整 MAAS_CHAT_URL、MAAS_MODEL 与 MAAS_API_KEY。不能假设所有模型 endpoint 或区域一致。两个模型模块均使用兼容 chat-completions 请求；不兼容接口需适配 agents.mjs。

- 偏好理解：已有回答 → 下一个受约束问题，不允许模型生成任意字段破坏状态机。
- 行程解释：规划结果 → 根据已有数据解释，不生成新地点 / 价格 / 菜单事实。
- 12 秒超时或非法 JSON → 明确标记规则降级。

## 5. Docker / ECS

本机无 Docker，以下命令需在安装 Docker 的环境执行并验证：

```sh
docker compose build
docker compose up -d
docker compose logs --tail 50
curl http://127.0.0.1:5173/api/status
```

compose 默认只绑定 127.0.0.1:5173，适用于 ECS 上由 HTTPS 反向代理访问。生产环境在反向代理完成登录鉴权与 HTTPS；不要直接将匿名原型暴露到公网。容器数据保存在命名卷 lazytrip_data；接入 RDS 后主数据转存 RDS。

使用码道账号实际可用部署 Skill / CodeArts 流水线构建镜像，推送 SWR，再部署 ECS。镜像标签关联真实 commit SHA，执行健康检查，再由公网域名验证完整用户流程。失败保留旧镜像以便回滚。

## 6. 参赛证据

依次记录：需求澄清 → 码道生成 / 修改代码 → 用例失败与修复 → Skills 开通 RDS / DCS → 镜像构建 → 部署日志 → 公网 Demo 实测。录像和截图必须隐藏密钥、密码和用户精确位置；记录真实执行结果，不删除其他工具痕迹或改写 Git 作者来冒充码道产出。

开源前检查 `.env`、数据目录和个人信息未入库；保留 LICENSE、README、依赖锁、部署说明、实际 Demo 截图及视频链接。当前公开 Demo URL 与视频尚未生成，不写虚构链接。
