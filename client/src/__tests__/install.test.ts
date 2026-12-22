import { describe, expect, it } from 'vitest';
import { platformOf } from '../lib/install';

describe('zařízení pro návod na instalaci', () => {
  it('pozná iPhone, iPad vydávající se za Mac, Android a počítač', () => {
    expect(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)', 5)).toBe('ios');
    expect(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios');
    expect(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('desktop');
    expect(platformOf('Mozilla/5.0 (Linux; Android 16; Pixel 9)', 5)).toBe('android');
    expect(platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10)).toBe('desktop');
  });
});
