// Função da Vercel: GET /api/letterboxd → { profile, films } com os últimos filmes do diário no Letterboxd.
import { LETTERBOXD_USER, errorBody, recentFilms } from '../lib/feeds.js';

export async function GET() {
  try {
    const films = await recentFilms();
    return Response.json(
      { profile: `https://letterboxd.com/${LETTERBOXD_USER}/`, films },
      { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } },
    );
  } catch (err) {
    const { status, body } = errorBody(err);
    return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
