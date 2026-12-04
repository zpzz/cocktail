import type { CustomSummary } from '@cocktail/shared';
import { formatShortDateTime } from '@cocktail/shared';
import { history } from '@umijs/max';
import { Dialog, Toast } from 'antd-mobile';
import { useEffect, useState } from 'react';
import { resolveMediaUrl } from '@/adapters/apiBase';
import { customService } from '@/api';
import { PageHeader } from '@/components/PageHeader';
import styles from './index.less';

type UiItem = CustomSummary & {
  imageUri?: string;
  meta: string;
};

export default function CustomsPage() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<UiItem[]>([]);

  async function loadList() {
    setLoading(true);
    try {
      const list = (await customService.list()) ?? [];
      setItems(
        list.map((item) => ({
          ...item,
          imageUri: resolveMediaUrl(item.imageUrl) || '',
          meta: [item.glass, item.method, formatShortDateTime(item.createdAt)]
            .filter(Boolean)
            .join(' · '),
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

  async function confirmDelete(id: number, name: string) {
    const ok = await Dialog.confirm({
      title: '删除特调',
      content: `确定删除「${name}」？`,
      confirmText: '删除',
      cancelText: '取消',
    });
    if (!ok) return;
    try {
      await customService.remove(id);
      await loadList();
    } catch (err) {
      Toast.show({ content: err instanceof Error ? err.message : '删除失败' });
    }
  }

  return (
    <div className={`page ${styles.customs}`}>
      <PageHeader title="特调" />
      <div className={styles.header}>
        <div className="title" style={{ fontSize: 22 }}>
          特调
        </div>
        <div className="muted">工作台生成的专属配方卡片</div>
      </div>
      {loading ? (
        <div className="loader">加载中…</div>
      ) : items.length === 0 ? (
        <div className="empty">还没有特调，去工作台调制一杯吧</div>
      ) : (
        items.map((item) => (
          <div key={item.id} className={`card row gap-md ${styles.item}`}>
            <button
              type="button"
              className={styles.main}
              onClick={() => history.push(`/recipe-detail?customId=${item.id}&from=customs`)}
            >
              {item.imageUri ? (
                <img className={styles.thumb} src={item.imageUri} alt="" />
              ) : (
                <div className={`${styles.thumb} ${styles.thumbEmpty} muted`}>🍷</div>
              )}
              <div className="flex1">
                <div className={styles.itemTitle}>{item.name}</div>
                {item.nameEn ? <div className={`muted ${styles.en}`}>{item.nameEn}</div> : null}
                <div className={`muted ${styles.meta}`}>{item.meta}</div>
                {item.flavorSummary ? (
                  <div className={`muted ${styles.flavor}`}>{item.flavorSummary}</div>
                ) : null}
              </div>
            </button>
            <button
              type="button"
              className={styles.del}
              onClick={() => void confirmDelete(item.id, item.name)}
            >
              删除
            </button>
          </div>
        ))
      )}
    </div>
  );
}
