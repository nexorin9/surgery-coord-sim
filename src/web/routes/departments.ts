import { Request, Response } from 'express';
import { initDatabase } from '../../models/db';
import { getDatabase } from '../../models/db';
import { getDepartmentNames } from '../../stats/bottleneck';
import { getDepartmentSeasonHistory, SeasonInfo } from '../../stats/season';

// GET /api/departments - Get all departments list
export async function handleGetDepartments(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();
    const db = getDatabase();
    const deptNames = getDepartmentNames();

    const result = db.exec(`SELECT id, name, type FROM departments ORDER BY id`);

    if (!result[0]) {
      res.json({ departments: [] });
      return;
    }

    const departments = result[0].values.map((row) => ({
      id: row[0],
      name: row[1] as string,
      type: row[2] as string,
    }));

    res.json({ departments });
  } catch (error: any) {
    console.error('Departments API error:', error);
    res.status(500).json({
      error: 'Failed to fetch departments',
      message: error.message || String(error),
    });
  }
}

// GET /api/departments/:id - Get single department details with statistics
export async function handleGetDepartmentById(req: Request, res: Response): Promise<void> {
  try {
    await initDatabase();

    const deptId = parseInt(req.params.id, 10);
    if (isNaN(deptId)) {
      res.status(400).json({ error: 'Invalid department ID' });
      return;
    }

    const db = getDatabase();
    const deptNames = getDepartmentNames();

    // Get department info
    const deptResult = db.exec(
      `SELECT id, name, type FROM departments WHERE id = ?`,
      [deptId]
    );

    if (!deptResult[0] || deptResult[0].values.length === 0) {
      res.status(404).json({ error: 'Department not found' });
      return;
    }

    const deptInfo = {
      id: deptResult[0].values[0][0],
      name: deptResult[0].values[0][1] as string,
      type: deptResult[0].values[0][2] as string,
    };

    // Get season history for this department
    const seasonHistory = getDepartmentSeasonHistory(deptId, 10);

    // Get turnaround records for this department
    const turnaroundResult = db.exec(
      `SELECT sr.id, sr.run_timestamp, sr.strategy_profile, tr.avg_turnaround_min, tr.bottleneck_score
       FROM turnaround_records tr
       JOIN simulation_runs sr ON tr.run_id = sr.id
       WHERE tr.dept_id = ?
       ORDER BY sr.run_timestamp DESC
       LIMIT 20`,
      [deptId]
    );

    const recentPerformances = turnaroundResult[0]
      ? turnaroundResult[0].values.map((row) => ({
          runId: row[0],
          runTimestamp: row[1],
          strategy: row[2],
          avgTurnaroundMin: row[3],
          bottleneckScore: row[4],
        }))
      : [];

    // Calculate trend based on recent performances
    let trend: 'improving' | 'declining' | 'stable' = 'stable';
    if (recentPerformances.length >= 3) {
      const recent = recentPerformances.slice(0, 3);
      const older = recentPerformances.slice(3, 6);
      if (older.length > 0) {
        const recentAvg = recent.reduce((sum, r) => sum + Number(r.avgTurnaroundMin), 0) / recent.length;
        const olderAvg = older.reduce((sum, r) => sum + Number(r.avgTurnaroundMin), 0) / older.length;
        if (recentAvg < olderAvg * 0.95) trend = 'improving';
        else if (recentAvg > olderAvg * 1.05) trend = 'declining';
      }
    }

    res.json({
      department: deptInfo,
      currentSeasonScore: seasonHistory.length > 0 ? seasonHistory[0].totalScore : 0,
      currentSeasonRank: seasonHistory.length > 0 ? seasonHistory[0].rank : null,
      seasonHistory,
      recentPerformances,
      trend,
    });
  } catch (error: any) {
    console.error('Department details API error:', error);
    res.status(500).json({
      error: 'Failed to fetch department details',
      message: error.message || String(error),
    });
  }
}