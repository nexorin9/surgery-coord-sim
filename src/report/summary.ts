import chalk from 'chalk';
import { DeptResult } from '../engine/simulation';
import { BottleneckContribution } from '../stats/bottleneck';
import { SeasonLeaderboardEntry } from '../stats/season';

// Summary report data structure
export interface SummaryReport {
  strategyName: string;
  totalSurgeries: number;
  totalTurnaroundDays: number;
  stats: {
    avgTurnaroundMin: number;
    p50TurnaroundMin: number;
    p95TurnaroundMin: number;
  };
  deptResults: DeptResult[];
  bottleneckContributions: BottleneckContribution[];
  seasonLeaderboard?: SeasonLeaderboardEntry[];
  durationMs: number;
}

// Format a number with commas
function formatNumber(n: number): string {
  return n.toLocaleString('zh-CN');
}

// Format duration in ms to human readable
function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}min`;
}

// Generate text summary report
export function generateTextSummary(report: SummaryReport): string {
  const lines: string[] = [];

  // Header
  lines.push(chalk.bold.blue('═'.repeat(60)));
  lines.push(chalk.bold.blue('  手术接台协同瓶颈推演报告'));
  lines.push(chalk.bold.blue('═'.repeat(60)));
  lines.push('');

  // Strategy info
  lines.push(chalk.bold('策略: ') + report.strategyName);
  lines.push(chalk.bold('仿真次数: ') + `${report.totalSurgeries} 台手术`);
  lines.push(chalk.bold('总接台时长: ') + `${report.totalTurnaroundDays} 天`);
  lines.push(chalk.bold('耗时: ') + formatDuration(report.durationMs));
  lines.push('');

  // Overall statistics
  lines.push(chalk.bold.yellow('【整体统计】'));
  lines.push(`  平均接台间隔: ${chalk.cyan(formatNumber(Math.round(report.stats.avgTurnaroundMin * 10) / 10))} 分钟`);
  lines.push(`  P50 接台间隔: ${chalk.cyan(formatNumber(Math.round(report.stats.p50TurnaroundMin * 10) / 10))} 分钟`);
  lines.push(`  P95 接台间隔: ${chalk.cyan(formatNumber(Math.round(report.stats.p95TurnaroundMin * 10) / 10))} 分钟`);
  lines.push('');

  // Department results
  if (report.deptResults.length > 0) {
    lines.push(chalk.bold.yellow('【科室接台表现】'));
    lines.push('─'.repeat(50));
    lines.push(chalk.bold(`  ${'科室'.padEnd(12)} ${'平均接台'.padEnd(10)} ${'手术数'.padEnd(8)} ${'瓶颈分'.padEnd(8)}`));
    lines.push('─'.repeat(50));

    for (const dept of report.deptResults) {
      const deptName = `科室${dept.deptId}`.padEnd(12);
      const avgStr = `${dept.avgTurnaroundMin.toFixed(1)}min`.padEnd(10);
      const countStr = formatNumber(dept.surgeryCount).padEnd(8);
      const scoreStr = dept.bottleneckScore.toFixed(1).padEnd(8);
      lines.push(`  ${deptName} ${chalk.cyan(avgStr)} ${countStr} ${scoreStr}`);
    }
    lines.push('');
  }

  // Bottleneck contributions
  if (report.bottleneckContributions.length > 0) {
    lines.push(chalk.bold.yellow('【瓶颈贡献排名】'));
    lines.push('─'.repeat(50));
    lines.push(chalk.bold(`  ${'排名'.padEnd(6)} ${'科室'.padEnd(12)} ${'贡献分'.padEnd(10)} ${'平均接台'.padEnd(10)}`));
    lines.push('─'.repeat(50));

    for (const contrib of report.bottleneckContributions) {
      const rankStr = `#${contrib.rank}`.padEnd(6);
      const deptName = `科室${contrib.deptId}`.padEnd(12);
      const scoreStr = contrib.contributionScore.toFixed(1).padEnd(10);
      const avgStr = `${contrib.avgTurnaroundMin.toFixed(1)}min`.padEnd(10);

      // Color based on rank
      const rankDisplay = contrib.rank === 1
        ? chalk.red(rankStr)
        : contrib.rank === 2
          ? chalk.yellow(rankStr)
          : chalk.white(rankStr);

      lines.push(`  ${rankDisplay} ${deptName} ${chalk.red(scoreStr)} ${avgStr}`);
    }
    lines.push('');
  }

  // Season leaderboard
  if (report.seasonLeaderboard && report.seasonLeaderboard.length > 0) {
    lines.push(chalk.bold.yellow('【赛季排行榜】'));
    lines.push('─'.repeat(50));
    lines.push(chalk.bold(`  ${'排名'.padEnd(6)} ${'科室'.padEnd(12)} ${'赛季积分'.padEnd(10)} ${'变化'.padEnd(6)}`));
    lines.push('─'.repeat(50));

    for (const entry of report.seasonLeaderboard) {
      const rankStr = `#${entry.rank}`.padEnd(6);
      const deptName = entry.deptName.padEnd(12);
      const scoreStr = entry.totalScore.toFixed(1).padEnd(10);
      const changeStr = entry.previousRank !== undefined
        ? entry.previousRank > entry.rank
          ? chalk.green('↑')
          : entry.previousRank < entry.rank
            ? chalk.red('↓')
            : '-'
        : ' ';

      lines.push(`  ${rankStr} ${deptName} ${chalk.cyan(scoreStr)} ${changeStr}`);
    }
    lines.push('');
  }

  // Footer
  lines.push(chalk.bold.blue('═'.repeat(60)));
  lines.push('');

  return lines.join('\n');
}

// Generate Markdown summary report
export function generateMarkdownSummary(report: SummaryReport): string {
  const lines: string[] = [];

  // Header
  lines.push('# 手术接台协同瓶颈推演报告\n');
  lines.push(`**策略**: ${report.strategyName}  |  **仿真次数**: ${report.totalSurgeries} 台  |  **总接台时长**: ${report.totalTurnaroundDays} 天\n`);

  // Overall statistics
  lines.push('## 整体统计\n');
  lines.push('| 指标 | 值 |');
  lines.push('|------|-----|');
  lines.push(`| 平均接台间隔 | ${report.stats.avgTurnaroundMin.toFixed(1)} 分钟 |`);
  lines.push(`| P50 接台间隔 | ${report.stats.p50TurnaroundMin.toFixed(1)} 分钟 |`);
  lines.push(`| P95 接台间隔 | ${report.stats.p95TurnaroundMin.toFixed(1)} 分钟 |`);
  lines.push('');

  // Department results
  if (report.deptResults.length > 0) {
    lines.push('## 科室接台表现\n');
    lines.push('| 科室 | 平均接台 | 手术数 | 瓶颈分 |');
    lines.push('|------|----------|--------|--------|');

    for (const dept of report.deptResults) {
      lines.push(`| 科室${dept.deptId} | ${dept.avgTurnaroundMin.toFixed(1)} min | ${dept.surgeryCount} | ${dept.bottleneckScore.toFixed(1)} |`);
    }
    lines.push('');
  }

  // Bottleneck contributions
  if (report.bottleneckContributions.length > 0) {
    lines.push('## 瓶颈贡献排名\n');
    lines.push('| 排名 | 科室 | 贡献分 | 平均接台 |');
    lines.push('|------|------|--------|----------|');

    for (const contrib of report.bottleneckContributions) {
      lines.push(`| #${contrib.rank} | 科室${contrib.deptId} | ${contrib.contributionScore.toFixed(1)} | ${contrib.avgTurnaroundMin.toFixed(1)} min |`);
    }
    lines.push('');
  }

  // Season leaderboard
  if (report.seasonLeaderboard && report.seasonLeaderboard.length > 0) {
    lines.push('## 赛季排行榜\n');
    lines.push('| 排名 | 科室 | 赛季积分 |');
    lines.push('|------|------|----------|');

    for (const entry of report.seasonLeaderboard) {
      lines.push(`| #${entry.rank} | ${entry.deptName} | ${entry.totalScore.toFixed(1)} |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// Console output with colors
export function printSummary(report: SummaryReport): void {
  console.log(generateTextSummary(report));
}

// Print summary to string (for testing)
export function summaryToString(report: SummaryReport): string {
  return generateTextSummary(report);
}