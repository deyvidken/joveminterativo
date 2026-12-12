import { writeFile } from 'node:fs/promises';

const output = { updatedAt: new Date().toISOString(), instagram: null, youtube: null };
const graphVersion = process.env.META_GRAPH_VERSION || 'v24.0';

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  return response.json();
}

// Instagram Graph API: requer conta profissional (Business ou Creator), ID da conta e token válido.
if (process.env.INSTAGRAM_USER_ID && process.env.INSTAGRAM_ACCESS_TOKEN) {
  try {
    const params = new URLSearchParams({
      fields: 'id,caption,media_type,media_url,permalink,thumbnail_url,timestamp',
      limit: '1',
      access_token: process.env.INSTAGRAM_ACCESS_TOKEN
    });
    const result = await getJson(`https://graph.instagram.com/${graphVersion}/${process.env.INSTAGRAM_USER_ID}/media?${params}`);
    const post = result.data?.[0];
    if (post) output.instagram = {
      id: post.id,
      caption: post.caption || '',
      mediaType: post.media_type || '',
      media_url: post.media_url || null,
      thumbnail_url: post.thumbnail_url || null,
      permalink: post.permalink || null,
      timestamp: post.timestamp || null
    };
    else console.warn('Instagram API não retornou publicações.');
  } catch (error) { console.error('Falha ao consultar Instagram:', error.message); }
} else console.warn('Instagram não configurado: defina INSTAGRAM_USER_ID e INSTAGRAM_ACCESS_TOKEN nos Secrets do GitHub.');

// YouTube Data API v3: resolve o handle do canal e recupera o vídeo mais recente.
if (process.env.YOUTUBE_API_KEY) {
  try {
    const key = process.env.YOUTUBE_API_KEY;
    const handle = process.env.YOUTUBE_CHANNEL_HANDLE || '@TvJovemInterativo';
    const channel = await getJson(`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&forHandle=${encodeURIComponent(handle)}&key=${encodeURIComponent(key)}`);
    const channelItem = channel.items?.[0];
    const uploadsId = channelItem?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsId) throw new Error('Não foi possível localizar a playlist de envios do canal.');
    const playlist = await getJson(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(uploadsId)}&maxResults=1&key=${encodeURIComponent(key)}`);
    const video = playlist.items?.[0];
    const videoId = video?.contentDetails?.videoId || video?.snippet?.resourceId?.videoId;
    if (videoId) output.youtube = {
      videoId,
      title: video.snippet?.title || '',
      publishedAt: video.contentDetails?.videoPublishedAt || video.snippet?.publishedAt || null,
      thumbnail: video.snippet?.thumbnails?.high?.url || video.snippet?.thumbnails?.medium?.url || null
    };
  } catch (error) { console.error('Falha ao consultar YouTube:', error.message); }
} else console.warn('YouTube não configurado: defina YOUTUBE_API_KEY nos Secrets do GitHub.');

await writeFile('data/latest.json', JSON.stringify(output, null, 2) + '\n');
console.log('Feed salvo em data/latest.json');
