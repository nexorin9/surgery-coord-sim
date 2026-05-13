#!/usr/bin/env ts-node

/**
 * 赛季重置和初始化脚本
 *
 * 用法:
 *   npm run reset-season                    - 重置当前赛季（保留历史 simulation_runs）
 *   npm run reset-season -- --full         - 完全重置（清空所有数据）
 *   npm run reset-season -- --init         - 初始化示例赛季
 */

import { initDatabase, getDatabase, saveDatabase } from '../src/models/db';
import { getCurrentSeasonName, createSeason, resetSeason, fullReset, getAllSeasons, SeasonInfo } from '../src/stats/season';
import { loadSurgeryData, getSurgeryRecords } from '../src/data/surgery_loader';
import { loadResponseStats, getAllResponseStats } from '../src/data/response_stats_loader';
import * as path from 'path';

const DEFAULT_SURGERY_DATA = path.join(__dirname, '../data/surgery_sample.json');
const DEFAULT_RESPONSE_STATS = path.join(__dirname, '../data/response_stats_sample.json');

// Parse command line arguments
const args = process.argv.slice(2);
const isFullReset = args.includes('--full') || args.includes('-f');
const isInit = args.includes('--init') || args.includes('-i');
const isHelp = args.includes('--help') || args.includes('-h');

async function printHelp(): Promise<void> {
  console.log(`
赛季重置和初始化脚本

用法:
  npm run reset-season                    - 重置当前赛季（保留历史 simulation_runs）
  npm run reset-season -- --full         - 完全重置（清空所有数据）
  npm run reset-season -- --init         - 初始化示例赛季
  npm run reset-season -- --help         - 显示帮助

示例:
  npm run reset-season                    # 重置当前赛季
  npm run reset-season -- --full          # 清空所有数据
  npm run reset-season -- --init         # 创建示例赛季
`);
}

async function showSeasonStatus(): Promise<void> {
  const seasons = getAllSeasons();
  const currentSeason = getCurrentSeasonName();

  console.log('\n========== 赛季状态 ==========\n');

  if (seasons.length === 0) {
    console.log('暂无赛季数据');
  } else {
    console.log(`当前赛季: ${currentSeason || '无'}\n`);
    console.log('所有赛季:');
    for (const season of seasons) {
      const marker = season.name === currentSeason ? ' ← 当前' : '';
      console.log(`  - ${season.name} (${season.totalRuns} 条记录)${marker}`);
    }
  }
  console.log('');
}

async function resetCurrentSeason(): Promise<void> {
  const currentSeason = getCurrentSeasonName();

  if (!currentSeason) {
    console.log('❌ 暂无赛季数据，无需重置');
    return;
  }

  console.log(`正在重置赛季: ${currentSeason}...`);

  try {
    resetSeason(currentSeason);
    console.log('✅ 赛季重置成功（历史 simulation_runs 已保留）');
  } catch (error) {
    console.error('❌ 赛季重置失败:', error);
    process.exit(1);
  }
}

async function fullResetData(): Promise<void> {
  console.log('⚠️  即将执行完全重置（清空所有数据）...');
  console.log('   - season_rankings（赛季积分）');
  console.log('   - turnaround_records（瓶颈记录）');
  console.log('   - simulation_runs（仿真运行记录）');
  console.log('');

  try {
    fullReset();
    console.log('✅ 完全重置成功');
  } catch (error) {
    console.error('❌ 完全重置失败:', error);
    process.exit(1);
  }
}

async function initializeSampleSeason(): Promise<void> {
  console.log('正在初始化示例赛季...');

  try {
    // Load data
    console.log('正在加载数据...');

    let surgeryRecords: any[];
    let responseStats: any[];

    try {
      loadSurgeryData(DEFAULT_SURGERY_DATA);
      surgeryRecords = getSurgeryRecords();
    } catch {
      console.error('❌ 加载手术数据失败');
      process.exit(1);
    }

    try {
      await loadResponseStats(DEFAULT_RESPONSE_STATS);
      responseStats = getAllResponseStats();
    } catch {
      console.error('❌ 加载响应统计数据失败');
      process.exit(1);
    }

    console.log(`已加载 ${surgeryRecords.length} 条手术记录, ${responseStats.length} 条响应统计`);

    // Create sample season
    const seasonName = '赛季一';
    createSeason(seasonName);
    console.log(`✅ 已创建示例赛季: ${seasonName}`);

    // Show status
    await showSeasonStatus();

  } catch (error) {
    console.error('❌ 初始化示例赛季失败:', error);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  console.log('========================================');
  console.log('  手术接台协同 - 赛季管理工具');
  console.log('========================================\n');

  // Initialize database
  await initDatabase();

  // Show help
  if (isHelp) {
    await printHelp();
    return;
  }

  // Show status by default if no other action
  if (!isFullReset && !isInit) {
    await showSeasonStatus();
    console.log('使用 --help 查看更多选项');
    console.log('');
    console.log('快捷操作:');
    console.log('  npm run reset-season -- --full   # 清空所有数据');
    console.log('  npm run reset-season -- --init  # 创建示例赛季');
    return;
  }

  // Full reset
  if (isFullReset) {
    await fullResetData();
    return;
  }

  // Initialize sample season
  if (isInit) {
    await initializeSampleSeason();
    return;
  }
}

// Run main
main().catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});