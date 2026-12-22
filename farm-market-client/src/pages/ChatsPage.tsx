import { useCallback } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import Conversation from '../components/Conversation';
import { Turning } from '../components/Band';
import { Empty, ErrorNote, Skeletons } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ago } from '../lib/format';
import { useApi } from '../lib/useApi';
import type { Chat, Message } from '../types';

export default function ChatsPage() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const { data, error, reload, setData } = useApi<Chat[]>('/api/chat', 'message');
  const onMessage = useCallback((chatId: string, message: Message) => {
    setData((chats) => {
      const chat = chats.find((c) => c._id === chatId);
      return chat ? [{ ...chat, lastMessage: message, updatedAt: message.timestamp }, ...chats.filter((c) => c !== chat)] : chats;
    });
  }, [setData]);

  return (
    <div className="chats" data-open={conversationId ? '' : undefined}>
      <h1 className="sr-only">Chats</h1>
      <section className="chat-list" aria-label="All chats">
        <h2>Chats</h2>
        <ErrorNote onRetry={reload}>{error}</ErrorNote>
        {!data && !error && <Skeletons className="message-skeleton" />}
        <ul>
          {data?.map((c) => {
            const other = c.participants.find((p) => p._id !== user?._id);
            return (
              <li key={c._id}>
                <NavLink to={`/chat/${c._id}`}>
                  <span><b>{other?.name || 'Closed account'}</b><small>{ago(c.updatedAt)}</small></span>
                  {c.adId && <span className="about">{c.adId.cropName}</span>}
                  <span className="last">{c.lastMessage?.text || 'No messages yet'}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
        {data?.length === 0 && <p className="muted">No chats yet. Start one from a listing or an order.</p>}
      </section>
      {conversationId
        ? <Conversation key={conversationId} id={conversationId} onMessage={onMessage} />
        : <div className="chat-none" data-crop="capsicum"><Turning crop="capsicum" /><Empty title="Pick a chat">Messages arrive here as they are sent.</Empty></div>}
    </div>
  );
}
