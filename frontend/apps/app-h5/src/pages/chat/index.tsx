import {
  CHAT_WELCOME_TEXT,
  createChatMessage,
  createThreadId,
  reduceAssistantMessage,
  type ChatMessage,
} from '@cocktail/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveMediaUrl } from '@/adapters/apiBase';
import { chatService } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { requireAuth } from '@/utils/nav';
import logoUrl from '@/assets/images/jiufang-logo.png';
import styles from './index.less';

export default function ChatPage() {
  const threadId = useMemo(() => createThreadId(), []);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'welcome', role: 'assistant', text: CHAT_WELCOME_TEXT },
  ]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function send() {
    const message = draft.trim();
    if (!message || sending) return;
    if (!(await requireAuth())) return;

    const userMessage = createChatMessage('user', message);
    const assistantId = `assistant-${Date.now()}`;
    const assistantMessage = createChatMessage('assistant', '', assistantId);
    assistantMessage.status = '正在检索配方…';
    setDraft('');
    setSending(true);
    setMessages((prev) => [...prev, userMessage, assistantMessage]);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await chatService.stream(
        { threadId, message, attachCabinet: true },
        (event) => {
          if (event.type === 'error') throw new Error(event.message);
          setMessages((prev) =>
            prev.map((item) =>
              item.id === assistantId ? reduceAssistantMessage(item, event) : item,
            ),
          );
        },
        controller.signal,
      );
    } catch (error) {
      const text = error instanceof Error ? error.message : '对话失败';
      setMessages((prev) =>
        prev.map((item) =>
          item.id === assistantId
            ? { ...item, error: text, status: undefined, imageLoading: false }
            : item,
        ),
      );
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  }

  const canSend = Boolean(draft.trim()) && !sending;

  return (
    <div className={styles.chat}>
      <PageHeader title="AI 问答" />
      <div className={styles.list} ref={listRef}>
        {messages.map((msg) => (
          <Bubble key={msg.id} message={msg} />
        ))}
      </div>
      <div className={styles.composer}>
        <input
          className={styles.composerInput}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="请输入你的问题…"
          disabled={sending}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void send();
          }}
        />
        <button
          type="button"
          className={`${styles.send} ${canSend ? '' : styles.sendOff}`}
          disabled={!canSend}
          onClick={() => void send()}
        >
          {sending ? '…' : '发送'}
        </button>
      </div>
    </div>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  const genUrl = message.generatedImageUrl
    ? resolveMediaUrl(message.generatedImageUrl)
    : '';

  if (isUser) {
    return (
      <div className={`${styles.msg} ${styles.msgUser}`}>
        <div className={`${styles.bubble} ${styles.bubbleUser}`}>
          <div className={styles.body}>{message.text}</div>
        </div>
      </div>
    );
  }

  return (
    <div className={`${styles.msg} ${styles.msgBot}`}>
      <img className={styles.avatar} src={logoUrl} alt="" />
      <div className={`${styles.bubble} ${styles.bubbleBot}`}>
        {message.sources && message.sources.length > 0 ? (
          <div className={styles.sources}>
            <span className={`muted ${styles.sourceLabel}`}>
              {message.sourceRole === 'reference' ? '参考配方' : '库内配方'}
            </span>
            {message.sources.map((source) => (
              <span key={source.id} className={styles.sourceChip}>
                {source.name}
              </span>
            ))}
          </div>
        ) : null}
        {genUrl ? <img className={styles.photo} src={genUrl} alt="" /> : null}
        {message.imageLoading ? (
          <div className={`muted ${styles.status}`}>正在生成特调配图…</div>
        ) : null}
        {message.status && !message.text ? (
          <div className={`muted ${styles.status}`}>{message.status}</div>
        ) : null}
        {message.text ? <div className={styles.body}>{message.text}</div> : null}
        {message.error ? <div className="error">{message.error}</div> : null}
      </div>
    </div>
  );
}
