import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FaComments,
  FaPaperPlane,
  FaPaperclip,
  FaSearch,
  FaUsers,
  FaUser,
  FaTimes,
  FaInbox,
  FaTrash,
} from 'react-icons/fa';
import {
  getChatConversations,
  getChatConversation,
  getChatMessages,
  postChatMessage,
  createDirectChat,
  searchChatUsers,
  markChatRead,
  deleteChatMessage,
  deleteChatConversation,
  uploadChatAttachment,
  uploadUrl,
  getCurrentUserId,
} from '../../api/client';
import {
  connectChatSocket,
  joinConversation,
  leaveConversation,
  emitTyping,
  emitRead,
  onChatEvent,
} from '../../utils/chatSocket';
import RoleBadge from './RoleBadge';
import { ROLE_LABEL, conversationPreview, conversationDisplayName, roleLabel } from './chatLabels';
import { useSession } from '../../hooks/useSession';
import { formatEthDateTime, formatEthTimeFromDate } from '../../utils/dateUtils';
import './Chat.css';

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) {
    return formatEthTimeFromDate(d);
  }
  return formatEthDateTime(iso);
}

function initials(name) {
  return (name || '?')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function sortConversations(list) {
  return [...list].sort((a, b) => {
    const ua = Number(a.unreadCount) > 0 ? 1 : 0;
    const ub = Number(b.unreadCount) > 0 ? 1 : 0;
    if (ub !== ua) return ub - ua;
    return new Date(b.updatedAt || b.lastMessage?.at || 0) - new Date(a.updatedAt || a.lastMessage?.at || 0);
  });
}

const ChatPage = () => {
  const myId = getCurrentUserId();
  const { role: actorRole } = useSession();
  const isEmployee = actorRole === 'EMPLOYEE';
  const [conversations, setConversations] = useState([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [activeMeta, setActiveMeta] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [onlineIds, setOnlineIds] = useState(new Set());
  const [typingUser, setTypingUser] = useState(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState([]);
  const [error, setError] = useState('');
  const [pendingFile, setPendingFile] = useState(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const fileInputRef = useRef(null);
  const conversationsRef = useRef(conversations);
  const autoOpenedRef = useRef(false);
  conversationsRef.current = conversations;

  const sortedConversations = useMemo(() => sortConversations(conversations), [conversations]);
  const unreadConversations = useMemo(
    () => sortedConversations.filter((c) => Number(c.unreadCount) > 0),
    [sortedConversations]
  );

  const loadConversations = useCallback(async (q) => {
    setLoadingList(true);
    setError('');
    try {
      const data = await getChatConversations(q);
      const list = sortConversations(data.conversations || []);
      setConversations(list);
      setUnreadTotal(data.unreadTotal || 0);
      return list;
    } catch (e) {
      setError(e.message);
      return [];
    } finally {
      setLoadingList(false);
    }
  }, []);

  const openConversation = useCallback(async (convId, meta) => {
    const id = Number(convId);
    if (activeId && activeId !== id) leaveConversation(activeId);
    setActiveId(id);
    setLoadingMsgs(true);
    setMessages([]);
    joinConversation(id);
    try {
      let detail = meta;
      try {
        detail = await getChatConversation(id);
      } catch {
        detail = meta || conversationsRef.current.find((c) => Number(c.id) === id);
      }
      setActiveMeta(detail);

      const msgs = await getChatMessages(id);
      setMessages(msgs);
      if (msgs.length) {
        const last = msgs[msgs.length - 1];
        await markChatRead(id, last.id);
        emitRead(id, last.id);
      }
      setConversations((prev) =>
        prev.map((c) => (Number(c.id) === id ? { ...c, unreadCount: 0 } : c))
      );
      setUnreadTotal((t) => Math.max(0, t - (meta?.unreadCount || detail?.unreadCount || 0)));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingMsgs(false);
    }
  }, [activeId]);

  const closePurgedConversation = useCallback((convId) => {
    const id = Number(convId);
    leaveConversation(id);
    setConversations((prev) => prev.filter((c) => Number(c.id) !== id));
    if (Number(activeId) === id) {
      setActiveId(null);
      setActiveMeta(null);
      setMessages([]);
    }
  }, [activeId]);

  useEffect(() => {
    connectChatSocket();
    loadConversations('').then((list) => {
      const pendingId = sessionStorage.getItem('chatOpenConversationId');
      if (pendingId) {
        sessionStorage.removeItem('chatOpenConversationId');
        const meta = list.find((c) => Number(c.id) === Number(pendingId));
        openConversation(Number(pendingId), meta);
        autoOpenedRef.current = true;
        return;
      }
      if (!autoOpenedRef.current && list.length > 0) {
        const firstUnread = list.find((c) => Number(c.unreadCount) > 0);
        if (firstUnread) {
          autoOpenedRef.current = true;
          openConversation(firstUnread.id, firstUnread);
        }
      }
    });

    const onPoll = (e) => {
      const data = e.detail || {};
      setConversations(sortConversations(data.conversations || []));
      setUnreadTotal(data.unreadTotal || 0);
    };
    window.addEventListener('chat:conversations-updated', onPoll);
    return () => window.removeEventListener('chat:conversations-updated', onPoll);
  }, [loadConversations, openConversation]);

  useEffect(() => {
    const t = setTimeout(() => loadConversations(search), 300);
    return () => clearTimeout(t);
  }, [search, loadConversations]);

  useEffect(() => {
    const unsubs = [
      onChatEvent('chat:connected', ({ onlineUserIds }) => {
        setOnlineIds(new Set((onlineUserIds || []).map(Number)));
      }),
      onChatEvent('chat:presence', ({ userId, online }) => {
        const uid = Number(userId);
        if (!uid) return;
        setOnlineIds((prev) => {
          const next = new Set(prev);
          if (online) next.add(uid);
          else next.delete(uid);
          return next;
        });
      }),
      onChatEvent('chat:message', ({ conversationId, message }) => {
        const convId = Number(conversationId);
        const senderId = Number(message.senderId);
        const inList = conversationsRef.current.some((c) => Number(c.id) === convId);

        const patchLast = (c) => {
          if (Number(c.id) !== convId) return c;
          const senderLabel =
            message.senderName || roleLabel(message.senderRole) || c.peerName || c.title;
          return {
            ...c,
            title: c.peerName || senderLabel || c.title,
            peerName: c.peerName || message.senderName || senderLabel,
            peerRole: c.peerRole || message.senderRole || null,
            peerId: c.peerId || (senderId !== myId ? senderId : c.peerId),
            updatedAt: message.createdAt || c.updatedAt,
            lastMessage: {
              body: message.body || (message.attachment ? '📎 Attachment' : ''),
              at: message.createdAt,
              senderId,
              senderName: message.senderName,
              senderRole: message.senderRole,
              isMine: senderId === myId,
            },
            unreadCount:
              convId === Number(activeId) ? 0 : c.unreadCount + (senderId !== myId ? 1 : 0),
          };
        };

        setConversations((prev) => {
          const hasConv = prev.some((c) => Number(c.id) === convId);
          if (!hasConv && senderId !== myId) {
            const senderLabel =
              message.senderName || roleLabel(message.senderRole) || 'New message';
            const incoming = {
              id: convId,
              type: 'direct',
              title: senderLabel,
              peerName: message.senderName || senderLabel,
              peerRole: message.senderRole || null,
              peerId: senderId,
              lastMessage: {
                body: message.body || (message.attachment ? '📎 Attachment' : ''),
                at: message.createdAt,
                senderId,
                senderName: message.senderName,
                senderRole: message.senderRole,
                isMine: false,
              },
              unreadCount: convId === Number(activeId) ? 0 : 1,
              updatedAt: message.createdAt,
            };
            loadConversations(search);
            return sortConversations([incoming, ...prev]);
          }
          return sortConversations(prev.map(patchLast));
        });

        if (convId === Number(activeId)) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === message.id)) return prev;
            return [...prev, message];
          });
          if (senderId !== myId) {
            markChatRead(convId, message.id);
            emitRead(convId, message.id);
          }
        } else if (senderId !== myId) {
          setUnreadTotal((n) => n + 1);
          if (!inList) loadConversations(search);
        }
      }),
      onChatEvent('chat:typing', ({ conversationId, userId, username, isTyping }) => {
        if (Number(conversationId) !== Number(activeId) || Number(userId) === myId) return;
        setTypingUser(isTyping ? username || 'Someone' : null);
      }),
      onChatEvent('chat:read:ack', () => {
        setConversations((prev) =>
          prev.map((c) => (Number(c.id) === Number(activeId) ? { ...c, unreadCount: 0 } : c))
        );
      }),
      onChatEvent('chat:conversation:purged', ({ conversationId }) => {
        closePurgedConversation(conversationId);
        loadConversations(search);
      }),
    ];
    return () => unsubs.forEach((u) => u());
  }, [activeId, myId, search, loadConversations, closePurgedConversation]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingUser]);

  const handleDeleteMessage = async (messageId) => {
    if (
      !window.confirm(
        'Delete this message? It is removed for everyone. ' +
          'If you and the other person have both deleted all messages, the conversation is removed permanently.'
      )
    ) {
      return;
    }
    setError('');
    try {
      const result = await deleteChatMessage(messageId);
      if (result?.conversationPurged) {
        closePurgedConversation(result.conversationId);
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
      }
      loadConversations(search);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDeleteConversation = async () => {
    if (!activeId) return;
    if (
      !window.confirm(
        'Remove this conversation from your inbox and delete only messages you sent? ' +
          'When both of you have cleared your messages, the conversation is deleted permanently from the system.'
      )
    ) {
      return;
    }
    setError('');
    try {
      const result = await deleteChatConversation(activeId);
      if (result?.conversationPurged) {
        closePurgedConversation(result.conversationId);
      } else {
        leaveConversation(activeId);
        setActiveId(null);
        setActiveMeta(null);
        setMessages([]);
      }
      await loadConversations(search);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleSend = async () => {
    if (!activeId || (!draft.trim() && !pendingFile)) return;
    setError('');
    try {
      let attachment = null;
      if (pendingFile) {
        attachment = await uploadChatAttachment(activeId, pendingFile);
        setPendingFile(null);
      }
      const message = await postChatMessage(activeId, {
        body: draft.trim(),
        attachmentPath: attachment?.attachmentPath,
        attachmentName: attachment?.attachmentName,
        attachmentMime: attachment?.attachmentMime,
      });
      setMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
      loadConversations(search);
      setDraft('');
      emitTyping(activeId, false);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDraftChange = (e) => {
    setDraft(e.target.value);
    emitTyping(activeId, true);
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => emitTyping(activeId, false), 1200);
  };

  const startDirect = async (recipientId) => {
    try {
      const conv = await createDirectChat(recipientId);
      setShowNewModal(false);
      await loadConversations(search);
      openConversation(conv.id, conv);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (!showNewModal || userQuery.length < 2) {
      setUserResults([]);
      return;
    }
    const t = setTimeout(() => {
      searchChatUsers(userQuery).then(setUserResults).catch(() => setUserResults([]));
    }, 300);
    return () => clearTimeout(t);
  }, [userQuery, showNewModal]);

  const renderConvItem = (c) => {
    const displayName = conversationDisplayName(c);
    const displayRole = c.peerRole || c.lastMessage?.senderRole;
    const isUnread = Number(c.unreadCount) > 0;
    return (
      <button
        key={c.id}
        type="button"
        className={`chat-conv-item${Number(activeId) === Number(c.id) ? ' active' : ''}${isUnread ? ' unread' : ''}`}
        onClick={() => openConversation(c.id, c)}
      >
        <span className="chat-avatar">
          {initials(displayName)}
        </span>
        <span className="chat-conv-body">
          <span className="chat-conv-top">
            <span className="chat-conv-title-wrap">
              <strong className="chat-conv-title">{displayName}</strong>
              {c.type === 'direct' && displayRole && <RoleBadge role={displayRole} small />}
            </span>
            <time>{formatTime(c.lastMessage?.at || c.updatedAt)}</time>
          </span>
          <span className="chat-conv-preview">{conversationPreview(c)}</span>
        </span>
        {isUnread && <span className="chat-unread">{c.unreadCount}</span>}
      </button>
    );
  };

  const peerIdForOnline = activeMeta?.peerId || activeMeta?.peer?.id;
  const peerOnline =
    activeMeta?.type === 'direct' && peerIdForOnline && onlineIds.has(Number(peerIdForOnline));
  const headerRole = activeMeta?.peer?.role || activeMeta?.peerRole;

  return (
    <div className="chat-page">
      <aside className="chat-sidebar">
        <div className="chat-sidebar-head">
          <h2><FaInbox /> Inbox</h2>
          {unreadTotal > 0 && <span className="chat-badge-total">{unreadTotal}</span>}
          <button type="button" className="chat-new-btn" onClick={() => setShowNewModal(true)}>
            New
          </button>
        </div>
        <div className="chat-search-wrap">
          <FaSearch className="chat-search-icon" />
          <input
            type="search"
            placeholder="Filter your conversations..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="chat-conv-list">
          {loadingList && <p className="chat-muted">Loading inbox...</p>}
          {!loadingList && sortedConversations.length === 0 && (
            <div className="chat-inbox-empty">
              <FaComments size={32} />
              <p>No messages yet</p>
              <span>
                {isEmployee
                  ? 'When Admin, HR, or Payroll contact you, it appears here. Use New to message them.'
                  : 'Start a conversation with the New button, or wait for incoming messages.'}
              </span>
            </div>
          )}
          {!loadingList && unreadConversations.length > 0 && (
            <p className="chat-conv-section-label">Unread — tap to read</p>
          )}
          {!loadingList && sortedConversations.map(renderConvItem)}
        </div>
      </aside>

      <section className="chat-main">
        {!activeId ? (
          <div className="chat-empty">
            <FaInbox size={48} />
            <h3>Your inbox</h3>
            <p>Select a conversation on the left to read messages.</p>
            {unreadTotal > 0 && (
              <button
                type="button"
                className="chat-open-unread-btn"
                onClick={() => {
                  const first = unreadConversations[0] || sortedConversations[0];
                  if (first) openConversation(first.id, first);
                }}
              >
                Open {unreadTotal} unread message{unreadTotal !== 1 ? 's' : ''}
              </button>
            )}
          </div>
        ) : (
          <>
            <header className="chat-header">
              <div className="chat-header-row">
                <div className="chat-header-main">
                  <h3>{conversationDisplayName(activeMeta) || 'Conversation'}</h3>
                  {activeMeta?.type === 'direct' && headerRole && (
                    <RoleBadge role={headerRole} />
                  )}
                </div>
                <button
                  type="button"
                  className="chat-delete-conv-btn"
                  onClick={handleDeleteConversation}
                  title="Remove from your inbox and delete your messages"
                >
                  <FaTrash /> Delete for me
                </button>
              </div>
              <p className="chat-header-status">
                {activeMeta?.type === 'direct' && (
                  <span className={peerOnline ? 'online' : 'offline'}>
                    {peerOnline ? 'Online' : 'Offline'}
                    {headerRole && ` · ${roleLabel(headerRole)}`}
                  </span>
                )}
                {typingUser && <span className="typing"> · {typingUser} is typing…</span>}
              </p>
            </header>

            <div className="chat-messages" role="log">
              {loadingMsgs && <p className="chat-muted">Loading messages...</p>}
              {messages.map((m) => {
                const mine = Number(m.senderId) === myId;
                return (
                  <div key={m.id} className={`chat-bubble-row${mine ? ' mine' : ''}`}>
                    <div className={`chat-bubble${mine ? ' mine' : ''}`}>
                      {!mine && (
                        <span className="chat-sender-meta">
                          <span className="chat-sender-name">{m.senderName}</span>
                          {m.senderRole && <RoleBadge role={m.senderRole} small />}
                        </span>
                      )}
                      {m.body && <p>{m.body}</p>}
                      {m.attachment && (
                        <a
                          href={uploadUrl(m.attachment.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="chat-attachment"
                        >
                          📎 {m.attachment.name || 'Download file'}
                        </a>
                      )}
                      <div className="chat-bubble-footer">
                        <time>{formatTime(m.createdAt)}</time>
                        {mine && (
                          <button
                            type="button"
                            className="chat-delete-msg-btn"
                            onClick={() => handleDeleteMessage(m.id)}
                            title="Delete your message"
                            aria-label="Delete message"
                          >
                            <FaTrash />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {pendingFile && (
              <div className="chat-pending-file">
                <span>{pendingFile.name}</span>
                <button type="button" onClick={() => setPendingFile(null)} aria-label="Remove file">
                  <FaTimes />
                </button>
              </div>
            )}

            <footer className="chat-composer">
              <input
                ref={fileInputRef}
                type="file"
                hidden
                accept=".pdf,.doc,.docx,.txt,image/*"
                onChange={(e) => setPendingFile(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                className="chat-icon-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Attach file"
              >
                <FaPaperclip />
              </button>
              <textarea
                rows={1}
                placeholder="Type a message..."
                value={draft}
                onChange={handleDraftChange}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
              />
              <button type="button" className="chat-send-btn" onClick={handleSend} title="Send">
                <FaPaperPlane />
              </button>
            </footer>
          </>
        )}
        {error && <p className="chat-error">{error}</p>}
      </section>

      {showNewModal && (
        <div className="chat-modal-backdrop" role="presentation" onClick={() => setShowNewModal(false)}>
          <div className="chat-modal" role="dialog" onClick={(e) => e.stopPropagation()}>
            <header>
              <h3>Start a new conversation</h3>
              <button type="button" onClick={() => setShowNewModal(false)} aria-label="Close">
                <FaTimes />
              </button>
            </header>
            <p className="chat-modal-note">
              {isEmployee
                ? 'Search Admin, HR, or Payroll to start a conversation. You cannot message other employees.'
                : 'Search any active employee or staff member to start a direct conversation.'}
            </p>
            <input
              type="search"
              placeholder={isEmployee ? 'Search Admin, HR, or Payroll…' : 'Search staff by name…'}
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
            />
            <ul className="chat-modal-list">
              {userQuery.length >= 2 && userResults.length === 0 && (
                <li className="chat-modal-empty">No matching contacts found.</li>
              )}
              {userResults.map((u) => (
                <li key={u.id}>
                  <button type="button" onClick={() => startDirect(u.id)}>
                    <strong>{u.name}</strong>
                    <span>{ROLE_LABEL[u.role] || u.role}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatPage;
