import { history, useLocation } from '@umijs/max';
import { Toast } from 'antd-mobile';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { http } from '@/api';
import { requireAuth } from '@/utils/nav';
import styles from './play.less';

type ChatTurn = { role: string; text: string; answer?: string | null };
type SessionView = {
  sessionId: string;
  title: string;
  difficulty?: string;
  caseNo?: string;
  surface: string;
  phase: string;
  messages: ChatTurn[];
  facts: string[];
  rejected: string[];
  doubts: string[];
  hintsLeft: number;
  solved?: boolean | null;
  bottom?: string | null;
  judgeFeedback?: string | null;
};

function qs(search: string) {
  return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
}

function displayAnswer(answer?: string | null) {
  if (!answer) return '';
  if (answer === '无关') return '与此无关';
  return answer;
}

function hostNote(text: string, answer?: string | null) {
  if (!answer) return text;
  return text
    .replace(/^主持人：\s*(是|不是|无关|与此无关)。?/u, '')
    .replace(/^主持人：\s*/u, '')
    .trim();
}

export default function TurtleSoupPlayPage() {
  const location = useLocation();
  const sessionId = useMemo(() => qs(location.search).get('session') || '', [location.search]);
  const [session, setSession] = useState<SessionView | null>(null);
  const [question, setQuestion] = useState('');
  const [solution, setSolution] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'ask' | 'solve'>('ask');
  const listRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    if (!sessionId) return;
    const ok = await requireAuth();
    if (!ok) return;
    try {
      const next = await http.get<SessionView>(`/api/cocktail/games/turtle-soup/sessions/${sessionId}`);
      setSession(next);
    } catch (e) {
      Toast.show({ content: e instanceof Error ? e.message : '加载对局失败' });
      history.replace('/games/turtle-soup');
    }
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [session?.messages?.length]);

  async function run(action: () => Promise<SessionView>) {
    if (busy) return null;
    setBusy(true);
    try {
      const next = await action();
      setSession(next);
      return next;
    } catch (e) {
      Toast.show({ content: e instanceof Error ? e.message : '操作失败' });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function onAsk() {
    const q = question.trim();
    if (!q || !sessionId) return;
    setQuestion('');
    await run(() =>
      http.post<SessionView>(`/api/cocktail/games/turtle-soup/sessions/${sessionId}/ask`, {
        question: q,
      }),
    );
  }

  async function onHint() {
    if (!sessionId) return;
    await run(() => http.post<SessionView>(`/api/cocktail/games/turtle-soup/sessions/${sessionId}/hint`));
  }

  async function onSolve() {
    const answer = solution.trim();
    if (!answer || !sessionId) return;
    const next = await run(() =>
      http.post<SessionView>(`/api/cocktail/games/turtle-soup/sessions/${sessionId}/solve`, {
        answer,
      }),
    );
    if (next?.solved) {
      Toast.show({ content: '卷宗核验通过，汤底已开封' });
    }
  }

  async function onReveal() {
    if (!sessionId) return;
    await run(() =>
      http.post<SessionView>(`/api/cocktail/games/turtle-soup/sessions/${sessionId}/reveal`),
    );
  }

  const askCount = useMemo(
    () => (session?.messages || []).filter((m) => m.role === 'user' && !m.text.startsWith('【提交推理】')).length,
    [session?.messages],
  );

  if (!session) {
    return (
      <div className={styles.page}>
        <div className={styles.loading}>卷宗调取中…</div>
      </div>
    );
  }

  const revealed = session.phase === 'revealed' || !!session.bottom;

  return (
    <div className={styles.page} data-fullpage="true">
      <div className={styles.sheet}>
        <header className={styles.header}>
          <button type="button" className={styles.back} onClick={() => history.back()} aria-label="返回">
            ‹
          </button>
          <span className={styles.vol}>卷四</span>
          <h1 className={styles.title}>问案笔录</h1>
          <span className={styles.en}>INTERROGATION RECORD</span>
        </header>

        <div className={styles.main}>
          <section className={styles.caseBar}>
            <span className={styles.caseNo}>{session.caseNo || '第001号'}</span>
            <p className={styles.surface}>
              <em>汤面</em>
              <span> / {session.surface}</span>
            </p>
            <span className={styles.diff}>{session.difficulty || '入门'}</span>
          </section>

          <div className={styles.statusBar}>
            <span>提问次数 / {askCount}</span>
            <span>卷宗状态 / {revealed ? '已结案' : '问案中'}</span>
            <span className={styles.rule}>判词仅有三态：是 / 不是 / 与此无关</span>
          </div>

          <div className={styles.ledger} ref={listRef}>
            {(session.messages || []).map((m, idx) => {
              if (m.role === 'user') {
                const isSolve = m.text.startsWith('【提交推理】');
                return (
                  <div key={`u-${idx}`} className={styles.askBlock}>
                    <div className={styles.askBubble}>
                      {isSolve ? m.text.replace(/^【提交推理】/, '') : m.text}
                    </div>
                  </div>
                );
              }

              if (m.answer) {
                const ans = displayAnswer(m.answer);
                const note = hostNote(m.text, m.answer) || (ans === '与此无关' ? '无法回答，与汤底无关。' : '');
                return (
                  <div key={`j-${idx}`} className={styles.judgeRow}>
                    <span className={styles.judgeLabel}>判</span>
                    <span className={styles.stamp} data-ans={ans}>
                      {ans}
                    </span>
                    {note ? <span className={styles.judgeNote}>{note}</span> : null}
                  </div>
                );
              }

              if (m.text.startsWith('提示：')) {
                return (
                  <div key={`h-${idx}`} className={styles.recordRow}>
                    <span className={styles.recordTag}>提示</span>
                    <span className={styles.recordText}>{m.text.replace(/^提示：/, '')}</span>
                  </div>
                );
              }

              return (
                <div key={`r-${idx}`} className={styles.recordRow}>
                  <span className={styles.recordTag}>笔录</span>
                  <span className={styles.recordText}>{m.text}</span>
                </div>
              );
            })}

            {revealed ? (
              <div className={styles.bottomSeal}>
                <div className={styles.bottomLabel}>汤底 · 开封</div>
                <p>{session.bottom}</p>
                {session.judgeFeedback ? <p className={styles.feedback}>{session.judgeFeedback}</p> : null}
                <button
                  type="button"
                  className={styles.darkBtn}
                  onClick={() => history.replace('/games/turtle-soup')}
                >
                  另选卷宗
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {!revealed ? (
          <footer className={styles.footer}>
            <div className={styles.tabs}>
              <button
                type="button"
                className={styles.tab}
                data-on={tab === 'ask' ? '1' : '0'}
                onClick={() => setTab('ask')}
              >
                提问
              </button>
              <button
                type="button"
                className={styles.tab}
                data-on={tab === 'solve' ? '1' : '0'}
                onClick={() => setTab('solve')}
              >
                直接作答
              </button>
            </div>

            {tab === 'ask' ? (
              <>
                <input
                  className={styles.input}
                  value={question}
                  maxLength={200}
                  placeholder="就汤面提问……只能得到「是 / 不是 / 与此无关」"
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void onAsk();
                  }}
                />
                <div className={styles.btnRow}>
                  <button type="button" className={styles.darkBtn} disabled={busy} onClick={() => void onAsk()}>
                    提问
                  </button>
                  <button
                    type="button"
                    className={styles.lightBtn}
                    disabled={busy || session.hintsLeft <= 0}
                    onClick={() => void onHint()}
                  >
                    提示
                  </button>
                  <button type="button" className={styles.dangerBtn} disabled={busy} onClick={() => void onReveal()}>
                    放弃，看汤底
                  </button>
                </div>
              </>
            ) : (
              <>
                <textarea
                  className={styles.textarea}
                  rows={3}
                  value={solution}
                  placeholder="呈上完整推理：人物为何如此，事情如何发生…"
                  onChange={(e) => setSolution(e.target.value)}
                />
                <div className={styles.btnRow}>
                  <button type="button" className={styles.darkBtn} disabled={busy} onClick={() => void onSolve()}>
                    呈交推理
                  </button>
                  <button type="button" className={styles.dangerBtn} disabled={busy} onClick={() => void onReveal()}>
                    放弃，看汤底
                  </button>
                </div>
              </>
            )}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
