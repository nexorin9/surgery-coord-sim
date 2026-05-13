import { SummaryReport } from './summary';
import { DeptResult } from '../engine/simulation';
import { BottleneckContribution } from '../stats/bottleneck';
import { SeasonLeaderboardEntry } from '../stats/season';

// Mock data for testing
const mockDeptResults: DeptResult[] = [
  { deptId: 1, avgTurnaroundMin: 45.5, bottleneckScore: 75.3, surgeryCount: 50 },
  { deptId: 2, avgTurnaroundMin: 38.2, bottleneckScore: 62.1, surgeryCount: 45 },
  { deptId: 3, avgTurnaroundMin: 52.8, bottleneckScore: 88.5, surgeryCount: 35 },
];

const mockBottleneckContributions: BottleneckContribution[] = [
  { deptId: 3, contributionScore: 88.5, avgTurnaroundMin: 52.8, surgeryCount: 35, rank: 1 },
  { deptId: 1, contributionScore: 75.3, avgTurnaroundMin: 45.5, surgeryCount: 50, rank: 2 },
  { deptId: 2, contributionScore: 62.1, avgTurnaroundMin: 38.2, surgeryCount: 45, rank: 3 },
];

const mockSeasonLeaderboard: SeasonLeaderboardEntry[] = [
  { deptId: 3, deptName: '骨科', totalScore: 250, rank: 1 },
  { deptId: 1, deptName: '普外科', totalScore: 220, rank: 2 },
  { deptId: 2, deptName: '神经外科', totalScore: 180, rank: 3 },
];

const mockReport: SummaryReport = {
  strategyName: 'median',
  totalSurgeries: 100,
  totalTurnaroundDays: 15,
  stats: {
    avgTurnaroundMin: 45.2,
    p50TurnaroundMin: 42.0,
    p95TurnaroundMin: 68.5,
  },
  deptResults: mockDeptResults,
  bottleneckContributions: mockBottleneckContributions,
  seasonLeaderboard: mockSeasonLeaderboard,
  durationMs: 1234,
};

describe('Summary Report Generation', () => {
  describe('generateTextSummary', () => {
    it('should generate text summary without errors', () => {
      const { generateTextSummary } = require('./summary');
      const output = generateTextSummary(mockReport);
      expect(typeof output).toBe('string');
      expect(output.length).toBeGreaterThan(0);
    });

    it('should contain strategy name', () => {
      const { generateTextSummary } = require('./summary');
      const output = generateTextSummary(mockReport);
      expect(output).toContain('median');
    });

    it('should contain statistics', () => {
      const { generateTextSummary } = require('./summary');
      const output = generateTextSummary(mockReport);
      expect(output).toContain('平均接台间隔');
      expect(output).toContain('P50');
      expect(output).toContain('P95');
    });

    it('should contain department results', () => {
      const { generateTextSummary } = require('./summary');
      const output = generateTextSummary(mockReport);
      expect(output).toContain('科室');
    });

    it('should contain bottleneck rankings', () => {
      const { generateTextSummary } = require('./summary');
      const output = generateTextSummary(mockReport);
      expect(output).toContain('瓶颈');
      expect(output).toContain('#1');
    });

    it('should contain season leaderboard', () => {
      const { generateTextSummary } = require('./summary');
      const output = generateTextSummary(mockReport);
      expect(output).toContain('赛季排行榜');
      expect(output).toContain('骨科');
    });
  });

  describe('generateMarkdownSummary', () => {
    it('should generate markdown summary without errors', () => {
      const { generateMarkdownSummary } = require('./summary');
      const output = generateMarkdownSummary(mockReport);
      expect(typeof output).toBe('string');
      expect(output.length).toBeGreaterThan(0);
    });

    it('should contain markdown headers', () => {
      const { generateMarkdownSummary } = require('./summary');
      const output = generateMarkdownSummary(mockReport);
      expect(output).toContain('# 手术接台协同瓶颈推演报告');
      expect(output).toContain('## 整体统计');
      expect(output).toContain('## 科室接台表现');
    });

    it('should contain table format', () => {
      const { generateMarkdownSummary } = require('./summary');
      const output = generateMarkdownSummary(mockReport);
      expect(output).toContain('|');
    });
  });

  describe('summaryToString', () => {
    it('should return string representation', () => {
      const { summaryToString } = require('./summary');
      const output = summaryToString(mockReport);
      expect(typeof output).toBe('string');
    });
  });
});

describe('Leaderboard Report', () => {
  const mockEntries: SeasonLeaderboardEntry[] = [
    { deptId: 1, deptName: '骨科', totalScore: 100, rank: 1 },
    { deptId: 2, deptName: '普外科', totalScore: 99, rank: 2 },
    { deptId: 3, deptName: '神经外科', totalScore: 98, rank: 3 },
  ];

  describe('generateLeaderboardTable', () => {
    it('should generate table without errors', () => {
      const { generateLeaderboardTable } = require('./leaderboard');
      const output = generateLeaderboardTable(mockEntries, '测试赛季');
      expect(typeof output).toBe('string');
      expect(output.length).toBeGreaterThan(0);
    });

    it('should contain season name', () => {
      const { generateLeaderboardTable } = require('./leaderboard');
      const output = generateLeaderboardTable(mockEntries, '测试赛季');
      expect(output).toContain('测试赛季');
    });

    it('should contain department names', () => {
      const { generateLeaderboardTable } = require('./leaderboard');
      const output = generateLeaderboardTable(mockEntries, '测试赛季');
      expect(output).toContain('骨科');
      expect(output).toContain('普外科');
    });
  });

  describe('generateAsciiBarChart', () => {
    it('should generate ASCII bar chart', () => {
      const { generateAsciiBarChart } = require('./leaderboard');
      const output = generateAsciiBarChart(mockEntries, 20);
      expect(typeof output).toBe('string');
      expect(output.length).toBeGreaterThan(0);
    });
  });

  describe('printLeaderboard', () => {
    it('should not throw when printing', () => {
      const { printLeaderboard } = require('./leaderboard');
      expect(() => printLeaderboard(mockEntries, '测试赛季')).not.toThrow();
    });
  });

  describe('getRankChangeSymbol', () => {
    it('should return up arrow when ranking improved', () => {
      const { getRankChangeSymbol } = require('./leaderboard');
      expect(getRankChangeSymbol(3, 1)).toBe('↑');
    });

    it('should return down arrow when ranking dropped', () => {
      const { getRankChangeSymbol } = require('./leaderboard');
      expect(getRankChangeSymbol(1, 3)).toBe('↓');
    });

    it('should return dash when ranking unchanged', () => {
      const { getRankChangeSymbol } = require('./leaderboard');
      expect(getRankChangeSymbol(2, 2)).toBe('-');
    });

    it('should return space when no previous rank', () => {
      const { getRankChangeSymbol } = require('./leaderboard');
      expect(getRankChangeSymbol(undefined, 2)).toBe(' ');
    });
  });
});

describe('Department Comparison Report', () => {
  const mockDeptResults: { [key: string]: DeptResult[] } = {
    optimistic: [
      { deptId: 1, avgTurnaroundMin: 30.5, bottleneckScore: 50.2, surgeryCount: 50 },
      { deptId: 2, avgTurnaroundMin: 35.8, bottleneckScore: 55.1, surgeryCount: 45 },
    ],
    pessimistic: [
      { deptId: 1, avgTurnaroundMin: 50.5, bottleneckScore: 80.2, surgeryCount: 50 },
      { deptId: 2, avgTurnaroundMin: 55.8, bottleneckScore: 85.1, surgeryCount: 45 },
    ],
  };

  describe('generateDepartmentComparison', () => {
    it('should generate comparison data', () => {
      const { generateDepartmentComparison } = require('./department_comparison');
      const output = generateDepartmentComparison(mockDeptResults);
      expect(Array.isArray(output)).toBe(true);
      expect(output.length).toBe(2);
    });

    it('should contain all departments', () => {
      const { generateDepartmentComparison } = require('./department_comparison');
      const output = generateDepartmentComparison(mockDeptResults);
      expect(output.find((d: any) => d.deptId === 1)).toBeDefined();
      expect(output.find((d: any) => d.deptId === 2)).toBeDefined();
    });

    it('should contain strategies', () => {
      const { generateDepartmentComparison } = require('./department_comparison');
      const output = generateDepartmentComparison(mockDeptResults);
      expect(output[0].strategies.optimistic).toBeDefined();
      expect(output[0].strategies.pessimistic).toBeDefined();
    });
  });

  describe('generateLineChartData', () => {
    it('should generate line chart data structure', () => {
      const { generateLineChartData } = require('./department_comparison');
      const output = generateLineChartData(mockDeptResults);
      expect(output.labels).toBeDefined();
      expect(output.datasets).toBeDefined();
      expect(Array.isArray(output.datasets)).toBe(true);
    });
  });

  describe('generateBarChartData', () => {
    it('should generate bar chart data', () => {
      const { generateBarChartData } = require('./department_comparison');
      const output = generateBarChartData(mockDeptResults.optimistic, 'optimistic');
      expect(output.labels).toBeDefined();
      expect(output.data).toBeDefined();
      expect(output.colors).toBeDefined();
    });
  });

  describe('getBestStrategyForDept', () => {
    it('should return best strategy for department', () => {
      const { getBestStrategyForDept } = require('./department_comparison');
      const result = getBestStrategyForDept(1, mockDeptResults);
      expect(result).toBeDefined();
      expect(result?.strategy).toBe('optimistic');
    });

    it('should return null for non-existent department', () => {
      const { getBestStrategyForDept } = require('./department_comparison');
      const result = getBestStrategyForDept(999, mockDeptResults);
      expect(result).toBeNull();
    });
  });

  describe('getImprovementPercentage', () => {
    it('should calculate improvement between strategies', () => {
      const { getImprovementPercentage } = require('./department_comparison');
      const result = getImprovementPercentage(1, 'pessimistic', 'optimistic', mockDeptResults);
      expect(result).toBeDefined();
      expect(typeof result).toBe('number');
      expect(result).toBeGreaterThan(0);
    });

    it('should return null for non-existent department', () => {
      const { getImprovementPercentage } = require('./department_comparison');
      const result = getImprovementPercentage(999, 'pessimistic', 'optimistic', mockDeptResults);
      expect(result).toBeNull();
    });
  });
});