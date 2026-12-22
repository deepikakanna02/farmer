import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, SendHorizontal } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { date, time } from '../lib/format';
import { ask, getSocket } from '../lib/socket';
import api, { errorMessage } from '../services/api';
import type { Chat, Message } from '../types';
import { Button, ErrorNote, Skeletons } from './ui';

const addOnce = (list: Message[], m: Message) => (list.some((x) => x._id === m._id) ? list : [...list, m]);

export default function Conversation({ id, onMessage }: { id: string; onMessage: (chatId: string, m: Message) => void }) {
  const { user } = useAuth();
  const [chat, setChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const socket = getSocket();
    const load = async () => {
      try {
        const { data } = await api.get(`/api/chat/${id}`);
        if (!active) return;
        setChat(data.data);
        setMessages(data.data.messages);
        setError('');
      } catch (err) {
        if (active) setError(errorMessage(err, 'Could not load this chat. Try again.'));
      }
    };
    // Join first, then load, so a message sent in between is not missed. Runs again after a reconnect.
    const join = () => {
      ask('joinChat', id)
        .then((ack) => { if (!ack.ok && active) setError(ack.message || 'Could not join this chat'); })
        .catch(() => {})
        .finally(load);
    };
    const receive = (message: Message & { conversationId: string }) => {
      if (message.conversationId !== id) return;
      setMessages((prev) => addOnce(prev, message));
      onMessage(id, message);
    };
    socket.on('connect', join);
    socket.on('receiveMessage', receive);
    if (socket.connected) join(); else load();
    return () => {
      active = false;
      socket.off('connect', join);
      socket.off('receiveMessage', receive);
      if (socket.connected) socket.emit('leaveChat', id);
    };
  }, [id, onMessage]);

  // Scroll the message list only. scrollIntoView would move the whole page as well.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const onSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      const { data } = await api.post('/api/chat/message', { conversationId: id, text: text.trim() });
      setText('');
      setMessages((prev) => addOnce(prev, data.data));
      onMessage(id, data.data);
    } catch (err) {
      setError(errorMessage(err, 'The message was not sent. Try again.'));
    } finally {
      setSending(false);
      input.current?.focus();
    }
  };

  const other = chat?.participants.find((p) => p._id !== user?._id);
  return (
    <section className="conversation" aria-label={other ? `Chat with ${other.name}` : 'Chat'}>
      <header>
        <Link to="/chats" className="icon-btn only-small" aria-label="All chats"><ArrowLeft size={20} /></Link>
        <div>
          <h2>{other?.name || (chat ? 'Closed account' : 'Chat')}</h2>
          {chat?.adId && <Link to={`/ads/${chat.adId._id}`}>About {chat.adId.cropName}</Link>}
        </div>
      </header>
      <ErrorNote>{error}</ErrorNote>
      <div className="messages" ref={scroller} role="log" aria-label="Messages" tabIndex={0}>
        {!chat && !error && <Skeletons className="message-skeleton" />}
        {chat && messages.length === 0 && <p className="muted">No messages yet. Say what you need and when.</p>}
        {messages.map((m, i) => {
          const mine = m.senderId?._id === user?._id;
          const newDay = i === 0 || date(messages[i - 1].timestamp) !== date(m.timestamp);
          return (
            <div key={m._id} className={mine ? 'message mine' : 'message'}>
              {newDay && <span className="day">{date(m.timestamp)}</span>}
              <p>{m.text}</p>
              <time dateTime={m.timestamp}>{time(m.timestamp)}</time>
            </div>
          );
        })}
      </div>
      <form onSubmit={onSend}>
        <input ref={input} aria-label="Message" placeholder="Write a message" autoComplete="off" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} disabled={!chat} />
        <Button type="submit" busy={sending} disabled={!text.trim()} aria-label="Send">{!sending && <SendHorizontal size={18} aria-hidden="true" />}</Button>
      </form>
    </section>
  );
}
