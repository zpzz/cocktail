import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import styles from './index.less';

type Face = 1 | 2 | 3 | 4 | 5 | 6;

const FACE_ROT: Record<Face, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: -90, y: 0 },
  3: { x: 0, y: -90 },
  4: { x: 0, y: 90 },
  5: { x: 90, y: 0 },
  6: { x: 0, y: 180 },
};

const PIP_MAP: Record<Face, number[]> = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

type DieState = {
  id: number;
  value: Face;
  spinX: number;
  spinY: number;
  rolling: boolean;
};

function randomFace(): Face {
  return (Math.floor(Math.random() * 6) + 1) as Face;
}

function DiceCube({
  value,
  spinX,
  spinY,
  rolling,
}: {
  value: Face;
  spinX: number;
  spinY: number;
  rolling: boolean;
}) {
  const base = FACE_ROT[value];
  const transform = `rotateX(${spinX + base.x}deg) rotateY(${spinY + base.y}deg)`;

  return (
    <div className={styles.scene}>
      <div
        className={`${styles.cube} ${rolling ? styles.rolling : ''}`}
        style={{ transform }}
      >
        {([1, 2, 3, 4, 5, 6] as Face[]).map((face) => (
          <div key={face} className={`${styles.face} ${styles[`face${face}`]}`}>
            <div className={styles.pips}>
              {Array.from({ length: 9 }, (_, i) => i + 1).map((slot) => (
                <span
                  key={slot}
                  className={PIP_MAP[face].includes(slot) ? styles.pip : styles.pipEmpty}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DiceGamePage() {
  const [count, setCount] = useState(2);
  const [dice, setDice] = useState<DieState[]>(() =>
    Array.from({ length: 2 }, (_, i) => ({
      id: i + 1,
      value: 1 as Face,
      spinX: 0,
      spinY: 0,
      rolling: false,
    })),
  );
  const [history, setHistory] = useState<string[]>([]);
  const rolling = dice.some((d) => d.rolling);

  const total = useMemo(() => dice.reduce((s, d) => s + d.value, 0), [dice]);

  function syncCount(next: number) {
    const n = Math.min(5, Math.max(1, next));
    setCount(n);
    setDice((prev) => {
      const list: DieState[] = [];
      for (let i = 0; i < n; i += 1) {
        list.push(
          prev[i] || {
            id: i + 1,
            value: 1,
            spinX: 0,
            spinY: 0,
            rolling: false,
          },
        );
      }
      return list.map((d, i) => ({ ...d, id: i + 1 }));
    });
  }

  function roll() {
    if (rolling) return;
    const targets = dice.map(() => randomFace());

    setDice((prev) =>
      prev.map((d, i) => ({
        ...d,
        rolling: true,
        // 多转几圈再落到目标面
        spinX: d.spinX + 360 * (3 + Math.floor(Math.random() * 3)),
        spinY: d.spinY + 360 * (3 + Math.floor(Math.random() * 4)),
        value: targets[i],
      })),
    );

    window.setTimeout(() => {
      setDice((prev) => prev.map((d) => ({ ...d, rolling: false })));
      const sum = targets.reduce((s, v) => s + v, 0);
      const line = `${targets.join(' + ')} = ${sum}`;
      setHistory((h) => [line, ...h].slice(0, 12));
    }, 1200);
  }

  return (
    <div className={styles.page}>
      <PageHeader title="摇骰子" />
      <div className={styles.body}>
        <div className={styles.stage}>
          <div className={styles.glow} />
          <div className={styles.diceRow} data-count={count}>
            {dice.map((d) => (
              <DiceCube
                key={d.id}
                value={d.value}
                spinX={d.spinX}
                spinY={d.spinY}
                rolling={d.rolling}
              />
            ))}
          </div>
          <div className={styles.result}>
            <span className={styles.resultLabel}>点数合计</span>
            <strong className={styles.resultValue}>{total}</strong>
          </div>
        </div>

        <div className={styles.controls}>
          <div className={styles.countRow}>
            <span className={styles.countLabel}>骰子数量</span>
            <div className={styles.stepper}>
              <button type="button" className={styles.stepBtn} disabled={rolling || count <= 1} onClick={() => syncCount(count - 1)}>
                −
              </button>
              <span className={styles.countValue}>{count}</span>
              <button type="button" className={styles.stepBtn} disabled={rolling || count >= 5} onClick={() => syncCount(count + 1)}>
                +
              </button>
            </div>
          </div>

          <button type="button" className={styles.rollBtn} disabled={rolling} onClick={roll}>
            {rolling ? '滚动中…' : '摇一摇'}
          </button>
        </div>

        <div className={styles.history}>
          <div className={styles.historyTitle}>最近记录</div>
          {history.length === 0 ? (
            <div className={`muted ${styles.historyEmpty}`}>还没有摇过，点「摇一摇」试试</div>
          ) : (
            <ul className={styles.historyList}>
              {history.map((line, idx) => (
                <li key={`${line}-${idx}`}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
