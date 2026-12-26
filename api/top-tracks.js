// Função da Vercel: GET /api/top-tracks → { tracks } com as 10 músicas mais ouvidas no Spotify.
import { errorBody, topTracks } from '../lib/feeds.js';

export async function GET() {
  try {
    // A CDN da Vercel guarda a resposta por uma hora e serve a antiga enquanto busca a nova.
    return Response.json({ tracks: await topTracks() }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } });
  } catch (err) {
    const { status, body } = errorBody(err);
    return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
