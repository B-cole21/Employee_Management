import React, { useEffect, useState } from 'react';
import { onChatEvent } from '../../utils/chatSocket';
import { getCurrentUserId } from '../../api/client';
import { roleLabel } from './chatLabels';
import './ChatToast.css';

const ChatToast = ({ onOpenConversation, activeConversationId }) => {
  const [toasts, setToasts] = useState([]);

  const pushToast = (payload) => {
    const myId = getCurrentUserId();
    if (!payload?.message || Number(payload.message.senderId) === Number(myId)) return;
    if (activeConversationId && Number(payload.conversationId) === Number(activeConversationId)) {
      return;
    }

    const id = `${payload.conversationId}-${payload.message.createdAt || Date.now()}`;
    setToasts((prev) => [
      ...prev.filter((t) => t.conversationId !== payload.conversationId).slice(-3),
      {
        id,
        conversationId: payload.conversationId,
        title: payload.actorLabel
          || roleLabel(payload.message.senderRole)
          || payload.message.senderName
          || 'New message',
        preview: payload.preview || payload.message.body,
      },
    ]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  };

  useEffect(() => {
    const unsubSocket = onChatEvent('chat:notify', pushToast);

    const onPollNotify = (e) => pushToast(e.detail);
    window.addEventListener('chat:notify', onPollNotify);

    return () => {
      unsubSocket();
      window.removeEventListener('chat:notify', onPollNotify);
    };
  }, [activeConversationId]);

  if (!toasts.length) return null;

  return (
    <div className="chat-toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          className="chat-toast"
          onClick={() => {
            onOpenConversation?.(t.conversationId);
            setToasts((prev) => prev.filter((x) => x.id !== t.id));
          }}
        >
          <strong>{t.title}</strong>
          <span>{t.preview}</span>
        </button>
      ))}
    </div>
  );
};

export default ChatToast;
