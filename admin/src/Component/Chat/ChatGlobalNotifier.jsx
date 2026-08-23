import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { connectChatSocket } from '../../utils/chatSocket';
import { pollChatConversations, getCurrentUserId } from '../../api/client';
import { getCurrentUserRole } from '../../api/config';
import ChatToast from './ChatToast';
import { roleLabel, conversationPreview } from './chatLabels';

const POLL_MS = 8000;
const CHAT_ROLES = new Set(['ADMIN', 'HR_MANAGER', 'PAYROLL_OFFICER', 'EMPLOYEE']);

/**
 * Keeps chat socket connected, polls for new messages (fallback), shows toasts app-wide.
 */
const ChatGlobalNotifier = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const lastSnapshotRef = useRef(new Map());

  useEffect(() => {
    const publicPaths = ['/login', '/', '/forgot-password', '/reset-password', '/maintenance'];
    if (publicPaths.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`))) {
      return undefined;
    }
    if (localStorage.getItem('isLoggedIn') !== 'true') return undefined;
    if (!sessionStorage.getItem('userData')) return undefined;

    const role = getCurrentUserRole();
    if (!CHAT_ROLES.has(role)) return undefined;

    connectChatSocket();

    let stopped = false;

    const poll = async () => {
      if (stopped) return;
      try {
        const myId = getCurrentUserId();
        if (!myId) return;

        const data = await pollChatConversations('');
        if (!data) {
          stopped = true;
          return;
        }
        const conversations = data.conversations || [];

        window.dispatchEvent(
          new CustomEvent('chat:conversations-updated', { detail: data })
        );

        for (const c of conversations) {
          const convId = Number(c.id);
          const key = String(convId);
          const prev = lastSnapshotRef.current.get(key);
          const lastAt = c.lastMessage?.at || c.updatedAt;
          const lastBody = c.lastMessage?.body || '';
          const senderId = Number(c.lastMessage?.senderId);
          const unread = Number(c.unreadCount || 0);

          const changed =
            !prev ||
            prev.lastAt !== lastAt ||
            prev.unread !== unread ||
            prev.lastBody !== lastBody;

          if (
            changed &&
            c.lastMessage &&
            senderId &&
            senderId !== myId &&
            unread > 0
          ) {
            const actor = roleLabel(c.lastMessage?.senderRole || c.peerRole);
            const senderName = c.lastMessage?.senderName || c.peerName || c.title;
            window.dispatchEvent(
              new CustomEvent('chat:notify', {
                detail: {
                  conversationId: convId,
                  message: {
                    id: prev?.lastMsgId,
                    senderId,
                    senderName,
                    senderRole: c.lastMessage?.senderRole || c.peerRole,
                    body: lastBody,
                    createdAt: lastAt,
                  },
                  preview: conversationPreview(c),
                  actorLabel: actor || senderName,
                },
              })
            );
          }

          lastSnapshotRef.current.set(key, {
            lastAt,
            lastBody,
            unread,
            lastMsgId: c.lastMessage?.id,
          });
        }
      } catch {
        /* ignore poll errors */
      }
    };

    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [location.pathname]);

  const openMessages = (conversationId) => {
    try {
      const role = JSON.parse(sessionStorage.getItem('userData') || '{}').role || '';
      if (role === 'EMPLOYEE') {
        sessionStorage.setItem('essView', 'messages');
        if (conversationId) {
          sessionStorage.setItem('chatOpenConversationId', String(conversationId));
        }
        navigate('/employee-portal');
      } else {
        sessionStorage.setItem('dashboardView', 'messages');
        if (conversationId) {
          sessionStorage.setItem('chatOpenConversationId', String(conversationId));
        }
        navigate('/dashboard');
      }
    } catch {
      navigate('/dashboard');
    }
  };

  const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
  const publicPaths = ['/login', '/', '/forgot-password', '/reset-password', '/maintenance'];
  if (!isLoggedIn || publicPaths.includes(location.pathname)) return null;

  return <ChatToast onOpenConversation={openMessages} />;
};

export default ChatGlobalNotifier;
