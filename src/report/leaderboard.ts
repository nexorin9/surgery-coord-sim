import chalk from 'chalk';
import { SeasonLeaderboardEntry } from '../stats/season';
import { SeasonInfo } from '../stats/season';

// ASCII bar chart for leaderboard visualization
export function generateAsciiBarChart(
  entries: SeasonLeaderboardEntry[],
  maxBarWidth: number = 30
): string {
  if (entries.length === 0) return '暂无数据';

  const maxScore = Math.max(...entries.map((e) => e.totalScore));

  const lines: string[] = [];
  for (const entry of entries) {
    const barWidth = Math.round((entry.totalScore / maxScore) * maxBarWidth);
    const bar = '█'.repeat(barWidth);
    const scoreStr = entry.totalScore.toFixed(1).padStart(8);
    const rankStr = `#${entry.rank}`.padStart(4);

    lines.push(
      `${chalk.bold(rankStr)} ${entry.deptName.padEnd(12)} ${chalk.cyan(bar)} ${scoreStr}`
    );
  }

  return lines.join('\n');
}

// Generate leaderboard table
export function generateLeaderboardTable(
  entries: SeasonLeaderboardEntry[],
  seasonName: string
): string {
  if (entries.length === 0) {
    return `【${seasonName}】暂无排名数据\n`;
  }

  const lines: string[] = [];
  const width = 60;

  lines.push(chalk.bold.yellow(`【${seasonName}】赛季排行榜`));
  lines.push('─'.repeat(width));
  lines.push(
    chalk.bold(
      `  ${'排名'.padEnd(6)} ${'科室'.padEnd(12)} ${'赛季积分'.padEnd(12)} ${'变化'.padEnd(6)}`
    )
  );
  lines.push('─'.repeat(width));

  for (const entry of entries) {
    const rankStr = `#${entry.rank}`.padEnd(6);
    const deptName = entry.deptName.padEnd(12);
    const scoreStr = entry.totalScore.toFixed(1).padEnd(12);
    const changeStr =
      entry.previousRank !== undefined
        ? entry.previousRank > entry.rank
          ? chalk.green('↑')
          : entry.previousRank < entry.rank
            ? chalk.red('↓')
            : chalk.gray('-')
        : ' ';

    // Color rank based on position
    const rankDisplay =
      entry.rank === 1
        ? chalk.bold.yellow(rankStr)
        : entry.rank === 2
          ? chalk.bold.white(rankStr)
          : entry.rank === 3
            ? chalk.bold.yellow(rankStr)
            : chalk.white(rankStr);

    lines.push(`  ${rankDisplay} ${deptName} ${chalk.cyan(scoreStr)} ${changeStr}`);
  }

  lines.push('─'.repeat(width));

  return lines.join('\n');
}

// Generate historical season comparison
export function generateSeasonComparison(
  seasons: SeasonInfo[],
  currentLeaderboard: SeasonLeaderboardEntry[]
): string {
  if (seasons.length === 0) return '暂无历史赛季数据';

  const lines: string[] = [];
  lines.push(chalk.bold.yellow('【历史赛季对比】'));
  lines.push('─'.repeat(60));

  for (const season of seasons) {
    const marker = seasons.indexOf(season) === 0 ? chalk.green('◀ 当前') : '    ';
    lines.push(`  ${marker} ${season.name} (${season.totalRuns} 次仿真)`);
  }

  lines.push('─'.repeat(60));

  return lines.join('\n');
}

// Print leaderboard to console
export function printLeaderboard(
  entries: SeasonLeaderboardEntry[],
  seasonName: string
): void {
  console.log(generateLeaderboardTable(entries, seasonName));
}

// Get rank change symbol
export function getRankChangeSymbol(previousRank: number | undefined, currentRank: number): string {
  if (previousRank === undefined) return ' ';
  if (previousRank > currentRank) return '↑';
  if (previousRank < currentRank) return '↓';
  return '-';
}

// Format leaderboard entry for export
export function formatLeaderboardEntryForExport(
  entry: SeasonLeaderboardEntry
): Record<string, any> {
  return {
    rank: entry.rank,
    deptId: entry.deptId,
    deptName: entry.deptName,
    totalScore: entry.totalScore,
    previousRank: entry.previousRank,
    change: entry.previousRank !== undefined
      ? getRankChangeSymbol(entry.previousRank, entry.rank)
      : null,
  };
}