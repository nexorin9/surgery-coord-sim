import {
  SimulationEngine,
  createSimulationEngine,
  StrategyParams,
  StrategyProfile,
  SurgeryResult,
  DeptResult,
  calculateStats,
} from './simulation';
import { getDatabase, saveDatabase } from '../models/db';
import {
  SimulationRun,
  TurnaroundRecord,
} from '../models/schema';
import { getSurgeryRecords } from '../data/surgery_loader';
import { getAllResponseStats } from '../data/response_stats_loader';

// Batch run configuration
export interface BatchRunConfig {
  runs: number;
  strategy: StrategyParams;
  strategyName: string;
  seed?: number;
  verbose?: boolean;
}

// Batch run result
export interface BatchRunResult {
  runId: number;
  totalRuns: number;
  strategyName: string;
  totalTurnaroundDays: number;
  stats: {
    avgTurnaroundMin: number;
    p50TurnaroundMin: number;
    p95TurnaroundMin: number;
  };
  deptResults: DeptResult[];
  durationMs: number;
}

// Seeded random number generator (Mulberry32)
class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed;
  }

  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

// Global seeded random for reproducibility
let seededRandom: SeededRandom | null = null;

export function setSeed(seed: number): void {
  seededRandom = new SeededRandom(seed);
}

export function getSeededRandom(): SeededRandom {
  if (!seededRandom) {
    seededRandom = new SeededRandom(Date.now());
  }
  return seededRandom;
}

// Override Math.random with seeded version
function enableSeededRandom(seed: number): void {
  const sr = new SeededRandom(seed);
  Math.random = () => sr.next();
}

function disableSeededRandom(): void {
  // Restore original Math.random - we can't truly restore but we set a new one
  Math.random = Math.random;
}

// Run a single simulation with optional seed
function runOneSimulation(
  surgeryRecords: any[],
  responseStats: any[],
  strategy: StrategyParams,
  seed?: number
): SurgeryResult[] {
  if (seed !== undefined) {
    enableSeededRandom(seed);
  }

  try {
    const engine = createSimulationEngine(strategy);
    engine.initialize(surgeryRecords, responseStats);
    return engine.run();
  } finally {
    if (seed !== undefined) {
      disableSeededRandom();
    }
  }
}

// Batch run simulations
export async function runBatchSimulation(
  config: BatchRunConfig,
  surgeryRecords?: any[],
  responseStats?: any[]
): Promise<BatchRunResult> {
  const startTime = Date.now();
  let aborted = false;

  // Setup signal handler for graceful shutdown
  const handleAbort = () => {
    aborted = true;
    console.log('\n⚠️  Simulation aborted by user. Saving partial results...');
  };

  process.on('SIGINT', handleAbort);
  process.on('SIGTERM', handleAbort);

  // Get data from DB if not provided
  const records = surgeryRecords || await getSurgeryRecords();
  const stats = responseStats || await getAllResponseStats();

  if (records.length === 0) {
    throw new Error('No surgery records found. Please load data first.');
  }

  const allResults: SurgeryResult[] = [];
  const allDeptResults: DeptResult[] = [];

  // Run simulations
  for (let i = 0; i < config.runs; i++) {
    if (aborted) break;

    // Check memory usage (warn if > 500MB)
    if (process.memoryUsage().heapUsed > 500 * 1024 * 1024) {
      console.log('\n⚠️  Warning: Memory usage exceeds 500MB. Consider reducing batch size.');
    }

    const seed = config.seed !== undefined ? config.seed + i : undefined;
    const results = runOneSimulation(records, stats, config.strategy, seed);

    // Use engine's aggregation
    const engine = createSimulationEngine(config.strategy);
    engine.initialize(records, stats);
    // Re-run to get dept results (we need a fresh engine)
    // Actually let's fix this - we need to track dept results per run

    // Instead, aggregate manually
    const deptMap = new Map<number, { total: number; count: number; bottleneck: number }>();
    for (const result of results) {
      const existing = deptMap.get(result.deptId) || { total: 0, count: 0, bottleneck: 0 };
      existing.total += result.turnaroundMin;
      existing.count += 1;
      existing.bottleneck += result.bottleneckContrib;
      deptMap.set(result.deptId, existing);
    }

    const runDeptResults: DeptResult[] = [];
    for (const [deptId, data] of deptMap) {
      runDeptResults.push({
        deptId,
        avgTurnaroundMin: data.total / data.count,
        bottleneckScore: data.bottleneck / data.count,
        surgeryCount: data.count,
      });
    }

    allResults.push(...results);
    allDeptResults.push(...runDeptResults);

    if (config.verbose && (i + 1) % 100 === 0) {
      console.log(`  Completed ${i + 1}/${config.runs} simulations...`);
    }
  }

  // Cleanup signal handlers
  process.off('SIGINT', handleAbort);
  process.off('SIGTERM', handleAbort);

  // Calculate aggregate stats
  const turnaroundTimes = allResults.map((r) => r.turnaroundMin);
  turnaroundTimes.sort((a, b) => a - b);

  const sum = turnaroundTimes.reduce((a, b) => a + b, 0);
  const avg = sum / turnaroundTimes.length;
  const p50 = turnaroundTimes[Math.floor(turnaroundTimes.length * 0.5)];
  const p95 = turnaroundTimes[Math.floor(turnaroundTimes.length * 0.95)];

  // Aggregate dept results across all runs
  const aggregatedDeptMap = new Map<number, { total: number; count: number; bottleneck: number }>();
  for (const dr of allDeptResults) {
    const existing = aggregatedDeptMap.get(dr.deptId) || { total: 0, count: 0, bottleneck: 0 };
    existing.total += dr.avgTurnaroundMin;
    existing.count += 1;
    existing.bottleneck += dr.bottleneckScore;
    aggregatedDeptMap.set(dr.deptId, existing);
  }

  const aggregatedDeptResults: DeptResult[] = [];
  for (const [deptId, data] of aggregatedDeptMap) {
    aggregatedDeptResults.push({
      deptId,
      avgTurnaroundMin: data.total / data.count,
      bottleneckScore: data.bottleneck / data.count,
      surgeryCount: Math.round(data.count),
    });
  }

  // Calculate total turnaround days (max time across all surgeries / 1440 minutes per day)
  const maxTime = Math.max(...allResults.map((r) => r.turnaroundMin));
  const totalTurnaroundDays = Math.ceil(maxTime / 1440);

  const durationMs = Date.now() - startTime;

  // Persist to SQLite with transaction for better performance
  const db = getDatabase();
  const timestamp = new Date().toISOString();
  let runId = 0;

  // Use transaction for bulk insert
  db.run('BEGIN TRANSACTION');

  try {
    db.run(
      `INSERT INTO simulation_runs (run_timestamp, strategy_profile, total_turnaround_days, runs_count) VALUES (?, ?, ?, ?)`,
      [timestamp, config.strategyName, totalTurnaroundDays, config.runs]
    );

    const result = db.exec('SELECT last_insert_rowid() as id');
    runId = result[0]?.values[0]?.[0] as number || 0;

    // Persist turnaround records in batch
    for (const dr of aggregatedDeptResults) {
      db.run(
        `INSERT INTO turnaround_records (run_id, dept_id, avg_turnaround_min, bottleneck_score) VALUES (?, ?, ?, ?)`,
        [runId, dr.deptId, dr.avgTurnaroundMin, dr.bottleneckScore]
      );
    }

    db.run('COMMIT');
  } catch (error) {
    db.run('ROLLBACK');
    throw error;
  }

  saveDatabase();

  return {
    runId,
    totalRuns: aborted ? Math.floor(allResults.length / records.length) : config.runs,
    strategyName: config.strategyName,
    totalTurnaroundDays,
    stats: {
      avgTurnaroundMin: avg,
      p50TurnaroundMin: p50,
      p95TurnaroundMin: p95,
    },
    deptResults: aggregatedDeptResults,
    durationMs,
  };
}

// Synchronous batch run (for CLI)
export function runBatchSimulationSync(
  config: BatchRunConfig,
  surgeryRecords?: any[],
  responseStats?: any[]
): BatchRunResult {
  const startTime = Date.now();
  let aborted = false;

  // Setup signal handler for graceful shutdown
  const handleAbort = () => {
    aborted = true;
    console.log('\n⚠️  Simulation aborted by user. Saving partial results...');
  };

  process.on('SIGINT', handleAbort);
  process.on('SIGTERM', handleAbort);

  const records = surgeryRecords || getSurgeryRecords();
  const stats = responseStats || getAllResponseStats();

  if (records.length === 0) {
    throw new Error('No surgery records found. Please load data first.');
  }

  const allResults: SurgeryResult[] = [];
  const allDeptResults: DeptResult[] = [];

  for (let i = 0; i < config.runs; i++) {
    if (aborted) break;

    // Check memory usage (warn if > 500MB)
    if (process.memoryUsage().heapUsed > 500 * 1024 * 1024) {
      console.log('\n⚠️  Warning: Memory usage exceeds 500MB. Consider reducing batch size.');
    }

    const seed = config.seed !== undefined ? config.seed + i : undefined;
    const results = runOneSimulation(records, stats, config.strategy, seed);

    const deptMap = new Map<number, { total: number; count: number; bottleneck: number }>();
    for (const result of results) {
      const existing = deptMap.get(result.deptId) || { total: 0, count: 0, bottleneck: 0 };
      existing.total += result.turnaroundMin;
      existing.count += 1;
      existing.bottleneck += result.bottleneckContrib;
      deptMap.set(result.deptId, existing);
    }

    const runDeptResults: DeptResult[] = [];
    for (const [deptId, data] of deptMap) {
      runDeptResults.push({
        deptId,
        avgTurnaroundMin: data.total / data.count,
        bottleneckScore: data.bottleneck / data.count,
        surgeryCount: data.count,
      });
    }

    allResults.push(...results);
    allDeptResults.push(...runDeptResults);

    if (config.verbose && (i + 1) % 100 === 0) {
      console.log(`  Completed ${i + 1}/${config.runs} simulations...`);
    }
  }

  // Cleanup signal handlers
  process.off('SIGINT', handleAbort);
  process.off('SIGTERM', handleAbort);

  const turnaroundTimes = allResults.map((r) => r.turnaroundMin);
  turnaroundTimes.sort((a, b) => a - b);

  const sum = turnaroundTimes.reduce((a, b) => a + b, 0);
  const avg = sum / turnaroundTimes.length;
  const p50 = turnaroundTimes[Math.floor(turnaroundTimes.length * 0.5)];
  const p95 = turnaroundTimes[Math.floor(turnaroundTimes.length * 0.95)];

  const aggregatedDeptMap = new Map<number, { total: number; count: number; bottleneck: number }>();
  for (const dr of allDeptResults) {
    const existing = aggregatedDeptMap.get(dr.deptId) || { total: 0, count: 0, bottleneck: 0 };
    existing.total += dr.avgTurnaroundMin;
    existing.count += 1;
    existing.bottleneck += dr.bottleneckScore;
    aggregatedDeptMap.set(dr.deptId, existing);
  }

  const aggregatedDeptResults: DeptResult[] = [];
  for (const [deptId, data] of aggregatedDeptMap) {
    aggregatedDeptResults.push({
      deptId,
      avgTurnaroundMin: data.total / data.count,
      bottleneckScore: data.bottleneck / data.count,
      surgeryCount: Math.round(data.count),
    });
  }

  const maxTime = Math.max(...allResults.map((r) => r.turnaroundMin));
  const totalTurnaroundDays = Math.ceil(maxTime / 1440);

  const durationMs = Date.now() - startTime;

  // Persist to SQLite with transaction for better performance
  const db = getDatabase();
  const timestamp = new Date().toISOString();
  let runId = 0;

  // Use transaction for bulk insert
  db.run('BEGIN TRANSACTION');

  try {
    db.run(
      `INSERT INTO simulation_runs (run_timestamp, strategy_profile, total_turnaround_days, runs_count) VALUES (?, ?, ?, ?)`,
      [timestamp, config.strategyName, totalTurnaroundDays, config.runs]
    );

    const result = db.exec('SELECT last_insert_rowid() as id');
    runId = result[0]?.values[0]?.[0] as number || 0;

    for (const dr of aggregatedDeptResults) {
      db.run(
        `INSERT INTO turnaround_records (run_id, dept_id, avg_turnaround_min, bottleneck_score) VALUES (?, ?, ?, ?)`,
        [runId, dr.deptId, dr.avgTurnaroundMin, dr.bottleneckScore]
      );
    }

    db.run('COMMIT');
  } catch (error) {
    db.run('ROLLBACK');
    throw error;
  }

  saveDatabase();

  return {
    runId,
    totalRuns: aborted ? Math.floor(allResults.length / records.length) : config.runs,
    strategyName: config.strategyName,
    totalTurnaroundDays,
    stats: {
      avgTurnaroundMin: avg,
      p50TurnaroundMin: p50,
      p95TurnaroundMin: p95,
    },
    deptResults: aggregatedDeptResults,
    durationMs,
  };
}

// Get recent simulation runs from DB
export function getRecentRuns(limit: number = 10): SimulationRun[] {
  const db = getDatabase();
  const result = db.exec(
    `SELECT id, run_timestamp, strategy_profile, total_turnaround_days, runs_count FROM simulation_runs ORDER BY id DESC LIMIT ${limit}`
  );

  if (!result[0]) return [];

  return result[0].values.map((row) => ({
    id: row[0] as number,
    run_timestamp: row[1] as string,
    strategy_profile: row[2] as string,
    total_turnaround_days: row[3] as number,
    runs_count: row[4] as number,
  }));
}

// Get turnaround records for a run
export function getTurnaroundRecordsForRun(runId: number): TurnaroundRecord[] {
  const db = getDatabase();
  const result = db.exec(
    `SELECT id, run_id, dept_id, avg_turnaround_min, bottleneck_score FROM turnaround_records WHERE run_id = ${runId}`
  );

  if (!result[0]) return [];

  return result[0].values.map((row) => ({
    id: row[0] as number,
    run_id: row[1] as number,
    dept_id: row[2] as number,
    avg_turnaround_min: row[3] as number,
    bottleneck_score: row[4] as number,
  }));
}
