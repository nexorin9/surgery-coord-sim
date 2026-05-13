import { StrategyProfile, StrategyParams, BUILT_IN_STRATEGIES } from './simulation';

// Custom strategy configuration structure
export interface CustomStrategyConfig {
  name: string;
  description?: string;
  responseTimeMultiplier: number;
  checkReturnMultiplier: number;
  varianceAdjustment: number;
}

// Strategy validation result
export interface StrategyValidationResult {
  valid: boolean;
  errors: string[];
  params?: StrategyParams;
}

// Parse strategy string to StrategyParams
export function parseStrategy(strategy: string): StrategyParams {
  const trimmed = strategy.trim().toLowerCase();

  switch (trimmed) {
    case 'optimistic':
      return { ...BUILT_IN_STRATEGIES[StrategyProfile.OPTIMISTIC] };
    case 'median':
      return { ...BUILT_IN_STRATEGIES[StrategyProfile.MEDIAN] };
    case 'pessimistic':
    case 'pessimessive': // Handle common misspelling
      return { ...BUILT_IN_STRATEGIES[StrategyProfile.PESSIMISTIC] };
    case 'custom':
      return { ...BUILT_IN_STRATEGIES[StrategyProfile.CUSTOM] };
    default:
      // Try to parse as JSON
      if (trimmed.startsWith('{')) {
        try {
          const config = JSON.parse(trimmed) as CustomStrategyConfig;
          return validateAndGetParams(config);
        } catch {
          throw new Error(`Invalid custom strategy JSON: ${trimmed}`);
        }
      }
      throw new Error(`Unknown strategy: ${strategy}. Use optimistic/median/pessimistic or custom JSON.`);
  }
}

// Validate and get StrategyParams from CustomStrategyConfig
export function validateAndGetParams(config: CustomStrategyConfig): StrategyParams {
  const errors: string[] = [];

  if (config.responseTimeMultiplier !== undefined) {
    if (typeof config.responseTimeMultiplier !== 'number' || config.responseTimeMultiplier < 0.1 || config.responseTimeMultiplier > 5) {
      errors.push('responseTimeMultiplier must be a number between 0.1 and 5');
    }
  } else {
    config.responseTimeMultiplier = 1.0;
  }

  if (config.checkReturnMultiplier !== undefined) {
    if (typeof config.checkReturnMultiplier !== 'number' || config.checkReturnMultiplier < 0.1 || config.checkReturnMultiplier > 5) {
      errors.push('checkReturnMultiplier must be a number between 0.1 and 5');
    }
  } else {
    config.checkReturnMultiplier = 1.0;
  }

  if (config.varianceAdjustment !== undefined) {
    if (typeof config.varianceAdjustment !== 'number' || config.varianceAdjustment < 0 || config.varianceAdjustment > 3) {
      errors.push('varianceAdjustment must be a number between 0 and 3');
    }
  } else {
    config.varianceAdjustment = 1.0;
  }

  if (errors.length > 0) {
    throw new Error(`Invalid strategy configuration: ${errors.join(', ')}`);
  }

  return {
    responseTimeMultiplier: config.responseTimeMultiplier,
    checkReturnMultiplier: config.checkReturnMultiplier,
    varianceAdjustment: config.varianceAdjustment,
  };
}

// Validate strategy string (returns validation result without throwing)
export function validateStrategy(strategy: string): StrategyValidationResult {
  const errors: string[] = [];
  let params: StrategyParams | undefined;

  const trimmed = strategy.trim().toLowerCase();

  switch (trimmed) {
    case 'optimistic':
    case 'median':
    case 'pessimistic':
    case 'pessimessive':
    case 'custom':
      params = BUILT_IN_STRATEGIES[trimmed as StrategyProfile] || BUILT_IN_STRATEGIES[StrategyProfile.MEDIAN];
      break;
    default:
      if (trimmed.startsWith('{')) {
        try {
          const config = JSON.parse(trimmed) as CustomStrategyConfig;
          params = validateAndGetParams(config);
        } catch (e) {
          errors.push(e instanceof Error ? e.message : 'Invalid JSON configuration');
        }
      } else {
        errors.push(`Unknown strategy: ${strategy}. Use optimistic/median/pessimistic or custom JSON.`);
      }
  }

  return {
    valid: errors.length === 0,
    errors,
    params,
  };
}

// Load strategy from JSON file
export async function loadStrategyFromFile(filePath: string): Promise<StrategyParams> {
  const fs = await import('fs');
  const path = await import('path');

  if (!fs.existsSync(filePath)) {
    throw new Error(`Strategy file not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  let config: CustomStrategyConfig;

  try {
    config = JSON.parse(content);
  } catch {
    throw new Error(`Invalid JSON in strategy file: ${filePath}`);
  }

  if (!config.name && !config.responseTimeMultiplier) {
    throw new Error('Strategy file must contain at least responseTimeMultiplier');
  }

  return validateAndGetParams(config);
}

// Load strategy from JSON file (sync version)
export function loadStrategyFromFileSync(filePath: string): StrategyParams {
  const fs = require('fs');
  const path = require('path');

  if (!fs.existsSync(filePath)) {
    throw new Error(`Strategy file not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  let config: CustomStrategyConfig;

  try {
    config = JSON.parse(content);
  } catch {
    throw new Error(`Invalid JSON in strategy file: ${filePath}`);
  }

  if (!config.name && !config.responseTimeMultiplier) {
    throw new Error('Strategy file must contain at least responseTimeMultiplier');
  }

  return validateAndGetParams(config);
}

// Export built-in strategy names for CLI help
export const STRATEGY_NAMES = ['optimistic', 'median', 'pessimistic', 'custom'] as const;
export type StrategyName = typeof STRATEGY_NAMES[number];

// Get strategy description
export function getStrategyDescription(strategyName: string): string {
  switch (strategyName.toLowerCase()) {
    case 'optimistic':
      return '快速响应模式 (0.7x 响应时间，0.8x 检查返回时间)';
    case 'median':
      return '中位响应模式 (1.0x 响应时间，1.0x 检查返回时间)';
    case 'pessimistic':
      return '保守响应模式 (1.5x 响应时间，1.3x 检查返回时间)';
    case 'custom':
      return '自定义策略 (需提供 JSON 配置)';
    default:
      return '未知策略';
  }
}