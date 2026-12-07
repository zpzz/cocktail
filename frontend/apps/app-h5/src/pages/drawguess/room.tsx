import { history, useLocation } from '@umijs/max';
import { Toast } from 'antd-mobile';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolveWsUrl } from '@/adapters/ws';
import { PageHeader } from '@/components/PageHeader';
import { store } from '@/store';
import { requireAuth } from '@/utils/nav';
import styles from './room.less';

type Player = {
  playerId: string;
  nickname: string;
  score: number;
  host?: boolean;
  drawing?: boolean;
  self?: boolean;
};

type ChatItem = {
  id: string;
  nickname: string;
  text: string;
  system?: boolean;
};

type Point = { x: number; y: number };

function qs(search: string) {
  return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
}

function normalizePoints(raw: unknown): Point[] {
  if (!Array.isArray(raw)) return [];
  const out: Point[] = [];
  for (const item of raw) {
    if (Array.isArray(item) && item.length >= 2) {
      const x = Number(item[0]);
      const y = Number(item[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y });
      continue;
    }
    if (item && typeof item === 'object') {
      const x = Number((item as Point).x);
      const y = Number((item as Point).y);
      if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y });
    }
  }
  return out;
}

export default function DrawGuessRoomPage() {
  const location = useLocation();
  const params = useMemo(() => qs(location.search), [location.search]);
  const mode = params.get('mode') || 'join';
  const roomParam = params.get('room') || '';
  const nickname = params.get('nickname') || store.getState().auth.nickname || '玩家';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const drawingRef = useRef(false);
  const pointsRef = useRef<Point[]>([]);
  const canDrawRef = useRef(false);
  const inRoomRef = useRef(false);
  const phaseRef = useRef<'lobby' | 'drawing'>('lobby');
  const cssSizeRef = useRef({ w: 1, h: 1 });
  const joinArgsRef = useRef({ mode, roomParam, nickname });
  joinArgsRef.current = { mode, roomParam, nickname };
  /** 已入房后的房间号：重连时一律 join，避免 URL 仍是 mode=create 时反复开新房 */
  const roomCodeRef = useRef(roomParam);

  const [roomCode, setRoomCode] = useState(roomParam);
  const [phase, setPhase] = useState<'lobby' | 'drawing'>('lobby');
  const [players, setPlayers] = useState<Player[]>([]);
  const [selfId, setSelfId] = useState('');
  const [hostId, setHostId] = useState('');
  const [drawerId, setDrawerId] = useState('');
  const [drawerName, setDrawerName] = useState('');
  const [hint, setHint] = useState('');
  const [secretWord, setSecretWord] = useState('');
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [draft, setDraft] = useState('');
  const [connected, setConnected] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const isHost = !!(selfId && selfId === hostId);
  const isDrawer = !!(selfId && selfId === drawerId);
  const canDraw = phase === 'lobby' || isDrawer;
  canDrawRef.current = canDraw;
  phaseRef.current = phase;

  const pushChat = useCallback((item: Omit<ChatItem, 'id'>) => {
    setChats((prev) => [...prev.slice(-80), { ...item, id: `${Date.now()}-${Math.random()}` }]);
  }, []);

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h } = cssSizeRef.current;
    ctx.fillStyle = '#1b1b1f';
    ctx.fillRect(0, 0, w, h);
  }, []);

  const drawStroke = useCallback((pts: Point[], color = '#f5f5f5', width = 3) => {
    const canvas = canvasRef.current;
    if (!canvas || pts.length < 1) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h } = cssSizeRef.current;
    if (w <= 1 || h <= 1) return;
    try {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x * w, pts[0].y * h);
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(pts[i].x * w, pts[i].y * h);
      }
      ctx.stroke();
    } catch {
      // ignore canvas draw errors
    }
  }, []);

  const sendJson = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    // 尚未入房成功时，忽略笔画，避免弹出「你还不在房间内」
    if (payload.type === 'stroke' && !inRoomRef.current) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore send failures while reconnecting
    }
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chats]);

  useEffect(() => {
    let cancelled = false;
    let ws: WebSocket | null = null;
    let errorToastAt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let intentionalClose = false;

    const stopHeartbeat = () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    const startHeartbeat = () => {
      stopHeartbeat();
      heartbeatTimer = setInterval(() => {
        const sock = wsRef.current;
        if (sock && sock.readyState === WebSocket.OPEN) {
          try {
            sock.send(JSON.stringify({ type: 'ping' }));
          } catch {
            // ignore
          }
        }
      }, 25000);
    };

    const enterRoom = (sock: WebSocket) => {
      const { mode: joinMode, roomParam: joinRoom, nickname: joinName } = joinArgsRef.current;
      const known = roomCodeRef.current.trim();
      // 已有房号（含创建成功后、或 URL 带 room）→ 一律 join，避免 create 开出第二个空房
      if (known) {
        sock.send(JSON.stringify({ type: 'join', roomCode: known, nickname: joinName }));
      } else if (joinMode === 'create') {
        sock.send(JSON.stringify({ type: 'create', nickname: joinName }));
      } else {
        sock.send(JSON.stringify({ type: 'join', roomCode: joinRoom, nickname: joinName }));
      }
    };

    const connect = async () => {
      const ok = await requireAuth();
      if (!ok || cancelled) return;
      const token = store.getState().auth.accessToken;
      if (!token) {
        Toast.show({ content: '请先登录' });
        history.replace('/drawguess');
        return;
      }

      const url = resolveWsUrl('/ws/drawguess', { token });
      ws = new WebSocket(url);
      wsRef.current = ws;
      inRoomRef.current = false;

      ws.onopen = () => {
        if (cancelled) return;
        setConnected(true);
        enterRoom(ws!);
        startHeartbeat();
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');
        if (type === 'pong') return;
        if (type === 'error') {
          const text = String(msg.message || '出错了');
          if (text.includes('还不在房间')) return;
          const now = Date.now();
          if (now - errorToastAt > 1200) {
            errorToastAt = now;
            Toast.show({ content: text });
          }
          return;
        }
        if (type === 'room') {
          inRoomRef.current = true;
          const code = String(msg.roomCode || '');
          roomCodeRef.current = code;
          setRoomCode(code);
          // 把地址改成 join，防止刷新/StrictMode 再走 create
          if (code) {
            const nick = encodeURIComponent(joinArgsRef.current.nickname || '玩家');
            history.replace(`/drawguess/room?mode=join&room=${encodeURIComponent(code)}&nickname=${nick}`);
          }
          setPhase(String(msg.phase) === 'drawing' ? 'drawing' : 'lobby');
          setHostId(String(msg.hostId || ''));
          setDrawerId(String(msg.drawerId || ''));
          const list = (msg.players as Player[]) || [];
          setPlayers(list);
          const me = list.find((p) => p.self);
          if (me) setSelfId(me.playerId);
          const drawer = list.find((p) => p.drawing);
          if (drawer) setDrawerName(drawer.nickname);
          return;
        }
        if (type === 'round_start') {
          setPhase('drawing');
          setDrawerId(String(msg.drawerId || ''));
          setDrawerName(String(msg.drawerNickname || ''));
          setHint(String(msg.hint || ''));
          setSecretWord(typeof msg.word === 'string' ? msg.word : '');
          clearCanvas();
          Toast.show({
            content: msg.word
              ? `轮到你画「${msg.word}」`
              : `${msg.drawerNickname || '画手'} 开始画画了`,
          });
          return;
        }
        if (type === 'stroke') {
          const pts = normalizePoints(msg.points);
          if (pts.length) {
            drawStroke(pts, String(msg.color || '#f5f5f5'), Number(msg.width || 3));
          }
          return;
        }
        if (type === 'clear') {
          clearCanvas();
          return;
        }
        if (type === 'chat') {
          pushChat({
            nickname: String(msg.nickname || '玩家'),
            text: String(msg.text || ''),
            system: Boolean(msg.system),
          });
          return;
        }
        if (type === 'correct') {
          pushChat({
            nickname: '系统',
            text: `${msg.nickname} 猜对了！答案是「${msg.word}」`,
            system: true,
          });
          setSecretWord('');
          setHint('');
          setDrawerId('');
          setDrawerName('');
          setPhase('lobby');
        }
      };

      ws.onclose = () => {
        inRoomRef.current = false;
        stopHeartbeat();
        if (cancelled || intentionalClose) return;
        setConnected(false);
        // 断线自动重连并 join 原房号
        reconnectTimer = setTimeout(() => {
          if (!cancelled) void connect();
        }, 1200);
      };

      ws.onerror = () => {
        if (cancelled) return;
        const now = Date.now();
        if (now - errorToastAt > 2000) {
          errorToastAt = now;
          Toast.show({ content: '连接失败，请确认后端已启动，且网关已转发 /ws/' });
        }
      };
    };

    void connect();

    return () => {
      cancelled = true;
      intentionalClose = true;
      inRoomRef.current = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      stopHeartbeat();
      try {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'leave' }));
        }
      } catch {
        // ignore
      }
      ws?.close();
      wsRef.current = null;
    };
    // 进房页只挂载一次连接；房号变化靠 roomCodeRef + join，不要因 replace URL 拆掉连接
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const ratio = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = Math.max(240, Math.floor(parent.clientWidth * 0.72));
      cssSizeRef.current = { w, h };
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = Math.floor(w * ratio);
      canvas.height = Math.floor(h * ratio);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.fillStyle = '#1b1b1f';
        ctx.fillRect(0, 0, w, h);
      }
    };

    const pointFromClient = (clientX: number, clientY: number): Point | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)),
        y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)),
      };
    };

    const flushStroke = () => {
      const pts = pointsRef.current;
      if (pts.length < 2) {
        pointsRef.current = [];
        return;
      }
      sendJson({ type: 'stroke', points: pts, color: '#f5f5f5', width: 3 });
      pointsRef.current = [];
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!canDrawRef.current) return;
      try {
        e.preventDefault();
      } catch {
        // passive listener 时忽略
      }
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // 部分环境不支持 capture
      }
      drawingRef.current = true;
      const p = pointFromClient(e.clientX, e.clientY);
      if (!p) return;
      pointsRef.current = [p];
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!drawingRef.current || !canDrawRef.current) return;
      const p = pointFromClient(e.clientX, e.clientY);
      if (!p) return;
      const pts = pointsRef.current;
      const last = pts[pts.length - 1];
      pts.push(p);
      if (last) drawStroke([last, p]);
      if (pts.length >= 8) {
        sendJson({ type: 'stroke', points: pts.slice(), color: '#f5f5f5', width: 3 });
        pointsRef.current = [p];
      }
    };

    const onPointerUp = () => {
      if (!drawingRef.current) return;
      drawingRef.current = false;
      flushStroke();
    };

    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    return () => {
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
    };
  }, [drawStroke, sendJson]);

  function onStart() {
    sendJson({ type: 'start' });
  }

  function onNext() {
    sendJson({ type: 'next' });
  }

  function onClear() {
    sendJson({ type: 'clear' });
    clearCanvas();
  }

  function onSendChat() {
    const text = draft.trim();
    if (!text) return;
    if (isDrawer && phase === 'drawing') {
      Toast.show({ content: '画手不能猜词哦' });
      return;
    }
    sendJson({ type: 'chat', text });
    setDraft('');
  }

  function copyRoomCode() {
    if (!roomCode) return;
    void navigator.clipboard?.writeText(roomCode);
    Toast.show({ content: `房间号 ${roomCode} 已复制` });
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title={roomCode ? `房间 ${roomCode}` : '你画我猜'}
        right={
          <span className={styles.statusDot} data-on={connected ? '1' : '0'}>
            {connected ? '已连接' : '连接中'}
          </span>
        }
      />

      <div className={styles.roomBanner}>
        <button type="button" className={styles.roomCodeBtn} onClick={copyRoomCode}>
          房号 <b>{roomCode || '----'}</b>
          <span className="muted">点击复制</span>
        </button>
        <div className={styles.bannerActions}>
          {isHost && phase !== 'drawing' ? (
            <button type="button" className={styles.primaryMini} onClick={onStart}>
              {players.some((p) => p.score > 0) ? '下一题' : '开始游戏'}
            </button>
          ) : null}
          {canDraw ? (
            <button type="button" className={styles.miniBtn} onClick={onClear}>
              清空画板
            </button>
          ) : null}
          {isDrawer && phase === 'drawing' ? (
            <button type="button" className={styles.miniBtn} onClick={onNext}>
              跳过
            </button>
          ) : null}
        </div>
      </div>

      <div className={styles.membersCard}>
        <div className={styles.membersHead}>
          <span>房间成员（{players.length}）</span>
          <span className="muted">{phase === 'drawing' ? '游戏中' : '大厅可共享涂鸦'}</span>
        </div>
        {players.length === 0 ? (
          <div className={`muted ${styles.emptyMembers}`}>等待加入…</div>
        ) : (
          <div className={styles.memberList}>
            {players.map((p) => (
              <div
                key={p.playerId}
                className={styles.memberRow}
                data-self={p.self ? '1' : '0'}
                data-draw={p.drawing ? '1' : '0'}
              >
                <div className={styles.avatar}>{p.nickname.slice(0, 1)}</div>
                <div className={styles.memberMeta}>
                  <div className={styles.memberName}>
                    {p.nickname}
                    {p.self ? <span className={styles.tagMe}>我</span> : null}
                    {p.host ? <span className={styles.tagHost}>房主</span> : null}
                    {p.drawing ? <span className={styles.tagDraw}>画手</span> : null}
                  </div>
                  <div className={`muted ${styles.memberScore}`}>积分 {p.score}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.meta}>
        {phase === 'drawing' ? (
          isDrawer ? (
            <span>
              请画：<b>{secretWord || '…'}</b>
            </span>
          ) : (
            <span>
              {drawerName || '画手'} 在画，猜词：<b>{hint || '□□'}</b>
            </span>
          )
        ) : (
          <span className="muted">
            {isHost
              ? '大厅里所有人都能画（实时同步）。人齐后点「开始游戏」。'
              : '大厅可一起涂鸦同步。等待房主开始游戏。'}
          </span>
        )}
      </div>

      <div className={styles.boardWrap}>
        <canvas
          ref={canvasRef}
          className={styles.board}
          data-candraw={canDraw ? '1' : '0'}
        />
        {!canDraw ? <div className={styles.boardHint}>当前只能观看画手作画</div> : null}
      </div>

      <div className={styles.chat}>
        <div className={styles.chatList}>
          {chats.map((c) => (
            <div key={c.id} className={c.system ? styles.sys : styles.msg}>
              {!c.system ? <span className={styles.who}>{c.nickname}：</span> : null}
              {c.text}
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>
        <div className={styles.composer}>
          <input
            className={styles.chatInput}
            value={draft}
            maxLength={80}
            placeholder={isDrawer && phase === 'drawing' ? '画手不能猜词' : '输入猜测或聊天…'}
            disabled={!!(isDrawer && phase === 'drawing')}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSendChat();
            }}
          />
          <button type="button" className={styles.sendBtn} onClick={onSendChat}>
            发送
          </button>
        </div>
      </div>
    </div>
  );
}
