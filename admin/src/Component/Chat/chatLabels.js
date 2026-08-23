export const ROLE_LABEL = {
  ADMIN: 'Administrator',
  HR_MANAGER: 'HR Manager',
  PAYROLL_OFFICER: 'Payroll Officer',
  EMPLOYEE: 'Employee',
};

export const ROLE_BADGE_CLASS = {
  ADMIN: 'chat-role-admin',
  HR_MANAGER: 'chat-role-hr',
  PAYROLL_OFFICER: 'chat-role-payroll',
  EMPLOYEE: 'chat-role-employee',
};

export function roleLabel(role) {
  if (!role) return '';
  return ROLE_LABEL[String(role).toUpperCase()] || role;
}

/** Sidebar / list title for a conversation thread. */
export function conversationDisplayName(conv) {
  if (!conv) return 'Conversation';
  const peer = (conv.peerName || '').trim();
  if (peer) return peer;
  const title = (conv.title || '').trim();
  if (title && title !== 'Direct message') return title;
  const lm = conv.lastMessage;
  if (lm && !lm.isMine) {
    const sender = (lm.senderName || '').trim();
    if (sender) return sender;
    const rl = roleLabel(lm.senderRole);
    if (rl) return rl;
  }
  const pr = roleLabel(conv.peerRole || lm?.senderRole);
  if (pr) return pr;
  return 'New message';
}

export function conversationPreview(conv) {
  if (!conv?.lastMessage) return 'No messages yet';
  const body = conv.lastMessage.body || '📎 Attachment';
  if (conv.lastMessage.isMine) return `You: ${body}`;

  const senderRole = conv.lastMessage.senderRole || conv.peerRole;
  const senderName = conv.lastMessage.senderName || conv.peerName || conv.title;
  const actor = roleLabel(senderRole);
  if (actor) return `${actor} (${senderName}): ${body}`;
  return `${senderName}: ${body}`;
}
