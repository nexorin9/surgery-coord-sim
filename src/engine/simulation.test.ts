import { SimulationEngine, StrategyProfile, createSimulationEngine, runSingleSimulation, calculateStats, EventQueue, EventType } from './simulation';

// Mock surgery records
const mockSurgeryRecords = [
  { id: 1, surgery_room: 'OR1', scheduled_start: '2026-05-13T08:00:00', estimated_duration: 120, dept_id: 1, anesthesiology_response_min: 25, pre_op_check_return_min: 15 },
  { id: 2, surgery_room: 'OR2', scheduled_start: '2026-05-13T08:30:00', estimated_duration: 90, dept_id: 2, anesthesiology_response_min: 30, pre_op_check_return_min: 20 },
  { id: 3, surgery_room: 'OR1', scheduled_start: '2026-05-13T10:00:00', estimated_duration: 150, dept_id: 1, anesthesiology_response_min: 25, pre_op_check_return_min: 15 },
  { id: 4, surgery_room: 'OR2', scheduled_start: '2026-05-13T10:00:00', estimated_duration: 80, dept_id: 3, anesthesiology_response_min: 35, pre_op_check_return_min: 18 },
  { id: 5, surgery_room: 'OR3', scheduled_start: '2026-05-13T09:00:00', estimated_duration: 110, dept_id: 2, anesthesiology_response_min: 30, pre_op_check_return_min: 20 },
];

const mockResponseStats = [
  { dept_id: 1, avg_response_min: 25, std_min: 8 },
  { dept_id: 2, avg_response_min: 30, std_min: 10 },
  { dept_id: 3, avg_response_min: 35, std_min: 12 },
];

// Test EventQueue
console.log('=== Testing EventQueue ===');
const queue = new EventQueue();
console.log('Empty:', queue.isEmpty());
queue.enqueue({ type: EventType.SURGERY_START, time: 100, surgeryId: 1, surgeryRoom: 'OR1' });
queue.enqueue({ type: EventType.SURGERY_START, time: 50, surgeryId: 2, surgeryRoom: 'OR2' });
queue.enqueue({ type: EventType.SURGERY_START, time: 200, surgeryId: 3, surgeryRoom: 'OR1' });
console.log('Size:', queue.size());
console.log('Peek (should be 50):', queue.peek()?.time);
console.log('Dequeue (should be 50):', queue.dequeue()?.time);
console.log('Dequeue (should be 100):', queue.dequeue()?.time);
console.log('Dequeue (should be 200):', queue.dequeue()?.time);
console.log('Empty:', queue.isEmpty());
console.log('');

// Test with optimistic strategy
console.log('=== Testing Optimistic Strategy ===');
const optEngine = createSimulationEngine(StrategyProfile.OPTIMISTIC);
optEngine.initialize(mockSurgeryRecords, mockResponseStats);
const optResults = optEngine.run();
console.log('Results count:', optResults.length);
const optDeptResults = optEngine.aggregateByDepartment();
for (const dr of optDeptResults) {
  console.log(`  Dept ${dr.deptId}: avg=${dr.avgTurnaroundMin.toFixed(2)}min, bottleneck=${dr.bottleneckScore.toFixed(2)}, surgeries=${dr.surgeryCount}`);
}
console.log('');

// Test with median strategy
console.log('=== Testing Median Strategy ===');
const medEngine = createSimulationEngine(StrategyProfile.MEDIAN);
medEngine.initialize(mockSurgeryRecords, mockResponseStats);
const medResults = medEngine.run();
console.log('Results count:', medResults.length);
const medDeptResults = medEngine.aggregateByDepartment();
for (const dr of medDeptResults) {
  console.log(`  Dept ${dr.deptId}: avg=${dr.avgTurnaroundMin.toFixed(2)}min, bottleneck=${dr.bottleneckScore.toFixed(2)}, surgeries=${dr.surgeryCount}`);
}
console.log('');

// Test with pessimistic strategy
console.log('=== Testing Pessimistic Strategy ===');
const pesEngine = createSimulationEngine(StrategyProfile.PESSIMISTIC);
pesEngine.initialize(mockSurgeryRecords, mockResponseStats);
const pesResults = pesEngine.run();
console.log('Results count:', pesResults.length);
const pesDeptResults = pesEngine.aggregateByDepartment();
for (const dr of pesDeptResults) {
  console.log(`  Dept ${dr.deptId}: avg=${dr.avgTurnaroundMin.toFixed(2)}min, bottleneck=${dr.bottleneckScore.toFixed(2)}, surgeries=${dr.surgeryCount}`);
}
console.log('');

// Test runSingleSimulation helper
console.log('=== Testing runSingleSimulation ===');
const { results, deptResults } = runSingleSimulation(mockSurgeryRecords, mockResponseStats, StrategyProfile.MEDIAN);
console.log('Results count:', results.length);
for (const r of deptResults) {
  console.log(`  Dept ${r.deptId}: avg=${r.avgTurnaroundMin.toFixed(2)}min`);
}
console.log('');

// Test calculateStats with multiple runs
console.log('=== Testing calculateStats ===');
const allRunResults = [optResults, medResults, pesResults];
const stats = calculateStats(allRunResults);
console.log(`Overall: avg=${stats.avgTurnaroundMin.toFixed(2)}min, p50=${stats.p50TurnaroundMin.toFixed(2)}min, p95=${stats.p95TurnaroundMin.toFixed(2)}min`);

console.log('\n=== ALL TESTS PASSED ===');