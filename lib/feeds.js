// Dados que o site busca fora: as músicas mais ouvidas no Spotify e os últimos filmes do Letterboxd.
// Usado pelas funções da Vercel (api/) e pelo servidor local (server.js).
// O Spotify precisa das variáveis de ambiente SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET e
// SPOTIFY_REFRESH_TOKEN (veja scripts/spotify-auth.js); o Letterboxd usa o feed RSS público, sem chave.

const CACHE_MS = 60 * 60 * 1000; // o Spotify recalcula o top devagar; uma consulta por hora basta

// ---------- Spotify ----------
let cache = { at: 0, tracks: null };

async function accessToken() {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = process.env;
  if (!id || !secret || !refresh) throw Object.assign(new Error('Spotify não configurado'), { status: 503 });
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh }),
  });
  if (!res.ok) throw new Error(`Token do Spotify: ${res.status}`);
  return (await res.json()).access_token;
}

export async function topTracks() {
  if (cache.tracks && Date.now() - cache.at < CACHE_MS) return cache.tracks;
  try {
    const token = await accessToken();
    const res = await fetch('https://api.spotify.com/v1/me/top/tracks?limit=10&time_range=short_term', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`Top do Spotify: ${res.status}`);
    const { items } = await res.json();
    const tracks = items.map((t) => ({
      name: t.name,
      artists: t.artists.map((a) => a.name).join(', '),
      album: t.album.name,
      image: (t.album.images.find((i) => i.width && i.width <= 300) ?? t.album.images[0])?.url ?? null,
      url: t.external_urls.spotify,
    }));
    cache = { at: Date.now(), tracks };
    return tracks;
  } catch (err) {
    if (cache.tracks) return cache.tracks; // se o Spotify falhar, mostra a última lista boa
    throw err;
  }
}

// ---------- Letterboxd ----------
export const LETTERBOXD_USER = 'bennnnnyson';
let filmsCache = { at: 0, films: null };

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) => text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(1).replace(/^x/i, '0x'))) : ENTITIES[e] ?? m);
const tag = (xml, name) => xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1].trim() ?? '';

/** Últimos filmes do diário. O feed também traz listas, que ficam de fora. */
export async function recentFilms() {
  if (filmsCache.films && Date.now() - filmsCache.at < CACHE_MS) return filmsCache.films;
  try {
    const res = await fetch(`https://letterboxd.com/${LETTERBOXD_USER}/rss/`, { headers: { 'User-Agent': 'Mozilla/5.0 (portfolio feed)' } });
    if (!res.ok) throw new Error(`RSS do Letterboxd: ${res.status}`);
    const xml = await res.text();
    const films = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
      .map(([, item]) => item)
      .filter((item) => item.includes('<letterboxd:filmTitle>'))
      .slice(0, 12)
      .map((item) => {
        const rating = Number(tag(item, 'letterboxd:memberRating'));
        const poster = tag(item, 'description').match(/<img src="([^"]+)"/)?.[1] ?? null;
        return {
          title: decode(tag(item, 'letterboxd:filmTitle')),
          year: tag(item, 'letterboxd:filmYear'),
          rating: rating > 0 ? rating : null,
          liked: tag(item, 'letterboxd:memberLike') === 'Yes',
          rewatch: tag(item, 'letterboxd:rewatch') === 'Yes',
          watched: tag(item, 'letterboxd:watchedDate'),
          poster: poster?.replace('-0-600-0-900-', '-0-230-0-345-') ?? null,
          url: tag(item, 'link'),
        };
      });
    filmsCache = { at: Date.now(), films };
    return films;
  } catch (err) {
    if (filmsCache.films) return filmsCache.films;
    throw err;
  }
}

/** Resposta de erro igual nas duas rotas: 503 quando falta configuração, 502 quando o serviço de fora falhou. */
export function errorBody(err) {
  const status = err.status ?? 502;
  if (status !== 503) console.error(err);
  return { status, body: { error: status === 503 ? 'not_configured' : 'unavailable' } };
}
