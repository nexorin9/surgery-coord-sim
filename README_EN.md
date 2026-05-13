# Surgery Handoff Coordination Bottleneck Simulation Season Leaderboard

Use discrete-event simulation to model surgery turn-over efficiency under different department response strategies, outputting a season-ranked department bottleneck contribution scoreboard for the medical affairs office to visually compare department efficiency in monthly meetings.

## Tech Stack

- Node.js / TypeScript
- SQLite

## Features

- Discrete-event simulation engine
- Multi-strategy parameterization (optimistic / median / pessimistic / custom)
- Monte Carlo batch simulation (default 1000 runs)
- Department bottleneck contribution scoring
- Season points leaderboard
- CLI and Web dual interfaces

## Installation

```bash
npm install
```

## Quick Start

```bash
# Generate sample data
npm run generate-sample

# Run CLI simulation (default 1000 runs)
npm run cli -- --runs 100 --strategy median

# Export results
npm run cli -- --runs 100 --strategy median --export csv --format table
```

## CLI Parameters

- `--runs <number>`: Number of simulation runs (default 1000)
- `--strategy <name>`: Strategy (optimistic/median/pessimistic/custom)
- `--export <format>`: Export format (csv/json)
- `--format <type>`: Output format (table/markdown)

## Web Server

```bash
npm run web
```

Visit http://localhost:3000 to view the season leaderboard.

## CLI Commands

### load - Load Data

```bash
npm run cli -- load --surgery data/surgery_sample.json --response data/response_stats_sample.json
```

Parameters:
- `--surgery, -s`: Surgery data file path (default data/surgery_sample.json)
- `--response, -r`: Response statistics file path (default data/response_stats_sample.json)

### simulate - Run Simulation

```bash
npm run cli -- simulate --runs 100 --strategy median --output ./output
```

Parameters:
- `--runs, -r`: Number of simulation runs (default 100)
- `--strategy, -s`: Strategy type
  - `optimistic`: Fast response mode (0.8x response time, 0.8x check return time)
  - `median`: Median response mode (1.0x)
  - `pessimistic`: Slow response mode (1.2x response time, 1.3x check return time)
  - `custom`: Custom strategy, requires `--custom` parameter
- `--custom, -c`: Custom strategy JSON file path
- `--output, -o`: Result output directory (optional)
- `--verbose, -v`: Show detailed output (optional)

### leaderboard - View Leaderboard

```bash
npm run cli -- leaderboard --season 赛季一
```

Parameters:
- `--season, -s`: Season name (default current season)

### compare - Strategy Comparison

```bash
npm run cli -- compare --output ./comparison.txt
```

Parameters:
- `--output, -o`: Output file path (optional)

### reset - Reset Data

```bash
# Reset current season (preserve historical simulation records)
npm run cli -- reset

# Full reset (clear all data)
npm run cli -- reset --full
```

## Web Server

Start the web server:

```bash
npm run web
```

Server runs at http://localhost:3000

### API Endpoints

#### Simulation

- `GET /api/simulate` - Get simulation endpoint info
- `POST /api/simulate` - Run simulation
  - Body: `{ runs: 100, strategy: "median", customStrategy?: {...} }`
  - Response: `{ success: true, runId: 1, stats: {...}, seasonLeaderboard: [...] }`

#### Leaderboard

- `GET /api/leaderboard?season=赛季一` - Get season leaderboard
- `GET /api/leaderboard/history` - Get all season history

#### Departments

- `GET /api/departments` - Get all departments list
- `GET /api/departments/:id` - Get single department details (including historical points and bottleneck score trends)

#### Seasons

- `GET /api/seasons` - Get all seasons list
- `POST /api/seasons` - Create new season
  - Body: `{ name: "赛季二" }`
- `DELETE /api/seasons/:id` - Reset specified season

#### Data Upload

- `POST /api/data/surgery` - Upload surgery data
  - Body: JSON array of surgery records
- `POST /api/data/response-stats` - Upload response time statistics
  - Body: JSON array of response statistics records

#### Export

- `GET /api/export/leaderboard?format=csv&season=赛季一` - Export leaderboard
- `GET /api/export/simulation?run_id=1` - Export simulation results

## Data Format

### Surgery Data (surgery_sample.json)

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

| Field | Type | Description |
|------|------|-------------|
| surgeryRoom | string | Surgery room ID (e.g., OR1, OR2) |
| patientId | string | Patient ID |
| department | string | Department name |
| surgeon | string | Attending surgeon |
| anesthesiaResponseMin | number | Anesthesia department response time (minutes) |
| preOpCheckReturnMin | number | Pre-op check return time (minutes) |
| estimatedDurationMin | number | Estimated surgery duration (minutes) |

### Response Time Statistics (response_stats_sample.json)

```json
[{
  "deptId": "dept_ortho",
  "deptName": "骨科",
  "avgResponseMin": 25,
  "stdMin": 8
}]
```

| Field | Type | Description |
|------|------|-------------|
| deptId | string | Department unique identifier |
| deptName | string | Department name |
| avgResponseMin | number | Historical average response time (minutes) |
| stdMin | number | Standard deviation (minutes) |

## Season System

Season points rules:
- After each simulation, departments earn points based on their bottleneck ranking
- Points = 100 - bottleneck ranking + 1 (Rank 1 gets 100 points, Rank 2 gets 99, etc.)
- Multiple simulations under the same strategy accumulate points
- Season leaderboard is sorted by accumulated points

Season management:
- `npm run reset-season` - View current season status
- `npm run reset-season -- --init` - Initialize sample season
- `npm run reset-season -- --full` - Full reset of all data

## Scripts

### Generate Sample Data

```bash
npm run generate-sample
```

Generates 30-day simulation data (5 surgery rooms, 6 departments, ~25 surgeries per day)

### Reset Season

```bash
npm run reset-season
npm run reset-season -- --init   # Create sample season
npm run reset-season -- --full    # Clear all data
```

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
