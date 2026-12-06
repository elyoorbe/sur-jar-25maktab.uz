import { D1RuntimeEnv, handleD1ApiRequest } from '../../shared/d1Engine';

interface PagesContext {
  request: Request;
  env: D1RuntimeEnv;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleD1ApiRequest(context.request, context.env);
}
