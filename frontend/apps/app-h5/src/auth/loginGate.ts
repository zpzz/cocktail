type Listener = (visible: boolean) => void;

type LoginGateState = {
  visible: boolean;
  listeners: Set<Listener>;
  inFlight: Promise<boolean> | null;
  pendingResolve: ((ok: boolean) => void) | null;
};

const gate: LoginGateState = {
  visible: false,
  listeners: new Set(),
  inFlight: null,
  pendingResolve: null,
};

function emit() {
  for (const listener of gate.listeners) {
    try {
      listener(gate.visible);
    } catch {
      // ignore
    }
  }
}

export function subscribeLoginPrompt(listener: Listener): () => void {
  gate.listeners.add(listener);
  listener(gate.visible);
  return () => {
    gate.listeners.delete(listener);
  };
}

/**
 * 弹出全局「先登录」对话框；多次并发调用合并为一次。
 * 登录成功 → true；暂不登录 → false。
 */
export function openLoginPrompt(): Promise<boolean> {
  if (gate.inFlight) {
    return gate.inFlight;
  }
  gate.visible = true;
  emit();
  gate.inFlight = new Promise<boolean>((resolve) => {
    gate.pendingResolve = resolve;
  }).finally(() => {
    gate.inFlight = null;
    gate.pendingResolve = null;
  });
  return gate.inFlight;
}

export function resolveLoginPrompt(ok: boolean) {
  const resolve = gate.pendingResolve;
  gate.visible = false;
  gate.pendingResolve = null;
  gate.inFlight = null;
  emit();
  resolve?.(ok);
}

/** 仅关闭弹层，保留 pending Promise（用于跳转登录页） */
export function resolveLoginPromptKeepPending() {
  gate.visible = false;
  emit();
}
