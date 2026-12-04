import type { MenuRecipe, SavedMenuDetail, SavedMenuSummary } from '@cocktail/shared';
import { formatShortDateTime } from '@cocktail/shared';
import { Dialog, Toast } from 'antd-mobile';
import { useEffect, useState } from 'react';
import { resolveMediaUrl } from '@/adapters/apiBase';
import { menuService } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import styles from './index.less';

type UiSummary = SavedMenuSummary & { dateLabel: string };

type UiRecipe = MenuRecipe & {
  imageUri?: string;
  meta: string;
  missingText?: string;
  ingredients?: Array<MenuRecipe['ingredients'][number] & { amountText?: string }>;
};

type UiDetail = Omit<SavedMenuDetail, 'recipes'> & {
  dateLabel: string;
  recipes: UiRecipe[];
};

function mapRecipe(item: MenuRecipe): UiRecipe {
  return {
    ...item,
    imageUri: resolveMediaUrl(item.imageUrl) || '',
    meta: [item.category, item.baseSpirit, item.glass, item.method].filter(Boolean).join(' · '),
    missingText: item.missing?.length ? item.missing.join('、') : '',
    ingredients: (item.ingredients ?? []).map((ing) => ({
      ...ing,
      amountText:
        ing.amount != null
          ? ` ${ing.amount}${ing.unit || ''}`
          : ing.unit
            ? ` ${ing.unit}`
            : '',
    })),
  };
}

export default function MenusPage() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<UiSummary[]>([]);
  const [detail, setDetail] = useState<UiDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  async function loadList() {
    setLoading(true);
    try {
      const list = (await menuService.list()) ?? [];
      setItems(
        list.map((item) => ({
          ...item,
          dateLabel: formatShortDateTime(item.createdAt),
        })),
      );
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '加载失败' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadList();
  }, []);

  async function openDetail(id: number) {
    setDetailLoading(true);
    setDetail({ id, title: '酒单详情', createdAt: '', recipeCount: 0, recipes: [], dateLabel: '' });
    try {
      const data = await menuService.detail(id);
      setDetail({
        ...data,
        dateLabel: formatShortDateTime(data.createdAt),
        recipes: (data.recipes ?? []).map(mapRecipe),
      });
    } catch (err) {
      setDetail(null);
      Toast.show({ content: err instanceof Error ? err.message : '加载失败' });
    } finally {
      setDetailLoading(false);
    }
  }

  async function confirmDelete(id: number, title: string) {
    const ok = await Dialog.confirm({
      title: '删除酒单',
      content: `确定删除「${title}」？`,
      confirmText: '删除',
      cancelText: '取消',
    });
    if (!ok) return;
    try {
      await menuService.remove(id);
      if (detail?.id === id) setDetail(null);
      await loadList();
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '删除失败' });
    }
  }

  if (detail) {
    return (
      <div className={`page ${styles.menus}`}>
        <PageHeader title="酒单详情" />
        <div className={`row-between ${styles.header}`}>
          <div className="flex1">
            <div className="title" style={{ fontSize: 20 }}>
              {detail.title}
            </div>
            <div className="muted">
              {detail.recipeCount} 款 · {detail.dateLabel}
            </div>
          </div>
          <button type="button" className={styles.close} onClick={() => setDetail(null)}>
            关闭
          </button>
        </div>
        {detailLoading ? (
          <div className="loader">加载中…</div>
        ) : (
          detail.recipes.map((recipe, idx) => (
            <div key={`${recipe.name}-${idx}`} className={`card ${styles.menuCard}`}>
              <div className="row gap-md">
                {recipe.imageUri ? (
                  <img className={styles.thumb} src={recipe.imageUri} alt="" />
                ) : (
                  <div className={`${styles.thumb} ${styles.thumbEmpty} muted`}>🍷</div>
                )}
                <div className="flex1">
                  <div className={styles.itemTitle}>{recipe.name}</div>
                  {recipe.nameEn ? <div className={`muted ${styles.en}`}>{recipe.nameEn}</div> : null}
                  <div className={`muted ${styles.meta}`}>{recipe.meta}</div>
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
              </div>
              {recipe.ingredients?.length ? (
                <div className={styles.block}>
                  <div className={styles.blockTitle}>材料</div>
                  {recipe.ingredients.map((ing) => (
                    <div key={ing.name} className={`muted ${styles.blockText}`}>
                      · {ing.name}
                      {ing.amountText}
                    </div>
                  ))}
                </div>
              ) : null}
              {recipe.instructions ? (
                <div className={styles.block}>
                  <div className={styles.blockTitle}>做法</div>
                  <div className={`muted ${styles.blockText}`}>{recipe.instructions}</div>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    );
  }

  return (
    <div className={`page ${styles.menus}`}>
      <PageHeader title="酒单" />
      <div className={styles.header}>
        <div className="title" style={{ fontSize: 22 }}>
          酒单
        </div>
        <div className="muted">用库存生成的酒单会自动保存在这里</div>
      </div>
      {loading ? (
        <div className="loader">加载中…</div>
      ) : items.length === 0 ? (
        <div className="empty">还没有酒单，去酒柜点「用库存生成酒单」吧</div>
      ) : (
        items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`card row ${styles.item}`}
            onClick={() => void openDetail(item.id)}
          >
            <div className="flex1">
              <div className={styles.itemTitle}>{item.title}</div>
              <div className={`muted ${styles.meta}`}>
                {item.recipeCount} 款配方 · {item.dateLabel}
              </div>
            </div>
            <span
              className={styles.del}
              onClick={(e) => {
                e.stopPropagation();
                void confirmDelete(item.id, item.title);
              }}
            >
              删除
            </span>
            <span className={`muted ${styles.chevron}`}>›</span>
          </button>
        ))
      )}
    </div>
  );
}
