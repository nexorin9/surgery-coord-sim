import { getDatabase, saveDatabase } from '../models/db';
import { SeasonRanking } from '../models/schema';
import { getBottleneckRecordsForRun, getDepartmentNames } from './bottleneck';
import { getDatabase as getDb } from '../models/db';

// Season scoring rules:
// - Each simulation run awards points to each department
// - Points = 100 - bottleneck_rank (rank 1 gets 100, rank 2 gets 99, etc.)
// - Multiple simulations with same strategy accumulate points
// - Season leaderboard ranks departments by total_score descending

export interface SeasonInfo {
  name: string;
  createdAt: string;
  totalRuns: number;
}

export interface SeasonLeaderboardEntry {
  deptId: number;
  deptName: string;
  totalScore: number;
  rank: number;
  previousRank?: number;
}

/**
 * Add points to season rankings based on a simulation run's bottleneck results
 */
export function addSeasonPoints(
  seasonName: string,
  runId: number
): void {
  const db = getDatabase();

  // Get bottleneck records for this run
  const bottleneckRecords = getBottleneckRecordsForRun(runId);
  if (bottleneckRecords.length === 0) return;

  // Sort by rank (already sorted by bottleneck score descending)
  const sortedRecords = [...bottleneckRecords].sort((a, b) => a.rank - b.rank);

  // Award points: 100 - rank + 1 (rank 1 gets 100, rank 2 gets 99, etc.)
  for (const record of sortedRecords) {
    const points = Math.max(0, 100 - record.rank + 1);

    // Try to update existing record, or insert new
    const existing = db.exec(
      `SELECT id, total_score FROM season_rankings WHERE season_name = ? AND dept_id = ?`,
      [seasonName, record.deptId]
    );

    if (existing[0] && existing[0].values.length > 0) {
      // Update existing
      const currentScore = existing[0].values[0][1] as number;
      const newScore = currentScore + points;
      db.run(
        `UPDATE season_rankings SET total_score = ?, last_updated = ? WHERE season_name = ? AND dept_id = ?`,
        [newScore, new Date().toISOString(), seasonName, record.deptId]
      );
    } else {
      // Insert new
      db.run(
        `INSERT INTO season_rankings (season_name, dept_id, total_score, rank, last_updated) VALUES (?, ?, ?, NULL, ?)`,
        [seasonName, record.deptId, points, new Date().toISOString()]
      );
    }
  }

  saveDatabase();
}

/**
 * Recalculate ranks for all departments in a season based on total_score
 */
export function updateSeasonRanks(seasonName: string): void {
  const db = getDatabase();

  // Get all departments ranked by total_score
  const result = db.exec(
    `SELECT dept_id, total_score FROM season_rankings
     WHERE season_name = ?
     ORDER BY total_score DESC`,
    [seasonName]
  );

  if (!result[0]) return;

  let rank = 1;
  for (const row of result[0].values) {
    const deptId = row[0] as number;
    db.run(
      `UPDATE season_rankings SET rank = ? WHERE season_name = ? AND dept_id = ?`,
      [rank, seasonName, deptId]
    );
    rank++;
  }

  saveDatabase();
}

/**
 * Get season leaderboard for a specific season
 */
export function getSeasonLeaderboard(seasonName: string): SeasonLeaderboardEntry[] {
  const db = getDatabase();
  const deptNames = getDepartmentNames();

  const result = db.exec(
    `SELECT dept_id, total_score, rank FROM season_rankings
     WHERE season_name = ?
     ORDER BY rank ASC, total_score DESC`,
    [seasonName]
  );

  if (!result[0]) return [];

  return result[0].values.map((row) => ({
    deptId: row[0] as number,
    deptName: deptNames.get(row[0] as number) || `科室${row[0]}`,
    totalScore: row[1] as number,
    rank: row[2] as number,
  }));
}

/**
 * Get current (most recent) season name
 */
export function getCurrentSeasonName(): string {
  const db = getDatabase();

  // Get the most recent season by last_updated
  const result = db.exec(
    `SELECT season_name FROM season_rankings
     ORDER BY last_updated DESC LIMIT 1`
  );

  if (result[0] && result[0].values.length > 0) {
    return result[0].values[0][0] as string;
  }

  // Default season name with date
  return `赛季_${new Date().toISOString().slice(0, 7)}`;
}

/**
 * Create a new season (initializes empty rankings)
 */
export function createSeason(seasonName: string): void {
  const db = getDatabase();

  // Check if season already exists
  const existing = db.exec(
    `SELECT COUNT(*) FROM season_rankings WHERE season_name = ?`,
    [seasonName]
  );

  if (existing[0] && (existing[0].values[0][0] as number) > 0) {
    return; // Season already exists
  }

  // Get all departments
  const depts = db.exec(`SELECT id FROM departments`);
  if (!depts[0]) return;

  // Create empty ranking entries for each department
  for (const row of depts[0].values) {
    const deptId = row[0] as number;
    db.run(
      `INSERT OR IGNORE INTO season_rankings (season_name, dept_id, total_score, rank, last_updated)
       VALUES (?, ?, 0, NULL, ?)`,
      [seasonName, deptId, new Date().toISOString()]
    );
  }

  saveDatabase();
}

/**
 * Get all seasons
 */
export function getAllSeasons(): SeasonInfo[] {
  const db = getDatabase();

  const result = db.exec(
    `SELECT season_name,
            MAX(last_updated) as created_at,
            COUNT(*) as total_runs
     FROM season_rankings
     GROUP BY season_name
     ORDER BY created_at DESC`
  );

  if (!result[0]) return [];

  return result[0].values.map((row) => ({
    name: row[0] as string,
    createdAt: row[1] as string,
    totalRuns: row[2] as number,
  }));
}

/**
 * Reset a season (clear all rankings but keep the season)
 */
export function resetSeason(seasonName: string): void {
  const db = getDatabase();
  db.run(`DELETE FROM season_rankings WHERE season_name = ?`, [seasonName]);
  saveDatabase();
}

/**
 * Full reset (delete all seasons and simulation data)
 */
export function fullReset(): void {
  const db = getDatabase();
  db.run(`DELETE FROM season_rankings`);
  db.run(`DELETE FROM turnaround_records`);
  db.run(`DELETE FROM simulation_runs`);
  saveDatabase();
}

/**
 * Get department's season history (rank and score over time)
 */
export function getDepartmentSeasonHistory(
  deptId: number,
  limit: number = 10
): { seasonName: string; totalScore: number; rank: number }[] {
  const db = getDatabase();

  const result = db.exec(
    `SELECT season_name, total_score, rank FROM season_rankings
     WHERE dept_id = ?
     ORDER BY last_updated DESC
     LIMIT ?`,
    [deptId, limit]
  );

  if (!result[0]) return [];

  return result[0].values.map((row) => ({
    seasonName: row[0] as string,
    totalScore: row[1] as number,
    rank: row[2] as number,
  }));
}

/**
 * Format leaderboard for console output
 */
export function formatLeaderboardConsole(
  leaderboard: SeasonLeaderboardEntry[],
  seasonName: string
): string {
  if (leaderboard.length === 0) {
    return `【${seasonName}】暂无排名数据\n`;
  }

  const header = `【${seasonName}】赛季排行榜\n${'─'.repeat(50)}\n`;
  const rows = leaderboard.map((entry) => {
    const rankChange = entry.previousRank !== undefined
      ? entry.previousRank > entry.rank ? '↑' : entry.previousRank < entry.rank ? '↓' : '-'
      : ' ';
    const rankStr = `#${entry.rank}`.padStart(4);
    const scoreStr = entry.totalScore.toFixed(1).padStart(8);
    return `${rankStr} ${entry.deptName.padEnd(12)} ${scoreStr} ${rankChange}`;
  }).join('\n');

  return header + rows + '\n' + '─'.repeat(50) + '\n';
}