import { buildSearchIndex } from '@/lib/search/build';

// Written to out/search-index.json by the static export.
export const dynamic = 'force-static';

export async function GET() {
  return Response.json(await buildSearchIndex());
}
