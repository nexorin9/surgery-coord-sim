import { getDatabase, saveDatabase } from '../models/db';
import { getAllResponseStats } from '../data/response_stats_loader';
import { getSurgeryRecords } from '../data/surgery_loader';

// Event types
export enum EventType {
  SURGERY_START = 'SURGERY_START',
  DEPT_RESPONSE = 'DEPT_RESPONSE',
  SURGERY_END = 'SURGERY_END',
  TURNAROUND_START = 'TURNAROUND_START',
}

// Event structure
export interface SimulationEvent {
  type: EventType;
  time: number; // minutes from simulation start
  surgeryId: number;
  surgeryRoom: string;
  deptId?: number;
  data?: Record<string, any>;
}

// Priority queue for events (sorted by time)
export class EventQueue {
  private events: SimulationEvent[] = [];

  enqueue(event: SimulationEvent): void {
    // Find insertion position using binary search for O(log n)
    let left = 0;
    let right = this.events.length;
    while (left < right) {
      const mid = Math.floor((left + right) / 2);
      if (this.events[mid].time <= event.time) {
        left = mid + 1;
      } else {
        right = mid;
      }
    }
    this.events.splice(left, 0, event);
  }

  dequeue(): SimulationEvent | undefined {
    return this.events.shift();
  }

  peek(): SimulationEvent | undefined {
    return this.events[0];
  }

  isEmpty(): boolean {
    return this.events.length === 0;
  }

  size(): number {
    return this.events.length;
  }

  clear(): void {
    this.events = [];
  }
}

// Strategy profiles
export enum StrategyProfile {
  OPTIMISTIC = 'optimistic',
  MEDIAN = 'median',
  PESSIMISTIC = 'pessimistic',
  CUSTOM = 'custom',
}

// Strategy parameters
export interface StrategyParams {
  // Multipliers for different strategy profiles
  // Optimistic: faster response times (0.7x)
  // Median: normal response times (1.0x)
  // Pessimistic: slower response times (1.5x)
  responseTimeMultiplier: number;
  checkReturnMultiplier: number;
  varianceAdjustment: number; // Additional variance factor
}

// Built-in strategies
export const BUILT_IN_STRATEGIES: Record<StrategyProfile, StrategyParams> = {
  [StrategyProfile.OPTIMISTIC]: {
    responseTimeMultiplier: 0.7,
    checkReturnMultiplier: 0.8,
    varianceAdjustment: 0.5,
  },
  [StrategyProfile.MEDIAN]: {
    responseTimeMultiplier: 1.0,
    checkReturnMultiplier: 1.0,
    varianceAdjustment: 1.0,
  },
  [StrategyProfile.PESSIMISTIC]: {
    responseTimeMultiplier: 1.5,
    checkReturnMultiplier: 1.3,
    varianceAdjustment: 1.5,
  },
  [StrategyProfile.CUSTOM]: {
    responseTimeMultiplier: 1.0,
    checkReturnMultiplier: 1.0,
    varianceAdjustment: 1.0,
  },
};

// Surgery state during simulation
interface SurgeryState {
  id: number;
  room: string;
  deptId: number;
  scheduledStart: number;
  estimatedDuration: number;
  actualStart?: number;
  actualEnd?: number;
  anesthesiologyResponseMin: number;
  preOpCheckReturnMin: number;
  turnaroundStart?: number;
  turnaroundEnd?: number;
}

// Department response time stats
interface DeptResponseStats {
  deptId: number;
  avgResponseMin: number;
  stdMin: number;
}

// Simulation result for a single surgery
export interface SurgeryResult {
  surgeryId: number;
  room: string;
  deptId: number;
  turnaroundMin: number;
  bottleneckContrib: number;
}

// Full simulation run result
export interface SimulationResult {
  runId: number;
  totalSurgeries: number;
  avgTurnaroundMin: number;
  p50TurnaroundMin: number;
  p95TurnaroundMin: number;
  deptResults: Map<number, DeptResult>;
  strategy: string;
}

export interface DeptResult {
  deptId: number;
  avgTurnaroundMin: number;
  bottleneckScore: number;
  surgeryCount: number;
}

// Simulation engine class
export class SimulationEngine {
  private eventQueue: EventQueue;
  private currentTime: number; // in minutes from epoch
  private surgeries: Map<number, SurgeryState>;
  private results: SurgeryResult[];
  private deptStats: Map<number, DeptResponseStats>;
  private strategy: StrategyParams;

  constructor(strategy: StrategyParams) {
    this.eventQueue = new EventQueue();
    this.currentTime = 0;
    this.surgeries = new Map();
    this.results = [];
    this.deptStats = new Map();
    this.strategy = strategy;
  }

  // Convert date string to minutes from epoch
  private dateToMinutes(dateStr: string): number {
    return new Date(dateStr).getTime() / 60000; // minutes from epoch
  }

  // Sample from normal distribution using Box-Muller transform
  private sampleNormal(mean: number, std: number): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z * std;
  }

  // Get department response time with strategy adjustment
  private getDeptResponseTime(deptId: number, baseMin: number, baseStd: number): number {
    const stats = this.deptStats.get(deptId);
    if (!stats) {
      const sampled = this.sampleNormal(baseMin, baseStd);
      return Math.max(5, sampled * this.strategy.responseTimeMultiplier);
    }

    const sampled = this.sampleNormal(stats.avgResponseMin, stats.stdMin);
    return Math.max(5, sampled * this.strategy.responseTimeMultiplier);
  }

  // Get pre-op check return time with strategy adjustment
  private getCheckReturnTime(baseMin: number, baseStd: number): number {
    const sampled = this.sampleNormal(baseMin, baseStd);
    return Math.max(5, sampled * this.strategy.checkReturnMultiplier);
  }

  // Initialize engine with surgery data
  initialize(surgeryRecords: any[], responseStats: any[]): void {
    this.surgeries.clear();
    this.eventQueue.clear();
    this.results = [];
    this.deptStats.clear();

    // Load department response stats
    for (const stat of responseStats) {
      this.deptStats.set(stat.dept_id, {
        deptId: stat.dept_id,
        avgResponseMin: stat.avg_response_min,
        stdMin: stat.std_min,
      });
    }

    // Convert surgery records to internal state and schedule initial events
    for (const record of surgeryRecords) {
      const scheduledMinutes = this.dateToMinutes(record.scheduled_start);
      const surgeryState: SurgeryState = {
        id: record.id,
        room: record.surgery_room,
        deptId: record.dept_id,
        scheduledStart: scheduledMinutes,
        estimatedDuration: record.estimated_duration,
        anesthesiologyResponseMin: record.anesthesiology_response_min || 30,
        preOpCheckReturnMin: record.pre_op_check_return_min || 20,
      };
      this.surgeries.set(record.id, surgeryState);

      // Schedule SURGERY_START event (time in minutes from start)
      this.eventQueue.enqueue({
        type: EventType.SURGERY_START,
        time: scheduledMinutes,
        surgeryId: record.id,
        surgeryRoom: record.surgery_room,
        deptId: record.dept_id,
      });
    }
  }

  // Run single simulation
  run(): SurgeryResult[] {
    this.currentTime = 0;
    const surgeryResults: SurgeryResult[] = [];

    // Process events until queue is empty
    while (!this.eventQueue.isEmpty()) {
      const event = this.eventQueue.dequeue()!;
      this.currentTime = event.time;

      switch (event.type) {
        case EventType.SURGERY_START:
          this.handleSurgeryStart(event);
          break;
        case EventType.DEPT_RESPONSE:
          this.handleDeptResponse(event);
          break;
        case EventType.SURGERY_END:
          this.handleSurgeryEnd(event);
          break;
        case EventType.TURNAROUND_START:
          this.handleTurnaroundStart(event);
          break;
      }
    }

    // Calculate results for surgeries that completed
    for (const [id, surgery] of this.surgeries) {
      // Complete any surgery with turnaround started but not ended
      if (surgery.turnaroundStart !== undefined && surgery.turnaroundEnd === undefined) {
        surgery.turnaroundEnd = this.currentTime;
      }

      if (surgery.turnaroundStart !== undefined && surgery.turnaroundEnd !== undefined) {
        const turnaround = surgery.turnaroundEnd - surgery.turnaroundStart;
        const bottleneckScore = this.calculateBottleneckScore(surgery);
        surgeryResults.push({
          surgeryId: id,
          room: surgery.room,
          deptId: surgery.deptId,
          turnaroundMin: turnaround,
          bottleneckContrib: bottleneckScore,
        });
      }
    }

    this.results = surgeryResults;
    return surgeryResults;
  }

  // Handle surgery start event
  private handleSurgeryStart(event: SimulationEvent): void {
    const surgery = this.surgeries.get(event.surgeryId);
    if (!surgery) return;

    // If there's a previous surgery in this room with incomplete turnaround, complete it now
    // This happens when the next surgery starts before the previous one's turnaround ends
    const prevSurgery = this.findPreviousSurgeryInRoom(surgery.room, event.time);
    if (prevSurgery && prevSurgery.turnaroundStart !== undefined && prevSurgery.turnaroundEnd === undefined) {
      prevSurgery.turnaroundEnd = event.time;
    }

    surgery.actualStart = event.time;

    // Schedule DEPT_RESPONSE
    const responseTime = this.getDeptResponseTime(
      surgery.deptId,
      surgery.anesthesiologyResponseMin,
      10
    );

    this.eventQueue.enqueue({
      type: EventType.DEPT_RESPONSE,
      time: event.time + responseTime,
      surgeryId: event.surgeryId,
      surgeryRoom: event.surgeryRoom,
      deptId: surgery.deptId,
      data: { responseTime },
    });

    // Schedule SURGERY_END (duration is in minutes, convert to same unit)
    const endTime = event.time + surgery.estimatedDuration;
    this.eventQueue.enqueue({
      type: EventType.SURGERY_END,
      time: endTime,
      surgeryId: event.surgeryId,
      surgeryRoom: event.surgeryRoom,
      deptId: surgery.deptId,
    });
  }

  // Find the previous surgery in the same room that most recently had a turnaround start
  private findPreviousSurgeryInRoom(room: string, atTime: number): SurgeryState | undefined {
    let targetSurgery: SurgeryState | undefined;
    let latestEnd = -1;

    for (const [, surg] of this.surgeries) {
      if (surg.room === room &&
          surg.actualEnd !== undefined &&
          surg.actualEnd <= atTime &&
          (surg.turnaroundEnd === undefined)) {
        // This surgery has ended at or before atTime but hasn't had its turnaround completed
        // Pick the one with the latest end time
        if (surg.actualEnd > latestEnd) {
          latestEnd = surg.actualEnd;
          targetSurgery = surg;
        }
      }
    }
    return targetSurgery;
  }

  // Handle department response event
  private handleDeptResponse(event: SimulationEvent): void {
    // Department has responded
  }

  // Handle surgery end event
  private handleSurgeryEnd(event: SimulationEvent): void {
    const surgery = this.surgeries.get(event.surgeryId);
    if (!surgery) return;

    surgery.actualEnd = event.time;

    // Schedule TURNAROUND_START after cleaning/setup time
    const checkReturnTime = this.getCheckReturnTime(
      surgery.preOpCheckReturnMin,
      5
    );

    this.eventQueue.enqueue({
      type: EventType.TURNAROUND_START,
      time: event.time + checkReturnTime,
      surgeryId: event.surgeryId,
      surgeryRoom: event.surgeryRoom,
      deptId: surgery.deptId,
      data: { checkReturnTime },
    });
  }

  // Handle turnaround start event
  private handleTurnaroundStart(event: SimulationEvent): void {
    const surgery = this.surgeries.get(event.surgeryId);
    if (!surgery) return;

    // If this is a turnaround-end signal (from next surgery starting)
    if (event.data?.isTurnaroundEnd) {
      // Mark this surgery's turnaround as complete at current time
      // This surgery's turnaround was started by a previous TURNAROUND_START event
      if (surgery.turnaroundStart !== undefined && surgery.turnaroundEnd === undefined) {
        surgery.turnaroundEnd = event.time;
      }
    } else {
      // This is a new turnaround start
      surgery.turnaroundStart = event.time;

      // Turnaround ends when the next surgery in this room starts
      // So we need to mark it complete when that happens
      // The completion will be handled by handleSurgeryStart when the next surgery begins
    }
  }

  // Calculate bottleneck contribution for a surgery
  private calculateBottleneckScore(surgery: SurgeryState): number {
    if (surgery.turnaroundStart === undefined || surgery.turnaroundEnd === undefined) {
      return 0;
    }

    const turnaroundMin = surgery.turnaroundEnd - surgery.turnaroundStart;

    // Bottleneck score based on excess turnaround time
    const expectedTurnaround = 30; // baseline 30 minutes
    const excess = Math.max(0, turnaroundMin - expectedTurnaround);
    return Math.min(100, excess * 2);
  }

  // Get results
  getResults(): SurgeryResult[] {
    return this.results;
  }

  // Aggregate results by department
  aggregateByDepartment(): DeptResult[] {
    const deptMap = new Map<number, { total: number; count: number; bottleneck: number }>();

    for (const result of this.results) {
      const existing = deptMap.get(result.deptId) || { total: 0, count: 0, bottleneck: 0 };
      existing.total += result.turnaroundMin;
      existing.count += 1;
      existing.bottleneck += result.bottleneckContrib;
      deptMap.set(result.deptId, existing);
    }

    const deptResults: DeptResult[] = [];
    for (const [deptId, data] of deptMap) {
      deptResults.push({
        deptId,
        avgTurnaroundMin: data.total / data.count,
        bottleneckScore: data.bottleneck / data.count,
        surgeryCount: data.count,
      });
    }

    return deptResults;
  }
}

// Create simulation engine with strategy
export function createSimulationEngine(strategy: StrategyProfile | StrategyParams): SimulationEngine {
  let params: StrategyParams;

  if (typeof strategy === 'string') {
    params = BUILT_IN_STRATEGIES[strategy] || BUILT_IN_STRATEGIES[StrategyProfile.MEDIAN];
  } else {
    params = strategy;
  }

  return new SimulationEngine(params);
}

// Run a single simulation and return results
export function runSingleSimulation(
  surgeryRecords: any[],
  responseStats: any[],
  strategy: StrategyProfile | StrategyParams = StrategyProfile.MEDIAN
): { results: SurgeryResult[]; deptResults: DeptResult[] } {
  const engine = createSimulationEngine(strategy);
  engine.initialize(surgeryRecords, responseStats);
  const results = engine.run();
  const deptResults = engine.aggregateByDepartment();
  return { results, deptResults };
}

// Calculate statistics from multiple runs
export function calculateStats(runResults: SurgeryResult[][]): {
  avgTurnaroundMin: number;
  p50TurnaroundMin: number;
  p95TurnaroundMin: number;
} {
  const allTurnarounds: number[] = [];

  for (const run of runResults) {
    for (const result of run) {
      allTurnarounds.push(result.turnaroundMin);
    }
  }

  if (allTurnarounds.length === 0) {
    return { avgTurnaroundMin: 0, p50TurnaroundMin: 0, p95TurnaroundMin: 0 };
  }

  allTurnarounds.sort((a, b) => a - b);

  const sum = allTurnarounds.reduce((a, b) => a + b, 0);
  const avg = sum / allTurnarounds.length;
  const p50 = allTurnarounds[Math.floor(allTurnarounds.length * 0.5)];
  const p95 = allTurnarounds[Math.floor(allTurnarounds.length * 0.95)];

  return {
    avgTurnaroundMin: avg,
    p50TurnaroundMin: p50,
    p95TurnaroundMin: p95,
  };
}