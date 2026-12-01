import type { Response } from 'express';

interface SseClient {
  id: number;
  res: Response;
}

class EventBus {
  private clients: SseClient[] = [];
  private nextId = 1;

  subscribe(res: Response): number {
    const id = this.nextId++;
    this.clients.push({ id, res });
    return id;
  }

  unsubscribe(id: number): void {
    this.clients = this.clients.filter((c) => c.id !== id);
  }

  broadcast(event: string, data: unknown): void {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients) {
      try {
        client.res.write(payload);
      } catch {
        // client disconnected
      }
    }
  }

  clientCount(): number {
    return this.clients.length;
  }
}

export const eventBus = new EventBus();
