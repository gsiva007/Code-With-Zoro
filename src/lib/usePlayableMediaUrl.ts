import { useEffect, useState } from 'react';
import { resolveMediaPlayableUrl } from './localMediaStore.ts';

export function usePlayableMediaUrl(mediaUrl?: string | null): string {
  const [resolved, setResolved] = useState<string>('');

  useEffect(() => {
    let active = true;
    let createdObjUrl = '';

    if (!mediaUrl) {
      setResolved('');
      return;
    }

    if (!mediaUrl.startsWith('idb://')) {
      setResolved(mediaUrl);
      return;
    }

    void resolveMediaPlayableUrl(mediaUrl)
      .then((url) => {
        if (!active) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        if (url.startsWith('blob:')) createdObjUrl = url;
        setResolved(url);
      })
      .catch(() => {
        if (active) setResolved('');
      });

    return () => {
      active = false;
      if (createdObjUrl) {
        URL.revokeObjectURL(createdObjUrl);
      }
    };
  }, [mediaUrl]);

  return resolved;
}
