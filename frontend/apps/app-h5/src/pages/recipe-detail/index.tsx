import type { WorkbenchRecipe } from '@cocktail/shared';
import {
  axesFromAnalyze,
  axesToArray,
  buildCustomSaveBody,
  customDetailToRecipe,
  FLAVOR_AXIS_LABELS,
  formatIngredientAmount,
  kbDetailToRecipe,
  mergeRecipeEnrich,
  methodDifficultyLabel,
  pickRecipeProfile,
} from '@cocktail/shared';
import { history, useSearchParams } from '@umijs/max';
import { Toast } from 'antd-mobile';
import { useEffect, useState } from 'react';
import { resolveMediaUrl } from '@/adapters/apiBase';
import { customService, recipeService } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import styles from './index.less';

const STORAGE_KEY = 'recipeDetailPayload';

type Payload = {
  recipe?: WorkbenchRecipe | null;
  imageUrl?: string | null;
  from?: string;
  sessionId?: string;
  feeling?: string;
  generating?: boolean;
  statusText?: string;
};

const TABS = [
  { key: 'ingredients', label: '材料' },
  { key: 'steps', label: '步骤' },
  { key: 'flavor', label: '风味' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

function mapRecipeUi(recipe: WorkbenchRecipe | null | undefined, imageUrl?: string | null) {
  const title = recipe?.name || '特调详情';
  const summary = recipe?.flavorSummary || recipe?.flavor_summary || '';
  const abv = recipe?.abvRange || recipe?.abv_range || '—';
  const difficulty = recipe?.difficulty || methodDifficultyLabel(recipe?.method) || '—';
  const taste = recipe?.taste || recipe?.feeling || '—';
  const ingredients = (recipe?.ingredients ?? []).map((ing) => ({
    name: ing.name,
    amountText: formatIngredientAmount(ing) || '',
  }));
  const stepList = recipe?.steps ?? [];
  const steps =
    stepList.length > 0
      ? stepList.map((s) => s.text).filter(Boolean)
      : recipe?.instructions
        ? recipe.instructions
            .split(/\n+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
  const fromAi = axesFromAnalyze(pickRecipeProfile(recipe));
  const values = fromAi ? axesToArray(fromAi) : [];
  const flavorBars = values.map((v, i) => ({
    label: FLAVOR_AXIS_LABELS[i],
    pct: Math.round(Math.max(0, Math.min(1, v)) * 100),
  }));
  return {
    recipe: recipe ?? null,
    title,
    nameEn: recipe?.nameEn || '',
    summary,
    abv,
    difficulty,
    taste,
    imageUri: resolveMediaUrl(imageUrl) || '',
    ingredients,
    steps,
    flavorBars,
  };
}

export default function RecipeDetailPage() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<TabKey>('ingredients');
  const [ui, setUi] = useState(() => mapRecipeUi(null));
  const [badge, setBadge] = useState('酒方特调');
  const [canSave, setCanSave] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [from, setFrom] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [feeling, setFeeling] = useState('');

  function applyPayload(payload: Payload) {
    const next = mapRecipeUi(payload.recipe, payload.imageUrl);
    setUi(next);
    setFrom(payload.from || '');
    setSessionId(payload.sessionId || '');
    setFeeling(payload.feeling || '');
    setGenerating(Boolean(payload.generating));
    setStatusText(payload.statusText || '');
    setCanSave(
      Boolean(payload.recipe) &&
        (payload.from === 'workbench' || Boolean(payload.sessionId)) &&
        !payload.generating,
    );
    setBadge(
      payload.from === 'customs'
        ? '我的特调'
        : payload.from === 'home'
          ? '今日推荐'
          : '酒方特调',
    );
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const fromQ = params.get('from') || '';
      const customId = params.get('customId') ? Number(params.get('customId')) : 0;
      const recipeId = params.get('id') ? Number(params.get('id')) : 0;

      if (customId) {
        try {
          const detail = await customService.detail(customId);
          if (cancelled) return;
          applyPayload({
            recipe: customDetailToRecipe(detail),
            imageUrl: detail.imageUrl,
            from: 'customs',
          });
        } catch (err) {
          Toast.show({ content: err instanceof Error ? err.message : '加载失败' });
        }
        return;
      }

      if (recipeId > 0 && (fromQ === 'home' || !fromQ)) {
        setBadge('今日推荐');
        setGenerating(true);
        setStatusText('加载配方中…');
        setUi((prev) => ({ ...prev, title: '配方详情' }));
        try {
          const detail = await recipeService.detail(recipeId);
          if (cancelled) return;
          const recipe = kbDetailToRecipe(detail);
          applyPayload({
            recipe,
            imageUrl: detail.imageUrl,
            from: fromQ || 'home',
            generating: true,
            statusText: 'AI 分析风味中…',
          });
          try {
            const enrich = await recipeService.enrich(recipeId);
            if (cancelled) return;
            applyPayload({
              recipe: mergeRecipeEnrich(recipe, enrich),
              imageUrl: detail.imageUrl,
              from: fromQ || 'home',
              generating: false,
              statusText: '',
            });
          } catch {
            if (!cancelled) {
              setGenerating(false);
              setStatusText('');
              Toast.show({ content: '风味分析暂不可用' });
            }
          }
        } catch (err) {
          if (!cancelled) {
            setGenerating(false);
            setStatusText('');
            Toast.show({ content: err instanceof Error ? err.message : '加载失败' });
          }
        }
        return;
      }

      let payload: Payload | null = null;
      try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (raw) {
          payload = JSON.parse(raw) as Payload;
          sessionStorage.removeItem(STORAGE_KEY);
        }
      } catch {
        // ignore
      }
      if (payload && !cancelled) {
        applyPayload({ ...payload, from: payload.from || fromQ });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params]);

  async function onSave() {
    if (!canSave || !ui.recipe || !sessionId) {
      Toast.show({ content: '无法收藏' });
      return;
    }
    setSaving(true);
    try {
      await customService.save(
        buildCustomSaveBody({
          recipe: ui.recipe,
          workbenchSessionId: sessionId,
          feelingFallback: feeling,
          imageUrl: ui.imageUri || null,
        }),
      );
      Toast.show({ content: '已收藏' });
      setCanSave(false);
      setTimeout(() => {
        history.back();
      }, 500);
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.detail}>
      <PageHeader title="配方详情" />
      <div className={styles.hero}>
        {ui.imageUri ? (
          <img className={styles.heroImg} src={ui.imageUri} alt="" />
        ) : (
          <div className={styles.heroPlaceholder}>
            <span className="muted">
              {generating ? statusText || '配图生成中…' : '暂无配图'}
            </span>
          </div>
        )}
      </div>

      <div className={styles.body}>
        <div className={`row gap-sm ${styles.titleRow}`}>
          <span className={styles.name}>{ui.title}</span>
          {ui.recipe ? <span className="tag">{badge}</span> : null}
        </div>
        {ui.nameEn ? <div className={`muted ${styles.nameEn}`}>{ui.nameEn}</div> : null}
        {ui.summary ? (
          <div className={styles.summary}>{ui.summary}</div>
        ) : generating ? (
          <div className={`${styles.summary} muted`}>{statusText || '加载中…'}</div>
        ) : null}

        <div className={`row gap-sm ${styles.stats}`}>
          <div className={`card ${styles.stat}`}>
            <div className={`muted ${styles.statLabel}`}>酒精度</div>
            <div className={styles.statValue}>{ui.abv}</div>
          </div>
          <div className={`card ${styles.stat}`}>
            <div className={`muted ${styles.statLabel}`}>难度</div>
            <div className={styles.statValue}>{ui.difficulty}</div>
          </div>
          <div className={`card ${styles.stat}`}>
            <div className={`muted ${styles.statLabel}`}>口感</div>
            <div className={styles.statValue}>{ui.taste}</div>
          </div>
        </div>

        <div className={`row ${styles.tabs}`}>
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`${styles.tab} ${tab === t.key ? styles.tabOn : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className={styles.panel}>
          {tab === 'ingredients' ? (
            ui.ingredients.length ? (
              ui.ingredients.map((ing) => (
                <div key={ing.name} className={`row-between ${styles.ingRow}`}>
                  <span>{ing.name}</span>
                  <span className="muted">{ing.amountText}</span>
                </div>
              ))
            ) : (
              <div className="muted">暂无材料</div>
            )
          ) : null}

          {tab === 'steps' ? (
            ui.steps.length ? (
              ui.steps.map((step, i) => (
                <div key={`${i}-${step}`} className={styles.stepRow}>
                  <span className={styles.stepN}>{i + 1}</span>
                  <span className={styles.stepText}>{step}</span>
                </div>
              ))
            ) : (
              <div className="muted">暂无步骤</div>
            )
          ) : null}

          {tab === 'flavor' ? (
            ui.flavorBars.length ? (
              ui.flavorBars.map((bar) => (
                <div key={bar.label} className={styles.barRow}>
                  <div className="row-between">
                    <span>{bar.label}</span>
                    <span className="muted">{bar.pct}%</span>
                  </div>
                  <div className={styles.barTrack}>
                    <div className={styles.barFill} style={{ width: `${bar.pct}%` }} />
                  </div>
                </div>
              ))
            ) : (
              <div className="muted">暂无风味数据</div>
            )
          ) : null}
        </div>

        {canSave ? (
          <button
            type="button"
            className={`btn-primary ${styles.save}`}
            disabled={saving}
            onClick={() => void onSave()}
          >
            {saving ? '收藏中…' : '收藏特调'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
