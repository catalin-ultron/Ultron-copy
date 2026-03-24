export { gtmChecklist } from './gtm-checklist';
export { default as gtmChecklistDefault } from './gtm-checklist';

export { launchReadiness } from './launch-readiness';
export { default as launchReadinessDefault } from './launch-readiness';

export { positioningCanvas } from './positioning-canvas';
export { default as positioningCanvasDefault } from './positioning-canvas';

export { channelStrategyMatrix } from './channel-strategy-matrix';
export { default as channelStrategyMatrixDefault } from './channel-strategy-matrix';

export { campaignPlanner } from './campaign-planner';
export { default as campaignPlannerDefault } from './campaign-planner';

export { funnelOptimizer } from './funnel-optimizer';
export { default as funnelOptimizerDefault } from './funnel-optimizer';

export { swotAnalysis } from './swot-analysis';
export { default as swotAnalysisDefault } from './swot-analysis';

import { registerTemplate } from '../registry';
import { gtmChecklist } from './gtm-checklist';
import { launchReadiness } from './launch-readiness';
import { positioningCanvas } from './positioning-canvas';
import { channelStrategyMatrix } from './channel-strategy-matrix';
import { campaignPlanner } from './campaign-planner';
import { funnelOptimizer } from './funnel-optimizer';
import { swotAnalysis } from './swot-analysis';

export const marketingTemplates = [
  gtmChecklist,
  launchReadiness,
  positioningCanvas,
  channelStrategyMatrix,
  campaignPlanner,
  funnelOptimizer,
  swotAnalysis,
];

export function registerMarketingTemplates(): void {
  marketingTemplates.forEach(registerTemplate);
}
