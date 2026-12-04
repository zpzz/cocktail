import type {
  CategoryNode,
  IngredientItem,
  WorkbenchAnalyze,
  WorkbenchGlass,
  WorkbenchOptions,
  WorkbenchRecipe,
  WorkbenchSession,
} from '@cocktail/shared';
import {
  axesFromAnalyze,
  axesToArray,
  FLAVOR_AXIS_LABELS,
  parseWorkbenchGenerateEvent,
  WORKBENCH_STEPS,
} from '@cocktail/shared';
import { history } from '@umijs/max';
import { Toast } from 'antd-mobile';
import { useCallback, useEffect, useState } from 'react';
import { resolveAssetUrl, resolveMediaUrl } from '@/adapters/apiBase';
import { ingredientService, workbenchService } from '@/api';
import { requireAuth } from '@/utils/nav';
import styles from './index.less';

const STORAGE_KEY = 'recipeDetailPayload';

type PickerUiItem = IngredientItem & { imageUri: string };
type IngredientUi = WorkbenchSession['ingredients'][number] & { imageUri: string };
type GlassUi = WorkbenchGlass & { icon: string };
type DraftLine = { ingredientId: number; name: string; amount: number; unit: string };

function mapPickerItems(items: IngredientItem[]): PickerUiItem[] {
  return (items ?? []).map((item) => ({
    ...item,
    imageUri: resolveMediaUrl(item.imageUrl) || '',
  }));
}

function mapSessionIngredients(items: WorkbenchSession['ingredients']): IngredientUi[] {
  return (items ?? []).map((item) => ({
    ...item,
    imageUri: resolveMediaUrl(item.imageUrl) || '',
  }));
}

function glassIcon(item: WorkbenchGlass) {
  return (
    resolveAssetUrl(item.imageUrl) ||
    resolveAssetUrl(`/api/cocktail/assets/images/glasses/${item.code}.jpg`)
  );
}

export default function WorkbenchPage() {
  const [booting, setBooting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [session, setSession] = useState<WorkbenchSession | null>(null);
  const [ingredients, setIngredients] = useState<IngredientUi[]>([]);
  const [glasses, setGlasses] = useState<GlassUi[]>([]);
  const [options, setOptions] = useState<WorkbenchOptions | null>(null);
  const [feeling, setFeeling] = useState('');
  const [analyze, setAnalyze] = useState<WorkbenchAnalyze | null>(null);
  const [analyzeDescription, setAnalyzeDescription] = useState(
    '添加材料并完成调配选项后，点击「酒方分析」查看风味画像。',
  );
  const [analyzeStatus, setAnalyzeStatus] = useState('');
  const [analyzeOk, setAnalyzeOk] = useState(false);
  const [flavorBars, setFlavorBars] = useState<Array<{ label: string; pct: number }>>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerQ, setPickerQ] = useState('');
  const [pickerSearchActive, setPickerSearchActive] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerItems, setPickerItems] = useState<PickerUiItem[]>([]);
  const [pickerCategory, setPickerCategory] = useState('');
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [pickerSelected, setPickerSelected] = useState<Record<number, boolean>>({});
  const [pickerDraft, setPickerDraft] = useState<Record<number, DraftLine>>({});

  const nextLabel =
    currentStep === 0 ? '下一步：选材料' : currentStep === 1 ? '下一步：调配' : '生成特调';

  const refreshAnalyzeUi = useCallback(
    (nextAnalyze: WorkbenchAnalyze | null, sess?: WorkbenchSession | null) => {
      const current = sess ?? session;
      const fromAi = axesFromAnalyze(nextAnalyze?.flavorProfile);
      const values = fromAi ? axesToArray(fromAi) : [];
      let desc = '添加材料并完成调配选项后，点击「酒方分析」查看风味画像。';
      if (nextAnalyze?.flavorSummary) {
        desc = nextAnalyze.flavorSummary;
      } else if (current?.ingredients?.length) {
        desc = '点击「酒方分析」，AI 将根据当前材料与技法给出风味描述。';
      }
      setAnalyze(nextAnalyze);
      setAnalyzeDescription(desc);
      setAnalyzeStatus(
        nextAnalyze ? (nextAnalyze.feasible ? '可以成杯' : '需要调整') : '',
      );
      setAnalyzeOk(Boolean(nextAnalyze?.feasible));
      setFlavorBars(
        values.map((v, i) => ({
          label: FLAVOR_AXIS_LABELS[i],
          pct: Math.round(Math.max(0, Math.min(1, v)) * 100),
        })),
      );
      setSuggestions((nextAnalyze?.suggestions ?? []).slice(0, 2));
    },
    [session],
  );

  const applySession = useCallback(
    (next: WorkbenchSession, extra?: { feeling?: string }) => {
      setSession(next);
      setIngredients(mapSessionIngredients(next.ingredients ?? []));
      if (extra?.feeling !== undefined) {
        setFeeling(extra.feeling);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!(await requireAuth())) {
        return;
      }
      if (cancelled || session) {
        return;
      }
      setBooting(true);
      try {
        const [g, o, s] = await Promise.all([
          workbenchService.glasses(),
          workbenchService.options(),
          workbenchService.createSession(),
        ]);
        if (cancelled) return;
        setGlasses(
          (g.items ?? []).map((item) => ({
            ...item,
            icon: glassIcon(item),
          })),
        );
        setOptions(o);
        applySession(s, { feeling: s.feeling || '' });
        refreshAnalyzeUi(null, s);
      } catch (err) {
        Toast.show({ content: err instanceof Error ? err.message : '工作台初始化失败' });
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function patch(body: Parameters<typeof workbenchService.patchSession>[1]) {
    if (!session) return;
    setBusy(true);
    try {
      const next = await workbenchService.patchSession(session.sessionId, body);
      applySession(next);
      refreshAnalyzeUi(null, next);
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '更新失败' });
    } finally {
      setBusy(false);
    }
  }

  async function onPrimary() {
    if (!session) return;
    if (currentStep === 0) {
      if (!session.glass) {
        Toast.show({ content: '请选择杯型' });
        return;
      }
      setCurrentStep(1);
      return;
    }
    if (currentStep === 1) {
      if (!session.ingredients.length) {
        Toast.show({ content: '请添加材料' });
        return;
      }
      setCurrentStep(2);
      return;
    }
    await onGenerate();
  }

  async function onAnalyze() {
    if (!session) return;
    setBusy(true);
    try {
      if (feeling.trim() !== (session.feeling || '')) {
        await workbenchService.patchSession(session.sessionId, {
          feeling: feeling.trim(),
        });
      }
      const res = await workbenchService.analyze(session.sessionId);
      refreshAnalyzeUi(res);
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '分析失败' });
    } finally {
      setBusy(false);
    }
  }

  async function onGenerate() {
    if (!session) return;
    setGenerating(true);
    try {
      if (feeling.trim() !== (session.feeling || '')) {
        await workbenchService.patchSession(session.sessionId, {
          feeling: feeling.trim(),
        });
      }
      let nextRecipe: WorkbenchRecipe | null = null;
      let nextImage: string | null = null;
      await workbenchService.generate(
        session.sessionId,
        (raw) => {
          const event = parseWorkbenchGenerateEvent(raw);
          if (event.kind === 'recipe') {
            nextRecipe = event.recipe;
          } else if (event.kind === 'image') {
            nextImage = event.url;
          } else if (event.kind === 'error') {
            throw new Error(event.message);
          }
        },
        feeling.trim() || undefined,
      );
      if (!nextRecipe) {
        Toast.show({ content: '未收到完整配方' });
        return;
      }
      const payload = {
        recipe: nextRecipe,
        imageUrl: nextImage,
        from: 'workbench',
        sessionId: session.sessionId,
        feeling,
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      history.push('/recipe-detail?from=workbench');
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '生成失败' });
    } finally {
      setGenerating(false);
    }
  }

  async function onReset() {
    if (!session) return;
    try {
      const next = await workbenchService.resetSession(session.sessionId, true);
      applySession(next, { feeling: '' });
      refreshAnalyzeUi(null, next);
      setCurrentStep(0);
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '重置失败' });
    }
  }

  async function searchPicker(keyword: string, cat?: string) {
    setPickerLoading(true);
    try {
      const res = await ingredientService.search({
        q: keyword.trim() || undefined,
        category: cat || undefined,
        page: 1,
        size: 60,
      });
      setPickerItems(mapPickerItems(res.items ?? []));
    } catch {
      setPickerItems([]);
    } finally {
      setPickerLoading(false);
    }
  }

  async function openPicker() {
    const draft: Record<number, DraftLine> = {};
    const selected: Record<number, boolean> = {};
    for (const ing of session?.ingredients ?? []) {
      draft[ing.ingredientId] = {
        ingredientId: ing.ingredientId,
        name: ing.name,
        amount: Number(ing.amount) || 30,
        unit: ing.unit || 'ml',
      };
      selected[ing.ingredientId] = true;
    }
    setPickerDraft(draft);
    setPickerSelected(selected);
    setPickerQ('');
    setPickerSearchActive(false);
    setPickerVisible(true);
    setPickerLoading(true);
    try {
      let cats = categories;
      if (!cats.length) {
        const res = await ingredientService.categories();
        cats = res.categories ?? [];
        setCategories(cats);
      }
      const first = cats[0]?.code || '';
      setPickerCategory(first);
      await searchPicker('', first);
    } catch {
      setPickerItems([]);
      setPickerLoading(false);
    }
  }

  function togglePicker(id: number, name: string) {
    setPickerDraft((prev) => {
      const next = { ...prev };
      const selected = { ...pickerSelected };
      if (next[id]) {
        delete next[id];
        delete selected[id];
      } else {
        const max = session?.maxIngredients ?? 12;
        if (Object.keys(next).length >= max) {
          Toast.show({ content: `最多 ${max} 种材料` });
          return prev;
        }
        next[id] = { ingredientId: id, name, amount: 30, unit: 'ml' };
        selected[id] = true;
      }
      setPickerSelected(selected);
      return next;
    });
  }

  async function confirmPicker() {
    const lines = Object.values(pickerDraft).map((x) => ({
      ingredientId: x.ingredientId,
      amount: x.amount,
      unit: x.unit,
    }));
    await patch({ ingredients: lines });
    setPickerVisible(false);
  }

  if (booting) {
    return (
      <div className={styles.workbench} data-fullpage="true">
        <div className="loader">正在打开调配台…</div>
      </div>
    );
  }

  const pickerCount = Object.keys(pickerDraft).length;

  return (
    <div className={styles.workbench} data-fullpage="true">
      <div className={`row-between ${styles.toolbar}`}>
        <span />
        <button type="button" className={styles.reset} onClick={() => void onReset()}>
          重置
        </button>
      </div>

      <div className={styles.steps}>
        {WORKBENCH_STEPS.map((label, idx) => (
          <div key={label} className={styles.stepItem}>
            {idx > 0 ? (
              <div
                className={`${styles.stepLine} ${currentStep >= idx ? styles.stepLineOn : ''}`}
              />
            ) : null}
            <div className={`${styles.stepDot} ${currentStep >= idx ? styles.stepDotOn : ''}`}>
              <span
                className={`${styles.stepDotText} ${
                  currentStep >= idx ? styles.stepDotTextOn : ''
                }`}
              >
                {idx + 1}
              </span>
            </div>
            <span
              className={`${styles.stepLabel} ${
                currentStep === idx ? styles.stepLabelOn : ''
              }`}
            >
              {label}
            </span>
          </div>
        ))}
      </div>

      {currentStep === 0 ? (
        <div className={styles.bodyScroll}>
          <div className={styles.stepHeading}>选择杯型</div>
          <div className={styles.glassGrid}>
            {glasses.map((g) => {
              const active = session?.glass?.code === g.code;
              return (
                <button
                  key={g.code}
                  type="button"
                  className={`${styles.glassCard} ${active ? styles.glassCardOn : ''}`}
                  disabled={busy}
                  onClick={() => void patch({ glassCode: g.code })}
                >
                  {g.icon ? <img src={g.icon} alt="" className={styles.glassImg} /> : null}
                  <div className={styles.glassName}>{g.name}</div>
                  <div className={`muted ${styles.glassCap}`}>{g.capacityMl} ml</div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {currentStep === 1 ? (
        <div className={styles.bodyScroll}>
          <div className={`row-between ${styles.stepHeading}`}>
            <span>选择材料</span>
            <button type="button" className={styles.link} onClick={() => void openPicker()}>
              + 添加
            </button>
          </div>
          {!ingredients.length ? (
            <div className="empty" style={{ marginTop: 24 }}>
              至少选择一种基酒或利口酒
            </div>
          ) : (
            ingredients.map((ing) => (
              <div key={ing.ingredientId} className={`card row gap-md ${styles.ingCard}`}>
                {ing.imageUri ? (
                  <img className={styles.ingThumb} src={ing.imageUri} alt="" />
                ) : (
                  <div className={`${styles.ingThumb} ${styles.ingThumbEmpty}`}>🍷</div>
                )}
                <div className="flex1">
                  <div className={styles.ingName}>{ing.name}</div>
                </div>
                <button
                  type="button"
                  className={styles.del}
                  onClick={() => {
                    const next = (session?.ingredients ?? [])
                      .filter((x) => x.ingredientId !== ing.ingredientId)
                      .map((x) => ({
                        ingredientId: x.ingredientId,
                        amount: x.amount,
                        unit: x.unit,
                      }));
                    void patch({ ingredients: next });
                  }}
                >
                  移除
                </button>
              </div>
            ))
          )}
        </div>
      ) : null}

      {currentStep === 2 ? (
        <div className={styles.bodyScroll}>
          <div className={styles.stepHeading}>调配技法</div>
          <div className={styles.optScroll}>
            {(options?.methods ?? []).map((m) => (
              <button
                key={m.code}
                type="button"
                className={`${styles.optCard} ${
                  session?.method === m.code ? styles.optCardOn : ''
                }`}
                onClick={() => {
                  if (!session) return;
                  setSession({ ...session, method: m.code });
                  void patch({ method: m.code });
                }}
              >
                <div className={styles.optCn}>{m.name}</div>
                {m.nameEn ? <div className={`muted ${styles.optEn}`}>({m.nameEn})</div> : null}
              </button>
            ))}
          </div>

          <div className={styles.stepHeading}>选择冰型</div>
          <div className={styles.iceGrid}>
            {(options?.iceTypes ?? []).map((m) => (
              <button
                key={m.code}
                type="button"
                className={`${styles.iceCard} ${
                  session?.iceType === m.code ? styles.iceCardOn : ''
                }`}
                onClick={() => {
                  if (!session) return;
                  setSession({ ...session, iceType: m.code });
                  void patch({ iceType: m.code });
                }}
              >
                {m.name}
              </button>
            ))}
          </div>

          <input
            className={`input ${styles.feeling}`}
            value={feeling}
            onChange={(e) => setFeeling(e.target.value)}
            placeholder="例如：清爽、微苦、适合晚餐"
          />

          <div className={`card ${styles.analyze}`}>
            <div className="row-between">
              <div className={styles.analyzeTitle}>AI 风味分析</div>
              <button
                type="button"
                className={styles.link}
                disabled={busy}
                onClick={() => void onAnalyze()}
              >
                酒方分析
              </button>
            </div>
            {analyzeStatus ? (
              <div
                className={`${styles.analyzeStatus} ${analyzeOk ? styles.ok : styles.warn}`}
              >
                {analyzeStatus}
              </div>
            ) : null}
            <div className={`muted ${styles.analyzeDesc}`}>{analyzeDescription}</div>
            {flavorBars.map((bar) => (
              <div key={bar.label} className={styles.barRow}>
                <div className="row-between">
                  <span>{bar.label}</span>
                  <span className="muted">{bar.pct}%</span>
                </div>
                <div className={styles.barTrack}>
                  <div className={styles.barFill} style={{ width: `${bar.pct}%` }} />
                </div>
              </div>
            ))}
            {suggestions.map((s) => (
              <div key={s} className={`muted ${styles.suggest}`}>
                · {s}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className={styles.footer}>
        {currentStep > 0 ? (
          <button
            type="button"
            className={`btn-ghost ${styles.back}`}
            disabled={busy || generating}
            onClick={() => setCurrentStep((s) => s - 1)}
          >
            上一步
          </button>
        ) : null}
        <button
          type="button"
          className={`btn-primary ${styles.next}`}
          disabled={busy || generating}
          onClick={() => void onPrimary()}
        >
          {generating ? '生成中…' : nextLabel}
        </button>
      </div>

      {pickerVisible ? (
        <div className={styles.modal}>
          <div className={styles.modalMask} onClick={() => setPickerVisible(false)} />
          <div className={styles.modalPanel}>
            <div className="row-between">
              <div>
                <div className={styles.modalTitle}>添加材料</div>
                <div className={`muted ${styles.modalSub}`}>
                  {pickerSearchActive
                    ? '已按搜索结果筛选，请勾选要加入的材料'
                    : '可多选，点下方确认后加入调配台'}
                </div>
              </div>
              <button type="button" className={styles.close} onClick={() => setPickerVisible(false)}>
                关闭
              </button>
            </div>

            <input
              className="input"
              value={pickerQ}
              onChange={(e) => {
                const value = e.target.value;
                setPickerQ(value);
                if (!value.trim()) {
                  setPickerSearchActive(false);
                  void searchPicker('', pickerCategory);
                }
              }}
              placeholder="输入品牌、酒款或类型"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const kw = pickerQ.trim();
                  if (kw) {
                    setPickerSearchActive(true);
                    setPickerCategory('');
                    void searchPicker(kw, undefined);
                  } else {
                    setPickerSearchActive(false);
                    void searchPicker('', pickerCategory);
                  }
                }
              }}
            />

            {!pickerSearchActive ? (
              <div className={styles.catScroll}>
                {categories.map((cat) => (
                  <button
                    key={cat.code}
                    type="button"
                    className={`${styles.catChip} ${
                      pickerCategory === cat.code ? styles.catOn : ''
                    }`}
                    onClick={() => {
                      setPickerCategory(cat.code);
                      setPickerQ('');
                      setPickerSearchActive(false);
                      void searchPicker('', cat.code);
                    }}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            ) : null}

            {pickerLoading ? (
              <div className="loader">搜索中…</div>
            ) : (
              <div className={styles.pickerList}>
                {!pickerItems.length ? (
                  <div className="empty">没有匹配材料</div>
                ) : (
                  <div className={styles.pickerGrid}>
                    {pickerItems.map((item) => {
                      const checked = Boolean(pickerSelected[item.id]);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`${styles.pickerCard} ${
                            checked ? styles.pickerCardOn : ''
                          }`}
                          onClick={() => togglePicker(item.id, item.name)}
                        >
                          {item.imageUri ? (
                            <img className={styles.pickerThumb} src={item.imageUri} alt="" />
                          ) : (
                            <div className={`${styles.pickerThumb} ${styles.pickerThumbEmpty}`}>
                              🍷
                            </div>
                          )}
                          <div className={styles.pickerEn}>{item.nameEn || item.name}</div>
                          <div className={styles.pickerName}>{item.name}</div>
                          <div className={`muted ${styles.pickerMeta}`}>
                            {item.subCategory
                              ? `属于${item.subCategory}`
                              : item.category
                                ? `属于${item.category}`
                                : ''}
                          </div>
                          <span className={checked ? styles.pickerCheck : styles.pickerAdd}>
                            {checked ? '✓' : '+'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              className="btn-primary"
              disabled={busy || pickerCount === 0}
              onClick={() => void confirmPicker()}
            >
              确认添加 ({pickerCount})
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
