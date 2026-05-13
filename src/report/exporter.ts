import * as fs from 'fs';
import * as path from 'path';
import { BatchRunResult } from '../engine/batch_runner';
import { DeptResult } from '../engine/simulation';
import { SeasonLeaderboardEntry } from '../stats/season';
import { SummaryReport } from './summary';

// Export file naming
export function generateExportFilename(
  prefix: string,
  strategyName: string,
  format: 'csv' | 'json'
): string {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `${prefix}_${strategyName}_${timestamp}.${format}`;
}

// CSV export for summary level data
export function exportSummaryCSV(report: SummaryReport): string {
  const lines: string[] = [];

  // Header
  lines.push('strategy,total_surgeries,total_turnaround_days,avg_turnaround_min,p50_turnaround_min,p95_turnaround_min,duration_ms');

  // Data row
  lines.push([
    report.strategyName,
    report.totalSurgeries.toString(),
    report.totalTurnaroundDays.toString(),
    report.stats.avgTurnaroundMin.toFixed(2),
    report.stats.p50TurnaroundMin.toFixed(2),
    report.stats.p95TurnaroundMin.toFixed(2),
    report.durationMs.toString(),
  ].join(','));

  return lines.join('\n');
}

// CSV export for department results
export function exportDepartmentResultsCSV(deptResults: DeptResult[]): string {
  const lines: string[] = [];

  // Header
  lines.push('dept_id,avg_turnaround_min,bottleneck_score,surgery_count');

  // Data rows
  for (const dept of deptResults) {
    lines.push([
      dept.deptId.toString(),
      dept.avgTurnaroundMin.toFixed(2),
      dept.bottleneckScore.toFixed(2),
      dept.surgeryCount.toString(),
    ].join(','));
  }

  return lines.join('\n');
}

// CSV export for leaderboard
export function exportLeaderboardCSV(entries: SeasonLeaderboardEntry[]): string {
  const lines: string[] = [];

  // Header
  lines.push('rank,dept_id,dept_name,total_score,previous_rank');

  // Data rows
  for (const entry of entries) {
    lines.push([
      entry.rank.toString(),
      entry.deptId.toString(),
      entry.deptName,
      entry.totalScore.toFixed(2),
      entry.previousRank?.toString() || '',
    ].join(','));
  }

  return lines.join('\n');
}

// JSON export for complete results
export function exportCompleteJSON(report: SummaryReport): string {
  const exportData = {
    exportTimestamp: new Date().toISOString(),
    strategy: report.strategyName,
    simulationSummary: {
      totalSurgeries: report.totalSurgeries,
      totalTurnaroundDays: report.totalTurnaroundDays,
      stats: {
        avgTurnaroundMin: report.stats.avgTurnaroundMin,
        p50TurnaroundMin: report.stats.p50TurnaroundMin,
        p95TurnaroundMin: report.stats.p95TurnaroundMin,
      },
      durationMs: report.durationMs,
    },
    departmentResults: report.deptResults.map((dept) => ({
      deptId: dept.deptId,
      avgTurnaroundMin: dept.avgTurnaroundMin,
      bottleneckScore: dept.bottleneckScore,
      surgeryCount: dept.surgeryCount,
    })),
    bottleneckContributions: report.bottleneckContributions.map((contrib) => ({
      deptId: contrib.deptId,
      contributionScore: contrib.contributionScore,
      avgTurnaroundMin: contrib.avgTurnaroundMin,
      surgeryCount: contrib.surgeryCount,
      rank: contrib.rank,
    })),
    seasonLeaderboard: report.seasonLeaderboard?.map((entry) => ({
      rank: entry.rank,
      deptId: entry.deptId,
      deptName: entry.deptName,
      totalScore: entry.totalScore,
      previousRank: entry.previousRank,
    })),
  };

  return JSON.stringify(exportData, null, 2);
}

// Save export to file
export function saveExportToFile(
  content: string,
  filepath: string
): void {
  // Ensure directory exists
  const dir = path.dirname(filepath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(filepath, content, 'utf-8');
}

// Export simulation run results
export function exportSimulationRun(
  result: BatchRunResult,
  deptResults: DeptResult[],
  outputDir: string,
  format: 'csv' | 'json' | 'both' = 'csv'
): string[] {
  const exportedFiles: string[] = [];
  const filename = generateExportFilename('simulation', result.strategyName, 'csv');

  if (format === 'csv' || format === 'both') {
    // Summary CSV
    const summaryLines: string[] = [];
    summaryLines.push('run_id,strategy,total_turnaround_days,runs_count,avg_turnaround,p50_turnaround,p95_turnaround,duration_ms');
    summaryLines.push([
      result.runId.toString(),
      result.strategyName,
      result.totalTurnaroundDays.toString(),
      result.totalRuns.toString(),
      result.stats.avgTurnaroundMin.toFixed(2),
      result.stats.p50TurnaroundMin.toFixed(2),
      result.stats.p95TurnaroundMin.toFixed(2),
      result.durationMs.toString(),
    ].join(','));

    const summaryPath = path.join(outputDir, `summary_${filename}`);
    saveExportToFile(summaryLines.join('\n'), summaryPath);
    exportedFiles.push(summaryPath);

    // Department results CSV
    const deptPath = path.join(outputDir, `dept_${filename}`);
    saveExportToFile(exportDepartmentResultsCSV(deptResults), deptPath);
    exportedFiles.push(deptPath);
  }

  if (format === 'json' || format === 'both') {
    const jsonPath = path.join(outputDir, `complete_${generateExportFilename('simulation', result.strategyName, 'json')}`);
    const summaryReport: SummaryReport = {
      strategyName: result.strategyName,
      totalSurgeries: result.totalRuns,
      totalTurnaroundDays: result.totalTurnaroundDays,
      stats: result.stats,
      deptResults,
      bottleneckContributions: [],
      durationMs: result.durationMs,
    };
    saveExportToFile(exportCompleteJSON(summaryReport), jsonPath);
    exportedFiles.push(jsonPath);
  }

  return exportedFiles;
}

// Export leaderboard to file
export function exportLeaderboardToFile(
  entries: SeasonLeaderboardEntry[],
  seasonName: string,
  outputDir: string,
  format: 'csv' | 'json' | 'both' = 'csv'
): string[] {
  const exportedFiles: string[] = [];
  const baseFilename = `leaderboard_${seasonName}`;

  if (format === 'csv' || format === 'both') {
    const csvPath = path.join(outputDir, `${baseFilename}.csv`);
    saveExportToFile(exportLeaderboardCSV(entries), csvPath);
    exportedFiles.push(csvPath);
  }

  if (format === 'json' || format === 'both') {
    const jsonPath = path.join(outputDir, `${baseFilename}.json`);
    const jsonData = {
      seasonName,
      exportTimestamp: new Date().toISOString(),
      entries: entries.map((entry) => ({
        rank: entry.rank,
        deptId: entry.deptId,
        deptName: entry.deptName,
        totalScore: entry.totalScore,
        previousRank: entry.previousRank,
      })),
    };
    saveExportToFile(JSON.stringify(jsonData, null, 2), jsonPath);
    exportedFiles.push(jsonPath);
  }

  return exportedFiles;
}