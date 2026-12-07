import type { HomeQuickEntry, RecipeSummary } from '@cocktail/shared';
import { recipeMetaLine } from '@cocktail/shared';
import { history } from '@umijs/max';
import { useCallback, useEffect, useState } from 'react';
import { resolveAssetUrl, resolveMediaUrl } from '@/adapters/apiBase';
import { homeService, recipeService } from '@/api';
import { openLoginPrompt } from '@/auth/loginGate';
import { hydrateAuth } from '@/auth/session';
import { store } from '@/store';
import logoUrl from '@/assets/images/jiufang-logo.png';
import styles from './index.less';

const FALLBACK_ENTRIES: HomeQuickEntry[] = [
  {
    key: 'chat',
    title: 'AI 问答',
    sub: '鸡尾酒知识库',
    iconUrl: '/api/cocktail/assets/images/home/chat.png',
    muted: false,
    action: 'chat',
  },
  {
    key: 'workbench',
    title: '调配工作台',
    sub: '材料 → 配方',
    iconUrl: '/api/cocktail/assets/images/home/flask.png',
    muted: false,
    action: 'workbench',
  },
  {
    key: 'cabinet',
    title: '酒柜管理',
    sub: '我的酒柜',
    iconUrl: '/api/cocktail/assets/images/home/wine.png',
    muted: false,
    action: 'cabinet',
  },
  {
    key: 'more',
    title: '小游戏',
    sub: '你画我猜 / 海龟汤 / 摇骰子',
    iconUrl: '/api/cocktail/assets/images/home/grid.png',
    muted: false,
    action: 'games',
  },
];

export default function HomePage() {
  const [recipe, setRecipe] = useState<RecipeSummary | null>(null);
  const [loadingReco, setLoadingReco] = useState(true);
  const [entries, setEntries] = useState<HomeQuickEntry[]>(FALLBACK_ENTRIES);
  const [loginSkipped, setLoginSkipped] = useState(false);

  const loadRecommend = useCallback(async () => {
    setLoadingReco(true);
    try {
      const next = await recipeService.random(true);
      setRecipe(next);
    } catch {
      setRecipe(null);
    } finally {
      setLoadingReco(false);
    }
  }, []);

  const loadEntries = useCallback(async () => {
    try {
      const res = await homeService.quickEntries();
      if (res?.items?.length) {
        setEntries(res.items);
      }
    } catch {
      setEntries(FALLBACK_ENTRIES);
    }
  }, []);

  useEffect(() => {
    void loadRecommend();
    void loadEntries();
  }, [loadRecommend, loadEntries]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (loginSkipped) {
        return;
      }
      if (!store.getState().auth.hydrated) {
        await hydrateAuth(store.dispatch);
      }
      if (cancelled || store.getState().auth.accessToken) {
        return;
      }
      const ok = await openLoginPrompt();
      if (!ok) {
        setLoginSkipped(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loginSkipped]);

  function onQuick(entry: HomeQuickEntry) {
    if (entry.muted || entry.action === 'none') {
      return;
    }
    if (entry.action === 'chat' || entry.key === 'chat') {
      history.push('/chat');
    } else if (entry.action === 'workbench' || entry.key === 'workbench') {
      history.push('/workbench');
    } else if (entry.action === 'cabinet' || entry.key === 'cabinet') {
      history.push('/cabinet');
    } else if (
      entry.action === 'games' ||
      entry.action === 'drawguess' ||
      entry.key === 'more' ||
      entry.key === 'games'
    ) {
      history.push('/games');
    }
  }

  const imageUri = resolveMediaUrl(recipe?.imageUrl);

  return (
    <div className={styles.home}>
      <header className={`row-between ${styles.header}`}>
        <div className={`row gap-sm ${styles.brandRow}`}>
          <img className={styles.logo} src={logoUrl} alt="酒方" />
          <div>
            <div className={styles.brandCn}>酒方</div>
            <div className={styles.brandEn}>JIUFANG</div>
          </div>
        </div>
      </header>

      <div className={styles.body}>
        <div className={`card ${styles.hero}`}>
          <div className={styles.heroGlow} />
          <div className={styles.heroBody}>
            <div className={styles.heroTitle}>
              AI 为你调一杯
              <br />
              专属鸡尾酒
            </div>
            <div className={`muted ${styles.heroSub}`}>
              告诉我你的口味偏好，让 AI 为你推荐最适合的配方
            </div>
            <button type="button" className={styles.heroCta} onClick={() => history.push('/chat')}>
              开始对话 →
            </button>
          </div>
        </div>

        <div className={`row-between ${styles.sectionHead}`}>
          <span className={styles.sectionTitle}>今日推荐</span>
          <button type="button" className={`muted ${styles.sectionMore}`} onClick={() => void loadRecommend()}>
            换一杯
          </button>
        </div>

        <button
          type="button"
          className={`card ${styles.reco}`}
          disabled={!recipe?.id}
          onClick={() => {
            if (recipe?.id) {
              history.push(`/recipe-detail?from=home&id=${recipe.id}`);
            }
          }}
        >
          {loadingReco ? (
            <div className="loader">加载中…</div>
          ) : (
            <>
              <div className={styles.recoThumb}>
                {imageUri ? (
                  <img className={styles.recoImg} src={imageUri} alt="" />
                ) : (
                  <span className="muted">🍷</span>
                )}
              </div>
              <div className={styles.recoBody}>
                <div className="row gap-sm">
                  <span className={styles.recoName}>{recipe?.nameEn || recipe?.name || '暂无推荐'}</span>
                  {recipe ? <span className="tag">热门</span> : null}
                </div>
                <div className={`muted ${styles.recoMeta}`}>
                  {recipe ? recipeMetaLine(recipe) : '稍后再试，或点击「换一杯」'}
                </div>
              </div>
            </>
          )}
        </button>

        <div className={styles.quickGrid}>
          {entries.map((entry) => (
            <button
              key={entry.key}
              type="button"
              className={`card ${styles.quickCard} ${entry.muted ? styles.quickMuted : ''}`}
              disabled={entry.muted || entry.action === 'none'}
              onClick={() => onQuick(entry)}
            >
              <img className={styles.quickIcon} src={resolveAssetUrl(entry.iconUrl)} alt="" />
              <div className={styles.quickTitle}>{entry.title}</div>
              <div className={`muted ${styles.quickSub}`}>{entry.sub}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
