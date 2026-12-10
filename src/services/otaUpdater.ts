import type { ContentBundle, OTAManifest } from '../types';
import { APP_VERSION_CODE, saveOtaContentBundle } from './storage';

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

export interface OTACheckResult {
  manifest: OTAManifest;
  updatedBundle: ContentBundle | null;
  apkUpdateAvailable: boolean;
}

export async function checkAndApplyOtaUpdate(
  manifestUrl: string,
  currentContentVersion: string
): Promise<OTACheckResult> {
  const bust = `${manifestUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
  const res = await fetch(`${manifestUrl}${bust}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`تعذر الوصول لخادم التحديثات (HTTP ${res.status})`);
  }
  const manifest = (await res.json()) as OTAManifest;
  if (!manifest || !manifest.contentVersion || !manifest.contentUrl) {
    throw new Error('ملف بيان التحديثات (manifest.json) غير صالح.');
  }

  let updatedBundle: ContentBundle | null = null;
  if (compareSemver(manifest.contentVersion, currentContentVersion) > 0) {
    const contentBust = `${manifest.contentUrl.includes('?') ? '&' : '?'}v=${encodeURIComponent(manifest.contentVersion)}&t=${Date.now()}`;
    const cRes = await fetch(`${manifest.contentUrl}${contentBust}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (cRes.ok) {
      const bundle = (await cRes.json()) as ContentBundle;
      if (bundle && Array.isArray(bundle.modules) && bundle.modules.length > 0) {
        saveOtaContentBundle(bundle);
        updatedBundle = bundle;
      }
    }
  }

  const apkUpdateAvailable = (manifest.appVersionCode || 1) > APP_VERSION_CODE;
  return {
    manifest,
    updatedBundle,
    apkUpdateAvailable,
  };
}
