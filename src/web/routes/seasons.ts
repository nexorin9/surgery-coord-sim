import { Request, Response } from 'express';
import { initDatabase } from '../../models/db';
import { getAllSeasons, createSeason, resetSeason, SeasonInfo } from '../../stats/season';

// GET /api/seasons - Get all seasons
export async function handleGetSeasons(req: Request, res: Response): Promise<void> {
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
    console.error('Seasons API error:', error);
    res.status(500).json({
      error: 'Failed to fetch seasons',
      message: error.message || String(error),
    });
  }
}

// POST /api/seasons - Create new season
export async function handleCreateSeason(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();

    const { name } = req.body;

    if (!name || typeof name !== 'string') {
      res.status(400).json({ error: 'Season name is required' });
      return;
    }

    createSeason(name);

    res.json({
      success: true,
      message: `Season "${name}" created`,
      seasonName: name,
    });
  } catch (error: any) {
    console.error('Create season API error:', error);
    res.status(500).json({
      error: 'Failed to create season',
      message: error.message || String(error),
    });
  }
}

// DELETE /api/seasons/:id - Delete/reset season
export async function handleDeleteSeason(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();

    const seasonName = req.params.id;

    if (!seasonName) {
      res.status(400).json({ error: 'Season name is required' });
      return;
    }

    resetSeason(seasonName);

    res.json({
      success: true,
      message: `Season "${seasonName}" has been reset`,
    });
  } catch (error: any) {
    console.error('Delete season API error:', error);
    res.status(500).json({
      error: 'Failed to delete season',
      message: error.message || String(error),
    });
  }
}