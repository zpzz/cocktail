import { history } from '@umijs/max';
import { Toast } from 'antd-mobile';
import { useCallback, useEffect, useState } from 'react';
import { http } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import { requireAuth } from '@/utils/nav';
import styles from './index.less';

type PuzzleCard = {
  id: string;
  title: string;
  difficulty: string;
  surfacePreview: string;
};

export default function TurtleSoupListPage() {
  const [items, setItems] = useState<PuzzleCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await http.get<{ items: PuzzleCard[] }>('/api/cocktail/games/turtle-soup/puzzles');
      setItems(res?.items || []);
    } catch (e) {
      Toast.show({ content: e instanceof Error ? e.message : '加载失败' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function start(puzzleId: string) {
    if (busyId) return;
    const ok = await requireAuth();
    if (!ok) return;
    setBusyId(puzzleId);
    try {
      const session = await http.post<{ sessionId: string }>('/api/cocktail/games/turtle-soup/sessions', {
        puzzleId,
      });
      history.push(`/games/turtle-soup/play?session=${encodeURIComponent(session.sessionId)}`);
    } catch (e) {
      Toast.show({ content: e instanceof Error ? e.message : '开局失败' });
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader title="海龟汤" />
      <div className={styles.body}>
        <div className={`card ${styles.hero}`}>
          <div className={styles.heroTitle}>读汤面，问主持人，推真相</div>
          <div className={`muted ${styles.heroSub}`}>
            AI 主持人只回答「是 / 不是 / 无关」。整理线索后提交完整推理，再揭开汤底。
          </div>
        </div>
        {loading ? <div className="muted">加载题库…</div> : null}
        <div className={styles.list}>
          {items.map((p) => (
            <div key={p.id} className={`card ${styles.item}`}>
              <div className={styles.row}>
                <div className={styles.title}>{p.title}</div>
                <span className={styles.diff}>{p.difficulty}</span>
              </div>
              <div className={`muted ${styles.preview}`}>{p.surfacePreview}</div>
              <button
                type="button"
                className="btn-primary"
                disabled={!!busyId}
                onClick={() => void start(p.id)}
              >
                {busyId === p.id ? '开局中…' : '开始推理'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
