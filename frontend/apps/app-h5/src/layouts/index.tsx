import { Outlet, useLocation } from '@umijs/max';
import { LoginPrompt } from '@/components/LoginPrompt';
import { TAB_PATHS, TabBar } from '@/components/TabBar';
import styles from './index.less';

export default function MainLayout() {
  const location = useLocation();
  const showTab = TAB_PATHS.includes(location.pathname as (typeof TAB_PATHS)[number]);

  return (
    <div className={`${styles.root} ${showTab ? styles.withTab : ''}`}>
      <div className={styles.content}>
        <Outlet />
      </div>
      {showTab ? <TabBar /> : null}
      <LoginPrompt />
    </div>
  );
}
