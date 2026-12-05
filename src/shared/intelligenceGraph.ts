import type {
  ActiveSessionAnalysis,
  IntelligenceGraphData,
  IntelligenceGraphEdge,
  IntelligenceGraphNode,
} from './types.ts';

export function buildIntelligenceGraph(
  session: ActiveSessionAnalysis,
): IntelligenceGraphData {
  const nodes: IntelligenceGraphNode[] = [];
  const edges: IntelligenceGraphEdge[] = [];
  const { result } = session;

  const sourceNodeId = 'node-source';
  nodes.push({
    id: sourceNodeId,
    category: 'source',
    label: session.title || 'Submitted Evidence',
    detail: `Channel: ${session.channel}. Source: ${
      result.analysis_source === 'ai_and_safety_checks'
        ? 'AI contextual review + automated safety checks'
        : 'Automated safety checks fallback'
    }.`,
    sourceRef: session.workspaceOrigin,
  });

  const riskNodeId = 'node-risk';
  nodes.push({
    id: riskNodeId,
    category: 'risk',
    label:
      result.risk_level === 'HIGH'
        ? 'HIGH RISK'
        : result.risk_level === 'NEEDS_CAUTION'
          ? 'NEEDS CAUTION'
          : 'NO OBVIOUS WARNING SIGNS',
    detail: result.summary,
    sourceRef: result.analysis_source,
    riskHint: result.risk_level,
  });

  // Phrase nodes from evidence_observed (up to 4 for visual clarity)
  const phraseIds: string[] = [];
  result.evidence_observed.slice(0, 4).forEach((phrase, idx) => {
    const id = `node-phrase-${idx}`;
    phraseIds.push(id);
    nodes.push({
      id,
      category: 'phrase',
      label: phrase.length > 42 ? `${phrase.slice(0, 42)}...` : phrase,
      detail: `Observed phrase: "${phrase}"`,
      sourceRef: 'Observed submission text',
    });
    edges.push({
      id: `edge-src-phrase-${idx}`,
      from: sourceNodeId,
      to: id,
      relation: 'contains phrase',
    });
  });

  // Tactic nodes from detected_patterns (up to 5)
  const tacticIds: string[] = [];
  result.detected_patterns.slice(0, 5).forEach((pattern, idx) => {
    const id = `node-tactic-${idx}`;
    tacticIds.push(id);
    nodes.push({
      id,
      category: 'tactic',
      label: pattern.pattern,
      detail: `${pattern.explanation} (Evidence: "${pattern.evidence}")`,
      sourceRef:
        pattern.source === 'both'
          ? 'AI & safety check'
          : pattern.source === 'safety_check'
            ? 'Automated safety rule'
            : 'AI contextual review',
    });

    const linkedPhraseId = phraseIds[idx] ?? sourceNodeId;
    edges.push({
      id: `edge-phrase-tactic-${idx}`,
      from: linkedPhraseId,
      to: id,
      relation: linkedPhraseId === sourceNodeId ? 'exhibits tactic' : 'supports tactic',
    });
    edges.push({
      id: `edge-tactic-risk-${idx}`,
      from: id,
      to: riskNodeId,
      relation: 'raises risk',
    });
  });

  if (tacticIds.length === 0) {
    edges.push({
      id: 'edge-src-risk-direct',
      from: sourceNodeId,
      to: riskNodeId,
      relation: 'assessed as',
    });
  }

  // Requested action nodes (up to 3)
  result.requested_actions.slice(0, 3).forEach((action, idx) => {
    const id = `node-action-${idx}`;
    nodes.push({
      id,
      category: 'action',
      label: action,
      detail: `The sender appears to ask you to: ${action}`,
      sourceRef: 'Extracted requested action',
    });
    edges.push({
      id: `edge-src-action-${idx}`,
      from: tacticIds[idx] ?? sourceNodeId,
      to: id,
      relation: 'pushes user to',
    });
    edges.push({
      id: `edge-action-risk-${idx}`,
      from: id,
      to: riskNodeId,
      relation: 'contributes to',
    });
  });

  // URL + URL indicator nodes (only if URL inspection detected URLs)
  if (result.url_inspection && result.url_inspection.detected_urls.length > 0) {
    const firstUrlId = 'node-url-0';
    result.url_inspection.detected_urls.slice(0, 2).forEach((url, idx) => {
      const urlId = `node-url-${idx}`;
      nodes.push({
        id: urlId,
        category: 'url',
        label: url.length > 38 ? `${url.slice(0, 38)}...` : url,
        detail: `Extracted link text (not visited): ${url}`,
        sourceRef: 'Static URL extractor',
      });
      edges.push({
        id: `edge-src-url-${idx}`,
        from: sourceNodeId,
        to: urlId,
        relation: 'embeds link',
      });
    });

    result.url_inspection.findings.slice(0, 2).forEach((finding, idx) => {
      const indId = `node-url-ind-${idx}`;
      nodes.push({
        id: indId,
        category: 'url_indicator',
        label: finding.length > 44 ? `${finding.slice(0, 44)}...` : finding,
        detail: finding,
        sourceRef: 'Static URL inspector (zero-fetch)',
      });
      edges.push({
        id: `edge-url-ind-${idx}`,
        from: firstUrlId,
        to: indId,
        relation: 'shows indicator',
      });
      edges.push({
        id: `edge-ind-risk-${idx}`,
        from: indId,
        to: riskNodeId,
        relation: 'informs risk',
      });
    });
  }

  // Precaution nodes (up to 3)
  result.recommended_actions.slice(0, 3).forEach((precaution, idx) => {
    const id = `node-precaution-${idx}`;
    nodes.push({
      id,
      category: 'precaution',
      label: precaution.length > 46 ? `${precaution.slice(0, 46)}...` : precaution,
      detail: precaution,
      sourceRef: 'Recommended safe next step',
    });
    edges.push({
      id: `edge-risk-precaution-${idx}`,
      from: riskNodeId,
      to: id,
      relation: 'requires precaution',
    });
  });

  const summaryText = `Evidence graph generated strictly from ${nodes.length} verified analysis elements and ${edges.length} direct relationships.`;

  return {
    nodes,
    edges,
    summaryText,
  };
}
