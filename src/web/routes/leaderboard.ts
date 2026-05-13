import { Request, Response } from 'express';
import { initDatabase } from '../../models/db';
import { getCurrentSeasonName, getSeasonLeaderboard, getAllSeasons, SeasonLeaderboardEntry, SeasonInfo } from '../../stats/season';

// GET /api/leaderboard - Get current season leaderboard or by season name
export async function handleLeaderboard(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();

    const seasonName = req.query.season as string || getCurrentSeasonName();

    if (!seasonName) {
      res.status(404).json({
        error: 'No season data found',
        message: 'Please run a simulation first',
      });
      return;
    }

    const leaderboard = getSeasonLeaderboard(seasonName);
    const seasons = getAllSeasons();
    const currentSeason = seasons.find(s => s.name === seasonName);

    // Determine ranking changes (previous rank based on historical data)
    const entriesWithChanges = leaderboard.map((entry: SeasonLeaderboardEntry, index: number) => ({
      rank: entry.rank,
      deptId: entry.deptId,
      deptName: entry.deptName,
      totalScore: entry.totalScore,
      previousRank: entry.previousRank,
      // Simple change detection based on position
      change: entry.previousRank !== undefined
        ? (entry.previousRank > entry.rank ? 'up' : entry.previousRank < entry.rank ? 'down' : 'same')
        : 'new',
    }));

    res.json({
      seasonName,
      totalRuns: currentSeason?.totalRuns || 0,
      createdAt: currentSeason?.createdAt || '',
      entries: entriesWithChanges,
    });
  } catch (error: any) {
    console.error('Leaderboard API error:', error);
    res.status(500).json({
      error: 'Failed to fetch leaderboard',
      message: error.message || String(error),
    });
  }
}

// GET /api/leaderboard/history - Get all seasons summary
export async function handleLeaderboardHistory(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();

    const seasons = getAllSeasons();

    res.json({
      seasons: seasons.map((s: SeasonInfo) => ({
        name: s.name,
        createdAt: s.createdAt,
        totalRuns: s.totalRuns,
      })),
    });
  } catch (error: any) {
    console.error('Leaderboard history API error:', error);
    res.status(500).json({
      error: 'Failed to fetch leaderboard history',
      message: error.message || String(error),
    });
  }
}