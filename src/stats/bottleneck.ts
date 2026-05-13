import { getDatabase, saveDatabase } from '../models/db';
import { DeptResult } from '../engine/simulation';

// Bottleneck contribution record
export interface BottleneckContribution {
  deptId: number;
  contributionScore: number; // 0-100
  avgTurnaroundMin: number;
  surgeryCount: number;
  rank: number;
}

// Calculate bottleneck contribution using "remove this department" approach
// This measures how much each department contributes to overall turnaround delay
export function calculateBottleneckContributions(
  deptResults: DeptResult[],
  allResults: { deptId: number; turnaroundMin: number; bottleneckContrib: number }[]
): BottleneckContribution[] {
  if (deptResults.length === 0) return [];

  // Calculate overall average turnaround
  const totalTurnaround = deptResults.reduce((sum, d) => sum + d.avgTurnaroundMin * d.surgeryCount, 0);
  const totalSurgeries = deptResults.reduce((sum, d) => sum + d.surgeryCount, 0);
  const overallAvg = totalSurgeries > 0 ? totalTurnaround / totalSurgeries : 0;

  // For each department, calculate contribution score
  // Contribution = how much this dept's surgeries exceed overall average
  const contributions: BottleneckContribution[] = deptResults.map((dept) => {
    // Excess turnaround compared to overall average
    const excess = Math.max(0, dept.avgTurnaroundMin - overallAvg);
    // Normalize to 0-100 scale (assuming 60 min excess is max "bad" scenario)
    const score = Math.min(100, (excess / 60) * 100);
    return {
      deptId: dept.deptId,
      contributionScore: Math.round(score * 100) / 100,
      avgTurnaroundMin: dept.avgTurnaroundMin,
      surgeryCount: dept.surgeryCount,
      rank: 0, // Will be set after sorting
    };
  });

  // Sort by contribution score descending
  contributions.sort((a, b) => b.contributionScore - a.contributionScore);

  // Assign ranks
  let currentRank = 1;
  for (const contrib of contributions) {
    contrib.rank = currentRank++;
  }

  return contributions;
}

// Alternative bottleneck calculation: weighted by surgery volume
export function calculateVolumeWeightedBottleneck(
  deptResults: DeptResult[]
): BottleneckContribution[] {
  if (deptResults.length === 0) return [];

  const totalSurgeries = deptResults.reduce((sum, d) => sum + d.surgeryCount, 0);
  if (totalSurgeries === 0) return [];

  // Calculate weighted average turnaround
  const weightedSum = deptResults.reduce((sum, d) => sum + d.avgTurnaroundMin * d.surgeryCount, 0);
  const weightedAvg = weightedSum / totalSurgeries;

  const contributions: BottleneckContribution[] = deptResults.map((dept) => {
    const excess = Math.max(0, dept.avgTurnaroundMin - weightedAvg);
    // Weight by volume factor
    const volumeFactor = dept.surgeryCount / totalSurgeries;
    const score = Math.min(100, (excess / 60) * 100 * volumeFactor * 5);
    return {
      deptId: dept.deptId,
      contributionScore: Math.round(score * 100) / 100,
      avgTurnaroundMin: dept.avgTurnaroundMin,
      surgeryCount: dept.surgeryCount,
      rank: 0,
    };
  });

  contributions.sort((a, b) => b.contributionScore - a.contributionScore);

  let currentRank = 1;
  for (const contrib of contributions) {
    contrib.rank = currentRank++;
  }

  return contributions;
}

// Calculate bottleneck using percentile-based approach
export function calculatePercentileBottleneck(
  deptResults: DeptResult[]
): BottleneckContribution[] {
  if (deptResults.length === 0) return [];

  // Get turnaround values across all departments
  const allTurnarounds = deptResults.map((d) => d.avgTurnaroundMin).sort((a, b) => a - b);

  // Use 75th percentile as threshold
  const p75Index = Math.floor(allTurnarounds.length * 0.75);
  const threshold = allTurnarounds[p75Index] || 30;

  const contributions: BottleneckContribution[] = deptResults.map((dept) => {
    const excess = Math.max(0, dept.avgTurnaroundMin - threshold);
    const score = Math.min(100, (excess / 30) * 100);
    return {
      deptId: dept.deptId,
      contributionScore: Math.round(score * 100) / 100,
      avgTurnaroundMin: dept.avgTurnaroundMin,
      surgeryCount: dept.surgeryCount,
      rank: 0,
    };
  });

  contributions.sort((a, b) => b.contributionScore - a.contributionScore);

  let currentRank = 1;
  for (const contrib of contributions) {
    contrib.rank = currentRank++;
  }

  return contributions;
}

// Save bottleneck records to SQLite
export function saveBottleneckRecords(
  runId: number,
  contributions: BottleneckContribution[]
): void {
  const db = getDatabase();

  for (const contrib of contributions) {
    db.run(
      `INSERT INTO turnaround_records (run_id, dept_id, avg_turnaround_min, bottleneck_score) VALUES (?, ?, ?, ?)`,
      [runId, contrib.deptId, contrib.avgTurnaroundMin, contrib.contributionScore]
    );
  }

  saveDatabase();
}

// Update bottleneck records for a run (replace existing)
export function updateBottleneckRecords(
  runId: number,
  contributions: BottleneckContribution[]
): void {
  const db = getDatabase();

  // Delete existing records for this run
  db.run(`DELETE FROM turnaround_records WHERE run_id = ?`, [runId]);

  // Insert new records
  saveBottleneckRecords(runId, contributions);
}

// Get bottleneck records from database for a specific run
export function getBottleneckRecordsForRun(runId: number): BottleneckContribution[] {
  const db = getDatabase();
  const result = db.exec(
    `SELECT dept_id, avg_turnaround_min, bottleneck_score
     FROM turnaround_records
     WHERE run_id = ${runId}
     ORDER BY bottleneck_score DESC`
  );

  if (!result[0]) return [];

  return result[0].values.map((row, index) => ({
    deptId: row[0] as number,
    contributionScore: row[2] as number,
    avgTurnaroundMin: row[1] as number,
    surgeryCount: 0, // Not stored in turnaround_records
    rank: index + 1,
  }));
}

// Get department name mapping from database
export function getDepartmentNames(): Map<number, string> {
  const db = getDatabase();
  const result = db.exec(`SELECT id, name FROM departments`);

  const nameMap = new Map<number, string>();
  if (result[0]) {
    for (const row of result[0].values) {
      nameMap.set(row[0] as number, row[1] as string);
    }
  }
  return nameMap;
}

// Sort contributions by score descending
export function sortByContribution(contributions: BottleneckContribution[]): BottleneckContribution[] {
  return [...contributions].sort((a, b) => b.contributionScore - a.contributionScore);
}

// Format bottleneck contribution for display
export function formatBottleneckDisplay(
  contrib: BottleneckContribution,
  deptName?: string
): string {
  const name = deptName || `Dept ${contrib.deptId}`;
  const scoreBar = '█'.repeat(Math.round(contrib.contributionScore / 10)) +
                   '░'.repeat(10 - Math.round(contrib.contributionScore / 10));
  return `${name}: ${scoreBar} ${contrib.contributionScore.toFixed(1)} (rank #${contrib.rank})`;
}