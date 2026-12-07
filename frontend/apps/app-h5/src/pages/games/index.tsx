import { history } from '@umijs/max';
import { PageHeader } from '@/components/PageHeader';
import styles from './index.less';

const GAMES = [
  {
    key: 'drawguess',
    title: '你画我猜',
    sub: '四位房号开黑，画手作画全员同步',
    path: '/drawguess',
  },
  {
    key: 'turtle-soup',
    title: '海龟汤',
    sub: '读汤面提问，AI 主持回答是/不是/无关',
    path: '/games/turtle-soup',
  },
  {
    key: 'dice',
    title: '摇骰子',
    sub: '真 3D CSS 立体骰子，1~5 颗随便摇',
    path: '/games/dice',
  },
];

export default function GamesHubPage() {
  return (
    <div className={styles.page}>
      <PageHeader title="小游戏" />
      <div className={styles.body}>
        <div className={`muted ${styles.intro}`}>
          选一个玩法：你画我猜多人开黑，海龟汤单人推理解谜，摇骰子本地 3D 娱乐。
        </div>
        <div className={styles.list}>
          {GAMES.map((g) => (
            <button
              key={g.key}
              type="button"
              className={`card ${styles.card}`}
              onClick={() => history.push(g.path)}
            >
              <div className={styles.title}>{g.title}</div>
              <div className={`muted ${styles.sub}`}>{g.sub}</div>
              <div className={styles.go}>进入 ›</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
