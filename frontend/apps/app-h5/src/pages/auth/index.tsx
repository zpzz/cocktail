import { signedIn } from '@cocktail/shared';
import { history } from '@umijs/max';
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { authService } from '@/api';
import { resolveLoginPrompt } from '@/auth/loginGate';
import { savePersistedAuth } from '@/auth/storage';
import type { AppDispatch } from '@/store';
import styles from './index.less';

type Mode = 'login' | 'register';

export default function AuthPage() {
  const dispatch = useDispatch<AppDispatch>();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    const user = username.trim();
    const pass = password;
    if (!user || !pass) {
      setError('请输入用户名和密码');
      return;
    }
    if (mode === 'register' && pass.length < 6) {
      setError('密码至少 6 位');
      return;
    }

    setBusy(true);
    setError('');
    try {
      if (mode === 'register') {
        await authService.register({
          username: user,
          password: pass,
          nickname: nickname.trim() || undefined,
        });
      }
      const tokens = await authService.login({ username: user, password: pass });
      const displayName = nickname.trim() || user;
      const session = {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        username: user,
        nickname: displayName,
        avatarUrl: tokens.avatarUrl ?? null,
      };
      await savePersistedAuth(session);
      dispatch(signedIn(session));
      resolveLoginPrompt(true);
      history.replace('/home');
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.brand}>酒方</div>
      <div className={styles.brandEn}>JIUFANG</div>
      <div className={`muted ${styles.subtitle}`}>
        {mode === 'login' ? '登录后开始对话与酒柜管理' : '创建账号，解锁个性化推荐'}
      </div>

      <div className={styles.form}>
        <input
          className="input"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="用户名"
          autoCapitalize="none"
          autoCorrect="off"
          disabled={busy}
        />
        {mode === 'register' ? (
          <input
            className="input"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="昵称（可选）"
            disabled={busy}
          />
        ) : null}
        <input
          className="input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="密码"
          disabled={busy}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              void submit();
            }
          }}
        />

        {error ? <div className="error">{error}</div> : null}

        <button type="button" className="btn-primary" disabled={busy} onClick={() => void submit()}>
          {busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并登录'}
        </button>

        <button
          type="button"
          className={`btn-ghost ${styles.toggle}`}
          disabled={busy}
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setError('');
          }}
        >
          {mode === 'login' ? '没有账号？去注册' : '已有账号？去登录'}
        </button>

        <button
          type="button"
          className={styles.skip}
          disabled={busy}
          onClick={() => {
            resolveLoginPrompt(false);
            history.replace('/home');
          }}
        >
          先逛逛
        </button>
      </div>
    </div>
  );
}
