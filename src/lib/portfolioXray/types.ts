export interface XrayPositionInput {
  symbol: string;
  shares: number;
  purchasePrice?: number;
  purchaseDate?: string;
  notes?: string;
}

export interface XrayPosition {
  symbol: string;
  shares: number;
  price: number;
  value: number;
  weightPct: number;
  sector: string;
  industry: string;
  name: string;
  theme: string;
  themeConfidence: 'high' | 'medium' | 'low';
  themeReasons: string[];
}

export interface XrayThemeCluster {
  theme: string;
  value: number;
  weightPct: number;
  symbols: string[];
}

export interface XrayRiskBreakdown {
  concentration: number;
  theme: number;
  volatility: number;
  overlap: number;
}

export interface XrayHiddenRisk {
  id: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
}

export interface XrayComparisonPoint {
  date: string;
  portfolio: number;
  spy: number;
}

export interface XrayComparison {
  period: string;
  label: string;
  portfolioReturnPct: number | null;
  spyReturnPct: number | null;
  differencePp: number | null;
  beatsSpy: boolean | null;
  points: XrayComparisonPoint[];
  coverage: number;
}

export interface XrayGuideStep {
  title: string;
  detail: string;
}

export type XrayRiskLevel = 'low' | 'moderate' | 'elevated' | 'high' | 'critical';

export interface XrayAnalysis {
  riskScore: number;
  riskLevel: XrayRiskLevel;
  riskBreakdown: XrayRiskBreakdown;
  positions: XrayPosition[];
  themes: XrayThemeCluster[];
  hiddenRisks: XrayHiddenRisk[];
  comparisons: XrayComparison[];
  beginnerGuide: XrayGuideStep[];
  warnings: string[];
  generatedAt: string;
  benchmark: string;
  methodology: {
    riskWeights: { concentration: number; theme: number; volatility: number; overlap: number };
    note: string;
  };
}
