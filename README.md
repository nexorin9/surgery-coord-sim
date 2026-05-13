# 手术接台协同瓶颈推演赛季排行榜

用离散事件仿真推演不同科室响应策略下的手术接台效率，输出科室级瓶颈贡献评分排行榜（赛季制），医务科可在月会上直观对比各科效率。

## 技术栈

- Node.js / TypeScript
- SQLite

## 功能特点

- 离散事件仿真引擎
- 多策略参数化（optimistic / median / pessimistic / custom）
- Monte Carlo 批量仿真（默认 1000 次）
- 科室瓶颈贡献度评分
- 赛季积分排行榜
- CLI 和 Web 双界面

## 安装

```bash
npm install
```

## 快速开始

```bash
# 生 成示例数据
npm run generate-sample

# 运行 CLI 仿真（默认 1000 次）
npm run cli -- --runs 100 --strategy median

# 导出结果
npm run cli -- --runs 100 --strategy median --export csv --format table
```

## CLI 参数

- `--runs <number>`: 仿真次数（默认 1000）
- `--strategy <name>`: 策略（optimistic/median/pessimistic/custom）
- `--export <format>`: 导出格式（csv/json）
- `--format <type>`: 输出格式（table/markdown）

## Web Server

```bash
npm run web
```

访问 http://localhost:3000 查看赛季排行榜。

## CLI 命令详解

### load - 加载数据

```bash
npm run cli -- load --surgery data/surgery_sample.json --response data/response_stats_sample.json
```

参数：
- `--surgery, -s`: 手术数据文件路径（默认 data/surgery_sample.json）
- `--response, -r`: 响应统计数据文件路径（默认 data/response_stats_sample.json）

### simulate - 运行仿真

```bash
npm run cli -- simulate --runs 100 --strategy median --output ./output
```

参数：
- `--runs, -r`: 仿真次数（默认 100）
- `--strategy, -s`: 策略类型
  - `optimistic`: 快速响应模式（0.8x 响应时间，0.8x 检查返回时间）
  - `median`: 中位响应模式（1.0x）
  - `pessimistic`: 慢速响应模式（1.2x 响应时间，1.3x 检查返回时间）
  - `custom`: 自定义策略，需要配合 `--custom` 参数
- `--custom, -c`: 自定义策略 JSON 文件路径
- `--output, -o`: 结果输出目录（可选）
- `--verbose, -v`: 显示详细输出（可选）

### leaderboard - 查看排行榜

```bash
npm run cli -- leaderboard --season 赛季一
```

参数：
- `--season, -s`: 赛季名称（默认当前赛季）

### compare - 策略对比

```bash
npm run cli -- compare --output ./comparison.txt
```

参数：
- `--output, -o`: 输出文件路径（可选）

### reset - 重置数据

```bash
# 重置当前赛季（保留历史仿真记录）
npm run cli -- reset

# 完全重置（清空所有数据）
npm run cli -- reset --full
```

## Web Server

启动 Web 服务器：

```bash
npm run web
```

服务器运行在 http://localhost:3000

### API 端点

#### 仿真

- `GET /api/simulate` - 获取仿真端点信息
- `POST /api/simulate` - 运行仿真
  - Body: `{ runs: 100, strategy: "median", customStrategy?: {...} }`
  - Response: `{ success: true, runId: 1, stats: {...}, seasonLeaderboard: [...] }`

#### 排行榜

- `GET /api/leaderboard?season=赛季一` - 获取赛季排行榜
- `GET /api/leaderboard/history` - 获取所有赛季历史

#### 科室

- `GET /api/departments` - 获取所有科室列表
- `GET /api/departments/:id` - 获取单科室详情（含历史积分和瓶颈评分趋势）

#### 赛季

- `GET /api/seasons` - 获取所有赛季列表
- `POST /api/seasons` - 创建新赛季
  - Body: `{ name: "赛季二" }`
- `DELETE /api/seasons/:id` - 重置指定赛季

#### 数据上传

- `POST /api/data/surgery` - 上传手术数据
  - Body: JSON 数组格式的手术记录
- `POST /api/data/response-stats` - 上传响应时间统计数据
  - Body: JSON 数组格式的响应统计记录

#### 导出

- `GET /api/export/leaderboard?format=csv&season=赛季一` - 导出排行榜
- `GET /api/export/simulation?run_id=1` - 导出仿真结果

## 数据格式

### 手术数据 (surgery_sample.json)

```json
[{
  "surgeryRoom": "OR1",
  "patientId": "P001",
  "department": "骨科",
  "surgeon": "张医生",
  "anesthesiaResponseMin": 15,
  "preOpCheckReturnMin": 45,
  "estimatedDurationMin": 120
}]
```

| 字段 | 类型 | 说明 |
|------|------|------|
| surgeryRoom | string | 手术间编号（如 OR1, OR2） |
| patientId | string | 患者ID |
| department | string | 科室名称 |
| surgeon | string | 主刀医生 |
| anesthesiaResponseMin | number | 麻醉科响应时间（分钟） |
| preOpCheckReturnMin | number | 术前检查返回时间（分钟） |
| estimatedDurationMin | number | 预计手术时长（分钟） |

### 响应时间统计 (response_stats_sample.json)

```json
[{
  "deptId": "dept_ortho",
  "deptName": "骨科",
  "avgResponseMin": 25,
  "stdMin": 8
}]
```

| 字段 | 类型 | 说明 |
|------|------|------|
| deptId | string | 科室唯一标识 |
| deptName | string | 科室名称 |
| avgResponseMin | number | 历史平均响应时间（分钟） |
| stdMin | number | 标准差（分钟） |

## 赛季制度

赛季积分规则：
- 每次仿真后，各科室根据其瓶颈排名获得积分
- 积分 = 100 - 瓶颈排名 + 1（排名第1得100分，第2得99分，以此类推）
- 同策略多次仿真累加积分
- 赛季排行榜按累加积分排名

赛季管理：
- `npm run reset-season` - 查看当前赛季状态
- `npm run reset-season -- --init` - 初始化示例赛季
- `npm run reset-season -- --full` - 完全重置所有数据

## 脚本工具

### 生成示例数据

```bash
npm run generate-sample
```

生成 30 天仿真数据（5 个手术间、6 个科室、每天约 25 台手术）

### 重置赛季

```bash
npm run reset-season
npm run reset-season -- --init   # 创建示例赛季
npm run reset-season -- --full    # 清空所有数据
```

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8qaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |