import { history } from '@umijs/max';
import { Toast } from 'antd-mobile';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { store } from '@/store';
import { requireAuth } from '@/utils/nav';
import styles from './index.less';

export default function DrawGuessLobbyPage() {
  const auth = store.getState().auth;
  const defaultName = useMemo(
    () => auth.nickname || auth.username || '玩家',
    [auth.nickname, auth.username],
  );
  const [nickname, setNickname] = useState(defaultName);
  const [roomCode, setRoomCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function ensureLogin() {
    return requireAuth();
  }

  async function goCreate() {
    if (busy) return;
    const ok = await ensureLogin();
    if (!ok) return;
    const name = nickname.trim() || '玩家';
    setBusy(true);
    try {
      history.push(`/drawguess/room?mode=create&nickname=${encodeURIComponent(name)}`);
    } finally {
      setBusy(false);
    }
  }

  async function goJoin() {
    if (busy) return;
    const code = roomCode.trim();
    if (!/^\d{4}$/.test(code)) {
      Toast.show({ content: '请输入 4 位房间号' });
      return;
    }
    const ok = await ensureLogin();
    if (!ok) return;
    const name = nickname.trim() || '玩家';
    setBusy(true);
    try {
      history.push(
        `/drawguess/room?mode=join&room=${encodeURIComponent(code)}&nickname=${encodeURIComponent(name)}`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader title="你画我猜" />
      <div className={styles.body}>
        <div className={`card ${styles.hero}`}>
          <div className={styles.heroTitle}>四位房号，开黑你画我猜</div>
          <div className={`muted ${styles.heroSub}`}>
            创建房间发给朋友，或输入房间号加入。画手作画，其他人聊天猜词。
          </div>
        </div>

        <label className={`muted ${styles.label}`}>昵称</label>
        <input
          className="input"
          value={nickname}
          maxLength={16}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="怎么称呼你"
        />

        <button type="button" className="btn-primary" disabled={busy} onClick={() => void goCreate()}>
          创建房间
        </button>

        <div className={styles.divider}>
          <span>或加入已有房间</span>
        </div>

        <input
          className={`input ${styles.codeInput}`}
          value={roomCode}
          inputMode="numeric"
          maxLength={4}
          onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="输入 4 位房间号"
        />
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => void goJoin()}>
          加入房间
        </button>
      </div>
    </div>
  );
}
