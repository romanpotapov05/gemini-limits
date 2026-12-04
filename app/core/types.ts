export type ProviderId = 'gemini';

export interface LimitWindow {
    type: 'short' | 'weekly';
    usedPercent: number;
    remainingPercent: number;
    resetAt: number;
}

export interface UsageLimits {
  provider: ProviderId;
  windows: LimitWindow[];
  updatedAt: number;
}