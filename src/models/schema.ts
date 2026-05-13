export const SCHEMA_SQL = `
-- 科室表
CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL DEFAULT 'clinical'
);

-- 手术记录表
CREATE TABLE IF NOT EXISTS surgery_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id TEXT NOT NULL,
  surgery_room TEXT NOT NULL,
  scheduled_start TEXT NOT NULL,
  estimated_duration INTEGER NOT NULL,
  dept_id INTEGER NOT NULL,
  surgeon_id TEXT,
  anesthesiology_response_min INTEGER,
  pre_op_check_return_min INTEGER,
  FOREIGN KEY (dept_id) REFERENCES departments(id)
);

-- 科室响应时间统计表
CREATE TABLE IF NOT EXISTS response_time_stats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dept_id INTEGER NOT NULL UNIQUE,
  avg_response_min REAL NOT NULL DEFAULT 30.0,
  std_min REAL NOT NULL DEFAULT 10.0,
  FOREIGN KEY (dept_id) REFERENCES departments(id)
);

-- 仿真运行记录表
CREATE TABLE IF NOT EXISTS simulation_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_timestamp TEXT NOT NULL,
  strategy_profile TEXT NOT NULL,
  total_turnaround_days INTEGER NOT NULL DEFAULT 0,
  runs_count INTEGER NOT NULL DEFAULT 1
);

-- 接台记录表（每次仿真的科室统计）
CREATE TABLE IF NOT EXISTS turnaround_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL,
  dept_id INTEGER NOT NULL,
  avg_turnaround_min REAL NOT NULL,
  bottleneck_score REAL NOT NULL DEFAULT 0.0,
  FOREIGN KEY (run_id) REFERENCES simulation_runs(id),
  FOREIGN KEY (dept_id) REFERENCES departments(id)
);

-- 赛季排行榜表
CREATE TABLE IF NOT EXISTS season_rankings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  season_name TEXT NOT NULL,
  dept_id INTEGER NOT NULL,
  total_score REAL NOT NULL DEFAULT 0.0,
  rank INTEGER,
  last_updated TEXT NOT NULL,
  FOREIGN KEY (dept_id) REFERENCES departments(id),
  UNIQUE(season_name, dept_id)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_surgery_records_dept ON surgery_records(dept_id);
CREATE INDEX IF NOT EXISTS idx_turnaround_records_run ON turnaround_records(run_id);
CREATE INDEX IF NOT EXISTS idx_turnaround_records_dept ON turnaround_records(dept_id);
CREATE INDEX IF NOT EXISTS idx_season_rankings_season ON season_rankings(season_name);
`;

export interface Department {
  id: number;
  name: string;
  type: string;
}

export interface SurgeryRecord {
  id: number;
  patient_id: string;
  surgery_room: string;
  scheduled_start: string;
  estimated_duration: number;
  dept_id: number;
  surgeon_id?: string;
  anesthesiology_response_min?: number;
  pre_op_check_return_min?: number;
}

export interface SurgeryRecordInput {
  patient_id: string;
  surgery_room: string;
  scheduled_start: string;
  estimated_duration: number;
  dept_id: number;
  surgeon_id?: string;
  anesthesiology_response_min?: number;
  pre_op_check_return_min?: number;
}

export interface ResponseTimeStats {
  id: number;
  dept_id: number;
  avg_response_min: number;
  std_min: number;
}

export interface SimulationRun {
  id: number;
  run_timestamp: string;
  strategy_profile: string;
  total_turnaround_days: number;
  runs_count: number;
}

export interface TurnaroundRecord {
  id: number;
  run_id: number;
  dept_id: number;
  avg_turnaround_min: number;
  bottleneck_score: number;
}

export interface SeasonRanking {
  id: number;
  season_name: string;
  dept_id: number;
  total_score: number;
  rank?: number;
  last_updated: string;
}

export function initializeSchema(db: any): void {
  db.run(SCHEMA_SQL);
}