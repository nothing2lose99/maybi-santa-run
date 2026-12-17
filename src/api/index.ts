import type { GameApi } from './types.ts';

/**
 * data-api trên thẻ nhúng thắng biến môi trường:
 *   data-api="mock" → demo localStorage · data-api="https://…/api" → server thật.
 */
export async function createApi(dataApi: string | undefined): Promise<GameApi> {
  const target = dataApi || (import.meta.env.VITE_API_MODE === 'http' ? import.meta.env.VITE_API_BASE || '/api' : 'mock');
  return target === 'mock' ? (await import('./mock.ts')).createMockApi() : (await import('./http.ts')).createHttpApi(target);
}
export type { GameApi } from './types.ts';
