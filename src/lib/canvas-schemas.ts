/**
 * Canvas Schemas — minimal JSON structure examples for each canvas type.
 * Only the relevant schema is sent per request to minimize prompt size.
 */

export const CANVAS_SCHEMAS: Record<string, string> = {
  comparison_table: '{"type":"comparison_table","data":{"entities":[{"name":"Option A","dimensions":[{"label":"Pricing","value":"Detailed description","score":75}]}],"insights":["Insight"],"recommendations":["Action"]}}',
  kanban: '{"type":"kanban","data":{"columns":[{"title":"Stage","cards":[{"title":"Item","subtitle":"Detail","tags":["tag"]}]}],"insights":["Insight"],"recommendations":["Action"]}}',
  score_card: '{"type":"score_card","data":{"title":"Title","overallScore":78,"metrics":[{"label":"Metric","score":85,"detail":"Detail"}],"insights":["Insight"],"recommendations":["Action"]}}',
  content_calendar: '{"type":"content_calendar","data":{"week_start":"2026-03-23","days":[{"day":"Monday","date":"2026-03-23","items":[{"time":"09:00","title":"Post Title","platform":"linkedin","status":"scheduled","type":"post"}]}],"insights":["Insight"],"recommendations":["Action"]}}',
  sequence: '{"type":"sequence","data":{"sequence_name":"Sequence Name","steps":[{"step":1,"type":"email","subject":"Subject","body":"Body text","delay_days":0,"notes":"Notes"}],"insights":["Insight"],"recommendations":["Action"]}}',
  email_sequence: '{"type":"sequence","data":{"sequence_name":"Sequence Name","steps":[{"step":1,"type":"email","subject":"Subject","body":"Body text","delay_days":0,"notes":"Notes"}],"insights":["Insight"],"recommendations":["Action"]}}',
  pricing_cards: '{"type":"pricing_cards","data":{"cards":[{"name":"Plan","price":"$29/mo","period":"month","features":["Feature"],"highlighted":false,"cta":"Start"}],"insights":["Insight"],"recommendations":["Action"]}}',
  chart: '{"type":"chart","data":{"type":"bar","title":"Title","data":[{"label":"Jan","value":42000}],"insights":["Insight"],"recommendations":["Action"]}}',
  timeline: '{"type":"timeline","data":{"events":[{"date":"2026-03","title":"Phase","description":"Description","color":"blue"}],"insights":["Insight"],"recommendations":["Action"]}}',
  funnel: '{"type":"funnel","data":{"stages":[{"label":"Stage","value":10000,"conversion":100}],"insights":["Insight"],"recommendations":["Action"]}}',
  matrix: '{"type":"matrix","data":{"title":"Title","x_axis":["Low","High"],"y_axis":["Low","High"],"quadrants":["Q1","Q2","Q3","Q4"],"items":{"tl":[{"name":"Item"}],"tr":[],"bl":[],"br":[]},"insights":["Insight"],"recommendations":["Action"]}}',
  checklist: '{"type":"checklist","data":{"title":"Title","sections":[{"heading":"Section","items":[{"label":"Item","status":"pass","note":"Note"}]}],"insights":["Insight"],"recommendations":["Action"]}}',
  decision_tree: '{"type":"decision_tree","data":{"title":"Title","root":{"question":"Question?","yes":{"label":"Yes path"},"no":{"label":"No path"}},"insights":["Insight"],"recommendations":["Action"]}}',
  swot_grid: '{"type":"swot_grid","data":{"title":"SWOT","strengths":["S"],"weaknesses":["W"],"opportunities":["O"],"threats":["T"],"insights":["Insight"],"recommendations":["Action"]}}',
  radar_chart: '{"type":"radar_chart","data":{"title":"Title","entities":[{"name":"Entity","color":"#DA4E24","axes":[{"label":"Axis","value":85,"max":100}]}],"insights":["Insight"],"recommendations":["Action"]}}',
  carousel: '{"type":"carousel","data":{"title":"Title","slides":[{"id":"slide-1","heading":"Heading","body":"Body","layout":"title"}],"style":"dark","insights":["Insight"],"recommendations":["Action"]}}',
  metrics_dashboard: '{"type":"metrics_dashboard","data":{"title":"Title","period":"Q1 2026","kpis":[{"label":"KPI","value":"Value","change":"Change","trend":"up","status":"good"}],"chart":{"type":"area","data":[{"name":"Jan","value":15000}]},"breakdown":[{"label":"Metric","value":"Status","percentage":65}],"insights":["Insight"],"recommendations":["Action"]}}',
  text_cards: '{"type":"text_cards","data":{"title":"Title","cards":[{"id":"card-1","category":"Category","hook":"Text","example":"Example","platform":"linkedin","color":"#6366F1"}],"insights":["Insight"],"recommendations":["Action"]}}',
  data_table: '{"type":"data_table","data":{"title":"Title","columns":[{"key":"name","label":"Name","type":"text"},{"key":"value","label":"Value","type":"number"}],"rows":[{"name":"Row","value":100}],"insights":["Insight"],"recommendations":["Action"]}}',
  structured_doc: '{"type":"structured_doc","data":{"title":"Title","subtitle":"Subtitle","sections":[{"heading":"Section","content":"Body","items":["Item"]}],"metadata":{"client":"Client","date":"March 2026"},"insights":["Insight"],"recommendations":["Action"]}}',
  positioning_map: '{"type":"positioning_map","data":{"title":"Title","anchors":[{"dimension":"Dimension","your_product":"Description","competitors":{"Competitor":"Description"}}],"insights":["Insight"],"recommendations":["Action"]}}',
  infographic: '{"type":"infographic","data":{"title":"Title","subtitle":"Subtitle","sections":[{"heading":"Section","type":"stat","items":[{"label":"Metric","value":"100%","detail":"Description"}]}],"insights":["Insight"],"recommendations":["Action"]}}',
  mermaid: '{"type":"mermaid","data":{"title":"Diagram Title","code":"graph TD\\n  A[Start] -->|Step 1| B[Process]\\n  B --> C{Decision}\\n  C -->|Yes| D[Result]\\n  C -->|No| E[Alternative]","insights":["Insight"],"recommendations":["Action"]}}',
  roi_calculator: '{"type":"roi_calculator","data":{"title":"ROI Calculator","description":"Description","inputs":{"process_name":"Process","employees_involved":3,"time_per_task_minutes":15,"tasks_per_month":450,"hourly_wage":35,"automation_setup_cost":12000,"monthly_automation_cost":299},"calculations":{"current_monthly_cost":3938,"total_current_cost":4478,"total_automated_cost":523,"monthly_savings":3955,"annual_savings":47460,"break_even_months":3.1,"year_1_roi":295,"year_3_roi":2750,"year_3_total_value":142380},"breakdown":{"current_state":[{"category":"Labor Cost","value":3938,"calculation":"3 employees x 112.5 hrs x $35/hr"}],"automated_state":[{"category":"Platform Cost","value":299,"calculation":"Monthly subscription"}]},"insights":["Insight"],"recommendations":["Action"]}}',
};

export function getCanvasSchema(canvasType: string): string {
  return CANVAS_SCHEMAS[canvasType] || "";
}
