import { history } from '@umijs/max';
import { useEffect, useState } from 'react';
import {
  resolveLoginPrompt,
  resolveLoginPromptKeepPending,
  subscribeLoginPrompt,
} from '../../auth/loginGate';
import styles from './index.less';

export function LoginPrompt() {
  const [visible, setVisible] = useState(false);

  useEffect(() => subscribeLoginPrompt(setVisible), []);

  if (!visible) {
    return null;
  }

  return (
    <div className={styles.mask} onClick={() => resolveLoginPrompt(false)}>
      <div
        className={styles.dialog}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className={styles.title}>登录酒方</div>
        <div className={styles.desc}>
          登录后同步酒柜、酒单与特调；头像和昵称可在「我的」页完善。
        </div>
        <button
          type="button"
          className={`btn-primary ${styles.btn}`}
          onClick={() => {
            resolveLoginPromptKeepPending();
            history.push('/auth');
          }}
        >
          去登录
        </button>
        <button
          type="button"
          className={`btn-ghost ${styles.btn}`}
          onClick={() => resolveLoginPrompt(false)}
        >
          暂不登录
        </button>
      </div>
    </div>
  );
}
