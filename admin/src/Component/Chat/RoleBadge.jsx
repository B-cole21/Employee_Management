import React from 'react';
import { roleLabel, ROLE_BADGE_CLASS } from './chatLabels';

const RoleBadge = ({ role, small }) => {
  if (!role) return null;
  const r = String(role).toUpperCase();
  const cls = ROLE_BADGE_CLASS[r] || 'chat-role-default';
  return (
    <span className={`chat-role-badge ${cls}${small ? ' small' : ''}`}>
      {roleLabel(r)}
    </span>
  );
};

export default RoleBadge;
