import { signedIn } from '@cocktail/shared';
import { history } from '@umijs/max';
import { Toast } from 'antd-mobile';
import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { resolveAssetUrl } from '@/adapters/apiBase';
import { authService } from '@/api';
import { openLoginPrompt } from '@/auth/loginGate';
import { performSignOut } from '@/auth/session';
import { savePersistedAuth } from '@/auth/storage';
import type { RootState } from '@/store';
import { store } from '@/store';
import { requireAuth } from '@/utils/nav';
import styles from './index.less';

export default function ProfilePage() {
  const auth = useSelector((s: RootState) => s.auth);
  const loggedIn = Boolean(auth.accessToken);
  const displayName = loggedIn ? auth.nickname || '用户' : '游客';
  const avatarUrl = resolveAssetUrl(auth.avatarUrl);
  const initial = displayName.trim().charAt(0) || '?';
  const subtitle = loggedIn
    ? '点击可修改资料'
    : '登录后同步酒柜与酒单';

  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftNickname, setDraftNickname] = useState('');

  useEffect(() => {
    if (loggedIn) {
      setDraftNickname(auth.nickname && auth.nickname !== '微信用户' ? auth.nickname : '');
    } else {
      setEditing(false);
    }
  }, [loggedIn, auth.nickname]);

  const goMenus = useCallback(async () => {
    if (!(await requireAuth())) return;
    history.push('/menus');
  }, []);

  const goCustoms = useCallback(async () => {
    if (!(await requireAuth())) return;
    history.push('/customs');
  }, []);

  const goGames = useCallback(async () => {
    if (!(await requireAuth())) return;
    history.push('/games');
  }, []);

  async function saveProfile() {
    const nickname = draftNickname.trim();
    if (!nickname) {
      Toast.show({ content: '请填写昵称' });
      return;
    }
    setBusy(true);
    try {
      const user = await authService.updateProfile({
        nickname,
        avatarUrl: auth.avatarUrl || undefined,
      });
      const current = store.getState().auth;
      const session = {
        accessToken: current.accessToken!,
        refreshToken: current.refreshToken!,
        username: user.username || current.username || 'user',
        nickname: user.nickname || nickname,
        avatarUrl: user.avatarUrl ?? current.avatarUrl,
      };
      await savePersistedAuth(session);
      store.dispatch(signedIn(session));
      setEditing(false);
      Toast.show({ content: '已保存' });
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message.slice(0, 40) : '保存失败' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`page ${styles.profile}`}>
      <button
        type="button"
        className={`card row gap-md ${styles.identity}`}
        onClick={() => {
          if (!loggedIn) {
            void openLoginPrompt();
            return;
          }
          setEditing(true);
        }}
      >
        <div className={styles.avatar}>
          {avatarUrl ? (
            <img className={styles.avatarImg} src={avatarUrl} alt="" />
          ) : (
            <span className={styles.avatarText}>{initial}</span>
          )}
        </div>
        <div className="flex1">
          <div className={styles.identityName}>{displayName}</div>
          <div className="muted">{subtitle}</div>
        </div>
      </button>

      {editing && loggedIn ? (
        <div className={`card ${styles.edit}`}>
          <div className="section-label">完善资料</div>
          <div className={`muted ${styles.editHint}`}>填写昵称后保存，头像可后续完善。</div>
          <input
            className="input"
            value={draftNickname}
            onChange={(e) => setDraftNickname(e.target.value)}
            placeholder="填写昵称"
            disabled={busy}
          />
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() => void saveProfile()}
          >
            保存
          </button>
        </div>
      ) : null}

      <div className="section-label">收藏</div>

      <button type="button" className={`card row gap-md ${styles.menuEntry}`} onClick={() => void goMenus()}>
        <div className={styles.menuIcon}>酒</div>
        <div className="flex1">
          <div className={styles.menuTitle}>酒单</div>
          <div className={`muted ${styles.menuSub}`}>用库存生成并保存的配方单</div>
        </div>
        <span className={`muted ${styles.chevron}`}>›</span>
      </button>

      <button type="button" className={`card row gap-md ${styles.menuEntry}`} onClick={() => void goCustoms()}>
        <div className={styles.menuIcon}>特</div>
        <div className="flex1">
          <div className={styles.menuTitle}>特调</div>
          <div className={`muted ${styles.menuSub}`}>工作台生成的专属配方卡片</div>
        </div>
        <span className={`muted ${styles.chevron}`}>›</span>
      </button>

      <div className="section-label">娱乐</div>

      <button type="button" className={`card row gap-md ${styles.menuEntry}`} onClick={() => void goGames()}>
        <div className={styles.menuIcon}>玩</div>
        <div className="flex1">
          <div className={styles.menuTitle}>小游戏</div>
          <div className={`muted ${styles.menuSub}`}>你画我猜 / 海龟汤 / 摇骰子</div>
        </div>
        <span className={`muted ${styles.chevron}`}>›</span>
      </button>

      {!loggedIn ? (
        <button
          type="button"
          className={`btn-primary ${styles.login}`}
          disabled={busy}
          onClick={() => history.push('/auth')}
        >
          去登录
        </button>
      ) : (
        <button
          type="button"
          className={`btn-danger ${styles.logout}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await performSignOut(store.dispatch);
              Toast.show({ content: '已退出' });
            } finally {
              setBusy(false);
            }
          }}
        >
          退出登录
        </button>
      )}
    </div>
  );
}
