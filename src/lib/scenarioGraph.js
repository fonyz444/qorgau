/** Returns a scam-call node by id, or null. */
export function getNode(scenario, nodeId) {
  return scenario.nodes.find((node) => node.id === nodeId) ?? null
}

/** A scam-call node is terminal when it has no replies. */
export function isTerminalNode(node) {
  return !node.replies || node.replies.length === 0
}
