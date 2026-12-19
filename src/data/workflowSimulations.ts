export type WorkflowNodeType =
  | "trigger"
  | "action"
  | "ai"
  | "logic"
  | "output"
  | "storage";

export interface WorkflowNode {
  id: string;
  label: string;
  type: WorkflowNodeType;
  detail: string;
  result: string;
  position: { x: number; y: number };
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface ExecutionWave {
  nodeIds: string[];
  edgeIds: string[];
  status: string;
}

export interface WorkflowSimulation {
  id: string;
  name: string;
  eyebrow: string;
  summary: string;
  completion: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  execution: ExecutionWave[];
}

export const WORKFLOW_CANVAS = {
  width: 1160,
  height: 560,
  nodeWidth: 136,
  nodeHeight: 132,
} as const;

export const WORKFLOW_MIN_EDGE_GAP = 8;

const slackReporting: WorkflowSimulation = {
  id: "slack-reporting",
  name: "Slack reporting pipeline",
  eyebrow: "Scheduled reporting",
  summary: "Collect, clean, summarize, and distribute daily operating metrics.",
  completion: "Digest delivered and the audit row recorded.",
  nodes: [
    { id: "schedule", label: "Schedule Trigger", type: "trigger", detail: "Run the daily workflow", result: "Schedule started", position: { x: 20, y: 206 } },
    { id: "apify", label: "HTTP Request — Apify", type: "action", detail: "Fetch source metrics", result: "Metrics fetched", position: { x: 212, y: 206 } },
    { id: "normalize", label: "Code — Normalize Records", type: "logic", detail: "Validate and deduplicate rows", result: "Rows normalized", position: { x: 404, y: 206 } },
    { id: "digest", label: "OpenAI — Generate Digest", type: "ai", detail: "Summarize operating metrics", result: "Digest generated", position: { x: 596, y: 206 } },
    { id: "slack", label: "Slack — Send Message", type: "output", detail: "Post digest to channel", result: "Message sent", position: { x: 884, y: 104 } },
    { id: "sheets", label: "Google Sheets — Append Row", type: "storage", detail: "Log metrics and run status", result: "Row appended", position: { x: 884, y: 308 } },
  ],
  edges: [
    { id: "schedule-apify", source: "schedule", target: "apify" },
    { id: "apify-normalize", source: "apify", target: "normalize" },
    { id: "normalize-digest", source: "normalize", target: "digest" },
    { id: "digest-slack", source: "digest", target: "slack", label: "DELIVER" },
    { id: "digest-sheets", source: "digest", target: "sheets", label: "AUDIT" },
  ],
  execution: [
    { nodeIds: ["schedule"], edgeIds: [], status: "Starting the daily schedule" },
    { nodeIds: ["apify"], edgeIds: ["schedule-apify"], status: "Collecting source metrics" },
    { nodeIds: ["normalize"], edgeIds: ["apify-normalize"], status: "Normalizing and deduplicating records" },
    { nodeIds: ["digest"], edgeIds: ["normalize-digest"], status: "Preparing the AI digest" },
    { nodeIds: ["slack", "sheets"], edgeIds: ["digest-slack", "digest-sheets"], status: "Delivering the digest and audit log" },
  ],
};

const reelsOutliers: WorkflowSimulation = {
  id: "reels-outliers",
  name: "Instagram Reels outlier detection",
  eyebrow: "Content intelligence",
  summary: "Compare recent Reels with each account baseline and alert only on true outliers.",
  completion: "Outlier alerted and its Reel ID stored for deduplication.",
  nodes: [
    { id: "schedule", label: "Schedule Trigger", type: "trigger", detail: "Run the monitoring workflow", result: "Schedule started", position: { x: 0, y: 80 } },
    { id: "accounts", label: "Google Sheets — Get Rows", type: "action", detail: "Load account handles", result: "Rows loaded", position: { x: 146, y: 250 } },
    { id: "loop", label: "Loop Over Items", type: "logic", detail: "Process one account at a time", result: "Item selected", position: { x: 292, y: 80 } },
    { id: "social-api", label: "HTTP Request — SocialCrawl", type: "action", detail: "Fetch the latest 12 Reels", result: "Reels fetched", position: { x: 438, y: 250 } },
    { id: "outlier-code", label: "Code — Calculate Median", type: "logic", detail: "Calculate views ÷ median", result: "Ratio calculated", position: { x: 584, y: 80 } },
    { id: "threshold", label: "IF — Outlier ≥ 3×", type: "logic", detail: "Check the outlier threshold", result: "True branch", position: { x: 730, y: 250 } },
    { id: "telegram", label: "Telegram — Send Message", type: "output", detail: "Send outlier details", result: "Message sent", position: { x: 876, y: 70 } },
    { id: "reel-log", label: "Google Sheets — Append Row", type: "storage", detail: "Store the alerted Reel ID", result: "Row appended", position: { x: 1022, y: 220 } },
    { id: "no-alert", label: "No Operation", type: "output", detail: "End the non-outlier path", result: "No action", position: { x: 876, y: 400 } },
  ],
  edges: [
    { id: "schedule-accounts", source: "schedule", target: "accounts" },
    { id: "accounts-loop", source: "accounts", target: "loop" },
    { id: "loop-api", source: "loop", target: "social-api", label: "NEXT" },
    { id: "api-code", source: "social-api", target: "outlier-code" },
    { id: "code-threshold", source: "outlier-code", target: "threshold" },
    { id: "threshold-telegram", source: "threshold", target: "telegram", label: "TRUE" },
    { id: "telegram-log", source: "telegram", target: "reel-log", label: "STORE" },
    { id: "threshold-no-alert", source: "threshold", target: "no-alert", label: "FALSE" },
  ],
  execution: [
    { nodeIds: ["schedule"], edgeIds: [], status: "Starting the Reel monitoring cycle" },
    { nodeIds: ["accounts"], edgeIds: ["schedule-accounts"], status: "Loading monitored accounts" },
    { nodeIds: ["loop"], edgeIds: ["accounts-loop"], status: "Applying the account rate delay" },
    { nodeIds: ["social-api"], edgeIds: ["loop-api"], status: "Fetching recent Reels" },
    { nodeIds: ["outlier-code"], edgeIds: ["api-code"], status: "Calculating account baselines" },
    { nodeIds: ["threshold"], edgeIds: ["code-threshold"], status: "Checking the 3× outlier threshold" },
    { nodeIds: ["telegram"], edgeIds: ["threshold-telegram"], status: "Sending the true-branch alert" },
    { nodeIds: ["reel-log"], edgeIds: ["telegram-log"], status: "Recording the alerted Reel ID" },
  ],
};

const supportTriage: WorkflowSimulation = {
  id: "support-triage",
  name: "AI customer-support triage",
  eyebrow: "Multi-channel support",
  summary: "Merge inbound tickets, classify their risk, and route urgent work without losing the audit trail.",
  completion: "Urgent ticket escalated, logged, and acknowledged.",
  nodes: [
    { id: "gmail", label: "Gmail Trigger", type: "trigger", detail: "Watch for support email", result: "Email received", position: { x: 20, y: 82 } },
    { id: "web-form", label: "Form Trigger", type: "trigger", detail: "Receive a support form", result: "Form received", position: { x: 20, y: 330 } },
    { id: "merge", label: "Merge", type: "logic", detail: "Combine both input streams", result: "Inputs merged", position: { x: 220, y: 206 } },
    { id: "normalize", label: "Edit Fields — Normalize", type: "action", detail: "Map the ticket fields", result: "Fields mapped", position: { x: 412, y: 206 } },
    { id: "classify", label: "OpenAI — Classify Ticket", type: "ai", detail: "Set topic, urgency, sentiment", result: "Ticket classified", position: { x: 604, y: 206 } },
    { id: "route", label: "Switch — Route by Urgency", type: "logic", detail: "Route by urgency value", result: "Urgent route", position: { x: 796, y: 206 } },
    { id: "slack", label: "Slack — Send Alert", type: "output", detail: "Notify the support lead", result: "Alert sent", position: { x: 982, y: 58 } },
    { id: "sheets", label: "Google Sheets — Append Row", type: "storage", detail: "Log the ticket record", result: "Row appended", position: { x: 982, y: 206 } },
    { id: "ack", label: "Gmail — Send Reply", type: "output", detail: "Acknowledge the ticket", result: "Reply sent", position: { x: 982, y: 354 } },
  ],
  edges: [
    { id: "gmail-merge", source: "gmail", target: "merge", label: "EMAIL" },
    { id: "form-merge", source: "web-form", target: "merge", label: "FORM" },
    { id: "merge-normalize", source: "merge", target: "normalize" },
    { id: "normalize-classify", source: "normalize", target: "classify" },
    { id: "classify-route", source: "classify", target: "route" },
    { id: "route-slack", source: "route", target: "slack", label: "URGENT" },
    { id: "route-sheets", source: "route", target: "sheets", label: "ALL" },
    { id: "route-ack", source: "route", target: "ack", label: "ALL" },
  ],
  execution: [
    { nodeIds: ["gmail", "web-form"], edgeIds: [], status: "Receiving tickets from both channels" },
    { nodeIds: ["merge"], edgeIds: ["gmail-merge", "form-merge"], status: "Merging inbound ticket data" },
    { nodeIds: ["normalize"], edgeIds: ["merge-normalize"], status: "Normalizing the ticket" },
    { nodeIds: ["classify"], edgeIds: ["normalize-classify"], status: "Classifying topic, urgency, and sentiment" },
    { nodeIds: ["route"], edgeIds: ["classify-route"], status: "Evaluating support routing rules" },
    { nodeIds: ["slack", "sheets", "ack"], edgeIds: ["route-slack", "route-sheets", "route-ack"], status: "Escalating, logging, and acknowledging the ticket" },
  ],
};

const leadQualification: WorkflowSimulation = {
  id: "lead-qualification",
  name: "AI lead qualification and CRM routing",
  eyebrow: "Revenue operations",
  summary: "Validate every inquiry, score its fit, and route qualified leads while preserving every record.",
  completion: "Qualified lead assigned to sales and persisted in the CRM.",
  nodes: [
    { id: "webhook", label: "Webhook", type: "trigger", detail: "Receive the lead form", result: "Lead received", position: { x: 16, y: 206 } },
    { id: "validate", label: "IF — Validate Fields", type: "logic", detail: "Check required lead fields", result: "Fields valid", position: { x: 180, y: 206 } },
    { id: "score", label: "OpenAI — Score Lead", type: "ai", detail: "Enrich and score lead fit", result: "Score: 87", position: { x: 344, y: 206 } },
    { id: "threshold", label: "IF — Score ≥ 80", type: "logic", detail: "Check qualification score", result: "True branch", position: { x: 508, y: 206 } },
    { id: "sales-alert", label: "Slack — Notify Sales", type: "output", detail: "Send qualified lead details", result: "Sales notified", position: { x: 672, y: 70 } },
    { id: "crm-assign", label: "HubSpot — Assign Owner", type: "action", detail: "Set owner and deal stage", result: "Owner assigned", position: { x: 836, y: 70 } },
    { id: "nurture", label: "Gmail — Nurture Reply", type: "output", detail: "Send the nurture response", result: "Reply sent", position: { x: 672, y: 342 } },
    { id: "persist", label: "Airtable — Create Record", type: "storage", detail: "Store every lead path", result: "Record created", position: { x: 1000, y: 260 } },
  ],
  edges: [
    { id: "webhook-validate", source: "webhook", target: "validate" },
    { id: "validate-score", source: "validate", target: "score" },
    { id: "score-threshold", source: "score", target: "threshold" },
    { id: "threshold-alert", source: "threshold", target: "sales-alert", label: "≥ 80" },
    { id: "alert-assign", source: "sales-alert", target: "crm-assign", label: "ASSIGN" },
    { id: "assign-persist", source: "crm-assign", target: "persist", label: "ALL" },
    { id: "threshold-nurture", source: "threshold", target: "nurture", label: "< 80" },
    { id: "nurture-persist", source: "nurture", target: "persist", label: "ALL" },
  ],
  execution: [
    { nodeIds: ["webhook"], edgeIds: [], status: "Receiving the lead form" },
    { nodeIds: ["validate"], edgeIds: ["webhook-validate"], status: "Validating required lead fields" },
    { nodeIds: ["score"], edgeIds: ["validate-score"], status: "Enriching and scoring the lead" },
    { nodeIds: ["threshold"], edgeIds: ["score-threshold"], status: "Checking the qualification threshold" },
    { nodeIds: ["sales-alert"], edgeIds: ["threshold-alert"], status: "Alerting the sales team" },
    { nodeIds: ["crm-assign"], edgeIds: ["alert-assign"], status: "Assigning the qualified lead" },
    { nodeIds: ["persist"], edgeIds: ["assign-persist"], status: "Persisting the lead in the CRM" },
  ],
};

const emailClassification: WorkflowSimulation = {
  id: "email-classification",
  name: "AI email classification and auto-response",
  eyebrow: "Inbox operations",
  summary: "Sanitize inbound email, classify intent, label it, and acknowledge high-value messages.",
  completion: "Business email labeled, acknowledged, and surfaced in Slack.",
  nodes: [
    { id: "gmail", label: "Gmail Trigger", type: "trigger", detail: "Watch for inbound email", result: "Email received", position: { x: 12, y: 206 } },
    { id: "sanitize", label: "Edit Fields — Sanitize", type: "action", detail: "Clean message and metadata", result: "Fields sanitized", position: { x: 174, y: 206 } },
    { id: "classify", label: "OpenAI — Classify Email", type: "ai", detail: "Classify intent and value", result: "Business class", position: { x: 336, y: 206 } },
    { id: "switch", label: "Switch — Route Intent", type: "logic", detail: "Route by intent class", result: "Business route", position: { x: 498, y: 206 } },
    { id: "sponsorship", label: "Gmail — Label Sponsorship", type: "output", detail: "Add Sponsorship label", result: "Label added", position: { x: 674, y: 15 } },
    { id: "collaboration", label: "Gmail — Label Collaboration", type: "output", detail: "Add Collaboration label", result: "Label added", position: { x: 674, y: 150 } },
    { id: "business", label: "Gmail — Label Business", type: "output", detail: "Add Business label", result: "Label added", position: { x: 674, y: 285 } },
    { id: "other", label: "Gmail — Label Other", type: "output", detail: "Add Other label", result: "Label added", position: { x: 674, y: 420 } },
    { id: "slack", label: "Slack — Notify Team", type: "output", detail: "Send high-value email alert", result: "Team notified", position: { x: 962, y: 104 } },
    { id: "ack", label: "Gmail — Send Reply", type: "output", detail: "Send the matching reply", result: "Reply sent", position: { x: 962, y: 310 } },
  ],
  edges: [
    { id: "gmail-sanitize", source: "gmail", target: "sanitize" },
    { id: "sanitize-classify", source: "sanitize", target: "classify" },
    { id: "classify-switch", source: "classify", target: "switch" },
    { id: "switch-sponsorship", source: "switch", target: "sponsorship", label: "SPONSORSHIP" },
    { id: "switch-collaboration", source: "switch", target: "collaboration", label: "COLLAB" },
    { id: "switch-business", source: "switch", target: "business", label: "BUSINESS" },
    { id: "switch-other", source: "switch", target: "other", label: "OTHER" },
    { id: "sponsorship-slack", source: "sponsorship", target: "slack", label: "HIGH VALUE" },
    { id: "business-slack", source: "business", target: "slack", label: "URGENT" },
    { id: "sponsorship-ack", source: "sponsorship", target: "ack", label: "REPLY" },
    { id: "collaboration-ack", source: "collaboration", target: "ack", label: "REPLY" },
    { id: "business-ack", source: "business", target: "ack", label: "REPLY" },
  ],
  execution: [
    { nodeIds: ["gmail"], edgeIds: [], status: "Receiving the inbound email" },
    { nodeIds: ["sanitize"], edgeIds: ["gmail-sanitize"], status: "Extracting and sanitizing email content" },
    { nodeIds: ["classify"], edgeIds: ["sanitize-classify"], status: "Classifying message intent" },
    { nodeIds: ["switch"], edgeIds: ["classify-switch"], status: "Routing the classified message" },
    { nodeIds: ["business"], edgeIds: ["switch-business"], status: "Applying the Business Gmail label" },
    { nodeIds: ["slack", "ack"], edgeIds: ["business-slack", "business-ack"], status: "Notifying the team and preparing acknowledgement" },
  ],
};

export function getTopologicalLevels(nodes: WorkflowNode[], edges: WorkflowEdge[]) {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const indegree = new Map(nodes.map((node) => [node.id, 0]));
  const outgoing = new Map(nodes.map((node) => [node.id, [] as string[]]));
  const ranks = new Map(nodes.map((node) => [node.id, 0]));

  for (const edge of edges) {
    if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) {
      throw new Error(`Workflow edge ${edge.id} references an unknown node.`);
    }
    indegree.set(edge.target, indegree.get(edge.target)! + 1);
    outgoing.get(edge.source)!.push(edge.target);
  }

  const queue = nodes.filter((node) => indegree.get(node.id) === 0).map((node) => node.id);
  let processed = 0;

  for (let queueIndex = 0; queueIndex < queue.length; queueIndex += 1) {
    const sourceId = queue[queueIndex];
    processed += 1;

    for (const targetId of outgoing.get(sourceId)!) {
      ranks.set(targetId, Math.max(ranks.get(targetId)!, ranks.get(sourceId)! + 1));
      const remainingParents = indegree.get(targetId)! - 1;
      indegree.set(targetId, remainingParents);
      if (remainingParents === 0) queue.push(targetId);
    }
  }

  if (processed !== nodes.length) {
    throw new Error("Workflow graph must be acyclic to calculate mobile levels.");
  }

  const levels: WorkflowNode[][] = [];
  for (const node of nodes) {
    const rank = ranks.get(node.id)!;
    (levels[rank] ??= []).push(node);
  }
  return levels;
}

export const workflowSimulations: WorkflowSimulation[] = [
  slackReporting,
  reelsOutliers,
  supportTriage,
  leadQualification,
  emailClassification,
];
