

export interface YouTubeChannelInfo {
  channelId: string;
  title: string;
  customUrl: string;
  handle: string;
  matchesTargetChannel: boolean;
  subscriberCount: string;
  videoCount: string;
  thumbnailUrl: string;
}

export interface YouTubePlaylist {
  id: string;
  title: string;
}

const TARGET_HANDLE = (process.env.YOUTUBE_TARGET_HANDLE || '@codewithzoro786').toLowerCase();

const activeUploadKeys = new Map<string, { status: 'uploading' | 'done'; videoId?: string; youtubeUrl?: string }>();

export async function verifyYouTubeChannel(accessToken: string): Promise<{
  channel: YouTubeChannelInfo;
  hasUploadScope: boolean;
}> {
  let hasUploadScope = false;
  try {
    const tokenInfoResp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
    );
    if (tokenInfoResp.ok) {
      const info = (await tokenInfoResp.json()) as { scope?: string };
      const scopes = (info.scope || '').split(/\s+/);
      hasUploadScope =
        scopes.includes('https://www.googleapis.com/auth/youtube.upload') ||
        scopes.includes('https://www.googleapis.com/auth/youtube') ||
        scopes.includes('https://www.googleapis.com/auth/youtube.force-ssl');
    }
  } catch {
    hasUploadScope = false;
  }

  const resp = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`YouTube channel lookup failed (${resp.status}): ${text}`);
  }
  const json = (await resp.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: { default?: { url?: string } };
      };
      statistics?: { subscriberCount?: string; videoCount?: string };
    }>;
  };
  const item = json.items?.[0];
  if (!item) {
    throw new Error('No YouTube channel found on the authenticated Google account.');
  }

  const handle = item.snippet?.customUrl || '';
  const matchesTargetChannel = handle.toLowerCase() === TARGET_HANDLE;

  return {
    channel: {
      channelId: item.id,
      title: item.snippet?.title || 'Connected Channel',
      customUrl: handle,
      handle: handle || 'Not set',
      matchesTargetChannel,
      subscriberCount: item.statistics?.subscriberCount || '0',
      videoCount: item.statistics?.videoCount || '0',
      thumbnailUrl: item.snippet?.thumbnails?.default?.url || '',
    },
    hasUploadScope,
  };
}

export async function listUserPlaylists(accessToken: string): Promise<YouTubePlaylist[]> {
  const resp = await fetch(
    'https://www.googleapis.com/youtube/v3/playlists?part=snippet&mine=true&maxResults=50',
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!resp.ok) {
    return [];
  }
  const json = (await resp.json()) as {
    items?: Array<{ id: string; snippet?: { title?: string } }>;
  };
  return (json.items || []).map((p) => ({
    id: p.id,
    title: p.snippet?.title || p.id,
  }));
}

export async function uploadVideoToYouTube(opts: {
  accessToken: string;
  idempotencyKey: string;
  videoBuffer?: Buffer;
  videoUrl?: string;
  thumbnailBuffer?: Buffer;
  thumbnailMimeType?: string;
  thumbnailUrl?: string;
  title: string;
  description: string;
  tags: string[];
  visibility: 'private' | 'unlisted' | 'public';
  madeForKids: boolean;
  publishAt?: string;
  playlistId?: string;
}): Promise<{ youtubeVideoId: string; youtubeUrl: string }> {
  const existing = activeUploadKeys.get(opts.idempotencyKey);
  if (existing?.status === 'done' && existing.videoId && existing.youtubeUrl) {
    return { youtubeVideoId: existing.videoId, youtubeUrl: existing.youtubeUrl };
  }
  if (existing?.status === 'uploading') {
    throw new Error('Upload already in progress for this approval key (duplicate upload prevented).');
  }

  activeUploadKeys.set(opts.idempotencyKey, { status: 'uploading' });

  try {
    let videoBytes: Buffer | undefined = opts.videoBuffer;
    if (!videoBytes && opts.videoUrl && /^https:\/\//i.test(opts.videoUrl)) {
      const resp = await fetch(opts.videoUrl);
      if (!resp.ok) {
        throw new Error(`Failed to fetch merged video from Firebase Storage (${resp.status}).`);
      }
      videoBytes = Buffer.from(await resp.arrayBuffer());
    }
    if (!videoBytes || videoBytes.length === 0) {
      throw new Error('Merged MP4 video file is required for YouTube upload.');
    }

    // YouTube requires privacyStatus='private' when publishAt is specified
    const effectivePrivacy = opts.publishAt ? 'private' : opts.visibility;

    const metadataBody = {
      snippet: {
        title: opts.title.slice(0, 100),
        description: opts.description.slice(0, 5000),
        tags: opts.tags.slice(0, 25),
        categoryId: '27', // Education
        defaultLanguage: 'ta',
      },
      status: {
        privacyStatus: effectivePrivacy,
        selfDeclaredMadeForKids: opts.madeForKids,
        ...(opts.publishAt ? { publishAt: new Date(opts.publishAt).toISOString() } : {}),
      },
    };

    const initResp = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${opts.accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(videoBytes.length),
          'X-Upload-Content-Type': 'video/mp4',
        },
        body: JSON.stringify(metadataBody),
      },
    );

    if (!initResp.ok) {
      const errText = await initResp.text();
      throw new Error(`YouTube upload session failed (${initResp.status}): ${errText}`);
    }

    const uploadLocation = initResp.headers.get('location');
    if (!uploadLocation) {
      throw new Error('YouTube did not return a resumable upload URL.');
    }

    const putResp = await fetch(uploadLocation, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(videoBytes.length),
      },
      body: new Uint8Array(videoBytes),
    });

    if (!putResp.ok) {
      const errText = await putResp.text();
      throw new Error(`YouTube video binary upload failed (${putResp.status}): ${errText}`);
    }

    const uploadedJson = (await putResp.json()) as { id?: string };
    const videoId = uploadedJson.id;
    if (!videoId) {
      throw new Error('YouTube upload succeeded without returning a video ID.');
    }

    let thumbBytes: Buffer | undefined = opts.thumbnailBuffer;
    let thumbMime = opts.thumbnailMimeType || 'image/jpeg';
    if (!thumbBytes && opts.thumbnailUrl && /^https:\/\//i.test(opts.thumbnailUrl)) {
      const thumbFetch = await fetch(opts.thumbnailUrl);
      if (thumbFetch.ok) {
        thumbBytes = Buffer.from(await thumbFetch.arrayBuffer());
        thumbMime = thumbFetch.headers.get('content-type') || thumbMime;
      }
    }

    if (thumbBytes && thumbBytes.length > 0) {
      try {
        const thumbResp = await fetch(
          `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${opts.accessToken}`,
              'Content-Type': thumbMime,
            },
            body: new Uint8Array(thumbBytes),
          },
        );
        if (!thumbResp.ok) {
          console.warn('Thumbnail upload warning:', await thumbResp.text());
        }
      } catch (err) {
        console.warn('Thumbnail upload skipped/failed:', err);
      }
    }

    if (opts.playlistId) {
      try {
        await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${opts.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            snippet: {
              playlistId: opts.playlistId,
              resourceId: {
                kind: 'youtube#video',
                videoId,
              },
            },
          }),
        });
      } catch (err) {
        console.warn('Playlist insertion warning:', err);
      }
    }

    const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`;
    activeUploadKeys.set(opts.idempotencyKey, { status: 'done', videoId, youtubeUrl });
    return { youtubeVideoId: videoId, youtubeUrl };
  } catch (err) {
    activeUploadKeys.delete(opts.idempotencyKey);
    throw err;
  }
}
