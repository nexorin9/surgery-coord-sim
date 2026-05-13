#!/usr/bin/env node

import { program } from 'commander';
import * as path from 'path';
import { loadSurgeryData, getSurgeryRecords } from '../data/surgery_loader';
import { loadResponseStats, getAllResponseStats } from '../data/response_stats_loader';
import { parseStrategy, getStrategyDescription } from '../engine/strategy';
import { runBatchSimulationSync } from '../engine/batch_runner';
import { calculateBottleneckContributions } from '../stats/bottleneck';
import { addSeasonPoints, updateSeasonRanks, getCurrentSeasonName, createSeason, getSeasonLeaderboard } from '../stats/season';
import { generateTextSummary, SummaryReport } from '../report/summary';
import { generateLeaderboardTable, generateAsciiBarChart } from '../report/leaderboard';
import { formatDepartmentComparisonCLI, generateDepartmentComparison } from '../report/department_comparison';
import { exportLeaderboardToFile, saveExportToFile } from '../report/exporter';
import { initDatabase, getDatabase } from '../models/db';

// Version
const VERSION = '1.0.0';

// Default data paths
const DEFAULT_SURGERY_DATA = path.join(__dirname, '../../data/surgery_sample.json');
const DEFAULT_RESPONSE_STATS = path.join(__dirname, '../../data/response_stats_sample.json');

// Global data storage
let surgeryDataPath = DEFAULT_SURGERY_DATA;
let responseStatsPath = DEFAULT_RESPONSE_STATS;

// Database initialization promise (for async initialization tracking)
let dbInitPromise: Promise<void> | null = null;

async function ensureDbInitialized(): Promise<void> {
  if (dbInitPromise) {
    await dbInitPromise;
    return;
  }
  dbInitPromise = initDatabase() as unknown as Promise<void>;
  await dbInitPromise;
}

program
  .name('surgery-coord-sim')
  .description('手术接台协同瓶颈推演赛季排行榜 - 离散事件仿真引擎')
  .version(VERSION);

// Load data command
program
  .command('load')
  .description('加载手术数据和响应统计数据')
  .option('-s, --surgery <path>', '手术数据文件路径', DEFAULT_SURGERY_DATA)
  .option('-r, --response <path>', '响应统计数据文件路径', DEFAULT_RESPONSE_STATS)
  .action(async (options) => {
    console.log('正在加载数据...');

    try {
      await ensureDbInitialized();
      surgeryDataPath = options.surgery;
      responseStatsPath = options.response;

      const surgeryResult = loadSurgeryData(surgeryDataPath);
      const responseResult = await loadResponseStats(responseStatsPath);

      console.log(`✓ 成功加载 ${surgeryResult.importedRecords} 条手术记录`);
      console.log(`✓ 成功加载 ${responseResult.importedRecords} 条响应统计记录`);

      if (surgeryResult.errors.length > 0) {
        console.log('手术记录加载警告:', surgeryResult.errors.slice(0, 3));
      }
      if (responseResult.errors.length > 0) {
        console.log('响应统计加载警告:', responseResult.errors.slice(0, 3));
      }
    } catch (error) {
      console.error('加载数据失败:', error);
      process.exit(1);
    }
  });

// Simulate command
program
  .command('simulate')
  .description('运行仿真模拟')
  .option('-r, --runs <number>', '仿真次数', '100')
  .option('-s, --strategy <name>', '策略类型: optimistic | median | pessimistic', 'median')
  .option('-c, --custom <path>', '自定义策略 JSON 文件路径')
  .option('-o, --output <path>', '结果输出目录', './output')
  .option('-v, --verbose', '显示详细输出')
  .action(async (options) => {
    console.log('\n========================================');
    console.log('  手术接台协同瓶颈推演赛季排行榜');
    console.log('========================================\n');

    try {
      await ensureDbInitialized();
      // Load data
      console.log('正在加载数据...');
      let surgeryRecords: any[];
      let responseStats: any[];

      try {
        surgeryRecords = getSurgeryRecords();
        responseStats = getAllResponseStats();
      } catch {
        // Try loading from files
        const surgeryResult = loadSurgeryData(surgeryDataPath);
        const respResult = await loadResponseStats(responseStatsPath);
        console.log(`已从文件加载 ${surgeryResult.importedRecords} 条手术记录, ${respResult.importedRecords} 条响应统计`);
        surgeryRecords = getSurgeryRecords();
        responseStats = getAllResponseStats();
      }

      if (surgeryRecords.length === 0) {
        console.error('错误: 未找到手术记录。请先运行 "load" 命令加载数据。');
        process.exit(1);
      }

      console.log(`已加载 ${surgeryRecords.length} 条手术记录, ${responseStats.length} 条响应统计`);

      // Parse strategy
      let strategy;
      let strategyName = options.strategy;
      try {
        if (options.custom) {
          const fs = await import('fs');
          const content = fs.readFileSync(options.custom, 'utf-8');
          const customConfig = JSON.parse(content);
          strategy = parseStrategy(JSON.stringify(customConfig));
          strategyName = 'custom';
        } else {
          strategy = parseStrategy(options.strategy);
        }
      } catch (e) {
        console.error('策略解析失败:', e);
        process.exit(1);
      }
      console.log(`策略: ${getStrategyDescription(strategyName)}`);

      // Run simulation
      const runs = parseInt(options.runs, 10);
      console.log(`仿真次数: ${runs}\n`);

      const batchResult = runBatchSimulationSync(
        {
          runs,
          strategy,
          strategyName,
          verbose: options.verbose,
        },
        surgeryRecords,
        responseStats
      );

      console.log(`仿真完成! 耗时: ${(batchResult.durationMs / 1000).toFixed(2)}s`);
      console.log(`  - 平均接台: ${batchResult.stats.avgTurnaroundMin.toFixed(1)} 分钟`);
      console.log(`  - P50 接台: ${batchResult.stats.p50TurnaroundMin.toFixed(1)} 分钟`);
      console.log(`  - P95 接台: ${batchResult.stats.p95TurnaroundMin.toFixed(1)} 分钟`);

      // Calculate bottleneck contributions
      const bottleneckContributions = calculateBottleneckContributions(
        batchResult.deptResults,
        batchResult.stats.avgTurnaroundMin > 0
          ? surgeryRecords.map((r: any) => ({
              deptId: r.dept_id,
              turnaroundMin: batchResult.stats.avgTurnaroundMin,
              bottleneckContrib: 0,
            }))
          : []
      );

      // Ensure we have a current season
      let seasonName = getCurrentSeasonName();
      if (!seasonName || seasonName.startsWith('赛季_')) {
        seasonName = '赛季一';
        createSeason(seasonName);
        console.log(`\n已创建新赛季: ${seasonName}`);
      }

      // Add points to season (add points based on bottleneck results)
      addSeasonPoints(seasonName, batchResult.runId);

      // Update rankings
      updateSeasonRanks(seasonName);

      // Get leaderboard
      const leaderboard = getSeasonLeaderboard(seasonName);

      // Generate report
      const report: SummaryReport = {
        strategyName: batchResult.strategyName,
        totalSurgeries: batchResult.totalRuns,
        totalTurnaroundDays: batchResult.totalTurnaroundDays,
        stats: batchResult.stats,
        deptResults: batchResult.deptResults,
        bottleneckContributions,
        seasonLeaderboard: leaderboard,
        durationMs: batchResult.durationMs,
      };

      // Print summary
      console.log('\n' + generateTextSummary(report));

      // Print leaderboard
      console.log('\n' + generateLeaderboardTable(leaderboard, seasonName));
      console.log('\n' + generateAsciiBarChart(leaderboard));

      // Save output if requested
      if (options.output) {
        try {
          const files = exportLeaderboardToFile(leaderboard, seasonName, options.output, 'both');
          console.log(`\n✓ 排行榜已导出到: ${files.join(', ')}`);
        } catch (e) {
          console.warn('导出失败:', e);
        }
      }

    } catch (error) {
      console.error('仿真失败:', error);
      process.exit(1);
    }
  });

// Leaderboard command
program
  .command('leaderboard')
  .description('显示当前赛季排行榜')
  .option('-s, --season <name>', '赛季名称')
  .action(async (options) => {
    await ensureDbInitialized();
    const seasonName = options.season || getCurrentSeasonName();

    if (!seasonName) {
      console.log('暂无赛季数据，请先运行 simulate 命令');
      return;
    }

    const leaderboard = getSeasonLeaderboard(seasonName);

    console.log('\n' + generateLeaderboardTable(leaderboard, seasonName));
    console.log('\n' + generateAsciiBarChart(leaderboard));
  });

// Compare command
program
  .command('compare')
  .description('对比不同策略下的科室表现')
  .option('-o, --output <path>', '输出文件路径')
  .action(async (options) => {
    await ensureDbInitialized();
    // Get data
    let surgeryRecords: any[];
    let responseStats: any[];

    try {
      surgeryRecords = getSurgeryRecords();
      responseStats = getAllResponseStats();
    } catch {
      console.error('请先加载数据: npm run cli load');
      return;
    }

    const strategies = ['optimistic', 'median', 'pessimistic'];
    const deptResultsByStrategy: { [key: string]: any[] } = {};

    console.log('正在对比策略...\n');

    for (const strategyName of strategies) {
      const strategy = parseStrategy(strategyName);
      const result = runBatchSimulationSync(
        { runs: 10, strategy, strategyName },
        surgeryRecords,
        responseStats
      );
      deptResultsByStrategy[strategyName] = result.deptResults;
      console.log(`  ${strategyName}: 完成`);
    }

    const comparison = generateDepartmentComparison(deptResultsByStrategy);
    const cliOutput = formatDepartmentComparisonCLI(comparison, strategies);

    console.log('\n' + cliOutput);

    if (options.output) {
      saveExportToFile(cliOutput, options.output);
      console.log(`\n✓ 已保存到: ${options.output}`);
    }
  });

// Reset command
program
  .command('reset')
  .description('重置赛季数据')
  .option('-f, --full', '完全重置（清空所有数据）')
  .action(async (options) => {
    await ensureDbInitialized();
    const db = getDatabase();

    if (options.full) {
      db.run('DELETE FROM season_rankings');
      db.run('DELETE FROM simulation_runs');
      db.run('DELETE FROM turnaround_records');
      console.log('✓ 已清空所有数据');
    } else {
      const seasonName = getCurrentSeasonName();
      if (seasonName) {
        db.run('DELETE FROM season_rankings WHERE season_name = ?', [seasonName]);
        console.log(`✓ 已清空赛季: ${seasonName}`);
      }
    }
  });

// Run with default command if no subcommand
program.action(() => {
  program.help();
});

// Parse args
program.parse(process.argv);