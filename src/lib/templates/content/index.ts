import { registerTemplate } from '../registry';
// carouselBuilder retired — superseded by the `generate_carousel` tool (Marketing Swarm).
import { infographicBuilder } from './infographic-builder';
import { contentCalendar } from './content-calendar';
import { hookGenerator } from './hook-generator';
import { threadBuilder } from './thread-builder';
import { postFrameworks } from './post-frameworks';

export const contentTemplates = [
  infographicBuilder,
  contentCalendar,
  hookGenerator,
  threadBuilder,
  postFrameworks,
];

contentTemplates.forEach(registerTemplate);

export {
  infographicBuilder,
  contentCalendar,
  hookGenerator,
  threadBuilder,
  postFrameworks,
};
