#!/usr/bin/env ts-node

/**
 * 示例数据集生成器
 *
 * 基于真实住院手术室分布，生成 30 天仿真用 sample 数据：
 * - 5 个手术间
 * - 6 个相关科室
 * - 每天 20-30 台手术
 *
 * 输出:
 *   - data/surgery_sample.json (手术排班数据)
 *   - data/response_stats_sample.json (科室响应时间统计)
 */

import * as fs from 'fs';
import * as path from 'path';

// Configuration
const NUM_SURGERY_ROOMS = 5;
const NUM_DEPARTMENTS = 6;
const DAYS_OF_DATA = 30;
const AVG_SURGERIES_PER_DAY = 25;
const POISSON_LAMBDA = AVG_SURGERIES_PER_DAY;

// Surgery rooms
const SURGERY_ROOMS = ['OR1', 'OR2', 'OR3', 'OR4', 'OR5'];

// Departments with realistic Chinese hospital names
const DEPARTMENTS = [
  { id: 'dept_ortho', name: '骨科', avgResponse: 25, stdResponse: 8 },
  { id: 'dept_general', name: '普外科', avgResponse: 20, stdResponse: 6 },
  { id: 'dept_neuro', name: '神经外科', avgResponse: 35, stdResponse: 10 },
  { id: 'dept_cardio', name: '心外科', avgResponse: 30, stdResponse: 12 },
  { id: 'dept_urology', name: '泌尿外科', avgResponse: 22, stdResponse: 7 },
  { id: 'dept_gyne', name: '妇科', avgResponse: 18, stdResponse: 5 },
];

// Surgeon names (realistic Chinese names)
const SURGEONS = [
  '张建国', '李明华', '王志强', '刘德伟', '陈晓东', '赵文博',
  '孙建平', '周国华', '吴晓峰', '郑海涛', '王秀英', '李丽娟',
  '刘建军', '陈淑芬', '张伟东', '王桂英', '李永强', '张红梅',
];

// Patient ID prefix
let patientCounter = 1;

// Simple Poisson random number generator (using inverse transform)
function poissonRandom(lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;

  do {
    k++;
    p *= Math.random();
  } while (p > L);

  return k - 1;
}

// Box-Muller transform for normal distribution
function normalRandom(mean: number, stdDev: number): number {
  const u1 = Math.random();
  const u2 = Math.random();
  const z0 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z0 * stdDev;
}

// Generate a patient ID
function generatePatientId(): string {
  const id = `P${String(patientCounter++).padStart(5, '0')}`;
  return id;
}

// Generate surgery records for a day
function generateDailySurgeries(
  dateStr: string,
  dayIndex: number
): any[] {
  const surgeries = [];

  // Number of surgeries today (Poisson distributed)
  const numSurgeries = poissonRandom(POISSON_LAMBDA);
  const clampedSurgeries = Math.max(5, Math.min(40, numSurgeries)); // Clamp between 5-40

  for (let i = 0; i < clampedSurgeries; i++) {
    // Assign to random surgery room
    const room = SURGERY_ROOMS[i % NUM_SURGERY_ROOMS];

    // Assign random department
    const dept = DEPARTMENTS[Math.floor(Math.random() * DEPARTMENTS.length)];

    // Assign random surgeon from that department
    const surgeon = SURGEONS[Math.floor(Math.random() * SURGEONS.length)];

    // Generate base times based on department characteristics
    const anesthesiaResponseMin = Math.max(
      5,
      Math.round(normalRandom(dept.avgResponse, dept.stdResponse))
    );

    const preOpCheckReturnMin = Math.max(
      15,
      Math.round(normalRandom(45, 15))
    );

    // Surgery duration based on department type (minutes)
    let baseDuration: number;
    switch (dept.id) {
      case 'dept_ortho':
        baseDuration = 120 + Math.floor(Math.random() * 60); // 120-180 min
        break;
      case 'dept_general':
        baseDuration = 60 + Math.floor(Math.random() * 40); // 60-100 min
        break;
      case 'dept_neuro':
        baseDuration = 180 + Math.floor(Math.random() * 90); // 180-270 min
        break;
      case 'dept_cardio':
        baseDuration = 150 + Math.floor(Math.random() * 90); // 150-240 min
        break;
      case 'dept_urology':
        baseDuration = 60 + Math.floor(Math.random() * 60); // 60-120 min
        break;
      case 'dept_gyne':
        baseDuration = 45 + Math.floor(Math.random() * 30); // 45-75 min
        break;
      default:
        baseDuration = 60 + Math.floor(Math.random() * 60);
    }

    // Calculate scheduled start time (8:00 AM start, staggered)
    const hourOffset = Math.floor(i / NUM_SURGERY_ROOMS) * 1.5; // 1.5 hour stagger between waves
    const minuteOffset = (i % NUM_SURGERY_ROOMS) * 0.2 * 60; // Slight offset per room

    // Simple time representation: minutes from midnight
    // Surgery day starts at 8:00 AM = 480 minutes
    const scheduledStartMin = 480 + Math.round(hourOffset * 60 + minuteOffset);

    const surgeryRecord = {
      surgeryRoom: room,
      patientId: generatePatientId(),
      department: dept.name,
      deptId: dept.id,
      surgeon,
      anesthesiaResponseMin: Math.round(anesthesiaResponseMin),
      preOpCheckReturnMin: Math.round(preOpCheckReturnMin),
      estimatedDurationMin: baseDuration,
      date: dateStr,
      dayIndex,
    };

    surgeries.push(surgeryRecord);
  }

  return surgeries;
}

// Generate response stats for all departments
function generateResponseStats(): any[] {
  return DEPARTMENTS.map((dept) => ({
    deptId: dept.id,
    deptName: dept.name,
    avgResponseMin: dept.avgResponse,
    stdMin: dept.stdResponse,
    // Additional metadata for simulation
    description: `${dept.name}科室常规响应时间统计`,
    sampleSize: 100 + Math.floor(Math.random() * 50),
    lastUpdated: new Date().toISOString().slice(0, 10),
  }));
}

// Main generation
function generateSampleData(): void {
  console.log('========================================');
  console.log('  示例数据集生成器');
  console.log('========================================\n');

  console.log(`配置:`);
  console.log(`  - 手术间数量: ${NUM_SURGERY_ROOMS}`);
  console.log(`  - 科室数量: ${NUM_DEPARTMENTS}`);
  console.log(`  - 生成天数: ${DAYS_OF_DATA}`);
  console.log(`  - 日均手术数 (Poisson λ): ${POISSON_LAMBDA}`);
  console.log('');

  // Generate all surgery records
  const allSurgeries: any[] = [];
  const startDate = new Date('2024-01-15');

  for (let day = 0; day < DAYS_OF_DATA; day++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + day);
    const dateStr = date.toISOString().slice(0, 10);

    const dailySurgeries = generateDailySurgeries(dateStr, day);
    allSurgeries.push(...dailySurgeries);
  }

  // Generate response stats
  const responseStats = generateResponseStats();

  // Output paths
  const outputDir = path.join(__dirname, '..', 'data');
  const surgeryOutputPath = path.join(outputDir, 'surgery_sample.json');
  const responseOutputPath = path.join(outputDir, 'response_stats_sample.json');

  // Ensure output directory exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Write surgery data
  fs.writeFileSync(surgeryOutputPath, JSON.stringify(allSurgeries, null, 2), 'utf-8');
  console.log(`✅ 已生成手术数据: ${surgeryOutputPath}`);
  console.log(`   - 记录数: ${allSurgeries.length}`);
  console.log(`   - 覆盖天数: ${DAYS_OF_DATA}`);
  console.log(`   - 日均: ${(allSurgeries.length / DAYS_OF_DATA).toFixed(1)} 台`);

  // Write response stats
  fs.writeFileSync(responseOutputPath, JSON.stringify(responseStats, null, 2), 'utf-8');
  console.log(`\n✅ 已生成响应统计数据: ${responseOutputPath}`);
  console.log(`   - 科室数: ${responseStats.length}`);

  // Summary by department
  console.log('\n========== 各科室手术数 ==========');
  const deptCounts: { [key: string]: number } = {};
  for (const surgery of allSurgeries) {
    deptCounts[surgery.department] = (deptCounts[surgery.department] || 0) + 1;
  }
  for (const [name, count] of Object.entries(deptCounts)) {
    console.log(`  ${name}: ${count} 台`);
  }

  console.log('\n========== 各科室响应时间 ==========');
  for (const stat of responseStats) {
    console.log(
      `  ${stat.deptName}: ${stat.avgResponseMin} ± ${stat.stdMin} 分钟`
    );
  }

  console.log('\n========== 生成完成 ==========');
  console.log('\n下一步:');
  console.log('  npm run cli -- load --surgery data/surgery_sample.json --response data/response_stats_sample.json');
  console.log('  npm run cli -- simulate --runs 100 --strategy median');
}

// Run
generateSampleData();