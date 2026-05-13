import { DeptResult } from '../engine/simulation';
import { StrategyProfile } from '../engine/simulation';

// Department comparison data structure
export interface DeptComparisonData {
  deptId: number;
  deptName: string;
  strategies: {
    [strategyName: string]: {
      avgTurnaroundMin: number;
      bottleneckScore: number;
      surgeryCount: number;
    };
  };
}

// Line chart data structure for web UI
export interface LineChartData {
  labels: string[];
  datasets: {
    label: string;
    data: number[];
    borderColor: string;
  }[];
}

// Generate comparison report for all departments
export function generateDepartmentComparison(
  deptResultsByStrategy: {
    [strategyName: string]: DeptResult[];
  },
  deptNames?: Map<number, string>
): DeptComparisonData[] {
  const deptIds = new Set<number>();

  // Collect all department IDs
  for (const strategy of Object.keys(deptResultsByStrategy)) {
    for (const result of deptResultsByStrategy[strategy]) {
      deptIds.add(result.deptId);
    }
  }

  const comparisons: DeptComparisonData[] = [];

  for (const deptId of deptIds) {
    const comparison: DeptComparisonData = {
      deptId,
      deptName: deptNames?.get(deptId) || `科室${deptId}`,
      strategies: {},
    };

    for (const [strategyName, results] of Object.entries(deptResultsByStrategy)) {
      const deptResult = results.find((r) => r.deptId === deptId);
      if (deptResult) {
        comparison.strategies[strategyName] = {
          avgTurnaroundMin: deptResult.avgTurnaroundMin,
          bottleneckScore: deptResult.bottleneckScore,
          surgeryCount: deptResult.surgeryCount,
        };
      }
    }

    comparisons.push(comparison);
  }

  return comparisons;
}

// Generate line chart data for web UI rendering
export function generateLineChartData(
  deptResultsByStrategy: {
    [strategyName: string]: DeptResult[];
  },
  deptNames?: Map<number, string>
): LineChartData {
  const strategies = Object.keys(deptResultsByStrategy);
  const allDeptIds = new Set<number>();

  for (const strategy of strategies) {
    for (const result of deptResultsByStrategy[strategy]) {
      allDeptIds.add(result.deptId);
    }
  }

  const labels = Array.from(allDeptIds).map(
    (id) => deptNames?.get(id) || `科室${id}`
  );

  const colors = ['#3498db', '#e74c3c', '#2ecc71', '#f39c12'];
  const datasets = strategies.map((strategy, index) => ({
    label: strategy,
    data: Array.from(allDeptIds).map((deptId) => {
      const result = deptResultsByStrategy[strategy].find((r) => r.deptId === deptId);
      return result?.avgTurnaroundMin || 0;
    }),
    borderColor: colors[index % colors.length],
  }));

  return { labels, datasets };
}

// Generate bar chart data for strategy comparison
export function generateBarChartData(
  deptResults: DeptResult[],
  strategyName: string
): { labels: string[]; data: number[]; colors: string[] } {
  const labels = deptResults.map((r) => `科室${r.deptId}`);
  const data = deptResults.map((r) => r.avgTurnaroundMin);

  // Color gradient based on turnaround time
  const maxTurnaround = Math.max(...data);
  const colors = data.map((turnaround) => {
    const ratio = turnaround / maxTurnaround;
    if (ratio < 0.3) return '#2ecc71';
    if (ratio < 0.6) return '#f39c12';
    return '#e74c3c';
  });

  return { labels, data, colors };
}

// Format department comparison for CLI output
export function formatDepartmentComparisonCLI(
  comparisons: DeptComparisonData[],
  strategies: string[]
): string {
  const lines: string[] = [];

  lines.push('【科室策略对比报告】');
  lines.push('─'.repeat(70));

  for (const comparison of comparisons) {
    lines.push(`\n${comparison.deptName} (ID: ${comparison.deptId})`);
    lines.push('─'.repeat(50));

    for (const strategy of strategies) {
      const data = comparison.strategies[strategy];
      if (data) {
        lines.push(
          `  ${strategy.padEnd(12)} | 平均接台: ${data.avgTurnaroundMin.toFixed(1)} min | 瓶颈分: ${data.bottleneckScore.toFixed(1)} | 手术数: ${data.surgeryCount}`
        );
      }
    }
  }

  return lines.join('\n');
}

// Generate summary for a single department across strategies
export function generateSingleDeptSummary(
  deptId: number,
  deptResultsByStrategy: {
    [strategyName: string]: DeptResult[];
  }
): string {
  const lines: string[] = [];
  lines.push(`科室 ${deptId} 各策略表现对比`);
  lines.push('─'.repeat(50));

  const strategies = Object.keys(deptResultsByStrategy);
  const tableRows: string[] = [];

  for (const strategy of strategies) {
    const result = deptResultsByStrategy[strategy].find((r) => r.deptId === deptId);
    if (result) {
      tableRows.push(
        `${strategy.padEnd(12)} | ${result.avgTurnaroundMin.toFixed(1).padStart(8)} min | ${result.bottleneckScore.toFixed(1).padStart(6)} | ${result.surgeryCount.toString().padStart(4)}`
      );
    }
  }

  lines.push('  策略        | 平均接台  | 瓶颈分 | 手术数');
  lines.push('─'.repeat(50));
  lines.push(...tableRows);

  return lines.join('\n');
}

// Get the best strategy for a department (lowest avg turnaround)
export function getBestStrategyForDept(
  deptId: number,
  deptResultsByStrategy: {
    [strategyName: string]: DeptResult[];
  }
): { strategy: string; avgTurnaroundMin: number } | null {
  let bestStrategy: string | null = null;
  let bestTurnaround = Infinity;

  for (const [strategy, results] of Object.entries(deptResultsByStrategy)) {
    const result = results.find((r) => r.deptId === deptId);
    if (result && result.avgTurnaroundMin < bestTurnaround) {
      bestTurnaround = result.avgTurnaroundMin;
      bestStrategy = strategy;
    }
  }

  if (bestStrategy === null) return null;

  return { strategy: bestStrategy, avgTurnaroundMin: bestTurnaround };
}

// Get improvement percentage between two strategies
export function getImprovementPercentage(
  deptId: number,
  baselineStrategy: string,
  targetStrategy: string,
  deptResultsByStrategy: {
    [strategyName: string]: DeptResult[];
  }
): number | null {
  const baseline = deptResultsByStrategy[baselineStrategy]?.find((r) => r.deptId === deptId);
  const target = deptResultsByStrategy[targetStrategy]?.find((r) => r.deptId === deptId);

  if (!baseline || !target || baseline.avgTurnaroundMin === 0) return null;

  const improvement = ((baseline.avgTurnaroundMin - target.avgTurnaroundMin) / baseline.avgTurnaroundMin) * 100;
  return improvement;
}