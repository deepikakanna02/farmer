import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import api, { errorMessage } from '../services/api';
import { ask, getSocket } from '../lib/socket';
import { useAuth } from '../context/AuthContext';

type Message = {
  _id?: string;
  senderId?: string | { _id?: string; name?: string; role?: string };
  text: string;
  timestamp?: string;
};

type Chat = {
  _id: string;
  participants?: { _id?: string; name?: string; role?: string }[];
  messages: Message[];
};

function ChatPage() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const [chat, setChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!conversationId) return;
    let active = true;
    const socket = getSocket();

    const load = async () => {
      try {
        const { data } = await api.get(`/api/chat/${conversationId}`);
        if (!active) return;
        setChat(data.data);
        setMessages(data.data.messages);
        setError('');
      } catch (err) {
        if (active) setError(errorMessage(err, 'Could not load this chat'));
      } finally {
        if (active) setLoading(false);
      }
    };

    // Join first, then load, so a message sent in between is not missed. Runs again after a reconnect.
    const join = () => {
      ask('joinChat', conversationId)
        .then((ack) => { if (!ack.ok && active) setError(ack.message || 'Could not join this chat'); })
        .catch(() => {})
        .finally(load);
    };

    const receive = (message: Message & { conversationId: string }) => {
      if (message.conversationId !== conversationId) return;
      setMessages((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message]));
    };

    socket.on('connect', join);
    socket.on('receiveMessage', receive);
    if (socket.connected) join();
    else load();

    return () => {
      active = false;
      socket.off('connect', join);
      socket.off('receiveMessage', receive);
      if (socket.connected) socket.emit('leaveChat', conversationId);
    };
  }, [conversationId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const getSenderId = (senderId: Message['senderId']): string => {
    if (!senderId) return '';
    if (typeof senderId === 'string') return senderId;
    return senderId._id || '';
  };

  const getSenderName = (senderId: Message['senderId']): string => {
    if (!senderId) return 'Unknown';
    if (typeof senderId === 'string') return 'User';
    return senderId.name || 'User';
  };

  const isMine = (senderId: Message['senderId']): boolean =>
    !!user && getSenderId(senderId) === user._id;

  const onSend = async () => {
    if (!conversationId || !text.trim()) return;
    setSending(true); setError('');
    try {
      const { data } = await api.post('/api/chat/message', { conversationId, text: text.trim() });
      setText('');
      setMessages((prev) => (prev.some((m) => m._id === data.data._id) ? prev : [...prev, data.data]));
    } catch (err) {
      setError(errorMessage(err, 'Failed to send message'));
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); }
  };

  if (loading) return <p className="home-state loading"><span className="spinner" /> Loading chat...</p>;
  if (error && !chat) return <p className="home-state error">{error}</p>;

  return (
    <div className="chat-shell">
      <div className="chat-header">
        <h2>{chat?.participants?.find((p) => p._id !== user?._id)?.name || 'Conversation'}</h2>
        {error && <p className="home-state error" style={{ marginTop: 8 }}>{error}</p>}
      </div>

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="home-state" style={{ margin: 'auto', textAlign: 'center', padding: '48px 24px' }}>
            <p className="empty-state-title">No messages yet</p>
            <p className="empty-state-desc">Start the conversation below.</p>
          </div>
        ) : (
          messages.map((message, index) => {
            const mine = isMine(message.senderId);
            return (
              <div key={message._id || index} className={`chat-bubble-wrap ${mine ? 'mine' : ''}`}>
                {!mine && <span className="chat-sender">{getSenderName(message.senderId)}</span>}
                <div className={`chat-bubble ${mine ? 'mine' : ''}`}>{message.text}</div>
                {message.timestamp && (
                  <span className="chat-time">
                    {new Date(message.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="chat-input-row">
        <input
          className="form-input"
          type="text"
          placeholder="Type a message and press Enter to send"
          aria-label="Message"
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={sending}
        />
        <button
          className="primary-btn"
          type="button"
          onClick={onSend}
          disabled={sending || !text.trim()}
          style={{ width: 'auto' }}
        >
          {sending
            ? <><span className="spinner" style={{ borderTopColor: '#fff' }} /> Sending</>
            : 'Send'
          }
        </button>
      </div>
    </div>
  );
}

export default ChatPage;
