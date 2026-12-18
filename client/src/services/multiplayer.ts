import type {
  ClientWsMessage,
  PlayerIdentity,
  ServerWsMessage,
} from '@royal-puzzle/shared';

type MessageListener = (msg: ServerWsMessage) => void;
type StatusListener = (status: 'disconnected' | 'connecting' | 'connected') => void;

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private identity: PlayerIdentity | null = null;
  private messageListeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();
  private reconnectTimer: number | null = null;
  private shouldReconnect = false;
  private currentStatus: 'disconnected' | 'connecting' | 'connected' = 'disconnected';

  public get status() {
    return this.currentStatus;
  }

  private setStatus(next: 'disconnected' | 'connecting' | 'connected') {
    if (this.currentStatus === next) return;
    this.currentStatus = next;
    for (const l of this.statusListeners) l(next);
  }

  public onMessage(fn: MessageListener): () => void {
    this.messageListeners.add(fn);
    return () => this.messageListeners.delete(fn);
  }

  public onStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    fn(this.currentStatus);
    return () => this.statusListeners.delete(fn);
  }

  public connect(identity: PlayerIdentity): void {
    this.identity = identity;
    this.shouldReconnect = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.openSocket();
  }

  private openSocket(): void {
    if (!this.identity) return;
    const configuredWs = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = configuredWs || `${proto}//${window.location.host}/ws`;
    this.setStatus('connecting');

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (!this.identity) return;
        this.send({
          type: 'auth',
          playerId: this.identity.playerId,
          sessionToken: this.identity.sessionToken,
          nickname: this.identity.nickname,
          avatarId: this.identity.avatarId,
        });
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerWsMessage;
          if (msg.type === 'auth_ok') {
            this.setStatus('connected');
          }
          for (const listener of this.messageListeners) {
            listener(msg);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        this.ws = null;
        this.setStatus('disconnected');
        if (this.shouldReconnect) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.setStatus('disconnected');
      if (this.shouldReconnect) {
        this.scheduleReconnect();
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldReconnect && this.identity) {
        this.openSocket();
      }
    }, 2500);
  }

  public send(msg: ClientWsMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  public disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('disconnected');
  }
}

export const mpClient = new MultiplayerClient();
