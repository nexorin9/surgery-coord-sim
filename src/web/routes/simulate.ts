import { Request, Response } from 'express';
import { initDatabase } from '../../models/db';
import { loadSurgeryData, getSurgeryRecords } from '../../data/surgery_loader';
import { loadResponseStats, getAllResponseStats } from '../../data/response_stats_loader';
import { parseStrategy } from '../../engine/strategy';
import { runBatchSimulation } from '../../engine/batch_runner';
import { calculateBottleneckContributions } from '../../stats/bottleneck';
import { addSeasonPoints, updateSeasonRanks, getCurrentSeasonName, createSeason, getSeasonLeaderboard, SeasonLeaderboardEntry } from '../../stats/season';
import path from 'path';

// Request body interface
export interface SimulateRequest {
  runs?: number;
  strategy?: string;
  customStrategy?: any;
  surgeryDataPath?: string;
  responseStatsPath?: string;
}

// Response interface
export interface SimulateResponse {
  success: boolean;
  runId?: number;
  strategyName: string;
  stats: {
    avgTurnaroundMin: number;
    p50TurnaroundMin: number;
    p95TurnaroundMin: number;
  };
  totalRuns: number;
  totalTurnaroundDays: number;
  durationMs: number;
  deptResults: any[];
  bottleneckContributions: any[];
  seasonLeaderboard: any[];
  error?: string;
}

// Validate request parameters
function validateSimulateRequest(body: any): { valid: boolean; error?: string } {
  if (body.runs !== undefined) {
    const runs = parseInt(body.runs, 10);
    if (isNaN(runs) || runs < 1 || runs > 10000) {
      return { valid: false, error: 'runs must be between 1 and 10000' };
    }
  }

  if (body.strategy !== undefined) {
    const validStrategies = ['optimistic', 'median', 'pessimistic', 'custom'];
    if (!validStrategies.includes(body.strategy)) {
      return { valid: false, error: `strategy must be one of: ${validStrategies.join(', ')}` };
    }
  }

  return { valid: true };
}

// POST /api/simulate - Run simulation
export async function handleSimulate(req: Request, res: Response): Promise<void> {
  try {
    // Validate request
    const validation = validateSimulateRequest(req.body);
    if (!validation.valid) {
      res.status(400).json({ success: false, error: validation.error });
      return;
    }

    // Initialize database
    await initDatabase();

    // Get parameters
    const runs = parseInt(req.body.runs || '100', 10);
    const strategyName = req.body.strategy || 'median';
    const customStrategy = req.body.customStrategy;
    const surgeryDataPath = req.body.surgeryDataPath ||
      path.join(__dirname, '..', '..', '..', 'data', 'surgery_sample.json');
    const responseStatsPath = req.body.responseStatsPath ||
      path.join(__dirname, '..', '..', '..', 'data', 'response_stats_sample.json');

    // Load data
    let surgeryRecords: any[];
    let responseStats: any[];

    try {
      loadSurgeryData(surgeryDataPath);
      surgeryRecords = getSurgeryRecords();
    } catch {
      // Try with default path
      const defaultSurgeryPath = path.join(__dirname, '..', '..', '..', 'data', 'surgery_sample.json');
      loadSurgeryData(defaultSurgeryPath);
      surgeryRecords = getSurgeryRecords();
    }

    try {
      await loadResponseStats(responseStatsPath);
      responseStats = getAllResponseStats();
    } catch {
      const defaultResponsePath = path.join(__dirname, '..', '..', '..', 'data', 'response_stats_sample.json');
      await loadResponseStats(defaultResponsePath);
      responseStats = getAllResponseStats();
    }

    if (surgeryRecords.length === 0) {
      res.status(400).json({ success: false, error: 'No surgery records found' });
      return;
    }

    // Parse strategy
    let strategy;
    try {
      if (customStrategy) {
        strategy = parseStrategy(JSON.stringify(customStrategy));
      } else {
        strategy = parseStrategy(strategyName);
      }
    } catch (e) {
      res.status(400).json({ success: false, error: `Invalid strategy: ${e}` });
      return;
    }

    // Run simulation
    const batchResult = await runBatchSimulation(
      { runs, strategy, strategyName, verbose: false },
      surgeryRecords,
      responseStats
    );

    // Calculate bottleneck contributions
    const bottleneckContributions = calculateBottleneckContributions(
      batchResult.deptResults,
      []
    );

    // Ensure we have a current season
    let currentSeasonName = getCurrentSeasonName();
    if (!currentSeasonName || currentSeasonName.startsWith('赛季_')) {
      currentSeasonName = '赛季一';
      createSeason(currentSeasonName);
    }

    // Add points to season
    addSeasonPoints(currentSeasonName, batchResult.runId);

    // Update rankings
    updateSeasonRanks(currentSeasonName);

    // Get leaderboard
    const leaderboard = getSeasonLeaderboard(currentSeasonName);

    // Build response
    const response: SimulateResponse = {
      success: true,
      runId: batchResult.runId,
      strategyName: batchResult.strategyName,
      stats: batchResult.stats,
      totalRuns: batchResult.totalRuns,
      totalTurnaroundDays: batchResult.totalTurnaroundDays,
      durationMs: batchResult.durationMs,
      deptResults: batchResult.deptResults,
      bottleneckContributions,
      seasonLeaderboard: leaderboard.map((entry: SeasonLeaderboardEntry) => ({
        rank: entry.rank,
        deptId: entry.deptId,
        deptName: entry.deptName,
        totalScore: entry.totalScore,
        previousRank: entry.previousRank,
      })),
    };

    res.json(response);
  } catch (error: any) {
    console.error('Simulation API error:', error);
    res.status(500).json({
      success: false,
      error: `Simulation failed: ${error.message || error}`,
    });
  }
}

// GET /api/simulate - Get simulation info
export async function handleSimulateInfo(req: Request, res: Response): Promise<void> {
  res.json({
    info: 'Simulation endpoint',
    methods: {
      GET: 'Get simulation info',
      POST: 'Run simulation with body: { runs, strategy, customStrategy }',
    },
    strategies: ['optimistic', 'median', 'pessimistic', 'custom'],
    defaultRuns: 100,
    maxRuns: 10000,
  });
}