import { registerTemplate } from '../registry';
// pitchDeckBuilder retired — superseded by the `generate_carousel` tool (Marketing Swarm).
import { investorOnePager } from './investor-one-pager';
import { tractionDashboard } from './traction-dashboard';
import { fundraisingPipeline } from './fundraising-pipeline';
import { dueDiligenceChecklist } from './due-diligence-checklist';
import { valuationCalculator } from './valuation-calculator';

export const fundraisingTemplates = [
  investorOnePager,
  tractionDashboard,
  fundraisingPipeline,
  dueDiligenceChecklist,
  valuationCalculator,
];

fundraisingTemplates.forEach(registerTemplate);

export {
  investorOnePager,
  tractionDashboard,
  fundraisingPipeline,
  dueDiligenceChecklist,
  valuationCalculator,
};
