import { history } from '@umijs/max';
import styles from './index.less';

type Props = {
  title: string;
  showBack?: boolean;
  right?: React.ReactNode;
};

export function PageHeader({ title, showBack = true, right }: Props) {
  return (
    <header className={styles.header}>
      <div className={styles.left}>
        {showBack ? (
          <button
            type="button"
            className={styles.back}
            onClick={() => history.back()}
            aria-label="返回"
          >
            ‹
          </button>
        ) : (
          <span className={styles.spacer} />
        )}
      </div>
      <h1 className={styles.title}>{title}</h1>
      <div className={styles.right}>{right || <span className={styles.spacer} />}</div>
    </header>
  );
}
