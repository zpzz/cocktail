import { history, useLocation } from '@umijs/max';
import tabCabinet from '@/assets/images/tab-cabinet.png';
import tabCabinetActive from '@/assets/images/tab-cabinet-active.png';
import tabHome from '@/assets/images/tab-home.png';
import tabHomeActive from '@/assets/images/tab-home-active.png';
import tabProfile from '@/assets/images/tab-profile.png';
import tabProfileActive from '@/assets/images/tab-profile-active.png';
import tabWorkbench from '@/assets/images/tab-workbench.png';
import tabWorkbenchActive from '@/assets/images/tab-workbench-active.png';
import styles from './index.less';

const TABS = [
  {
    path: '/home',
    label: '首页',
    icon: tabHome,
    iconActive: tabHomeActive,
  },
  {
    path: '/workbench',
    label: '工作台',
    icon: tabWorkbench,
    iconActive: tabWorkbenchActive,
  },
  {
    path: '/cabinet',
    label: '酒柜',
    icon: tabCabinet,
    iconActive: tabCabinetActive,
  },
  {
    path: '/profile',
    label: '我的',
    icon: tabProfile,
    iconActive: tabProfileActive,
  },
] as const;

export function TabBar() {
  const location = useLocation();
  const pathname = location.pathname;

  return (
    <nav className={styles.tabBar}>
      {TABS.map((tab) => {
        const active = pathname === tab.path || pathname.startsWith(`${tab.path}/`);
        return (
          <button
            key={tab.path}
            type="button"
            className={`${styles.item} ${active ? styles.active : ''}`}
            onClick={() => history.push(tab.path)}
          >
            <img
              className={styles.icon}
              src={active ? tab.iconActive : tab.icon}
              alt=""
            />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export const TAB_PATHS = TABS.map((t) => t.path);
