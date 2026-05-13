import { Request, Response } from 'express';
import { initDatabase } from '../../models/db';
import { getCurrentSeasonName, getSeasonLeaderboard } from '../../stats/season';
import { exportLeaderboardCSV, exportLeaderboardToFile } from '../../report/exporter';
import { SeasonLeaderboardEntry } from '../../stats/season';

// GET /api/export/leaderboard - Export leaderboard as CSV or JSON
export async function handleExportLeaderboard(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();

    const format = (req.query.format as string) || 'csv';
    const seasonName = req.query.season as string || getCurrentSeasonName();

    if (!seasonName) {
      res.status(404).json({ error: 'No season data found' });
      return;
    }

    const leaderboard = getSeasonLeaderboard(seasonName);

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="leaderboard_${seasonName}.json"`);
      res.json({
        seasonName,
        exportTimestamp: new Date().toISOString(),
        entries: leaderboard.map((entry: SeasonLeaderboardEntry) => ({
          rank: entry.rank,
          deptId: entry.deptId,
          deptName: entry.deptName,
          totalScore: entry.totalScore,
          previousRank: entry.previousRank,
        })),
      });
    } else {
      // Default to CSV
      const csv = exportLeaderboardCSV(leaderboard);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="leaderboard_${seasonName}.csv"`);
      res.send(csv);
    }
  } catch (error: any) {
    console.error('Export leaderboard error:', error);
    res.status(500).json({
      error: 'Failed to export leaderboard',
      message: error.message || String(error),
    });
  }
}

// GET /api/export/simulation - Export simulation run results
export async function handleExportSimulation(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();

    const runId = req.query.run_id as string;
    const format = (req.query.format as string) || 'json';

    if (!runId) {
      res.status(400).json({ error: 'run_id is required' });
      return;
    }

    // For now, return a simple acknowledgment since full implementation requires
    // loading specific simulation run data
    res.json({
      message: 'Export simulation endpoint',
      runId,
      format,
      note: 'Full simulation export requires run_id lookup',
    });
  } catch (error: any) {
    console.error('Export simulation error:', error);
    res.status(500).json({
      error: 'Failed to export simulation',
      message: error.message || String(error),
    });
  }
}