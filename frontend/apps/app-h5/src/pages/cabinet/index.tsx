import type {
  CabinetItem,
  CategoryNode,
  IngredientItem,
  MenuRecipe,
} from '@cocktail/shared';
import { summarizeRecognizeResult } from '@cocktail/shared';
import { Dialog, Switch, Toast } from 'antd-mobile';
import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveMediaUrl } from '@/adapters/apiBase';
import { cabinetService, ingredientService } from '@/api';
import { requireAuth } from '@/utils/nav';
import styles from './index.less';

type UiItem = CabinetItem & {
  imageUri?: string;
  meta: string;
  stockLabel: string;
};

type CatalogUiItem = IngredientItem & { imageUri: string };
type UiMenuRecipe = MenuRecipe & { missingText?: string };
type Panel = 'none' | 'add' | 'edit' | 'menu';

function mapCatalogItems(items: IngredientItem[]): CatalogUiItem[] {
  return (items ?? []).map((item) => ({
    ...item,
    imageUri: resolveMediaUrl(item.imageUrl) || '',
  }));
}

function mapItems(items: CabinetItem[]): UiItem[] {
  return items.map((item) => ({
    ...item,
    imageUri: resolveMediaUrl(item.imageUrl) || '',
    meta: `${item.subCategory ? `属于${item.subCategory}` : item.category || ''}${
      item.quantityKnown && item.quantity != null
        ? `  ${item.quantity}${item.unit || ''}`
        : ''
    }`,
    stockLabel: `${item.stockStatus === 'empty' ? '无货' : '有货'}${
      item.quantityKnown ? '' : '  余量未知'
    }`,
  }));
}

export default function CabinetPage() {
  const [items, setItems] = useState<UiItem[]>([]);
  const [itemCount, setItemCount] = useState(0);
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<Panel>('none');
  const [editing, setEditing] = useState<CabinetItem | null>(null);
  const [editQty, setEditQty] = useState('');
  const [editUnit, setEditUnit] = useState('ml');
  const [editKnown, setEditKnown] = useState(true);
  const [catalogQ, setCatalogQ] = useState('');
  const [catalogSearchActive, setCatalogSearchActive] = useState(false);
  const [catalogCategory, setCatalogCategory] = useState('');
  const [catalogItems, setCatalogItems] = useState<CatalogUiItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Record<number, boolean>>({});
  const [menuRecipes, setMenuRecipes] = useState<UiMenuRecipe[]>([]);
  const [menuSavedHint, setMenuSavedHint] = useState(false);
  const listReqId = useRef(0);
  const categoriesReady = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadList = useCallback(
    async (opts?: { silent?: boolean; categoryOverride?: string; qOverride?: string }) => {
      const reqId = ++listReqId.current;
      if (!opts?.silent) {
        setLoading(true);
        setError('');
      }
      try {
        const data = await cabinetService.list({
          q: (opts?.qOverride ?? q).trim() || undefined,
          category: (opts?.categoryOverride ?? category) || undefined,
          page: 1,
          size: 100,
        });
        if (reqId !== listReqId.current) return;
        setItems(mapItems(data.items ?? []));
        setItemCount(data.summary?.itemCount ?? data.total ?? 0);
      } catch (err) {
        if (reqId !== listReqId.current) return;
        setError(err instanceof Error ? err.message : '加载酒柜失败');
      } finally {
        if (reqId === listReqId.current) {
          setLoading(false);
        }
      }
    },
    [category, q],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!(await requireAuth())) {
        return;
      }
      if (cancelled) return;
      if (!categoriesReady.current) {
        try {
          const res = await ingredientService.categories();
          const list = res.categories ?? [];
          if (cancelled) return;
          setCategories(list);
          const first = list[0]?.code || '';
          setCategory((prev) => prev || first);
          categoriesReady.current = true;
          await loadList({ categoryOverride: first || undefined });
        } catch {
          if (!cancelled) {
            setCategories([]);
            categoriesReady.current = true;
            await loadList();
          }
        }
      } else {
        await loadList();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadList]);

  async function searchCatalog(keyword: string, cat?: string) {
    setCatalogLoading(true);
    try {
      const res = await ingredientService.search({
        q: keyword.trim() || undefined,
        category: cat || undefined,
        page: 1,
        size: 60,
      });
      setCatalogItems(mapCatalogItems(res.items ?? []));
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '搜索失败' });
    } finally {
      setCatalogLoading(false);
    }
  }

  async function openAdd() {
    const first = categories[0]?.code || '';
    setPanel('add');
    setCatalogQ('');
    setCatalogSearchActive(false);
    setCatalogCategory(first);
    setSelectedIds({});
    await searchCatalog('', first);
  }

  async function confirmAdd() {
    const ids = Object.keys(selectedIds).map(Number);
    if (!ids.length) {
      Toast.show({ content: '请先勾选材料' });
      return;
    }
    setBusy(true);
    try {
      const selected = catalogItems.filter((item) => ids.includes(item.id));
      await cabinetService.add({
        merge: true,
        items: selected.map((item) => ({
          ingredientId: item.id,
          unit: item.primaryUnit || 'ml',
          quantityKnown: false,
        })),
      });
      setPanel('none');
      await loadList({ silent: true });
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '添加失败' });
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setBusy(true);
    try {
      await cabinetService.update(editing.id, {
        quantity: editKnown && editQty.trim() ? Number(editQty) : null,
        unit: editUnit.trim() || 'ml',
        quantityKnown: editKnown,
      });
      setPanel('none');
      setEditing(null);
      await loadList({ silent: true });
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '更新失败' });
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(id: number, name: string) {
    const ok = await Dialog.confirm({
      title: '删除库存',
      content: `确定删除「${name}」？`,
      confirmText: '删除',
      cancelText: '取消',
    });
    if (!ok) return;
    try {
      await cabinetService.remove(id);
      if (editing?.id === id) {
        setPanel('none');
        setEditing(null);
      }
      await loadList({ silent: true });
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '删除失败' });
    }
  }

  async function generateMenu() {
    setBusy(true);
    setError('');
    try {
      const res = await cabinetService.menu({ limit: 5, diversity: true });
      setMenuRecipes(
        (res.recipes ?? []).map((item) => ({
          ...item,
          missingText: item.missing?.length ? item.missing.join('、') : '',
        })),
      );
      setMenuSavedHint(Boolean(res.savedMenuId));
      setPanel('menu');
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '生成酒单失败' });
    } finally {
      setBusy(false);
    }
  }

  async function onRecognizeFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      const uri = URL.createObjectURL(file);
      const result = await cabinetService.recognize({
        uri,
        name: file.name || 'bottle.jpg',
        type: file.type || 'image/jpeg',
      });
      URL.revokeObjectURL(uri);
      const summary = summarizeRecognizeResult(result);
      setCatalogQ(summary.keywordText);
      setCatalogSearchActive(summary.keywords.length > 0 || summary.candidates.length > 0);
      setCatalogCategory('');
      setSelectedIds({});
      setCatalogItems(mapCatalogItems(summary.candidates));
      setPanel('add');
      await Dialog.alert({
        title: summary.alertTitle,
        content: summary.alertMessage,
        confirmText: '知道了',
      });
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '识别失败' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.cabinet}>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0] || null;
          e.target.value = '';
          void onRecognizeFile(file);
        }}
      />

      <div className={`row-between ${styles.toolbar}`}>
        <div className="muted">
          {itemCount} 款藏酒 · 今晚喝点什么
        </div>
        <button type="button" className={styles.addBtn} onClick={() => void openAdd()}>
          +
        </button>
      </div>

      <div className={`row gap-sm ${styles.searchWrap}`}>
        <input
          className={styles.searchInput}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜索品牌 / 类别 / 名称"
          onKeyDown={(e) => {
            if (e.key === 'Enter') void loadList();
          }}
        />
      </div>

      <div className={styles.catScroll}>
        {categories.map((cat) => (
          <button
            key={cat.code}
            type="button"
            className={`${styles.catChip} ${category === cat.code ? styles.catOn : ''}`}
            onClick={() => {
              setCategory(cat.code);
              void loadList({ categoryOverride: cat.code });
            }}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {error ? <div className="error">{error}</div> : null}

      {loading ? (
        <div className="loader">加载中…</div>
      ) : (
        <div className={styles.list}>
          {!items.length ? (
            <div className="empty">酒柜还是空的，点右上角 + 添加藏酒吧。</div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`card row gap-md ${styles.item}`}
                onClick={() => {
                  setEditing(item);
                  setEditQty(
                    item.quantityKnown && item.quantity != null ? String(item.quantity) : '',
                  );
                  setEditUnit(item.unit || 'ml');
                  setEditKnown(item.quantityKnown);
                  setPanel('edit');
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  void confirmDelete(item.id, item.name);
                }}
              >
                {item.imageUri ? (
                  <img className={styles.thumb} src={item.imageUri} alt="" />
                ) : (
                  <div className={`${styles.thumb} ${styles.thumbEmpty} muted`}>🍷</div>
                )}
                <div className={styles.flex1}>
                  <div className={styles.name}>{item.name}</div>
                  {item.nameEn ? <div className={`muted ${styles.en}`}>{item.nameEn}</div> : null}
                  <div className={`muted ${styles.meta}`}>{item.meta}</div>
                  <div className={styles.stock}>{item.stockLabel}</div>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      <div className={styles.ctaBar}>
        <button
          type="button"
          className={`btn-primary ${styles.cta}`}
          disabled={busy || itemCount === 0}
          onClick={() => void generateMenu()}
        >
          用库存生成酒单 →
        </button>
      </div>

      {panel === 'add' ? (
        <div className={styles.modal}>
          <div className={styles.modalPanel}>
            <div className="row-between">
              <div>
                <div className={styles.modalTitle}>新增库存</div>
                <div className={`muted ${styles.modalSub}`}>
                  {catalogSearchActive
                    ? '已按识别/搜索结果筛选，请勾选要添加的材料'
                    : '选择要加入家中酒柜的真实品牌'}
                </div>
              </div>
              <button type="button" className={styles.close} onClick={() => setPanel('none')}>
                关闭
              </button>
            </div>

            <button
              type="button"
              className={`card row gap-md ${styles.photoEntry}`}
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              <div className={styles.photoIcon}>📷</div>
              <div className={styles.flex1}>
                <div className={styles.name}>拍照批量添加</div>
                <div className={`muted ${styles.meta}`}>相机或相册，一次识别多种材料</div>
              </div>
              <span className="muted">›</span>
            </button>

            <input
              className="input"
              value={catalogQ}
              onChange={(e) => setCatalogQ(e.target.value)}
              placeholder="搜索材料"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const kw = catalogQ.trim();
                  setCatalogSearchActive(Boolean(kw));
                  setCatalogCategory(kw ? '' : catalogCategory);
                  void searchCatalog(kw, kw ? undefined : catalogCategory);
                }
              }}
            />

            {!catalogSearchActive ? (
              <div className={styles.catScroll}>
                {categories.map((cat) => (
                  <button
                    key={cat.code}
                    type="button"
                    className={`${styles.catChip} ${
                      catalogCategory === cat.code ? styles.catOn : ''
                    }`}
                    onClick={() => {
                      setCatalogCategory(cat.code);
                      setCatalogQ('');
                      setCatalogSearchActive(false);
                      void searchCatalog('', cat.code);
                    }}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            ) : null}

            {catalogLoading ? (
              <div className="loader">搜索中…</div>
            ) : (
              <div className={styles.catalogList}>
                {!catalogItems.length ? (
                  <div className="empty">没有匹配材料</div>
                ) : (
                  <div className={styles.catalogGrid}>
                    {catalogItems.map((item) => {
                      const checked = Boolean(selectedIds[item.id]);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`${styles.catalogCard} ${
                            checked ? styles.catalogCardOn : ''
                          }`}
                          onClick={() => {
                            setSelectedIds((prev) => {
                              const next = { ...prev };
                              if (next[item.id]) delete next[item.id];
                              else next[item.id] = true;
                              return next;
                            });
                          }}
                        >
                          {item.imageUri ? (
                            <img className={styles.catalogThumb} src={item.imageUri} alt="" />
                          ) : (
                            <div
                              className={`${styles.catalogThumb} ${styles.catalogThumbEmpty}`}
                            >
                              🍷
                            </div>
                          )}
                          <div className={styles.catalogEn}>{item.nameEn || item.name}</div>
                          <div className={styles.catalogName}>{item.name}</div>
                          <div className={`muted ${styles.catalogMeta}`}>
                            {item.subCategory
                              ? `属于${item.subCategory}`
                              : item.category
                                ? `属于${item.category}`
                                : ''}
                          </div>
                          {checked ? <div className={styles.catalogCheck}>✓</div> : null}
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
              disabled={busy}
              onClick={() => void confirmAdd()}
            >
              确认添加
            </button>
          </div>
        </div>
      ) : null}

      {panel === 'edit' && editing ? (
        <div className={styles.modal}>
          <div className={styles.modalPanel}>
            <div className="row-between">
              <div className={styles.modalTitle}>编辑 · {editing.name}</div>
              <button
                type="button"
                className={styles.close}
                onClick={() => {
                  setPanel('none');
                  setEditing(null);
                }}
              >
                关闭
              </button>
            </div>
            <div className={`row-between ${styles.switchRow}`}>
              <span>已知余量</span>
              <Switch checked={editKnown} onChange={setEditKnown} style={{ '--checked-color': '#F34B2F' }} />
            </div>
            {editKnown ? (
              <input
                className="input"
                value={editQty}
                onChange={(e) => setEditQty(e.target.value)}
                placeholder="数量"
                inputMode="decimal"
              />
            ) : null}
            <input
              className="input"
              value={editUnit}
              onChange={(e) => setEditUnit(e.target.value)}
              placeholder="单位"
            />
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => void saveEdit()}
            >
              保存
            </button>
            <button
              type="button"
              className={styles.dangerBtn}
              onClick={() => void confirmDelete(editing.id, editing.name)}
            >
              删除
            </button>
          </div>
        </div>
      ) : null}

      {panel === 'menu' ? (
        <div className={styles.modal}>
          <div className={styles.modalPanel}>
            <div className="row-between">
              <div>
                <div className={styles.modalTitle}>库存酒单</div>
                {menuSavedHint ? (
                  <div className={`muted ${styles.modalSub}`}>已自动保存到「我的 → 酒单」</div>
                ) : null}
              </div>
              <button type="button" className={styles.close} onClick={() => setPanel('none')}>
                关闭
              </button>
            </div>
            <div className={styles.menuList}>
              {menuRecipes.map((recipe, idx) => (
                <div key={`${recipe.recipeId ?? recipe.name}-${idx}`} className={`card ${styles.menuCard}`}>
                  <div className={styles.name}>{recipe.name}</div>
                  {recipe.nameEn ? <div className={`muted ${styles.en}`}>{recipe.nameEn}</div> : null}
                  <div
                    className={`${styles.badge} ${
                      recipe.matchType === 'full' ? styles.badgeFull : styles.badgePartial
                    }`}
                  >
                    {recipe.matchType === 'full' ? '全匹配' : '有缺料'}
                  </div>
                  {recipe.missingText ? (
                    <div className={`muted ${styles.meta}`}>缺：{recipe.missingText}</div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
